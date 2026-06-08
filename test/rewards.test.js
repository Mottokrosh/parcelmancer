import { describe, expect, it } from "vitest"
import {
  applySuggestedDefaults,
  discoverRewards,
  needsShipping,
  unclassifiedRewards,
} from "../src/core/rewards.js"

const backers = [
  { rewardId: "phys", rewardTitle: "Print + Digital", shippingCountry: "DE" },
  { rewardId: "phys", rewardTitle: "Print + Digital", shippingCountry: "US" },
  { rewardId: "dig", rewardTitle: "Digital only", shippingCountry: "" },
]

describe("discoverRewards", () => {
  it("groups distinct tiers and counts backers", () => {
    const rewards = discoverRewards(backers)
    expect(rewards).toHaveLength(2)
    const phys = rewards.find((r) => r.rewardId === "phys")
    expect(phys?.count).toBe(2)
  })

  it("suggests shipping when any backer on the tier has a shipping country", () => {
    const rewards = discoverRewards(backers)
    expect(
      rewards.find((r) => r.rewardId === "phys")?.suggestedNeedsShipping,
    ).toBe(true)
    expect(
      rewards.find((r) => r.rewardId === "dig")?.suggestedNeedsShipping,
    ).toBe(false)
  })
})

describe("needsShipping", () => {
  const classification = {
    phys: { title: "Print + Digital", needsShipping: true },
    dig: { title: "Digital only", needsShipping: false },
  }

  it("returns the classified flag", () => {
    expect(needsShipping(backers[0], classification)).toBe(true)
    expect(needsShipping(backers[2], classification)).toBe(false)
  })

  it("returns null for an unclassified tier", () => {
    const unknown = { ...backers[0], rewardId: "new" }
    expect(needsShipping(unknown, classification)).toBe(null)
  })
})

describe("unclassifiedRewards", () => {
  it("flags tiers absent from the classification", () => {
    const classification = {
      phys: { title: "Print + Digital", needsShipping: true },
    }
    const pending = unclassifiedRewards(backers, classification)
    expect(pending.map((r) => r.rewardId)).toEqual(["dig"])
  })
})

describe("applySuggestedDefaults", () => {
  it("fills in unclassified tiers from the heuristic, keeping existing decisions", () => {
    const existing = {
      phys: { title: "Print + Digital", needsShipping: false },
    }
    const result = applySuggestedDefaults(backers, existing)
    // Existing decision is respected, not overwritten by the heuristic.
    expect(result.phys.needsShipping).toBe(false)
    // New tier defaults from the shipping-country heuristic.
    expect(result.dig.needsShipping).toBe(false)
  })
})
