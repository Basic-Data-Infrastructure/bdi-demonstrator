# GLEIF (Global Legal Entity Identifier Foundation) LEI acquisition — research notes

How to resolve a company's **LEI** (Legal Entity Identifier, ISO 17442) and its
GLEIF-held entity data from the public GLEIF API (`api.gleif.org`). Companion to
[`kvk-api-research.md`](kvk-api-research.md) (KVK = Dutch business register; GLEIF = the
global LEI overlay that maps a *local* register number → a globally-unique 20-char LEI).
Method:

- **Track 2** — what the current official GLEIF API says today. **Authoritative.**

Downloaded specs / reference (offline) live in `docs/ai/research/gleif/`:
- `sample-lei-record.json` — one live `lei-records/{lei}` response (JSON:API), captured
  2026-07-11, as a field-shape reference. **GLEIF publishes no OpenAPI/Swagger spec** —
  see [Downloaded specs](#downloaded-specs).

---

## TL;DR

- **The relevant lookup (register number → LEI):** filter LEI records by the pair
  `filter[entity.registeredAt]=<RA code>` **and** `filter[entity.registeredAs]=<local
  number>`. RA codes are GLEIF's Registration Authority List codes:
  **`RA000463`** = NL KVK Handelsregister, **`RA000025`** = BE Crossroads Bank / KBO,
  and per-court codes for the German Handelsregister (e.g. `RA000197` = Amtsgericht Aachen).
- **Auth model:** **none.** The GLEIF API is **public, free, no API key, no signup**
  ([GLEIF API page](https://www.gleif.org/en/lei-data/gleif-api)). Contrast KVK, which
  needs an `apikey` header, a paid subscription, and a private-root TLS chain.
- **Cost:** free. **No test/sandbox environment exists** — you develop against production.
- **Format:** JSON:API — `Content-Type: application/vnd.api+json` (verified live), records
  under `data[]`, cursor links under `links.first/next/last`, counts under
  `meta.pagination`.

**Top 3 quirks:**

---

## Track 2 — current official GLEIF API (authoritative)

One public product, versioned `v1`, serving GLEIF **Golden Copy** LEI data.

- **Product:** *GLEIF API* ([gleif.org/en/lei-data/gleif-api](https://www.gleif.org/en/lei-data/gleif-api)).
- **Base URL:** `https://api.gleif.org/api/v1` (single environment — production; **no
  test/sandbox**).
- **Auth:** **none** — public, free, no key, no registration
  ([GLEIF API page](https://www.gleif.org/en/lei-data/gleif-api)).
- **Format:** JSON:API 1.0 — request/response media type
  **`application/vnd.api+json`** (verified live). Resources under `data[]` with
  `type`/`id`/`attributes`/`relationships`/`links`; collection paging under
  `meta.pagination` (`currentPage`, `perPage`, `total`, `lastPage`) and cursor URLs under
  `links.first/next/last`.
- **Docs:** the human docs are a **Postman collection**, not an OpenAPI file —
  `https://api.gleif.org/docs` (302 → `documenter.getpostman.com/view/7679680/SVYrrxuU`).
  A live demo/console sits at `https://api.gleif.org/demo`.

### Endpoint A — `GET /lei-records/{lei}` (single record)

Full LEI record by its 20-char LEI. Verified live (HTTP 200). Returns one `data` object
whose `attributes` carry `lei`, `entity`, `registration`, and identifier cross-refs
(`bic`, `mic`, `isin` via relationships). See `docs/ai/research/gleif/sample-lei-record.json`.

### Endpoint B — `GET /lei-records` (search / filter) — the workhorse

- **`filter[entity.registeredAt]`** = RA code + **`filter[entity.registeredAs]`** = local
  register number → **the KVK/KBO/HRB-number → LEI mapping.** Verified live: e.g.
  `filter[entity.registeredAt]=RA000463&filter[entity.registeredAs]=95512756` returns the
  single NL entity.
- `filter[entity.legalName]` — exact legal-name match.
- `filter[entity.legalAddress.country]` / `filter[entity.jurisdiction]` — ISO country.
- `filter[bic]`, `filter[isin]`, `filter[mic]` — resolve LEI from a market identifier.
- `filter[lei]=lei1,lei2,…` — bulk fetch, **max 200 LEIs per request**.

Response `attributes.entity` fields (see sample JSON): `legalName{name,language}`,
`otherNames[]`, `legalAddress` + `headquartersAddress` (`addressLines[]`, `city`, `region`,
`country`, `postalCode`), `registeredAt{id,other}` (the RA code), `registeredAs` (the local
register number — see quirk #1 on formatting), `jurisdiction`, `category`,
`legalForm{id}` (ELF code, e.g. `54M6`), `status`, `expiration{date,reason}`,
`successorEntity`. `attributes.registration`: `status`, `initialRegistrationDate`,
`lastUpdateDate`, `nextRenewalDate`, `managingLou`, `corroborationLevel`
(e.g. `FULLY_CORROBORATED`), `validatedAt{id}`/`validatedAs`.

### Endpoint C — `GET /registration-authorities` (RA code lookup)

The list that turns a national register into an RA code for the `entity.registeredAt`
filter — 1071 authorities (verified live). `GET /registration-authorities/{code}` returns
one, with `internationalName`, `localName`, `internationalOrganizationName`, `website`,
`jurisdictions[]`. Verified live:

- **`RA000025`** — "Crossroad Bank of Enterprises" / *Kruispuntbank van Ondernemingen /
  Banque-Carrefour des Entreprises*, BE. **This is the RA for Belgian KBO numbers** — the
  one to use if extending the [KBO track](kvk-api-research.md) into GLEIF. (Beware:
  `RA000027` is *Benin*, not Belgium.)

### Endpoint D — fuzzy / autocomplete search (name → LEI)

- `GET /fuzzycompletions?field=entity.legalName&q=<text>` — fuzzy name completions;
  verified live (HTTP 200), each hit carries a `relationships.lei-records` link to the LEI.
  Use when you have a name but no register number.
- `GET /autocompletions?field=fulltext&q=<text>` — prefix autocomplete (documented in the
  Postman collection).

### Endpoint E — relationship endpoints (Level 2 data, brief)

### LEI format (ISO 17442)

---

## Quirks & gotchas (consolidated)

2. **`registeredAs` not normalised** across registers (dotted vs bare, leading zeros) — an
   exact-match filter can silently return zero rows → misread as "no LEI". Normalise both
   sides or fall back to name/fuzzy search. (quirk #1)
4. **JSON:API media type** `application/vnd.api+json`; filters are `filter[path]=value`,
   paging is `page[number]`/`page[size]`. Not a plain REST/HAL shape.
7. **No OpenAPI/Swagger** — docs are a Postman collection
   (`documenter.getpostman.com/view/7679680/SVYrrxuU`). Model the shapes from live
   responses (captured sample provided) rather than a machine spec.
8. **Level-2 relationship data is optional** — expect `reporting-exception` links where a
   parent/child isn't reported.

---

## Downloaded specs

**GLEIF publishes no OpenAPI/Swagger document** (probed `swagger.json`, `openapi.json`,
`/api/v1/openapi.json`, `/swagger/v1/swagger.json` → all 404; `/docs` 302-redirects to a
Postman collection). In lieu of a machine spec:

- `docs/ai/research/gleif/sample-lei-record.json` — one live `GET /api/v1/lei-records/{lei}`
  response (NL entity, LEI `8945002ADMFIHS0BK948`), captured 2026-07-11, JSON:API
  (`application/vnd.api+json`), ~2.4 KB. Field-shape reference for the record model.

Primary online references (cite these, no offline copy):
- GLEIF API overview — https://www.gleif.org/en/lei-data/gleif-api
- API docs (Postman collection) — https://documenter.getpostman.com/view/7679680/SVYrrxuU
- Live demo/console — https://api.gleif.org/demo

---

## Unverified / to confirm

- **`filter[country]` on `/registration-authorities`** did not filter in my live test
  (returned the full 1071); use `/registration-authorities/{code}` by known code, or filter
  `lei-records` by `entity.jurisdiction` and read back `registeredAt`.
