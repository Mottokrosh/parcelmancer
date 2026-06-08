import { describe, expect, it } from "vitest"
import { parseKickstarter } from "../src/core/kickstarter.js"
import { mergeBackers } from "../src/core/merge.js"
import { readFixture } from "./helpers.js"

const csv = readFixture("kickstarter.csv")

/** First import into an empty store. */
function firstImport() {
  return mergeBackers({}, parseKickstarter(csv))
}

describe("mergeBackers", () => {
  it("adds all backers on a first import with app-owned defaults", () => {
    const { backers, added, updated } = firstImport()
    expect(added).toBe(54)
    expect(updated).toBe(0)
    const ben = backers["1213938154"]
    expect(ben.fulfilled).toBe(false)
    expect(ben.trackingCode).toBe("")
    expect(ben.referenz).toBe(null)
    expect(ben.selected).toBe(false)
  })

  it("keys on Backer UID, tolerating non-contiguous Backer Numbers", () => {
    const { backers } = firstImport()
    // Numbers 9, 12, 13, 14 are absent in the fixture; lookups still work.
    expect(backers["1213938154"].backerNumber).toBe(1)
    expect(Object.keys(backers).length).toBe(54)
  })

  it("preserves app-owned fields on re-import", () => {
    const first = firstImport()
    // Simulate work done in the app.
    first.backers["1213938154"].fulfilled = true
    first.backers["1213938154"].trackingCode = "RR123"
    first.backers["1213938154"].referenz = 1744
    first.backers["1213938154"].selected = true
    first.backers["1213938154"].notes = "fragile"

    const { backers, updated } = mergeBackers(
      first.backers,
      parseKickstarter(csv),
    )
    expect(updated).toBe(54)
    const ben = backers["1213938154"]
    expect(ben.fulfilled).toBe(true)
    expect(ben.trackingCode).toBe("RR123")
    expect(ben.referenz).toBe(1744)
    expect(ben.selected).toBe(true)
    expect(ben.notes).toBe("fragile")
  })

  it("updates Kickstarter-owned fields (e.g. addresses filling in)", () => {
    const first = firstImport()
    expect(first.backers["1213938154"].shipping.address1).toBe("")

    // A later export now carries the surveyed address for the same backer.
    const incoming = parseKickstarter(csv).map((b) =>
      b.backerUid === "1213938154"
        ? {
            ...b,
            shipping: {
              ...b.shipping,
              address1: "Naumannstraße 4",
              postalCode: "10829",
              city: "Berlin",
            },
          }
        : b,
    )
    const { backers } = mergeBackers(first.backers, incoming)
    expect(backers["1213938154"].shipping.address1).toBe("Naumannstraße 4")
    expect(backers["1213938154"].shipping.postalCode).toBe("10829")
  })

  it("adds newly appearing backers without disturbing existing ones", () => {
    const first = firstImport()
    const incoming = [
      ...parseKickstarter(csv),
      {
        ...first.backers["1213938154"],
        backerUid: "999999",
        backerNumber: 90,
        name: "New Backer",
      },
    ]
    const { backers, added, updated } = mergeBackers(first.backers, incoming)
    expect(added).toBe(1)
    expect(updated).toBe(54)
    expect(backers["999999"].name).toBe("New Backer")
  })
})
