/**
 * Address helpers, primarily street/house-number splitting.
 *
 * This is deliberately country-aware. German shipping formats want the street
 * name and house number in separate columns (`STRASSE` + `NUMMER`), e.g.
 * `Lemkestraße` | `81`. Most other countries (US, CA, GB, ...) keep the number
 * inline with the street, so we pass the line through untouched.
 *
 * German addresses are messy, so we expose a `confident` flag: when we expect a
 * number but cannot find one, callers should surface the row for manual review
 * rather than silently shipping a half-parsed address.
 */

/**
 * @typedef {object} SplitStreet
 * @property {string} street The street name (or the whole line for pass-through).
 * @property {string} number The house number, or `""`.
 * @property {boolean} confident Whether the split is trustworthy.
 */

/** Countries (alpha-2) whose formats expect a separate house-number column. */
const SPLIT_COUNTRIES = new Set(["DE", "AT", "CH"])

/**
 * Matches a trailing house number such as `81`, `12a`, `12-14`, `4 b`.
 * We capture the street (everything before) and the number (digits onward).
 */
const TRAILING_NUMBER =
  /^(.*?)[\s,]+(\d+\s*[a-zA-Z]?(?:\s*[-/]\s*\d+\s*[a-zA-Z]?)?)\s*$/

/**
 * Split a single-line street address into street + house number.
 *
 * @param {string | null | undefined} address1
 * @param {string | null | undefined} [country] ISO alpha-2 of the destination.
 * @returns {SplitStreet}
 */
export function splitStreet(address1, country) {
  const line = (address1 ?? "").trim()
  const cc = (country ?? "").trim().toUpperCase()

  // Pass-through countries keep the full line in the street column.
  if (!SPLIT_COUNTRIES.has(cc)) {
    return { street: line, number: "", confident: true }
  }

  if (line === "") {
    return { street: "", number: "", confident: false }
  }

  const match = line.match(TRAILING_NUMBER)
  if (match) {
    return {
      street: match[1].trim(),
      number: match[2].replace(/\s+/g, ""),
      confident: true,
    }
  }

  // We expected a number for this country but found none: low confidence.
  return { street: line, number: "", confident: false }
}
