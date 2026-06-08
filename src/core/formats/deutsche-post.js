/**
 * Deutsche Post order-format manifest.
 *
 * Domestic = shipping to Germany. Output is semicolon-delimited and encoded as
 * Windows-1252. Street and house number live in separate columns (German
 * addresses are split; others pass through). `REFERENZ` carries our assigned
 * per-project reference, and the sender row reuses the same columns with a
 * `Sender` reference marker.
 */

import { splitStreet } from "../address.js"
import { iso2to3 } from "../countries.js"

/** @typedef {import("../format-engine.js").Manifest} Manifest */
/** @typedef {import("../format-engine.js").SenderAddress} SenderAddress */
/** @typedef {import("../merge.js").Backer} Backer */

const HEADER = [
  "NAME",
  "ZUSATZ",
  "STRASSE",
  "NUMMER",
  "PLZ",
  "STADT",
  "LAND",
  "ADRESS_TYP",
  "REFERENZ",
]

/**
 * Format an assigned reference number as `#1744`.
 *
 * @param {number | null} ref
 * @returns {string}
 */
export function formatReference(ref) {
  return ref == null ? "" : `#${ref}`
}

/** @type {Manifest} */
export const deutschePost = {
  id: "deutsche_post",
  label: "Deutsche Post",
  delimiter: ";",
  encoding: "windows-1252",
  fileExtension: "csv",
  header: HEADER,

  isDomestic: (backer) =>
    (backer.shipping.countryCode || backer.shippingCountry) === "DE",

  row: (backer) => {
    const country = backer.shipping.countryCode || backer.shippingCountry
    const { street, number } = splitStreet(backer.shipping.address1, country)
    return {
      NAME: backer.shipping.name || backer.name,
      ZUSATZ: backer.shipping.address2,
      STRASSE: street,
      NUMMER: number,
      PLZ: backer.shipping.postalCode,
      STADT: backer.shipping.city,
      LAND: iso2to3(country) ?? country,
      ADRESS_TYP: "HOUSE",
      REFERENZ: formatReference(backer.referenz),
    }
  },

  senderRow: (sender) => {
    const country = sender.countryCode || "DE"
    const { street, number } = splitStreet(sender.address1 ?? "", country)
    return {
      NAME: sender.name,
      ZUSATZ: sender.address2 ?? "",
      STRASSE: street,
      NUMMER: number,
      PLZ: sender.postalCode ?? "",
      STADT: sender.city ?? "",
      LAND: iso2to3(country) ?? country,
      ADRESS_TYP: "HOUSE",
      REFERENZ: "Sender",
    }
  },
}
