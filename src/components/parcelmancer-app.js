/**
 * <parcelmancer-app> — the application shell and controller.
 *
 * This is a deliberately thin presentation layer: all real logic lives in the
 * framework-free core modules. The component holds the current project in
 * memory, renders it, and translates user actions into core calls + persistence.
 *
 * Light DOM is used (no shadow root) so the global Monokai theme applies and
 * the data table renders with consistent tabular figures.
 */

import { downloadExportFile } from "../app/download.js"
import {
  deleteProject,
  getProject,
  listProjects,
  saveProject,
} from "../app/store.js"
import { prepareExport } from "../core/export.js"
import { FORMATS, getFormat } from "../core/formats/index.js"
import { parseKickstarter } from "../core/kickstarter.js"
import { mergeBackers } from "../core/merge.js"
import {
  backerList,
  createProject,
  selectedBackers,
  shippingStatus,
  unfulfilledNoShip,
  unfulfilledToShip,
} from "../core/project.js"
import { unclassifiedRewards } from "../core/rewards.js"

/**
 * @param {string} value
 * @returns {string}
 */
function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ] ?? c,
  )
}

export class ParcelmancerApp extends HTMLElement {
  constructor() {
    super()
    /** @type {{ id: string, name: string }[]} */
    this.projects = []
    /** @type {import("../core/project.js").Project | null} */
    this.project = null
    this.formatId = FORMATS[0]?.id ?? ""
    this.status = ""
  }

  async connectedCallback() {
    this.addEventListener("click", (e) => this.onClick(e))
    this.addEventListener("change", (e) => this.onChange(e))
    this.setupDnd()
    await this.refreshProjects()
    this.render()
  }

  async refreshProjects() {
    this.projects = await listProjects()
  }

  /** Persist the current project and refresh the dropdown list. */
  async persist() {
    if (!this.project) return
    await saveProject(this.project)
    await this.refreshProjects()
  }

  // ---- event handling -------------------------------------------------------

  /** @param {Event} e */
  async onClick(e) {
    const target = /** @type {HTMLElement} */ (e.target)
    const actionEl = target.closest("[data-action]")
    if (!(actionEl instanceof HTMLElement)) return
    const { action, uid } = actionEl.dataset

    switch (action) {
      case "new-project":
        await this.createNewProject()
        break
      case "delete-project":
        await this.removeProject()
        break
      case "pick-file":
        this.fileInput()?.click()
        break
      case "save-classification":
        await this.saveClassification()
        break
      case "select-to-ship":
        if (this.project)
          this.setSelection(unfulfilledToShip(this.project), true)
        await this.persistAndRender()
        break
      case "select-no-ship":
        if (this.project)
          this.setSelection(unfulfilledNoShip(this.project), true)
        await this.persistAndRender()
        break
      case "clear-selection":
        if (this.project) this.setSelection(backerList(this.project), false)
        await this.persistAndRender()
        break
      case "mark-selected-fulfilled":
        if (this.project)
          for (const b of selectedBackers(this.project)) b.fulfilled = true
        await this.persistAndRender()
        break
      case "open-export":
        await this.openExport()
        break
      case "open-sender":
        this.openSenderDialog()
        break
      case "save-sender":
        await this.saveSender()
        break
      case "download-file":
        this.downloadByIndex(Number(actionEl.dataset.index))
        break
      case "mark-export-fulfilled":
        await this.markExportFulfilled()
        break
      case "close-dialog":
        this.dialog(actionEl.closest("dialog"))?.close()
        break
      case "toggle-fulfilled":
        if (uid) {
          const b = this.project?.backers[uid]
          if (b) b.fulfilled = !b.fulfilled
          await this.persistAndRender()
        }
        break
      default:
        break
    }
  }

