# KBO / CBE (Kruispuntbank van Ondernemingen) data acquisition — research notes

How to acquire company information from the Belgian business register — the
**Kruispuntbank van Ondernemingen** (KBO, NL) / **Banque-Carrefour des Entreprises**
(BCE, FR) / **Crossroads Bank for Enterprises** (CBE, EN), run by **FOD/SPF Economie**
(FPS Economy). Companion to [`kvk-api-research.md`](kvk-api-research.md) (KVK = the
Dutch register; same subsystem, different country). Method:

- **Track 2** — what the current official KBO/CBE channels say today. **Authoritative.**

Downloaded specs (offline reference) live in `docs/ai/research/kbo/`:
- `wsKBOPub.wsdl` — Public Search Web Service WSDL, version R018.00 (SOAP).
- `Cookbook-CBE-Public-Search-Webservice.pdf` — Public Search web-service cookbook R018.00.
- `Cookbook-CBE-Open-Data.pdf` — Open Data (bulk CSV) cookbook R018.00.

---

## TL;DR

- **Which official channel to use today, by need:**
  - **Bulk / offline / free** — snapshot the whole register → **CBE Open Data**: daily
    full + update ZIPs of CSVs, **free** under a click-through licence, registration
    required. This is the natural fit for offline EUID enrichment.
  - **Per-company live lookup** — one company by number, or search by name/address/activity
    → **CBE Public Search Web Service**: **SOAP** (WS-Security UserName token), **paid**
    (€50 per 2 000 requests).
  - **No official OpenAPI/REST-by-number API exists.** The convenient REST-by-number shape
    only comes from third-party wrappers (kbodata.app, cbeapi.be, kbo.party, data.be …),
    all of which resell the CBE open data.
- **Belgian enterprise number:** 10 digits, first digit **0** (pre-2014) or **1** (2014+),
  conventionally dotted **`0xxx.xxx.xxx`**; last 2 digits are a **mod-97 check**
  (`check = 97 − (first 8 digits mod 97)`). **VAT number = `BE` + the 10 digits**
  (`BE0xxxxxxxxx`) — same number, so no separate VAT lookup is needed.
- **EUID:** `BE` + constant token **`KBOBCE`** + `.` + the dotted 10-digit number →
  `BEKBOBCE.0xxx.xxx.xxx`. Pure offline concatenation, no lookup — see
  [`euid-transformation.md`](euid-transformation.md). 

**Top 3 quirks:**

---

## Track 2 — current official KBO/CBE channels (authoritative)

