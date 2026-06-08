/**
 * Reward classification: decide which backers need a parcel shipped.
 *
 * We deliberately avoid deriving this from project-specific add-on columns
 * (e.g. `Printed Zine`), which vary per campaign. Instead we classify at the
 * generic reward-tier level (`Reward ID`): the user marks, once per project,
 * which tiers require shipping. That classification is persisted and re-applied
 * on every import.
 *
 * Heuristic for the default suggestion: Kickstarter only collects a shipping
 * country for rewards that require shipping, so a present shipping country
 * suggests "requires shipping". It is a default only, never the source of truth.
 */

/**
 * The minimal shape these helpers need from a backer. `BackerData` satisfies it
 * structurally, but keeping the coupling minimal makes the helpers easy to test.
 *
 * @typedef {object} RewardLike
 * @property {string} rewardId
 * @property {string} rewardTitle
 * @property {string} shippingCountry
 */

/**
 * @typedef {object} RewardSummary
 * @property {string} rewardId
 * @property {string} rewardTitle
 * @property {number} count How many backers are on this tier.
 * @property {boolean} suggestedNeedsShipping Heuristic default for the UI.
 */

/**
 * @typedef {Record<string, { title: string, needsShipping: boolean }>} RewardClassification
 */

/**
 * Summarize the distinct reward tiers present in a set of backers, with a
 * suggested shipping default for each.
 *
 * @param {Iterable<RewardLike>} backers
 * @returns {RewardSummary[]}
 */
export function discoverRewards(backers) {
  /** @type {Map<string, { rewardTitle: string, count: number, anyCountry: boolean }>} */
  const byId = new Map()

  for (const b of backers) {
    const entry = byId.get(b.rewardId) ?? {
      rewardTitle: b.rewardTitle,
      count: 0,
      anyCountry: false,
    }
    entry.count++
    if (b.shippingCountry) entry.anyCountry = true
    if (!entry.rewardTitle && b.rewardTitle) entry.rewardTitle = b.rewardTitle
    byId.set(b.rewardId, entry)
  }

  return [...byId.entries()]
    .map(([rewardId, e]) => ({
      rewardId,
      rewardTitle: e.rewardTitle,
      count: e.count,
      suggestedNeedsShipping: e.anyCountry,
    }))
    .sort((a, b) => a.rewardTitle.localeCompare(b.rewardTitle))
}

/**
 * Whether a backer needs shipping, per the persisted classification.
 *
 * @param {{ rewardId: string }} backer
 * @param {RewardClassification} classification
 * @returns {boolean | null} `null` when the reward tier is unclassified.
 */
export function needsShipping(backer, classification) {
  const entry = classification[backer.rewardId]
  return entry ? entry.needsShipping : null
}

/**
 * Reward tiers present in the data but not yet classified. Surface these to the
 * user for classification rather than guessing.
 *
 * @param {Iterable<RewardLike>} backers
 * @param {RewardClassification} classification
 * @returns {RewardSummary[]}
 */
export function unclassifiedRewards(backers, classification) {
  return discoverRewards(backers).filter((r) => !(r.rewardId in classification))
}

/**
 * Build a classification by accepting the suggested defaults for any
 * unclassified tiers, leaving existing decisions intact.
 *
 * @param {Iterable<RewardLike>} backers
 * @param {RewardClassification} [classification]
 * @returns {RewardClassification}
 */
export function applySuggestedDefaults(backers, classification = {}) {
  /** @type {RewardClassification} */
  const next = { ...classification }
  for (const r of discoverRewards(backers)) {
    if (!(r.rewardId in next)) {
      next[r.rewardId] = {
        title: r.rewardTitle,
        needsShipping: r.suggestedNeedsShipping,
      }
    }
  }
  return next
}