  /** @param {Event} e */
  async onChange(e) {
    const target = /** @type {HTMLElement} */ (e.target)

    if (target.id === "project-select") {
      const id = /** @type {HTMLSelectElement} */ (target).value
      this.project = id ? await getProject(id) : null
      this.render()
      return
    }

    if (target.id === "format-select") {
      this.formatId = /** @type {HTMLSelectElement} */ (target).value
      return
    }

    if (target.id === "file-input") {
      const input = /** @type {HTMLInputElement} */ (target)
      if (input.files?.[0]) await this.importFile(input.files[0])
      input.value = ""
      return
    }

    const uid = target.dataset.uid
    if (!uid || !this.project) return
    const backer = this.project.backers[uid]
    if (!backer) return

    if (target.classList.contains("select-box")) {
      backer.selected = /** @type {HTMLInputElement} */ (target).checked
      await this.persist()
      this.renderCounts()
    } else if (target.classList.contains("fulfilled-box")) {
      backer.fulfilled = /** @type {HTMLInputElement} */ (target).checked
      await this.persistAndRender()
    } else if (target.classList.contains("tracking-input")) {
      backer.trackingCode =
        /** @type {HTMLInputElement} */ (target).value.trim()
      await this.persist()
    }
  }

  // ---- actions --------------------------------------------------------------

  async createNewProject() {
    const name = window.prompt("Project name?")
    if (!name) return
    const refStart =
      Number(window.prompt("First reference number?", "1") ?? "1") || 1
    this.project = createProject(name.trim(), { refStart })
    await this.persist()
    this.render()
  }

  async removeProject() {
    if (!this.project) return
    if (
      !window.confirm(
        `Delete project "${this.project.name}"? This cannot be undone.`,
      )
    )
      return
    await deleteProject(this.project.id)
    this.project = null
    await this.refreshProjects()
    this.render()
  }

  /** @param {File} file */
  async importFile(file) {
    if (!this.project) return
    const text = await file.text()
    const incoming = parseKickstarter(text)
    const { backers, added, updated } = mergeBackers(
      this.project.backers,
      incoming,
    )
    this.project.backers = backers
    this.status = `Imported ${file.name}: ${added} added, ${updated} updated.`
    await this.persistAndRender()
  }

  async saveClassification() {
    if (!this.project) return
    const boxes = this.querySelectorAll(".classify-box")
    for (const box of boxes) {
      const input = /** @type {HTMLInputElement} */ (box)
      const { rewardId, title } = input.dataset
      if (rewardId) {
        this.project.rewardClassification[rewardId] = {
          title: title ?? "",
          needsShipping: input.checked,
        }
      }
    }
    await this.persistAndRender()
  }

  /**
   * @param {import("../core/merge.js").Backer[]} backers
   * @param {boolean} selected
   */
  setSelection(backers, selected) {
    for (const b of backers) b.selected = selected
  }

  async openExport() {
    const project = this.project
    if (!project) return
    const manifest = getFormat(this.formatId)
    if (!manifest) return

    const uids = selectedBackers(project)
      .filter((b) => shippingStatus(project, b) === "ship")
      .map((b) => b.backerUid)

    if (uids.length === 0) {
      window.alert("Select at least one backer that needs shipping first.")
      return
    }

    const result = prepareExport(project, manifest, { backerUids: uids })
    this.project = result.project
    this.lastExport = result
    await this.persist()
    this.showExportDialog(result, manifest)
  }

  /** @param {number} index */
  downloadByIndex(index) {
    const file = this.lastExport?.files[index]
    if (file) downloadExportFile(file)
  }

  async markExportFulfilled() {
    if (!this.project || !this.lastExport) return
    for (const b of this.lastExport.backers) {
      const stored = this.project.backers[b.backerUid]
      if (stored) stored.fulfilled = true
    }
    this.dialog(this.querySelector("#export-dialog"))?.close()
    await this.persistAndRender()
  }

  async saveSender() {
    if (!this.project) return
    const get = (/** @type {string} */ id) =>
      /** @type {HTMLInputElement} */ (
        this.querySelector(`#${id}`)
      )?.value.trim() ?? ""
    this.project.sender = {
      name: get("sender-name"),
      address1: get("sender-address1"),
      address2: get("sender-address2"),
      postalCode: get("sender-postal"),
      city: get("sender-city"),
      countryCode: get("sender-country").toUpperCase(),
    }
    this.dialog(this.querySelector("#sender-dialog"))?.close()
    await this.persist()
  }

