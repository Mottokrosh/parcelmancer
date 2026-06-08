# Parcelmancer

A web utility to manage Kickstarter fulfillments across multiple projects: import
backer CSVs, track fulfillment and tracking codes, and export shipping-company
order files (starting with Deutsche Post).

See [`plan.md`](./plan.md) for the full design.

## Stack

- Vanilla JavaScript + web components (no framework), JSDoc-typed (no TypeScript)
- [Vite](https://vite.dev/) bundler / dev server
- [Oxlint](https://oxc.rs/) + [Oxfmt](https://oxc.rs/docs/guide/usage/formatter.html) for lint + format
- [Vitest](https://vitest.dev/) + happy-dom for tests
- Netlify Functions + Netlify Blobs for storage; site-level password protection for auth

## Architecture

- `src/core/` — framework-free, pure modules where the real logic lives (CSV parse,
  merge, reward classification, address handling, encoding, the format engine, and
  the export pipeline). These have no DOM dependencies and carry the test suite.
- `src/components/` — a thin web-component presentation layer over the core.
- `src/app/` — the persistence client and download helper.
- `netlify/functions/` — the projects API backed by Netlify Blobs.
- `formats/` — sample CSVs used as fixtures and references.

## Scripts

```sh
npm install
npm run dev        # netlify dev (functions + Vite); falls back to localStorage without it
npm run vite       # plain Vite dev server (uses localStorage for storage)
npm run build      # production build to dist/
npm test           # run the test suite
npm run lint       # oxlint
npm run fmt        # oxfmt --write
```

## Notes

- Backers are keyed by the stable `Backer UID`; re-importing a CSV merges and never
  overwrites app-owned fields (fulfillment, tracking, assigned reference, selection).
- Whether a backer needs shipping is decided per reward tier (classified once per
  project), not from campaign-specific add-on columns.
- Reference numbers are assigned once and persisted, so re-exports stay stable.
- Auth is handled by enabling Netlify's site-level password protection in the
  dashboard; there is no auth code in the app.
