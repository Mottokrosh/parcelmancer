/**
 * Text encoding for export files.
 *
 * Shipping formats are picky about encoding. Deutsche Post tooling expects
 * Windows-1252 (a superset of Latin-1) rather than UTF-8, and our data is full
 * of umlauts and ß. `TextEncoder` only emits UTF-8, so we ship a small
 * Windows-1252 encoder. Characters outside the codepage fall back to `?`.
 */

/** Windows-1252 codepoints that differ from Latin-1 in the 0x80–0x9F range. */
const CP1252_SPECIALS = {
  0x20ac: 0x80,
  0x201a: 0x82,
  0x0192: 0x83,
  0x201e: 0x84,
  0x2026: 0x85,
  0x2020: 0x86,
  0x2021: 0x87,
  0x02c6: 0x88,
  0x2030: 0x89,
  0x0160: 0x8a,
  0x2039: 0x8b,
  0x0152: 0x8c,
  0x017d: 0x8e,
  0x2018: 0x91,
  0x2019: 0x92,
  0x201c: 0x93,
  0x201d: 0x94,
  0x2022: 0x95,
  0x2013: 0x96,
  0x2014: 0x97,
  0x02dc: 0x98,
  0x2122: 0x99,
  0x0161: 0x9a,
  0x203a: 0x9b,
  0x0153: 0x9c,
  0x017e: 0x9e,
  0x0178: 0x9f,
}

/**
 * Encode a string as Windows-1252 bytes.
 *
 * @param {string} text
 * @returns {Uint8Array}
 */
export function encodeWindows1252(text) {
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) {
    const cp = text.charCodeAt(i)
    if (cp <= 0x7f || (cp >= 0xa0 && cp <= 0xff)) {
      bytes[i] = cp
    } else if (cp in CP1252_SPECIALS) {
      bytes[i] =
        CP1252_SPECIALS[/** @type {keyof typeof CP1252_SPECIALS} */ (cp)]
    } else {
      bytes[i] = 0x3f // "?"
    }
  }
  return bytes
}

/**
 * Encode text into bytes for the named encoding.
 *
 * @param {string} text
 * @param {string} [encoding] e.g. "utf-8" or "windows-1252".
 * @returns {Uint8Array}
 */
export function encodeText(text, encoding = "utf-8") {
  const normalized = encoding.toLowerCase().replace(/[^a-z0-9]/g, "")
  if (
    normalized === "windows1252" ||
    normalized === "cp1252" ||
    normalized === "latin1" ||
    normalized === "iso88591"
  ) {
    return encodeWindows1252(text)
  }
  return new TextEncoder().encode(text)
}
