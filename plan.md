# Plan for making the app

## Purpose

A web based utility to manage Kickstarter fulfillments for multiple projects.

## Technology

- HTML and CSS first web app
- No framework, vanilla JavaScript with web components
- Minimal dependencies
- A database to store project data
- Some form of authentication

### Decisions

We already host on Netlify, so we lean on it rather than standing up our own Node/SQLite server.

- **Backend:** Netlify Functions. No server to manage.
- **Storage:** Netlify Blobs, storing one JSON document per project (e.g. `projects/<id>.json`)
  containing backers plus per-project config. Our volume is small (dozens–hundreds of backers
  per project), so we don't need relational queries. Netlify DB (Neon Postgres) remains a
  fallback if we ever outgrow this, but it's more setup than the app needs today.
- **Auth:** Use Netlify's **site-level password protection** (available on our paid plan). This
  gates the entire site behind a single shared password configured in the Netlify dashboard, so
  there's no auth code to write or maintain in the app, and no credentials in committed source.
  Netlify Identity is being sunset, so we deliberately avoid it. If we ever need distinct
  per-user accounts or roles, revisit this.

### Toolchain

Keep it thin and mature, with as few dependencies as possible. Three tools cover everything:

- **Bundler / dev server: [Vite](https://vite.dev/).** The de-facto standard for vanilla JS, it
  has a fast dev server with HMR and a simple production build, and first-class Netlify support.
  Powered by esbuild/Rollup. If we ever want the absolute minimum, esbuild alone would also work,
  but Vite's dev server is worth the small extra footprint.
- **Lint: [Oxlint](https://oxc.rs/) (OXC).** The in-family linter from VoidZero — the same
  ecosystem as Vite, Vitest, and Rolldown — so it shares parser tech with the bundler. Stable
  (1.0+) and extremely fast.
- **Format: [Oxfmt](https://oxc.rs/docs/guide/usage/formatter.html) (OXC).** OXC's dedicated
  formatter, also in the VoidZero family. Prettier-compatible (passes 100% of Prettier's JS/TS
  conformance tests) with built-in import sorting, no plugins needed. Newer than Prettier and may
  still be stabilizing, but a clean formatter is a nice-to-have here, not load-bearing, so the
  family alignment is worth it; we can fall back to Prettier if we ever hit a sharp edge.
- **Test runner: [Vitest](https://vitest.dev/).** Shares Vite's config and transform pipeline,
  has a Jest-compatible API, and runs fast. Use **happy-dom** (lighter than jsdom) as the DOM
  environment for the handful of web-component tests.

This keeps the entire stack — Vite, Vitest, Oxlint, Oxfmt — under one ecosystem (VoidZero), with
few dependencies and aligned tooling.

**No TypeScript, ever** — this stays a vanilla JavaScript project. We do, however, use **JSDoc**
type annotations on the core modules, optionally with `checkJs` for editor type-checking, to get
most of the safety benefit without a compile step or a language change.

A design implication that makes this stack pay off: keep the **core logic** (CSV parse, merge,
reward classification, format engine) as framework-free **pure modules**, separate from the web
components. Pure functions are trivial to unit-test without a DOM, and the components become a
thin presentation layer over them.

## Data sources and ingestion

The Kickstarter backers CSV does **not** include shipping addresses at first. Addresses only
arrive after backers complete the post-campaign survey. As a result:

- The same project's backer list will be **ingested multiple times** as more surveys are
  completed and addresses fill in.
- Ingestion must **merge, never overwrite**. In particular it must never clobber any of our
  private/app-owned fields (fulfillment status, tracking code, assigned reference number, manual
  selections, notes).

### Merge rules

- **Dedupe on `Backer UID`** (stable), not `Backer Number`. The backer numbers in the export are
  non-contiguous (e.g. 1,2,3,4,5,6,7,8,10,11,15…) and can shift.
- On re-upload:
  - **Add** backers we haven't seen before.
  - **Update** Kickstarter-owned fields (name, email, reward, address columns, etc.) when they
    change — this is how addresses get populated as surveys come in.
  - **Preserve** all app-owned fields untouched (see below).
- App-owned fields (source of truth is our store, never the CSV):
  - `fulfilled` (boolean)
  - `trackingCode` (string)
  - `referenz` (assigned reference number — see Export)
  - `selected` / inclusion state for the next export
  - any internal notes

### Field types from the Kickstarter CSV

- Kickstarter provides `Shipping Country` as an ISO 2-letter code (`DE`, `US`, `CA`, …) and the
  backer display name even before the survey is completed.
- Street/city/postal-code/phone columns are empty until the survey is done.
- Some backers' shipping country differs from their billing country — always route on the
  **shipping** country.
- Each backer has a derived `needsShipping` flag ("does this backer need a parcel shipped"),
  which drives both the export and the tracking-code requirement. See "Determining what needs
  shipping" below — it is **not** derived from fixed columns.
- Exclude from shipping exports: backers whose reward doesn't require shipping, and fully
  refunded backers (`Pledge Total Refunded` / `Pledge Manager Total Refunded`).

### Determining what needs shipping

We must not hardcode this from project-specific columns. Columns like `Printed Zine` / `PDF Zine`
are bespoke survey/add-on questions for one campaign and won't exist in another project's export,
so deriving physicality from them would make the app non-portable.

Instead, classify at the **reward tier** level, which is generic across all Kickstarter exports:

- The reliable signal is the reward tier (`Reward ID` / `Reward Title`). When a creator sets up a
  reward, Kickstarter records whether it requires shipping; digital-only tiers do not.
- On the **first import**, collect the distinct `Reward ID` / `Reward Title` values present and
  ask the user (once) to mark which tiers **require shipping**. Persist this reward classification
  per project and re-apply it on every subsequent ingest.
- When a later import introduces a reward tier we haven't classified yet, **flag it** for
  classification rather than guessing.
- Use a heuristic to pre-fill a sensible default in that classification UI: Kickstarter only
  collects a `Shipping Country` for rewards that require shipping, so a present shipping country
  suggests "requires shipping". This is an inference for defaulting only, never the source of
  truth.
- `needsShipping` for a backer is then derived from their classified reward tier.
- **Add-ons** (e.g. a physical add-on on an otherwise digital tier) can affect this too, but their
  columns are project-specific. Handling them is a later phase: discover the add-on columns on
  import and let the user classify them the same way. The reward-tier classification covers the
  common case first.

## Functionality

- A page with a title and a dropdown list of projects.
- Given a project, if the current backer list is empty, show a dropzone for uploading a CSV file
  with backer data in the Kickstarter format.
- Given a project with a non-empty backer list, show a list of backers with the most pertinent
  details, plus:
  - the option to upload a new CSV file (which merges per the rules above),
  - whether each backer's reward has been fulfilled,
  - the tracking code for each backer.

### Selecting backers

Selection respects the `needsShipping` distinction, since the two groups are handled differently
— backers who need shipping get exported and need tracking, while no-shipping backers are just
marked fulfilled.

- Each row has a checkbox to **individually select** it.
- A **"Select all unfulfilled to ship"** button selects every not-yet-fulfilled backer whose
  reward requires shipping — these are the ones bound for a shipping export.
- A **"Select all unfulfilled no-ship"** button selects every not-yet-fulfilled backer who needs
  no shipping — these can be marked fulfilled (in bulk or individually) but are never exported
  and never get a tracking code.
- Show a running count of the current selection, with its to-ship / no-ship breakdown.
- Only the to-ship selection feeds the export preview; the no-ship selection only feeds bulk
  fulfillment.

### Marking fulfillment and tracking

- Each row can be **marked fulfilled**. Rows that require shipping can also have a **tracking
  code** added; no-shipping rows have no tracking code.
- Fulfillment can be set **individually** (inline per row) or **in bulk** for the current
  selection (e.g. mark all selected no-ship backers fulfilled at once).
- Inline editing happens on the row itself, no separate page.
- Future enhancement: parse the download/receipt that the shipping company returns to set
  fulfillment status and tracking codes automatically for shipped parcels.

### Export

- A way to export the selected backers to one of the shipping companies' order formats (e.g.
  Deutsche Post).
- Before download, show a **preview** of the rows and a **validation pass** that flags problems
  (missing postal code / street, unmappable country, low-confidence address splits) so a bad row
  doesn't silently produce an unusable shipping file.
- After a successful export, offer to mark the exported rows as fulfilled.
- The ability to **extend the app with additional shipping companies and order formats** (see the
  format engine below).

## Export format engine

To support multiple shipping companies cleanly, each format is defined as **data (a manifest)**,
not as bespoke code per company. The engine reads the manifest; adding a company means adding a
manifest plus, at most, one or two small reusable transform helpers — no engine changes.

A Deutsche Post manifest looks roughly like:

```js
{
  id: "deutsche_post",
  delimiter: ";",
  encoding: "windows-1252",   // see gotchas below
  header: ["NAME","ZUSATZ","STRASSE","NUMMER","PLZ","STADT","LAND","ADRESS_TYP","REFERENZ"],
  senderRow: { /* per-project, configurable & persisted */ },
  split: { domestic: country => country === "DE" },  // produces two output files
  columns: {
    NAME:    b => b.shippingName,
    ZUSATZ:  b => b.address2,
    STRASSE: b => splitStreet(b.address1).street,
    NUMMER:  b => splitStreet(b.address1).number,
    PLZ:     b => b.postalCode,
    STADT:   b => b.city,
    LAND:    b => iso2to3(b.countryCode),
    ADRESS_TYP: () => "HOUSE",
    REFERENZ:   b => b.referenz,
  }
}
```

### Format gotchas the engine must handle (all observed in the sample files)

- **Delimiter differs per format:** Kickstarter is comma-delimited; Deutsche Post is
  semicolon-delimited. Both the parser and writer need a configurable delimiter.
- **Country code width differs:** Kickstarter uses ISO-2 (`DE`, `US`, `CA`); Deutsche Post uses
  ISO-3 (`DEU`, `USA`, `CAN`, `GBR`, `ESP`, `NLD`, `FIN`). Maintain an ISO-2 → ISO-3 lookup.
- **Encoding is per-format:** German rows contain umlauts/ß (`Lemkestraße`, `München`,
  `Körnerstraße`). Deutsche Post tools often expect Windows-1252/ISO-8859-1 rather than UTF-8, so
  output encoding (and any BOM) is a manifest property and the file blob is generated accordingly.
- **Street splitting is country-dependent:** German addresses split the house number into a
  separate `NUMMER` column (`Lemkestraße` | `81`), while most US/CA addresses keep the number
  inline in `STRASSE` with `NUMMER` empty (`8305 celica drive` | ``). `splitStreet` must not be
  naive (likely "split for DEU, pass-through otherwise"), and even German addresses are messy —
  flag low-confidence splits for manual review rather than guessing silently.
- **Domestic/international routing uses the shipping country**, which can differ from the billing
  country.

### Reference numbers (`REFERENZ`)

- The reference numbers (`#1744`, `#1745`, …) are **assigned and stored by us**, not present in
  the Kickstarter data, and form one continuous sequence spanning both the domestic and
  international output files.
- Store a per-project next-counter, assign a reference to a backer once, persist it, and never
  reuse a number — so re-exports stay stable and never collide.

## Formats

- `./formats/kickstarter.csv` — example Kickstarter backer data exported from the platform.
  Note: in this sample the shipping address columns are empty (addresses arrive via survey later).
- `./formats/dp_de.csv` — Deutsche Post order format for domestic (within Germany) orders, which
  goes hand in hand with:
- `./formats/dp_intl.csv` — Deutsche Post order format for international (outside Germany) orders.
  The first line is a header row with the column names; the second line is the sender. The sender
  is correct in this sample but should be configurable and stored in the app on a per-project
  basis.

## Testing

A succinct but meaningful suite, weighted toward the pure core modules where the real logic and
risk live. Use the existing files in `./formats/` as fixtures.

### Import / re-import (merge)

- Parses the Kickstarter CSV correctly, including the awkward bits: quoted fields containing
  commas (e.g. the `"2026/02/10, 07:53"` timestamps), unicode names (`Sébastien Cambra`,
  `Eric Nieudan ☕`), and `€` amounts.
- First import populates backers keyed by `Backer UID`.
- Non-contiguous `Backer Number`s are handled (gaps don't break indexing).
- Re-import **adds** newly appearing backers.
- Re-import **updates** Kickstarter-owned fields (e.g. addresses filling in after the survey).
- Re-import **preserves** every app-owned field (`fulfilled`, `trackingCode`, `referenz`,
  selection, notes) — the key regression guard.

### Reward classification

- Distinct reward tiers are discovered from an import.
- `needsShipping` is derived from the persisted classification.
- A newly seen, unclassified tier is flagged rather than guessed.
- The `Shipping Country`-present heuristic produces the expected default suggestion.

### Address conversion / export

- ISO-2 → ISO-3 country mapping (`DE`→`DEU`, `US`→`USA`, `GB`→`GBR`, …).
- Domestic vs international routing keys off the **shipping** country (`DE` → domestic file).
- Street splitting: German addresses split into `STRASSE` + `NUMMER` (`Lemkestraße` | `81`),
  while US/CA addresses pass through with `NUMMER` empty (`8305 celica drive` | ``).
- Output uses the right delimiter (`;`) and encoding (windows-1252 round-trips umlauts/ß).
- The configured sender row is emitted as the first data row.
- Reference numbers are assigned once and stay **stable across re-exports** (no reuse, no
  collisions).
- Validation flags missing postal code / street and unmappable countries.
- Backers excluded correctly: no-shipping rewards and fully refunded backers are left out of
  shipping exports.

### Components (thin layer, happy-dom)

- A couple of smoke tests: the backer list renders rows; the "to ship" / "no-ship" selection
  buttons select the expected rows; marking a row fulfilled updates state.

## Design

A **Monokai Pro** look and feel: dark, high-contrast, with fixed-width type throughout.

- **Palette** (Monokai Pro, default "Pro" filter) defined once as CSS custom properties so it's
  the single source of truth and easy to retheme:
  - background `#2D2A2E`, slightly raised surfaces `#221F22` / `#403E41`
  - foreground `#FCFCFA`, muted text `#939293`
  - accents: red `#FF6188`, orange `#FC9867`, yellow `#FFD866`, green `#A9DC76`,
    cyan `#78DCE8`, purple `#AB9DF2`
- **Semantic color mapping** for fulfillment state: green = fulfilled, yellow/orange = pending,
  red = error / refunded, cyan = no-ship vs purple = to-ship (or similar) so the table is
  scannable at a glance.
- **Typography:** a monospace stack such as `"JetBrains Mono", "Fira Code", ui-monospace,
  "SF Mono", Menlo, monospace`. Use `font-variant-numeric: tabular-nums` on the backer table so
  numbers, amounts, and counts align in columns.
- **No CSS framework.** Plain HTML/CSS with a small reset and CSS custom properties; component
  styles live with their web components (e.g. via constructable stylesheets / shadow DOM).
- Mind accessibility despite the dark theme: keep contrast adequate and provide visible
  `:focus-visible` states (a Monokai accent ring works well).

## Suggested build order

1. Project scaffold + toolchain: Vite, Oxlint, Oxfmt, Vitest (with happy-dom), and the Monokai
   Pro CSS-variable palette / monospace base styles.
2. CSV import + parse + persist with merge-on-`Backer UID` (preserving app-owned fields) for one
   project, with tests.
3. Reward classification: discover reward tiers on import and let the user mark which require
   shipping (defaulting from the `Shipping Country`-present heuristic), persisted per project.
4. Project dropdown + backer list UI with the fulfilled toggle, inline tracking-code entry, and
   per-row / "to-ship" / "no-ship" selection.
5. Declarative format engine + Deutsche Post manifest (domestic/intl split, encoding, country
   mapping, reference assignment), with export preview and validation, plus tests.
6. Per-project sender configuration.
7. Enable Netlify site-level password protection in the dashboard.
8. A second shipping format, to validate that the extensibility design holds up.
