import { readFileSync } from "node:fs"
import { resolve } from "node:path"

/**
 * Read a sample file from the repo's `formats/` directory.
 *
 * Resolved from the working directory (the project root when Vitest runs) so it
 * is unaffected by the happy-dom test environment rewriting `import.meta.url`.
 *
 * @param {string} name e.g. "kickstarter.csv"
 * @returns {string}
 */
export function readFixture(name) {
  return readFileSync(resolve(process.cwd(), "formats", name), "utf-8")
}
