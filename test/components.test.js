import { beforeEach, describe, expect, it } from "vitest"
import { ParcelmancerApp } from "../src/components/parcelmancer-app.js"
import { APP_OWNED_DEFAULTS } from "../src/core/merge.js"
import { createProject } from "../src/core/project.js"

/**
 * @param {string} uid
 * @param {number} num
 * @param {string} name
 * @param {string} rewardId
 * @param {string} country
 * @returns {import("../src/core/merge.js").Backer}
 */
function backer(uid, num, name, rewardId, country) {
  return {
    backerUid: uid,
    backerNumber: num,
    name,
    email: "",
    shippingCountry: country,
    rewardId,
    rewardTitle: rewardId === "phys" ? "Print + Digital" : "Digital only",
    pledgeStatus: "collected",
    fulfillmentStatus: "",
    refundedTotal: 0,
    pledgeAmount: 19,
    fullyRefunded: false,
    shipping: {
      name,
      address1: "Some Street 1",
      address2: "",
      city: "Town",
      state: "",
      postalCode: "12345",
      countryCode: country,
      phone: "",
      deliveryNotes: "",
    },
    ...APP_OWNED_DEFAULTS,
  }
}

function buildProject() {
  const project = createProject("Zine", { id: "test", refStart: 1 })
  project.rewardClassification = {
    phys: { title: "Print + Digital", needsShipping: true },
    dig: { title: "Digital only", needsShipping: false },
  }
  const physical = backer("p1", 1, "Physical Backer", "phys", "DE")
  const digital = backer("d1", 2, "Digital Backer", "dig", "")
  project.backers = { p1: physical, d1: digital }
  return project
}

/**
 * Build a mounted-but-detached component wired up like connectedCallback.
 *
 * @param {import("../src/core/project.js").Project} project
 * @returns {ParcelmancerApp}
 */
function mountApp(project) {
  const app = new ParcelmancerApp()
  app.projects = [{ id: project.id, name: project.name }]
  app.project = project
  app.addEventListener("click", (e) => app.onClick(e))
  app.addEventListener("change", (e) => app.onChange(e))
  app.render()
  return app
}

describe("<parcelmancer-app>", () => {
  beforeEach(() => {
    localStorage.clear()
    // Force the store's localStorage fallback (no Netlify API in tests) and
    // avoid happy-dom attempting a real network request.
    globalThis.fetch = () => Promise.reject(new Error("offline in tests"))
  })

  it("renders a row per backer with the correct shipping tags", () => {
    const app = mountApp(buildProject())
    const rows = app.querySelectorAll("table.backers tbody tr")
    expect(rows.length).toBe(2)
    expect(app.querySelector(".tag.ship")).not.toBeNull()
    expect(app.querySelector(".tag.noship")).not.toBeNull()
  })

  it('"select unfulfilled to ship" selects only the physical backer', async () => {
    const app = mountApp(buildProject())
    const btn = app.querySelector('[data-action="select-to-ship"]')
    await app.onClick(/** @type {any} */ ({ target: btn }))
    expect(app.project?.backers.p1.selected).toBe(true)
    expect(app.project?.backers.d1.selected).toBe(false)
  })

  it('"mark selected fulfilled" updates state for the selection', async () => {
    const project = buildProject()
    project.backers.d1.selected = true
    const app = mountApp(project)
    const btn = app.querySelector('[data-action="mark-selected-fulfilled"]')
    await app.onClick(/** @type {any} */ ({ target: btn }))
    expect(app.project?.backers.d1.fulfilled).toBe(true)
    expect(app.project?.backers.p1.fulfilled).toBe(false)
  })

  it("shows the dropzone when a project has no backers", () => {
    const empty = createProject("Empty", { id: "empty" })
    const app = mountApp(empty)
    expect(app.querySelector(".dropzone")).not.toBeNull()
    expect(app.querySelector("table.backers")).toBeNull()
  })
})