  async persistAndRender() {
    await this.persist()
    this.render()
  }

  // ---- typed DOM helpers ----------------------------------------------------

  /** @returns {HTMLInputElement | null} */
  fileInput() {
    return /** @type {HTMLInputElement | null} */ (
      this.querySelector("#file-input")
    )
  }

  /**
   * @param {Element | null} el
   * @returns {HTMLDialogElement | null}
   */
  dialog(el) {
    return /** @type {HTMLDialogElement | null} */ (el)
  }

  // ---- drag & drop ----------------------------------------------------------

  setupDnd() {
    this.addEventListener("dragover", (e) => {
      const zone = /** @type {HTMLElement} */ (e.target).closest?.(".dropzone")
      if (zone) {
        e.preventDefault()
        zone.classList.add("dragover")
      }
    })
    this.addEventListener("dragleave", (e) => {
      /** @type {HTMLElement} */ (e.target)
        .closest?.(".dropzone")
        ?.classList.remove("dragover")
    })
    this.addEventListener("drop", async (e) => {
      const zone = /** @type {HTMLElement} */ (e.target).closest?.(".dropzone")
      if (!zone) return
      e.preventDefault()
      zone.classList.remove("dragover")
      const file = /** @type {DragEvent} */ (e).dataTransfer?.files?.[0]
      if (file) await this.importFile(file)
    })
  }

  // ---- rendering ------------------------------------------------------------

  render() {
    this.innerHTML = `
      <div class="app-shell">
        <header class="app-header">
          <h1>Parcelmancer</h1>
          <span class="tagline">Kickstarter fulfillment helper</span>
        </header>
        ${this.renderToolbar()}
        ${this.status ? `<p class="muted">${esc(this.status)}</p>` : ""}
        ${this.renderBody()}
      </div>
      <input type="file" id="file-input" accept=".csv,text/csv" hidden />
    `
  }

  renderToolbar() {
    const options = this.projects
      .map(
        (p) =>
          `<option value="${esc(p.id)}" ${
            this.project?.id === p.id ? "selected" : ""
          }>${esc(p.name)}</option>`,
      )
      .join("")
    return `
      <div class="toolbar">
        <label class="muted" for="project-select">Project</label>
        <select id="project-select">
          <option value="">— select —</option>
          ${options}
        </select>
        <button data-action="new-project">+ New</button>
        ${
          this.project
            ? `<button data-action="open-sender">Sender…</button>`
            : ""
        }
        <span class="spacer"></span>
        ${
          this.project
            ? `<button class="danger" data-action="delete-project">Delete</button>`
            : ""
        }
      </div>
    `
  }

  renderBody() {
    if (!this.project) {
      return `<div class="panel muted">Select a project, or create a new one to begin.</div>`
    }
    const backers = backerList(this.project)
    if (backers.length === 0) {
      return `
        <div class="panel">
          <div class="dropzone" data-action="pick-file">
            <strong>Drop a Kickstarter backer CSV here</strong>
            <div class="muted">or click to choose a file</div>
          </div>
        </div>`
    }
    return `
      ${this.renderClassification()}
      ${this.renderControls()}
      ${this.renderTable(backers)}
      ${this.renderDialogs()}
    `
  }

