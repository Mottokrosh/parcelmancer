import { describe, expect, it } from "vitest"
import { iso2to3 } from "../src/core/countries.js"

describe("iso2to3", () => {
  it("maps common destinations to alpha-3", () => {
    expect(iso2to3("DE")).toBe("DEU")
    expect(iso2to3("US")).toBe("USA")
    expect(iso2to3("GB")).toBe("GBR")
    expect(iso2to3("CA")).toBe("CAN")
    expect(iso2to3("ES")).toBe("ESP")
    expect(iso2to3("NL")).toBe("NLD")
    expect(iso2to3("FI")).toBe("FIN")
  })

  it("is case-insensitive and trims", () => {
    expect(iso2to3(" de ")).toBe("DEU")
  })

  it("returns null for unknown or empty codes", () => {
    expect(iso2to3("ZZ")).toBe(null)
    expect(iso2to3("")).toBe(null)
    expect(iso2to3(null)).toBe(null)
  })
})
