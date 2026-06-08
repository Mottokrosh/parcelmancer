/**
 * Persistence client for projects.
 *
 * Talks to the Netlify Functions API (`/api/projects`) in production and under
 * `netlify dev`. When that API isn't reachable (e.g. a plain `vite` dev server
 * without functions), it transparently falls back to `localStorage` so the app
 * stays usable for front-end work.
 */

/** @typedef {import("../core/project.js").Project} Project */

const API_BASE = "/api/projects"
const LS_PREFIX = "parcelmancer:project:"
const LS_INDEX = "parcelmancer:index"

/** @type {boolean | null} Cached availability of the remote API. */
let remoteAvailable = null

/**
 * @param {string} path
 * @param {RequestInit} [init]
 * @returns {Promise<Response>}
 */
async function api(path, init) {
  return fetch(`${API_BASE}${path}`, {
    headers: { "content-type": "application/json" },
    ...init,
  })
}

/** @returns {Promise<boolean>} */
async function checkRemote() {
  if (remoteAvailable !== null) return remoteAvailable
  try {
    const res = await api("")
    remoteAvailable = res.ok
  } catch {
    remoteAvailable = false
  }
  return remoteAvailable
}

// ---- localStorage fallback --------------------------------------------------

/** @returns {{ id: string, name: string }[]} */
function lsIndex() {
  try {
    return JSON.parse(localStorage.getItem(LS_INDEX) ?? "[]")
  } catch {
    return []
  }
}

/** @param {{ id: string, name: string }[]} index */
function lsWriteIndex(index) {
  localStorage.setItem(LS_INDEX, JSON.stringify(index))
}

/** @param {Project} project */
function lsSave(project) {
  localStorage.setItem(`${LS_PREFIX}${project.id}`, JSON.stringify(project))
  const index = lsIndex()
  const i = index.findIndex((e) => e.id === project.id)
  const entry = { id: project.id, name: project.name }
  if (i === -1) index.push(entry)
  else index[i] = entry
  lsWriteIndex(index)
}

// ---- public API -------------------------------------------------------------

/** @returns {Promise<{ id: string, name: string }[]>} */
export async function listProjects() {
  if (await checkRemote()) {
    const res = await api("")
    return res.json()
  }
  return lsIndex()
}

/**
 * @param {string} id
 * @returns {Promise<Project | null>}
 */
export async function getProject(id) {
  if (await checkRemote()) {
    const res = await api(`/${encodeURIComponent(id)}`)
    return res.ok ? res.json() : null
  }
  const raw = localStorage.getItem(`${LS_PREFIX}${id}`)
  return raw ? JSON.parse(raw) : null
}

/**
 * @param {Project} project
 * @returns {Promise<Project>}
 */
export async function saveProject(project) {
  project.updatedAt = new Date().toISOString()
  if (await checkRemote()) {
    const res = await api(`/${encodeURIComponent(project.id)}`, {
      method: "PUT",
      body: JSON.stringify(project),
    })
    return res.json()
  }
  lsSave(project)
  return project
}

/**
 * @param {string} id
 * @returns {Promise<void>}
 */
export async function deleteProject(id) {
  if (await checkRemote()) {
    await api(`/${encodeURIComponent(id)}`, { method: "DELETE" })
    return
  }
  localStorage.removeItem(`${LS_PREFIX}${id}`)
  lsWriteIndex(lsIndex().filter((e) => e.id !== id))
}