  renderClassification() {
    const project = this.project
    if (!project) return ""
    const pending = unclassifiedRewards(
      backerList(project),
      project.rewardClassification,
    )
    if (pending.length === 0) return ""
    const rows = pending
      .map(
        (r) => `
        <label style="display:block; margin:4px 0;">
          <input type="checkbox" class="classify-box"
            data-reward-id="${esc(r.rewardId)}" data-title="${esc(r.rewardTitle)}"
            ${r.suggestedNeedsShipping ? "checked" : ""} />
          <strong>${esc(r.rewardTitle || r.rewardId)}</strong>
          <span class="muted">— ${r.count} backer(s); suggested: ${
            r.suggestedNeedsShipping ? "ships" : "no shipping"
          }</span>
        </label>`,
      )
      .join("")
    return `
      <div class="panel">
        <h3 style="color: var(--orange);">Classify reward tiers</h3>
        <p class="muted">Tick the tiers that require shipping. Suggestions are based on whether Kickstarter collected a shipping country.</p>
        ${rows}
        <button class="primary" data-action="save-classification" style="margin-top:8px;">Save classification</button>
      </div>`
  }

  renderControls() {
    const formatOptions = FORMATS.map(
      (f) =>
        `<option value="${esc(f.id)}" ${
          this.formatId === f.id ? "selected" : ""
        }>${esc(f.label)}</option>`,
    ).join("")
    return `
      <div class="panel">
        <div class="toolbar" style="margin-bottom:8px;">
          <button data-action="select-to-ship">Select unfulfilled to ship</button>
          <button data-action="select-no-ship">Select unfulfilled no-ship</button>
          <button data-action="clear-selection">Clear</button>
          <button data-action="mark-selected-fulfilled">Mark selected fulfilled</button>
        </div>
        <div class="toolbar">
          <button data-action="pick-file">Import / re-import CSV</button>
          <span class="spacer"></span>
          <label class="muted" for="format-select">Format</label>
          <select id="format-select">${formatOptions}</select>
          <button class="primary" data-action="open-export">Export selected →</button>
        </div>
        <div id="counts">${this.renderCountsText()}</div>
      </div>`
  }

  renderCountsText() {
    const project = this.project
    if (!project) return ""
    const sel = selectedBackers(project)
    const ship = sel.filter((b) => shippingStatus(project, b) === "ship").length
    const noship = sel.filter(
      (b) => shippingStatus(project, b) === "noship",
    ).length
    return `<span class="count-pill"><strong>${sel.length}</strong> selected — <strong>${ship}</strong> to ship, <strong>${noship}</strong> no-ship</span>`
  }

  renderCounts() {
    const el = this.querySelector("#counts")
    if (el) el.innerHTML = this.renderCountsText()
  }

  /** @param {import("../core/merge.js").Backer[]} backers */
  renderTable(backers) {
    const rows = backers.map((b) => this.renderRow(b)).join("")
    return `
      <table class="backers">
        <thead>
          <tr>
            <th></th><th>#</th><th>Backer</th><th>Reward</th><th>Country</th>
            <th>Status</th><th>Done</th><th>Tracking</th><th>Ref</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>`
  }

