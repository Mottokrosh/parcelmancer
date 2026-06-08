/**
 * Parse a Kickstarter backer-report CSV into normalized backer records.
 *
 * Only Kickstarter-owned fields are produced here. App-owned fields (fulfilled,
 * tracking code, assigned reference, selection, notes) are added/preserved by
 * the merge step, never by parsing.
 *
 * Columns are read by header name, so reordering or extra columns between
 * exports don't break us. Shipping address columns are typically empty until
 * the backer completes the post-campaign survey.
 */

import { parse } from "./csv.js"

/**
 * @typedef {object} ShippingAddress
 * @property {string} name
 * @property {string} address1
 * @property {string} address2
 * @property {string} city
 * @property {string} state
 * @property {string} postalCode
 * @property {string} countryCode ISO alpha-2, if present.
 * @property {string} phone
 * @property {string} deliveryNotes
 */

/**
 * @typedef {object} BackerData
 * @property {string} backerUid Stable identity; the merge key.
 * @property {number | null} backerNumber Non-contiguous; display only.
 * @property {string} name
 * @property {string} email
 * @property {string} shippingCountry ISO alpha-2 collected at pledge time.
 * @property {string} rewardId
 * @property {string} rewardTitle
 * @property {string} pledgeStatus
 * @property {string} fulfillmentStatus Kickstarter's own status string.
 * @property {number} refundedTotal Sum of pledge + pledge-manager refunds.
 * @property {number} pledgeAmount
 * @property {boolean} fullyRefunded
 * @property {ShippingAddress} shipping
 */

/**
 * Parse a money string like `€17.00` or `1,234.50 €` into a number.
 *
 * @param {string | undefined} value
 * @returns {number}
 */
export function parseMoney(value) {
  if (!value) return 0
  // Keep digits, separators and sign; drop currency symbols and spaces.
  const cleaned = value.replace(/[^\d.,-]/g, "").trim()
  if (cleaned === "") return 0
  // Assume `.` is the decimal separator (Kickstarter exports use it) and that
  // `,` is a thousands separator.
  const normalized = cleaned.replace(/,/g, "")
  const num = Number.parseFloat(normalized)
  return Number.isFinite(num) ? num : 0
}

/**
 * @param {Record<string, string>} row
 * @returns {BackerData}
 */
function toBacker(row) {
  const get = (/** @type {string} */ key) => (row[key] ?? "").trim()

  const refundedTotal =
    parseMoney(get("Pledge Total Refunded")) +
    parseMoney(get("Pledge Manager Total Refunded"))
  const pledgeAmount = parseMoney(get("Pledge Amount"))
  const backerNumberRaw = get("Backer Number")
  const backerNumber =
    backerNumberRaw === "" ? null : Number.parseInt(backerNumberRaw, 10)

  return {
    backerUid: get("Backer UID"),
    backerNumber: Number.isFinite(backerNumber) ? backerNumber : null,
    name: get("Backer Name"),
    email: get("Email"),
    shippingCountry: get("Shipping Country").toUpperCase(),
    rewardId: get("Reward ID"),
    rewardTitle: get("Reward Title"),
    pledgeStatus: get("Pledged Status"),
    fulfillmentStatus: get("Fulfillment Status"),
    refundedTotal,
    pledgeAmount,
    fullyRefunded:
      refundedTotal > 0 && pledgeAmount > 0 && refundedTotal >= pledgeAmount,
    shipping: {
      name: get("Shipping Name") || get("Backer Name"),
      address1: get("Shipping Address 1"),
      address2: get("Shipping Address 2"),
      city: get("Shipping City"),
      state: get("Shipping State"),
      postalCode: get("Shipping Postal Code"),
      countryCode: (
        get("Shipping Country Code") || get("Shipping Country")
      ).toUpperCase(),
      phone: get("Shipping Phone Number"),
      deliveryNotes: get("Shipping Delivery Notes"),
    },
  }
}

/**
 * Parse Kickstarter CSV text into backer records.
 *
 * Rows without a `Backer UID` are skipped, since we can't merge them safely.
 *
 * @param {string} text
 * @returns {BackerData[]}
 */
export function parseKickstarter(text) {
  const { rows } = parse(text, { delimiter: "," })
  return rows.map(toBacker).filter((b) => b.backerUid !== "")
}
