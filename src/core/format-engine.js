/**
 * Generic, manifest-driven export engine.
 *
 * Each shipping company is described by a data manifest (see
 * `formats/deutsche-post.js`); the engine knows nothing company-specific. To
 * add a company you add a manifest, not engine code.
 *
 * The engine handles the cross-cutting concerns the formats share: domestic vs
 * international splitting, header + sender rows, delimiter, and encoding.
 */

import { serialize } from "./csv.js"
import { encodeText } from "./encoding.js"

/**
 * @typedef {import("./merge.js").Backer} Backer
 */

/**
 * @typedef {object} SenderAddress
 * @property {string} name
 * @property {string} [address1]
 * @property {string} [address2]
 * @property {string} [city]
 * @property {string} [postalCode]
 * @property {string} [countryCode] ISO alpha-2.
 */

/**
 * @typedef {object} Manifest
 * @property {string} id
 * @property {string} label
 * @property {string} delimiter
 * @property {string} encoding
 * @property {string} [fileExtension]
 * @property {string[]} header
 * @property {(backer: Backer) => Record<string, string>} row
 * @property {(sender: SenderAddress) => Record<string, string> | null} [senderRow]
 * @property {(backer: Backer) => boolean} isDomestic
 * @property {{ domestic: string, international: string }} [groupLabels]
 */

/**
 * @typedef {object} ExportFile
 * @property {string} name
 * @property {"domestic" | "international"} group
 * @property {string} mimeType
 * @property {string} encoding
 * @property {string} text The serialized CSV (UTF-16 string form).
 * @property {Uint8Array} bytes The encoded file content.
 * @property {number} count Number of backer rows (excludes header/sender).
 */

/**
 * Convert a column-keyed record into a cell array in header order.
 *
 * @param {Record<string, string>} record
 * @param {string[]} header
 * @returns {string[]}
 */
function toCells(record, header) {
  return header.map((col) => record[col] ?? "")
}

/**
 * Build one output file for a group of backers.
 *
 * @param {Manifest} manifest
 * @param {Backer[]} group
 * @param {"domestic" | "international"} groupKey
 * @param {{ sender?: SenderAddress | null, baseName: string }} options
 * @returns {ExportFile}
 */
function buildFile(manifest, group, groupKey, options) {
  /** @type {string[][]} */
  const rows = [manifest.header]

  if (options.sender && manifest.senderRow) {
    const senderRecord = manifest.senderRow(options.sender)
    if (senderRecord) rows.push(toCells(senderRecord, manifest.header))
  }

  for (const backer of group) {
    rows.push(toCells(manifest.row(backer), manifest.header))
  }

  const text = serialize(rows, { delimiter: manifest.delimiter })
  const bytes = encodeText(text, manifest.encoding)
  const ext = manifest.fileExtension ?? "csv"
  const name = `${options.baseName}_${manifest.id}_${groupKey}.${ext}`

  return {
    name,
    group: groupKey,
    mimeType: "text/csv",
    encoding: manifest.encoding,
    text,
    bytes,
    count: group.length,
  }
}

/**
 * Generate export files for a set of backers using a format manifest.
 *
 * Returns one file per non-empty group (domestic / international). Backers are
 * expected to already be filtered (need shipping, not fulfilled, etc.) and to
 * have references assigned where the format needs them.
 *
 * @param {Manifest} manifest
 * @param {Backer[]} backers
 * @param {{ sender?: SenderAddress | null, baseName?: string }} [options]
 * @returns {ExportFile[]}
 */
export function generateExport(manifest, backers, options = {}) {
  const baseName = sanitizeName(options.baseName ?? "export")

  /** @type {Backer[]} */
  const domestic = []
  /** @type {Backer[]} */
  const international = []
  for (const backer of backers) {
    ;(manifest.isDomestic(backer) ? domestic : international).push(backer)
  }

  /** @type {ExportFile[]} */
  const files = []
  if (domestic.length > 0) {
    files.push(
      buildFile(manifest, domestic, "domestic", {
        sender: options.sender,
        baseName,
      }),
    )
  }
  if (international.length > 0) {
    files.push(
      buildFile(manifest, international, "international", {
        sender: options.sender,
        baseName,
      }),
    )
  }
  return files
}

/**
 * @param {string} name
 * @returns {string}
 */
function sanitizeName(name) {
  return (
    name
      .trim()
      .replace(/[^\w-]+/g, "_")
      .replace(/^_+|_+$/g, "") || "export"
  )
}
