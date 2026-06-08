/**
 * Registry of available shipping-format manifests.
 *
 * Adding a new shipping company is purely additive: write a manifest module and
 * register it here. Nothing else in the app needs to change.
 */

import { deutschePost } from "./deutsche-post.js"

/** @typedef {import("../format-engine.js").Manifest} Manifest */

/** @type {Manifest[]} */
export const FORMATS = [deutschePost]

/**
 * Look up a format manifest by id.
 *
 * @param {string} id
 * @returns {Manifest | undefined}
 */
export function getFormat(id) {
  return FORMATS.find((f) => f.id === id)
}