  /** @param {import("../core/merge.js").Backer} b */
  renderRow(b) {
    const project = this.project
    if (!project) return ""
    const status = shippingStatus(project, b)
    const statusTag =
      status === "ship"
        ? `<span class="tag ship">ship</span>`
        : status === "noship"
          ? `<span class="tag noship">no-ship</span>`
          : `<span class="tag unclassified">?</span>`
    const refunded = b.fullyRefunded
      ? `<span class="tag refunded">refunded</span>`
      : ""
    const fulfilledTag = b.fulfilled
      ? `<span class="tag fulfilled">done</span>`
      : `<span class="tag pending">open</span>`
    const trackingCell =
      status === "ship"
        ? `<input class="tracking-input" data-uid="${esc(b.backerUid)}" value="${esc(b.trackingCode)}" placeholder="tracking" />`
        : `<span class="muted">—</span>`
    return `
      <tr>
        <td><input type="checkbox" class="select-box" data-uid="${esc(b.backerUid)}" ${
          b.selected ? "checked" : ""
        } /></td>
        <td class="mono-num">${b.backerNumber ?? ""}</td>
        <td>${esc(b.name)} ${refunded}</td>
        <td class="muted">${esc(b.rewardTitle)}</td>
        <td>${esc(b.shipping.countryCode || b.shippingCountry)}</td>
        <td>${statusTag}</td>
        <td><input type="checkbox" class="fulfilled-box" data-uid="${esc(b.backerUid)}" ${
          b.fulfilled ? "checked" : ""
        } /> ${fulfilledTag}</td>
        <td>${trackingCell}</td>
        <td class="mono-num">${b.referenz == null ? "" : `#${b.referenz}`}</td>
      </tr>`
  }

  renderDialogs() {
    const s = this.project?.sender
    return `
      <dialog id="export-dialog"></dialog>
      <dialog id="sender-dialog">
        <h3>Sender address</h3>
        <p class="muted">Used as the first row of each export file.</p>
        <div class="field-grid">
          <label for="sender-name">Name</label><input id="sender-name" value="${esc(s?.name ?? "")}" />
          <label for="sender-address1">Street + no.</label><input id="sender-address1" value="${esc(s?.address1 ?? "")}" />
          <label for="sender-address2">Addition</label><input id="sender-address2" value="${esc(s?.address2 ?? "")}" />
          <label for="sender-postal">Postal code</label><input id="sender-postal" value="${esc(s?.postalCode ?? "")}" />
          <label for="sender-city">City</label><input id="sender-city" value="${esc(s?.city ?? "")}" />
          <label for="sender-country">Country (ISO-2)</label><input id="sender-country" value="${esc(s?.countryCode ?? "DE")}" />
        </div>
        <div class="toolbar" style="margin-top:12px;">
          <span class="spacer"></span>
          <button data-action="close-dialog">Cancel</button>
          <button class="primary" data-action="save-sender">Save</button>
        </div>
      </dialog>`
  }

  openSenderDialog() {
    /** @type {HTMLDialogElement | null} */
    const dlg = this.querySelector("#sender-dialog")
    dlg?.showModal()
  }

  /**
   * @param {ReturnType<typeof prepareExport>} result
   * @param {import("../core/format-engine.js").Manifest} manifest
   */
  showExportDialog(result, manifest) {
    /** @type {HTMLDialogElement | null} */
    const dlg = this.querySelector("#export-dialog")
    if (!dlg) return

    const errors = result.validation.filter((v) => v.severity === "error")
    const warnings = result.validation.filter((v) => v.severity === "warning")
    const issueList = [...errors, ...warnings]
      .map(
        (v) =>
          `<li class="issue ${v.severity}">${esc(v.name)}: ${esc(v.message)} <span class="muted">(${esc(v.field)})</span></li>`,
      )
      .join("")

    const fileButtons = result.files
      .map(
        (f, i) =>
          `<button data-action="download-file" data-index="${i}">⬇ ${esc(f.group)} (${f.count})</button>`,
      )
      .join(" ")

    const preview = result.files
      .map(
        (f) =>
          `# ${esc(f.name)} [${esc(f.encoding)}]\n${esc(f.text.split("\r\n").slice(0, 6).join("\n"))}`,
      )
      .join("\n\n")

    dlg.innerHTML = `
      <h3>Export — ${esc(manifest.label)}</h3>
      <p class="count-pill"><strong>${result.backers.length}</strong> backer(s),
        ${result.files.length} file(s).
        ${
          result.assigned > 0
            ? `Assigned ${result.assigned} new reference(s).`
            : "No new references."
        }</p>
      ${
        result.validation.length > 0
          ? `<div class="panel"><strong>${errors.length} error(s), ${warnings.length} warning(s)</strong><ul>${issueList}</ul></div>`
          : `<p class="issue" style="color: var(--green);">No validation issues.</p>`
      }
      <div class="toolbar">${fileButtons}</div>
      <pre class="preview">${preview}</pre>
      <div class="toolbar" style="margin-top:12px;">
        <button data-action="mark-export-fulfilled">Mark these fulfilled</button>
        <span class="spacer"></span>
        <button data-action="close-dialog">Close</button>
      </div>`
    dlg.showModal()
  }
}

customElements.define("parcelmancer-app", ParcelmancerApp)
