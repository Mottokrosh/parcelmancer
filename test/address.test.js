import { describe, expect, it } from "vitest"
import { splitStreet } from "../src/core/address.js"

describe("splitStreet", () => {
  it("splits German street and house number", () => {
    expect(splitStreet("Lemkestraße 81", "DE")).toEqual({
      street: "Lemkestraße",
      number: "81",
      confident: true,
    })
  })

  it("handles German numbers with a letter suffix", () => {
    expect(splitStreet("Gleimstr. 8a", "DE")).toEqual({
      street: "Gleimstr.",
      number: "8a",
      confident: true,
    })
  })

  it("passes US addresses through with no number column", () => {
    expect(splitStreet("8305 celica drive", "US")).toEqual({
      street: "8305 celica drive",
      number: "",
      confident: true,
    })
  })

  it("flags low confidence when a German address has no number", () => {
    const result = splitStreet("Postfach", "DE")
    expect(result.number).toBe("")
    expect(result.confident).toBe(false)
  })

  it("flags low confidence for an empty German address", () => {
    expect(splitStreet("", "DE").confident).toBe(false)
  })
})