FOD/SPF Economie exposes the register through **two** official channels, both reached from
the CBE "services for everyone" page
([FPS Economy — CBE services for everyone](https://economie.fgov.be/en/themes/enterprises/crossroads-bank-enterprises/cbe-services-everyone)).
Crucially, **neither is a modern REST/OpenAPI product**: one is bulk CSV, the other is
SOAP. Both share the same account/registration portal
([kbo-open-data login](https://kbopub.economie.fgov.be/kbo-open-data/login?lang=en)) and
publish "R018.00" cookbooks (the docs are trilingual — KBO/NL, BCE/FR, CBE/EN variants of
each PDF).

### Product A — CBE Open Data (bulk files) — free

Snapshot of all *active* registered entities and establishment units as downloadable files.
The best fit for **offline EUID enrichment** and batch validation.
([CBE — Open Data](https://economie.fgov.be/en/themes/enterprises/crossroads-bank-enterprises/services-everyone/public-data-available-reuse/cbe-open-data),
cookbook `docs/ai/research/kbo/Cookbook-CBE-Open-Data.pdf`.)

- **Format:** a **ZIP of CSV files** (comma delimiter). Files in a *full* archive:
  `meta.csv`, `code.csv`, `enterprise.csv`, `establishment.csv`, `denomination.csv`,
  `contact.csv`, `activity.csv`, `address.csv`, `branch.csv` (one row per
  entity/establishment/name/address/activity/branch respectively).
- **Full vs update:** a **full** file (`KboOpenData_<extract>_<year>_<month>_Full.zip`) and
  an **update** file (`..._Update.zip`) carrying only diffs. Update archives use paired
  `<table>_delete.csv` / `<table>_insert.csv` documents (delete-then-insert by
  `entitynumber`); `code.csv` is always shipped complete, not diffed.
- **Cadence & retention:** new files are generated **daily** from a snapshot of the
  register; each file stays available for **31 days**. (An earlier scheme published monthly
  on the first Sunday; current docs say daily.)
- **Auth / cost:** **free**, but you must **register an account** and **accept the KBO/BCE
  Open Data licence** (click-through) before downloading. Key licence restriction:
  personal data may **not** be reused for **direct marketing**
  ([licence PDF](https://economie.fgov.be/sites/default/files/Files/Entreprises/BCE/Licence-BCE-Open-Data-Conditions-d-utilisation.pdf)).
- **Delivery:** web download from the open-data portal, or **SFTP** on request
  (`kbo-bce-webservice@economie.fgov.be`).
- **Field catalogue:**
  [Catalogue des données réutilisables](https://economie.fgov.be/sites/default/files/Files/Entreprises/BCE/Catalogue-des-donnees-reutilisables-BCE-opendata.pdf).
- **Official download tool** (reference implementation): Fedict's
  [`cbe-download`](https://github.com/Fedict/cbe-download).
- **No OpenAPI** — it is a file feed, not an API. The cookbook PDF is the spec.

### Product B — CBE Public Search Web Service (SOAP) — paid

Live per-company lookup and search, the programmatic twin of the CBE Public Search web UI.
([CBE — Public Search web service](https://economie.fgov.be/en/themes/enterprises/crossroads-bank-enterprises/services-everyone/public-data-available-reuse/cbe-public-search-web-service),
cookbook `docs/ai/research/kbo/Cookbook-CBE-Public-Search-Webservice.pdf`.)

- **Protocol:** **SOAP** (document-style, HTTP transport). **No REST.**
  - **Production WSDL:** `https://kbopub.economie.fgov.be/kbopubws180000/services/wsKBOPub?wsdl`
  - **Production endpoint:** `https://kbopub.economie.fgov.be/kbopubws180000/services/wsKBOPub`
  - **Acceptance/test:** `https://kbopub-acc.economie.fgov.be/kbopubws180000/services/wsKBOPub[?wsdl]`
  - Service `WSKBOPubService`, port `WSKBOPub`, target namespace
    `http://economie.fgov.be/kbopub/webservices/v1`
    (from `docs/ai/research/kbo/wsKBOPub.wsdl`).
- **Auth:** **WS-Security UserName token** (username/password from the registered account) in
  the SOAP header; each response carries a `ReplyId` UUID.
- **Cost:** free tier for testing with a registered account; production billed in
  **packages of 2 000 requests at €50** each, paid by bank transfer, activated within ~7
  working days.
- **Freshness:** registered/changed data is available the **next day** (same snapshot basis
  as open data).
- **No OpenAPI** — WSDL only. A .NET WCF demo client is published
  ([kbopubws-client](https://economie.fgov.be/sites/default/files/Files/Entreprises/KBO/kbopubws-client.pdf),
  [demo clients page](https://economie.fgov.be/en/themes/enterprises/crossroads-bank-enterprises/services-everyone/public-data-available-reuse/public-search-web-service/public-search-web-service)).

### Product C — third-party REST wrappers

- **`api.kbodata.app` / crossroadsbankenterprises.com:** REST, **Bearer-token** auth (tokens
  from `https://en.login.kbodata.app`), production `https://api.kbodata.app/v2/`, sandbox
  `https://api.kbodata.io/v2/`, tiered Small/Medium/Large plans gating endpoints
  ([wrapper docs](https://crossroadsbankenterprises.com/documentation/v2)).
- **What the wrapper adds over the official channels:** REST-by-number ergonomics, per-field
  sub-resources (`/denominations`, `/address`, `/activities`, `/roles`, `/financial`,
  `/nsso`, `/contact`), name/address autocomplete search, a sandbox, and a modern token
  model — none of which the state offers directly.
- **Why the official may differ:** data ultimately derives from the same CBE open data, so
  content should match, but **freshness, availability, licence and SLA are the wrapper's**,
  not FOD Economie's. For a production/authoritative pipeline, prefer Product A (bulk, free,
  official licence) or Product B (SOAP, official). The wrapper is a convenience layer with a
  commercial dependency.

### Belgian enterprise number, VAT & EUID

- **Enterprise number (ondernemingsnummer):** 10 digits, first digit **0** (registered
  pre-2014) or **1** (2014+), conventionally dotted **`0xxx.xxx.xxx`**. The last two digits
  are a **mod-97 check digit**: `check = 97 − (first 8 digits mod 97)`
  ([LookupTax — Belgium TIN guide](https://lookuptax.com/docs/tax-identification-number/belgium-tax-id-guide),
  [org-id.guide BE-BCE_KBO](https://org-id.guide/list/BE-BCE_KBO)).

---

## Quirks & gotchas (consolidated)

2. **Two official channels, two very different models.** Open Data = free, licence +
   registration, daily full/update ZIP-of-CSV, 31-day retention, offline. Public Search =
   paid (€50 / 2 000 req), WS-Security SOAP, live-ish (next-day freshness).
3. **Enterprise number = VAT number.** `BE` + the 10 digits. One identifier, three renderings:
   dotted (`0439.291.125`, register/EUID), stripped (`0439291125`, ISO 6523 `0208`), and
   VAT (`BE0439291125`).
4. **Dot grouping is layer-dependent.** EUID keeps dots (`BEKBOBCE.0439.291.125`); VAT/ISO
   6523 strip them. Store canonically and convert deliberately.
7. **Auth header differs from KVK.** KBO wrapper uses `Authorization: Bearer …`; KVK uses a
   custom `apikey` header. The official CBE SOAP service uses **WS-Security UserName token**,
   a third scheme again. Easy to conflate when integrating both registers.
8. **No sandbox/test companies from the state for REST** — the SOAP service has an
   acceptance environment (`kbopub-acc…`), and the wrapper has its own sandbox
   (`api.kbodata.io`), but there is no published fictitious-company set analogous to KVK's
   test KVK-numbers.

---

## Downloaded specs

In `docs/ai/research/kbo/`:

- `wsKBOPub.wsdl` — CBE Public Search Web Service **WSDL R018.00** (~22 KB); service
  `WSKBOPubService`, 14 SOAP operations. Fetched from
  `https://kbopub.economie.fgov.be/kbopubws180000/services/wsKBOPub?wsdl`.
- `Cookbook-CBE-Public-Search-Webservice.pdf` — Public Search web-service cookbook
  **R018.00** (~1.8 MB, 78 pp). Fetched from
  `https://economie.fgov.be/sites/default/files/Files/Entreprises/CBE/Cookbook-CBE-Public-Search-Webservice.pdf`.
- `Cookbook-CBE-Open-Data.pdf` — Open Data (bulk CSV) cookbook **R018.00** (~346 KB).
  Fetched from
  `https://economie.fgov.be/sites/default/files/Files/Entreprises/BCE/Cookbook-BCE-Open-Data.pdf`.

Not downloaded (linked only): the Open Data **licence** and **data catalogue** PDFs, and the
`kbopubws-client` / WCF demo-client PDFs — see links inline above. No OpenAPI/Swagger spec
exists for either official channel (SOAP + files only).
