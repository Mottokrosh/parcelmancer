/**
 * Project model and pure derivations over it.
 *
 * A project is the unit of storage: one JSON document holding its backers, the
 * reward classification, the sender address, and the reference counter. Every
 * function here is pure so it's trivially testable and reusable by both the UI
 * and the export pipeline.
 */

import { needsShipping } from "./rewards.js"

/**
 * @typedef {import("./merge.js").Backer} Backer
 * @typedef {import("./rewards.js").RewardClassification} RewardClassification
 * @typedef {import("./format-engine.js").SenderAddress} SenderAddress
 */

/**
 * @typedef {object} Project
 * @property {string} id
 * @property {string} name
 * @property {Record<string, Backer>} backers Keyed by `backerUid`.
 * @property {RewardClassification} rewardClassification
 * @property {SenderAddress | null} sender
 * @property {number} refStart First reference number to assign.
 * @property {number} nextRef Next reference number to hand out.
 * @property {string} defaultFormatId
 * @property {string} createdAt
 * @property {string} updatedAt
 */

/**
 * @param {string} name
 * @param {{ id?: string, refStart?: number, defaultFormatId?: string }} [options]
 * @returns {Project}
 */
export function createProject(name, options = {}) {
  const now = new Date().toISOString()
  const refStart = options.refStart ?? 1
  return {
    id: options.id ?? cryptoId(),
    name,
    backers: {},
    rewardClassification: {},
    sender: null,
    refStart,
    nextRef: refStart,
    defaultFormatId: options.defaultFormatId ?? "deutsche_post",
    createdAt: now,
    updatedAt: now,
  }
}

/**
 * Backers as a list, ordered by `Backer Number` (nulls last), then UID.
 *
 * @param {Project} project
 * @returns {Backer[]}
 */
export function backerList(project) {
  return Object.values(project.backers).sort((a, b) => {
    const an = a.backerNumber ?? Number.POSITIVE_INFINITY
    const bn = b.backerNumber ?? Number.POSITIVE_INFINITY
    if (an !== bn) return an - bn
    return a.backerUid.localeCompare(b.backerUid)
  })
}

/**
 * Shipping disposition for a backer given the project's classification.
 *
 * @param {Project} project
 * @param {Backer} backer
 * @returns {"ship" | "noship" | "unclassified"}
 */
export function shippingStatus(project, backer) {
  const flag = needsShipping(backer, project.rewardClassification)
  if (flag === null) return "unclassified"
  return flag ? "ship" : "noship"
}

/**
 * Backers that need shipping and are still outstanding (not fulfilled, not
 * fully refunded). These are the candidates for a shipping export.
 *
 * @param {Project} project
 * @returns {Backer[]}
 */
export function unfulfilledToShip(project) {
  return backerList(project).filter(
    (b) =>
      shippingStatus(project, b) === "ship" && !b.fulfilled && !b.fullyRefunded,
  )
}

/**
 * Backers that need no shipping and are still outstanding. These can be marked
 * fulfilled in bulk but are never exported.
 *
 * @param {Project} project
 * @returns {Backer[]}
 */
export function unfulfilledNoShip(project) {
  return backerList(project).filter(
    (b) => shippingStatus(project, b) === "noship" && !b.fulfilled,
  )
}

/**
 * Currently selected backers.
 *
 * @param {Project} project
 * @returns {Backer[]}
 */
export function selectedBackers(project) {
  return backerList(project).filter((b) => b.selected)
}

/**
 * @returns {string}
 */
function cryptoId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID()
  }
  return `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}
