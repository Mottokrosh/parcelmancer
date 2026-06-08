import { describe, expect, it } from "vitest"
import { encodeWindows1252 } from "../src/core/encoding.js"
import { prepareExport, validateBacker } from "../src/core/export.js"
import { deutschePost } from "../src/core/formats/deutsche-post.js"
import { APP_OWNED_DEFAULTS } from "../src/core/merge.js"
import { createProject } from "../src/core/project.js"

/**
 * @typedef {import("../src/core/merge.js").Backer} Backer
 * @typedef {import("../src/core/kickstarter.js").ShippingAddress} ShippingAddress
 * @typedef {import("../src/core/format-engine.js").ExportFile} ExportFile
 */

/**
 * @param {Partial<Omit<Backer, "shipping">> & { backerUid: string, shipping?: Partial<ShippingAddress> }} overrides
 * @returns {Backer}
 */
function makeBacker(overrides) {
  const { shipping: shippingOverride, ...rest } = overrides
  /** @type {Backer} */
  const base = {
    backerUid: "",
    backerNumber: null,
    name: "",
    email: "",
    shippingCountry: "",
    rewardId: "phys",
    rewardTitle: "Print + Digital",
    pledgeStatus: "collected",
    fulfillmentStatus: "",
    refundedTotal: 0,
    pledgeAmount: 19,
    fullyRefunded: false,
    shipping: {
      name: overrides.name ?? "",
      address1: "",
      address2: "",
      city: "",
      state: "",
      postalCode: "",
      countryCode: overrides.shippingCountry ?? "",
      phone: "",
      deliveryNotes: "",
    },
    ...APP_OWNED_DEFAULTS,
  }
  return {
    ...base,
    ...rest,
    shipping: { ...base.shipping, ...(shippingOverride ?? {}) },
  }
}

/**
 * @param {ExportFile[]} files
 * @param {string} group
 * @returns {ExportFile}
 */
function fileFor(files, group) {
  const file = files.find((f) => f.group === group)
  if (!file) throw new Error(`Expected a ${group} file`)
  return file
}

function buildProject() {
  const project = createProject("Zine", { refStart: 1744 })
  project.rewardClassification = {
    phys: { title: "Print + Digital", needsShipping: true },
  }
  project.sender = {
    name: "Frank Reding",
    address1: "Lemkestraße 81",
    postalCode: "12623",
    city: "Berlin",
    countryCode: "DE",
  }

  const ivan = makeBacker({
    backerUid: "1690577197",
    backerNumber: 5,
    name: "Ivan Vasiunyk",
    shippingCountry: "DE",
    selected: true,
    shipping: {
      name: "Ivan Vasiunyk",
      address1: "Naumannstraße 4",
      city: "Berlin",
      postalCode: "10829",
      countryCode: "DE",
    },
  })
  const james = makeBacker({
    backerUid: "538508276",
    backerNumber: 68,
    name: "James Brewer",
    shippingCountry: "US",
    selected: true,
    shipping: {
      name: "James Brewer",
      address1: "8305 celica drive",
      city: "Soddy daisy",
      postalCode: "37379",
      countryCode: "US",
    },
  })

  project.backers = { [ivan.backerUid]: ivan, [james.backerUid]: james }
  return project
}

describe("prepareExport (Deutsche Post)", () => {
  it("splits domestic and international into separate files", () => {
    const { files } = prepareExport(buildProject(), deutschePost)
    expect(files.map((f) => f.group).sort()).toEqual([
      "domestic",
      "international",
    ])
  })

  it("emits the header, sender row, and a correctly split German address", () => {
    const { files } = prepareExport(buildProject(), deutschePost)
    const domestic = fileFor(files, "domestic")
    const lines = domestic.text.split("\r\n")
    expect(lines[0]).toBe(
      "NAME;ZUSATZ;STRASSE;NUMMER;PLZ;STADT;LAND;ADRESS_TYP;REFERENZ",
    )
    expect(lines[1]).toBe(
      "Frank Reding;;Lemkestraße;81;12623;Berlin;DEU;HOUSE;Sender",
    )
    expect(lines[2]).toBe(
      "Ivan Vasiunyk;;Naumannstraße;4;10829;Berlin;DEU;HOUSE;#1744",
    )
  })

  it("passes a US address through without splitting the house number", () => {
    const { files } = prepareExport(buildProject(), deutschePost)
    const intl = fileFor(files, "international")
    const dataLine = intl.text.split("\r\n").at(-1)
    expect(dataLine).toBe(
      "James Brewer;;8305 celica drive;;37379;Soddy daisy;USA;HOUSE;#1745",
    )
  })

  it("encodes ß as a single Windows-1252 byte (0xDF)", () => {
    const { files } = prepareExport(buildProject(), deutschePost)
    const domestic = fileFor(files, "domestic")
    expect(domestic.encoding).toBe("windows-1252")
    expect(Array.from(domestic.bytes)).toContain(0xdf)
    // Sanity check the encoder directly too.
    expect(Array.from(encodeWindows1252("ß"))).toEqual([0xdf])
  })

  it("assigns references once and keeps them stable across re-exports", () => {
    const first = prepareExport(buildProject(), deutschePost)
    expect(first.assigned).toBe(2)
    expect(first.project.backers["1690577197"].referenz).toBe(1744)
    expect(first.project.backers["538508276"].referenz).toBe(1745)

    const second = prepareExport(first.project, deutschePost, {
      backerUids: ["1690577197", "538508276"],
    })
    expect(second.assigned).toBe(0)
    expect(second.project.backers["1690577197"].referenz).toBe(1744)
    expect(second.project.nextRef).toBe(1746)
  })

  it("reports no validation issues for complete addresses", () => {
    const { validation } = prepareExport(buildProject(), deutschePost)
    expect(validation).toEqual([])
  })
})

describe("validateBacker", () => {
  it("flags missing address fields and unmappable countries", () => {
    const incomplete = makeBacker({
      backerUid: "x",
      name: "Nobody",
      shippingCountry: "ZZ",
      shipping: { countryCode: "ZZ" },
    })
    const issues = validateBacker(incomplete, deutschePost)
    const fields = issues.map((i) => i.field)
    expect(fields).toContain("address1")
    expect(fields).toContain("postalCode")
    expect(fields).toContain("city")
    expect(fields).toContain("country")
  })
})
