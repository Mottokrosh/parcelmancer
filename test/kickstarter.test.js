import { describe, expect, it } from "vitest"
import { parseKickstarter, parseMoney } from "../src/core/kickstarter.js"
import { readFixture } from "./helpers.js"

const csv = readFixture("kickstarter.csv")

describe("parseMoney", () => {
  it("parses euro-prefixed amounts", () => {
    expect(parseMoney("€17.00")).toBe(17)
    expect(parseMoney("€0.00")).toBe(0)
    expect(parseMoney("")).toBe(0)
    expect(parseMoney(undefined)).toBe(0)
  })

  it("strips thousands separators", () => {
    expect(parseMoney("€1,234.50")).toBe(1234.5)
  })
})

describe("parseKickstarter", () => {
  const backers = parseKickstarter(csv)

  it("parses every backer row", () => {
    expect(backers.length).toBe(54)
  })

  it("keys identity on Backer UID and reads the number", () => {
    const ben = backers.find((b) => b.backerUid === "1213938154")
    expect(ben?.name).toBe("Ben Avery")
    expect(ben?.backerNumber).toBe(1)
    expect(ben?.shippingCountry).toBe("DE")
    expect(ben?.rewardId).toBe("11017155")
  })

  it("preserves unicode names", () => {
    expect(backers.some((b) => b.name === "Sébastien Cambra")).toBe(true)
    expect(backers.some((b) => b.name === "Eric Nieudan ☕")).toBe(true)
  })

  it("leaves shipping address empty before the survey", () => {
    const ben = backers.find((b) => b.backerUid === "1213938154")
    expect(ben?.shipping.address1).toBe("")
    expect(ben?.shipping.postalCode).toBe("")
  })

  it("does not flag un-refunded backers as fully refunded", () => {
    expect(backers.every((b) => b.fullyRefunded === false)).toBe(true)
  })
})
