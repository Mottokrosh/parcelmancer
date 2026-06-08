/**
 * Minimal, dependency-free CSV parsing and serialization.
 *
 * Handles the RFC-4180 essentials we actually need: a configurable delimiter,
 * double-quoted fields, escaped quotes (`""`), and embedded delimiters/newlines
 * inside quoted fields. Both Kickstarter (comma) and shipping formats
 * (e.g. Deutsche Post, semicolon) flow through here.
 */

/**
 * Parse CSV text into an array of row arrays (raw strings, no header handling).
 *
 * @param {string} text
 * @param {{ delimiter?: string }} [options]
 * @returns {string[][]}
 */
export function parseRows(text, options = {}) {
  const delimiter = options.delimiter ?? ","
  // Normalize newlines so \r\n and \r behave like \n outside quoted fields.
  const input = text.replace(/\r\n?/g, "\n")

  /** @type {string[][]} */
  const rows = []
  /** @type {string[]} */
  let row = []
  let field = ""
  let inQuotes = false
  let sawField = false

  for (let i = 0; i < input.length; i++) {
    const char = input[i]

    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
      sawField = true
    } else if (char === delimiter) {
      row.push(field)
      field = ""
      sawField = true
    } else if (char === "\n") {
      row.push(field)
      rows.push(row)
      row = []
      field = ""
      sawField = false
    } else {
      field += char
      sawField = true
    }
  }

  // Flush a trailing field/row unless the input ended on a clean newline.
  if (sawField || row.length > 0) {
    row.push(field)
    rows.push(row)
  }

  return rows
}

/**
 * Parse CSV text into an array of objects keyed by the header row.
 *
 * Keying by header name (rather than column index) keeps us resilient to
 * Kickstarter reordering or adding columns between exports.
 *
 * @param {string} text
 * @param {{ delimiter?: string }} [options]
 * @returns {{ headers: string[], rows: Record<string, string>[] }}
 */
export function parse(text, options = {}) {
  const rawRows = parseRows(text, options)
  if (rawRows.length === 0) {
    return { headers: [], rows: [] }
  }

  const headers = rawRows[0].map((h) => h.trim())
  const rows = rawRows.slice(1).map((cells) => {
    /** @type {Record<string, string>} */
    const obj = {}
    for (let i = 0; i < headers.length; i++) {
      obj[headers[i]] = cells[i] ?? ""
    }
    return obj
  })

  return { headers, rows }
}

/**
 * Quote a single field if it contains the delimiter, a quote, or a newline.
 *
 * @param {string} value
 * @param {string} delimiter
 * @returns {string}
 */
function quoteField(value, delimiter) {
  const str = value == null ? "" : String(value)
  if (
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

/**
 * Serialize an array of row arrays back into CSV text.
 *
 * @param {(string | number | null | undefined)[][]} rows
 * @param {{ delimiter?: string, newline?: string }} [options]
 * @returns {string}
 */
export function serialize(rows, options = {}) {
  const delimiter = options.delimiter ?? ","
  const newline = options.newline ?? "\r\n"
  return rows
    .map((cells) =>
      cells
        .map((cell) => quoteField(cell == null ? "" : String(cell), delimiter))
        .join(delimiter),
    )
    .join(newline)
}
