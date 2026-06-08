/**
 * Export pipeline: from a selection of backers to downloadable shipping files.
 *
 * Steps: assign stable reference numbers, validate addresses, then hand off to
 * the manifest-driven format engine. Reference numbers are assigned once and
 * persisted on the project, so re-exporting the same backer never changes or
 * reuses its number.
 */

import { splitStreet } from "./address.js"
import { iso2to3 } from "./countries.js"
import { generateExport } from "./format-engine.js"
import { backerList } from "./project.js"

/**
 * @typedef {import("./project.js").Project} Project
 * @typedef {import("./merge.js").Backer} Backer
 * @typedef {import("./format-engine.js").Manifest} Manifest
 * @typedef {import("./format-engine.js").ExportFile} ExportFile
 */

/**
 * @typedef {object} ValidationIssue
 * @property {string} backerUid
 * @property {string} name
 * @property {string} field
 * @property {"error" | "warning"} severity
 * @property {string} message
 */

/**
 * Assign reference numbers to any of the given backers that lack one.
 *
 * Returns a new project (immutably updated) plus the count assigned. Existing
 * references are never touched, guaranteeing stability across re-exports.
 *
 * @param {Project} project
 * @param {Backer[]} backers
 * @returns {{ project: Project, assigned: number }}
 */
export function assignReferences(project, backers) {
  let nextRef = project.nextRef
  /** @type {Record<string, Backer>} */
  const updated = { ...project.backers }
  let assigned = 0

  // Assign in a stable order so the sequence is deterministic.
  const ordered = [...backers].sort((a, b) => {
    const an = a.backerNumber ?? Number.POSITIVE_INFINITY
    const bn = b.backerNumber ?? Number.POSITIVE_INFINITY
    if (an !== bn) return an - bn
    return a.backerUid.localeCompare(b.backerUid)
  })

  for (const backer of ordered) {
    const current = updated[backer.backerUid]
    if (current && current.referenz == null) {
      updated[backer.backerUid] = { ...current, referenz: nextRef }
      nextRef++
      assigned++
    }
  }

  if (assigned === 0) return { project, assigned: 0 }
  return {
    project: {
      ...project,
      backers: updated,
      nextRef,
      updatedAt: new Date().toISOString(),
    },
    assigned,
  }
}

/**
 * Validate a backer's shipping data for a given format.
 *
 * `manifest` is accepted (and reserved) so formats can later contribute their
 * own validation rules; the current checks are format-agnostic.
 *
 * @param {Backer} backer
 * @param {Manifest} _manifest
 * @returns {ValidationIssue[]}
 */
export function validateBacker(backer, _manifest) {
  /** @type {ValidationIssue[]} */
  const issues = []
  const country = backer.shipping.countryCode || backer.shippingCountry
  const add = (
    /** @type {string} */ field,
    /** @type {"error" | "warning"} */ severity,
    /** @type {string} */ message,
  ) =>
    issues.push({
      backerUid: backer.backerUid,
      name: backer.name,
      field,
      severity,
      message,
    })

  if (!backer.shipping.address1.trim())
    add("address1", "error", "Missing street address")
  if (!backer.shipping.postalCode.trim())
    add("postalCode", "error", "Missing postal code")
  if (!backer.shipping.city.trim()) add("city", "error", "Missing city")

  if (!country) {
    add("country", "error", "Missing destination country")
  } else if (iso2to3(country) === null) {
    add("country", "error", `Country "${country}" has no ISO-3 mapping`)
  }

  // Surface low-confidence street splits for countries that need a separate
  // house-number column (e.g. Germany).
  if (backer.shipping.address1.trim()) {
    const split = splitStreet(backer.shipping.address1, country)
    if (!split.confident) {
      add(
        "street",
        "warning",
        "Could not confidently split street and house number",
      )
    }
  }

  return issues
}

/**
 * Resolve which backers to export: an explicit selection if given, otherwise
 * the project's currently selected backers.
 *
 * @param {Project} project
 * @param {string[] | null} [backerUids]
 * @returns {Backer[]}
 */
function resolveSelection(project, backerUids) {
  if (backerUids && backerUids.length > 0) {
    const set = new Set(backerUids)
    return backerList(project).filter((b) => set.has(b.backerUid))
  }
  return backerList(project).filter((b) => b.selected)
}

/**
 * Run the full export pipeline.
 *
 * @param {Project} project
 * @param {Manifest} manifest
 * @param {{ backerUids?: string[] }} [options]
 * @returns {{
 *   project: Project,
 *   files: ExportFile[],
 *   validation: ValidationIssue[],
 *   backers: Backer[],
 *   assigned: number,
 * }}
 */
export function prepareExport(project, manifest, options = {}) {
  const selection = resolveSelection(project, options.backerUids ?? null)

  // Assign references first so they appear in the output and persist.
  const { project: withRefs, assigned } = assignReferences(project, selection)
  // Re-read the (possibly updated) backer records.
  const backers = selection.map((b) => withRefs.backers[b.backerUid])

  /** @type {ValidationIssue[]} */
  const validation = backers.flatMap((b) => validateBacker(b, manifest))

  const files = generateExport(manifest, backers, {
    sender: withRefs.sender,
    baseName: withRefs.name,
  })

  return { project: withRefs, files, validation, backers, assigned }
}
