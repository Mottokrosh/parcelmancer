/**
 * ISO 3166-1 alpha-2 -> alpha-3 country code mapping.
 *
 * Kickstarter exports alpha-2 (`DE`, `US`); shipping formats like Deutsche Post
 * want alpha-3 (`DEU`, `USA`). This table covers the common fulfillment
 * destinations; `iso2to3` returns `null` for anything unmapped so the export
 * validation can flag it rather than emitting a bad row.
 */

/** @type {Record<string, string>} */
export const ISO2_TO_ISO3 = {
  AT: "AUT",
  AU: "AUS",
  BE: "BEL",
  BG: "BGR",
  BR: "BRA",
  CA: "CAN",
  CH: "CHE",
  CL: "CHL",
  CN: "CHN",
  CZ: "CZE",
  DE: "DEU",
  DK: "DNK",
  EE: "EST",
  ES: "ESP",
  FI: "FIN",
  FR: "FRA",
  GB: "GBR",
  GR: "GRC",
  HK: "HKG",
  HR: "HRV",
  HU: "HUN",
  IE: "IRL",
  IL: "ISR",
  IN: "IND",
  IS: "ISL",
  IT: "ITA",
  JP: "JPN",
  KR: "KOR",
  LT: "LTU",
  LU: "LUX",
  LV: "LVA",
  MX: "MEX",
  NL: "NLD",
  NO: "NOR",
  NZ: "NZL",
  PL: "POL",
  PT: "PRT",
  RO: "ROU",
  RS: "SRB",
  SE: "SWE",
  SG: "SGP",
  SI: "SVN",
  SK: "SVK",
  TR: "TUR",
  UA: "UKR",
  US: "USA",
  ZA: "ZAF",
}

/**
 * Convert an ISO alpha-2 code to alpha-3.
 *
 * @param {string | null | undefined} code
 * @returns {string | null} The alpha-3 code, or `null` if unmapped.
 */
export function iso2to3(code) {
  if (!code) return null
  return ISO2_TO_ISO3[code.trim().toUpperCase()] ?? null
}
