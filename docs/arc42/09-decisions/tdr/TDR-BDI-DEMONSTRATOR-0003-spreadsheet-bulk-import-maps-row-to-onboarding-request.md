---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0003: Spreadsheet Bulk Import Maps Each Row to One Onboarding Request

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0003 (`spreadsheet-bulk-import-maps-row-to-onboarding-request`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-06-22*
*Status: Proposed*
*Deciders: Hartmut Benz*

## Context and Problem Statement

COMP-24 / COMP-119 ask for an association-admin bulk-import flow: the admin uploads
the *CTN ASR import template — Inland Terminals* spreadsheet and each row becomes an
Onboarding Request (admin registering *namens de aanvrager*). This MVP is for a demo;
the steer is **map only what fits the existing `OnboardingRequest`, ignore the rest,
add no new validation rules**.

The friction is that the spreadsheet and the model do not line up:

- The template has ~37 columns (incl. ~17 identifier columns: KVK, KBO, HRB, HRA,
  Registergericht, SIREN, UID, CVR, RSIN, BTW, LEI, EUID, EORI, Peppol ID, GLN, GTIN,
  Vestigingsnummer, SIRET, …), but `OnboardingRequest` holds a **single**
  `identifierUri` (TDR-CORE-0002, ADR-00011) — there is no `legal_entity_identifier`
  table here.
- `identifierUri` is **required**, and most identifier schemes have **no Scheme URI defined in
  code** (only KvK `urn:iso6523:0106` and KBO `urn:iso6523:0208` have minters; the DE
  EUID scheme exists but its BRIS court code is hard-coded to Hamburg).
- Self-service intake runs through per-country `OnboardingProvider`s that mint the
  identifier and stamp `intakeCountry`; bulk import bypasses them.

A future reader of the import code needs to know *why* only three identifier columns
are honored, *why* a sheet with many identifiers yields one URI, and *where*
`intakeCountry` / the German court code come from.

## Considered Options

### Option 1: Reuse `OnboardingRequestService.save()` per row, single identifier by precedence
- **Description**: A new admin-gated `POST /v1/onboarding-requests/import` (multipart
  `.xlsx`) parses the sheet with **Apache POI**, maps each row
  to a `CreateOnboardingReq`, and calls the existing `save()` per row on its own
  transaction. Identifier = first non-empty of **KvK→KBO→Registernummer(+Registerart, Registergericht)**;
  `intakeCountry` derived from that scheme (NL/BE/DE); other identifier columns
  ignored.
- **Pros**: No model/schema change; reuses dedup, account provisioning, set-password
  mail, and Bean Validation unchanged (COMP-119: "zo goed als de handmatige flow");
  per-row independence falls out of per-row transactions; the per-country scheme
  knowledge already exists.
- **Cons**: Collapses a multi-identifier row to one URI (lossy vs the full model);
  needs a German court-code lookup that does not exist yet; bypasses the
  `OnboardingProvider` dispatch, duplicating the "scheme ⇒ country" mapping.

### Option 2: Extend the model to store all identifier columns
- **Description**: Add a `legal_entity_identifier`-style child collection so a row's
  every identifier is preserved.
- **Pros**: Lossless; matches the full COMP-24 data model.
- **Cons**: Large schema + model change for a demo; defines ~15 new Scheme URIs now;
  far beyond "map what fits."

### Option 3: Front-end loop over the public intake endpoints
- **Description**: Parse in the browser, call the anonymous per-country intake
  endpoints once per row.
- **Pros**: Zero backend change.
- **Cons**: Anonymous path ⇒ no admin gate, no `createdBy` admin attribution
  (COMP-24 audit AC), no batch result, N browser round-trips, client-side country
  dispatch.

## Decision Outcome

**Chosen option**: **Option 1** — backend admin-gated import that reuses `save()`
per row and collapses each row to a single Identifier URI by precedence.

### Rationale
It satisfies the demo steer (map what fits, no new rules) at the lowest cost while
keeping the import *faithful*: the same dedup, provisioning, mail, and validation as
self-service intake, and a real Actor on each row. Options 2 and 3 are
disproportionate (schema churn) or drop stated acceptance criteria (admin gate /
audit trail).

### Field mapping (MVP)
| Sheet column(s) | `OnboardingRequest` field | Note |
|---|---|---|
| Naam | `legalName` | `@NotBlank` |
| Adres / Postcode / Plaats | `addressLine1` / `postalCode` / `city` | optional |
| Landcode | `countryCode` | address country (`@IsoCountryCode`) |
| KVK / KBO / Registernummer(+Registerart, Registergericht) | `identifierUri` | first non-empty wins; minted |
| *(matched scheme)* | `intakeCountry` | KvK→NL, KBO→BE, Registernummer→DE — **not** Landcode |
| Contact e-mail | `applicantEmail` | `@Email`; drives account provisioning |
| Contact volledige naam, else voornaam+achternaam | `applicantName` | `@NotBlank` |
| all other columns | — | ignored in MVP |

Key rules:
- **Single identifier by precedence** KvK (`urn:iso6523:0106`) → KBO
  (`urn:iso6523:0208`) → German **Registernummer** → EUID (`urn:bdi:legal-id:euid`,
  `DE<courtCode>.<Registerart><number>`, Registerart one of HRA, HRB, GnR, PR, VR, GsR); minted via `SchemeMint.defaults()`.
- **Registerart** is matched case-insensitively and stored in its canonical spelling (`hrb` → `HRB`). The
  2026-08 template, whose single **HRB** column predates Registerart/Registernummer, is still accepted as the one
  alternative header row: its HRB cell is read as Registerart `HRB` with that cell as the Registernummer (COMP-2144).
- **German court code** via a shared `BrisCourtCodes` name→code lookup, MVP entries
  **Hamburg (`K1101R`), München, Mannheim** (codes verified against the XJustiz
  *GDS.Gerichte* genericode before commit). This **replaces** the single hard-coded
  Hamburg `K1101R` in `CreateDeOnboardingReq`, so both intake and import share it.
  **HRA** and the full BRIS court table are a **separate follow-up ticket**.
- **`createdBy` = admin `sub`** on every imported row (COMP-24 audit AC); bulk import
  has an Actor, unlike actor-less self-service intake. `applicantUserId` still points
  at the provisioned applicant account.
- **Per-row independent persistence**; reuse existing validation + the open-request
  guard, **no new rules**. Note (post-COMP-15): that guard is now *allow-with-warning*,
  not reject — a duplicate open identifier still creates the row, and the warning is
  surfaced per created row in `ImportResultResp.warnings`. Only an active participant
  hard-fails.
- **Response**: file parses ⇒ `200` + `ImportResultResp { totalRows, created[],
  failed[] }` where each failed row is a `RowProblem` (RFC 9457 problem detail +
  `row` + `sourceKey` = Bron/Bron-klantcode). Whole-file syntax failure (POI cannot
  open / required header missing) ⇒ `400` single `ProblemDetails`.
- Columns matched by **trimmed, case-insensitive header name**, not position.
- Account provisioning fires the set-password mail per row (COMP-24); in dev it lands
  in Mailpit.

### Consequences
- **Positive**: tiny surface; faithful to intake semantics; admin-attributed;
  per-row failures visible; the German court lookup seam is now shared and honest.
- **Negative**: lossy (extra identifier columns discarded); a duplicated "scheme ⇒
  country" mapping outside the providers; HRA / non-listed courts rejected as failed
  rows until the follow-up.
- **Neutral**: input is `.xlsx` only (POI). The template is served from the
  application (COMP-242): `GET /v1/onboarding-requests/import/template`, admin-gated
  like the import, *generated* in-code from a single hard-coded column definition
  (`ImportTemplate`) that is coupled to the parser and drift-tested against it. This
  supersedes the original demo approach of a static file beside the upload button
  with no server-side generation — keeping template and parser in one artifact and
  one commit was worth the small generator.

## Implementation Plan

1. **Phase 1**: `BrisCourtCodes` shared lookup (Hamburg/München/Mannheim, verified);
   refactor `CreateDeOnboardingReq` onto it. Import service + `POST …/import`
   (multipart, admin-gated), POI reader, row→`CreateOnboardingReq` mapper, per-row
   `save()`, `ImportResultResp`/`RowProblem`. Admin-page bulk-import section + static
   template. Backend mapping/import tests + a headless browser E2E (mirroring the
   existing `…BrowserE2EIT` pattern).
2. **Phase 2** (separate ticket): HRA support + full BRIS court-code table
   (OffeneRegister / XJustiz), per ADR-00011 phase 2.
3. **Phase 3**: revisit multi-identifier capture if the full COMP-24 data model lands.

## Related Documents

- [TDR-CORE-0002](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0002-onboarding-stores-registry-identifier-as-identifier-uri.md) — onboarding stores the identifier as an Identifier URI
- [ADR-00011](../../../../bdi-core/docs/arc42/09-decisions/00011-uri-based-legal-entity-identifier-scheme.md) — URI-based legal-entity identifier scheme
- [TDR-CORE-0110](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0110-applicant-keycloak-account-provisioned-at-intake.md) — applicant Keycloak account provisioned at intake
- [ADR-00012](../../../../bdi-core/docs/arc42/09-decisions/00012-onboarding-request-lifecycle-transition-seam.md) — onboarding lifecycle & Actor
- COMP-24, COMP-119 (Jira)

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-06-22 | Proposed | Initial proposal |
| 2026-06-22 | Proposed | COMP-15 made the shared open-request guard allow-with-warning (was reject). Import keeps parity: duplicate rows are created and warnings surfaced in `ImportResultResp.warnings`. No decision change — the "reuse `save()`, no new rules" outcome stands. |
| 2026-07-20 | Proposed | COMP-242 moves the template into the application: served admin-gated from `GET /v1/onboarding-requests/import/template`, generated in-code from `ImportTemplate` and drift-tested against the parser. Supersedes the original static-file / no-server-side-generation note; no change to the mapping decision. |

*Status flow: `Proposed → Accepted → Reviewed → Approved` (or `Rejected`). A superseded TDR keeps its file; only its status changes to `Superseded by TDR-NNNN`.*

---

*TDR format based on Michael Nygard's ADR template, scoped to builder-level technical decisions.*
