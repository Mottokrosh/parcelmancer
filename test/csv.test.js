import { describe, expect, it } from "vitest"
import { parse, parseRows, serialize } from "../src/core/csv.js"

describe("csv parseRows", () => {
  it("parses simple comma-delimited rows", () => {
    expect(parseRows("a,b,c\n1,2,3")).toEqual([
      ["a", "b", "c"],
      ["1", "2", "3"],
    ])
  })

  it("keeps quoted fields containing the delimiter intact", () => {
    // Mirrors Kickstarter's "2026/02/10, 07:53" timestamps.
    const rows = parseRows('1,"2026/02/10, 07:53",done')
    expect(rows).toEqual([["1", "2026/02/10, 07:53", "done"]])
  })

  it("handles escaped quotes inside quoted fields", () => {
    expect(parseRows('"she said ""hi""",x')).toEqual([['she said "hi"', "x"]])
  })

  it("supports a custom delimiter", () => {
    expect(parseRows("a;b;c", { delimiter: ";" })).toEqual([["a", "b", "c"]])
  })

  it("preserves embedded newlines within quoted fields", () => {
    expect(parseRows('"line1\nline2",b')).toEqual([["line1\nline2", "b"]])
  })

  it("ignores a trailing newline", () => {
    expect(parseRows("a,b\n")).toEqual([["a", "b"]])
  })
})

describe("csv parse (objects)", () => {
  it("keys rows by header name", () => {
    const { headers, rows } = parse("Name,Email\nBen,ben@example.com")
    expect(headers).toEqual(["Name", "Email"])
    expect(rows).toEqual([{ Name: "Ben", Email: "ben@example.com" }])
  })
})

describe("csv serialize", () => {
  it("round-trips with quoting only where needed", () => {
    const text = serialize(
      [
        ["NAME", "REF"],
        ["Frank; Reding", "#1"],
      ],
      { delimiter: ";", newline: "\n" },
    )
    expect(text).toBe('NAME;REF\n"Frank; Reding";#1')
  })

  it("uses semicolons without quoting plain umlaut fields", () => {
    const text = serialize([["Lemkestraße", "81"]], {
      delimiter: ";",
      newline: "\n",
    })
    expect(text).toBe("Lemkestraße;81")
  })
})
