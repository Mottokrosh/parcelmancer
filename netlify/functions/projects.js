/**
 * Projects API backed by Netlify Blobs.
 *
 * One JSON blob per project under the `projects` store, plus a lightweight
 * `index` blob listing `{ id, name }` for the dropdown. The whole site sits
 * behind Netlify's site-level password protection, so this function does no
 * auth of its own.
 *
 * Routes (via the `/api/*` redirect in netlify.toml):
 *   GET    /api/projects            -> list { id, name }[]
 *   POST   /api/projects            -> create from a JSON project body
 *   GET    /api/projects/:id        -> full project
 *   PUT    /api/projects/:id        -> upsert full project
 *   DELETE /api/projects/:id        -> remove project
 */

import { getStore } from "@netlify/blobs"

const STORE_NAME = "projects"
const INDEX_KEY = "__index__"

/** @returns {import("@netlify/blobs").Store} */
function store() {
  return getStore(STORE_NAME)
}

/**
 * @param {unknown} body
 * @param {number} [status]
 * @returns {Response}
 */
function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })
}

/**
 * @returns {Promise<{ id: string, name: string }[]>}
 */
async function readIndex() {
  const index = await store().get(INDEX_KEY, { type: "json" })
  return Array.isArray(index) ? index : []
}

/**
 * @param {{ id: string, name: string }[]} index
 */
async function writeIndex(index) {
  await store().setJSON(INDEX_KEY, index)
}

/**
 * @param {{ id: string, name: string }} entry
 */
async function upsertIndexEntry(entry) {
  const index = await readIndex()
  const i = index.findIndex((e) => e.id === entry.id)
  if (i === -1) index.push(entry)
  else index[i] = entry
  await writeIndex(index)
}

/**
 * @param {Request} request
 * @returns {Promise<Response>}
 */
export default async function handler(request) {
  // Strip the function path to recover any trailing project id.
  const url = new URL(request.url)
  const segments = url.pathname
    .replace(/^.*\/projects/, "")
    .split("/")
    .filter(Boolean)
  const id = segments[0]

  try {
    if (request.method === "GET" && !id) {
      return json(await readIndex())
    }

    if (request.method === "GET" && id) {
      const project = await store().get(id, { type: "json" })
      return project ? json(project) : json({ error: "Not found" }, 404)
    }

    if (
      (request.method === "PUT" || request.method === "POST") &&
      request.body
    ) {
      /** @type {{ id: string, name: string }} */
      const project = await request.json()
      const key = id ?? project.id
      if (!key) return json({ error: "Missing project id" }, 400)
      project.id = key
      await store().setJSON(key, project)
      await upsertIndexEntry({ id: key, name: project.name })
      return json(project, request.method === "POST" ? 201 : 200)
    }

    if (request.method === "DELETE" && id) {
      await store().delete(id)
      await writeIndex((await readIndex()).filter((e) => e.id !== id))
      return json({ ok: true })
    }

    return json({ error: "Method not allowed" }, 405)
  } catch (error) {
    return json(
      { error: error instanceof Error ? error.message : "Unknown error" },
      500,
    )
  }
}
