/**
 * Merge freshly imported Kickstarter data into the stored backer list.
 *
 * The cardinal rule: **never clobber app-owned fields**. Surveys trickle in, so
 * the same project is re-imported many times; each import may fill in addresses
 * and other Kickstarter-owned fields, but our own state (fulfillment, tracking,
 * assigned reference, selection, notes) must survive untouched.
 *
 * Backers are keyed by the stable `Backer UID`, never the non-contiguous
 * `Backer Number`.
 */

/**
 * @typedef {import("./kickstarter.js").BackerData} BackerData
 */

/**
 * App-owned fields and their defaults for a newly seen backer. These are the
 * fields the merge protects from being overwritten by an import.
 */
export const APP_OWNED_DEFAULTS = Object.freeze({
  fulfilled: false,
  trackingCode: "",
  /** @type {number | null} */
  referenz: null,
  selected: false,
  notes: "",
})

/**
 * @typedef {BackerData & {
 *   fulfilled: boolean,
 *   trackingCode: string,
 *   referenz: number | null,
 *   selected: boolean,
 *   notes: string,
 * }} Backer
 */

/**
 * @param {Backer} existing
 * @returns {Pick<Backer, keyof typeof APP_OWNED_DEFAULTS>}
 */
function pluckAppOwned(existing) {
  return {
    fulfilled: existing.fulfilled,
    trackingCode: existing.trackingCode,
    referenz: existing.referenz,
    selected: existing.selected,
    notes: existing.notes,
  }
}

/**
 * Merge incoming backer data into an existing keyed map.
 *
 * Existing backers absent from the import are retained as-is (a partial export
 * shouldn't delete people). Returns a new map plus a small summary for the UI.
 *
 * @param {Record<string, Backer>} existing Keyed by `backerUid`.
 * @param {BackerData[]} incoming
 * @returns {{ backers: Record<string, Backer>, added: number, updated: number }}
 */
export function mergeBackers(existing, incoming) {
  /** @type {Record<string, Backer>} */
  const backers = { ...existing }
  let added = 0
  let updated = 0

  for (const data of incoming) {
    const prev = backers[data.backerUid]
    if (prev) {
      // Refresh Kickstarter-owned fields; preserve everything app-owned.
      backers[data.backerUid] = { ...data, ...pluckAppOwned(prev) }
      updated++
    } else {
      backers[data.backerUid] = { ...data, ...APP_OWNED_DEFAULTS }
      added++
    }
  }

  return { backers, added, updated }
}
