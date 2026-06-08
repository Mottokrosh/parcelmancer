/**
 * Trigger a browser download for an exported file's raw bytes.
 *
 * We download the encoded `bytes` (e.g. Windows-1252), not a re-encoded string,
 * so the file lands on disk in exactly the encoding the shipping company wants.
 */

/** @typedef {import("../core/format-engine.js").ExportFile} ExportFile */

/**
 * @param {ExportFile} file
 */
export function downloadExportFile(file) {
  // Copy into a fresh ArrayBuffer so the Blob gets a clean, correctly sized view.
  const buffer = file.bytes.slice().buffer
  const blob = new Blob([buffer], {
    type: `${file.mimeType};charset=${file.encoding}`,
  })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = file.name
  document.body.appendChild(a)
  a.click()
  a.remove()
  URL.revokeObjectURL(url)
}
