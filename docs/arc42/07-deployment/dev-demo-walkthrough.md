# ASR dev-mode demo — setup & walkthrough

> Copied verbatim from the CNCL-BDI repository, Inlandbase arc42 `07-deployment/dev-demo-walkthrough`, on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this document is maintained in the BDI demonstrator.

End-to-end demo of the ASR onboarding flow (anonymous intake → applicant
edit → back-office review → eHerkenning step-up) running entirely on dev
services — no external Keycloak, KvK/KBO register, or Signicat needed.

The product UI is a single Vue 3 SPA served by its own Quarkus BFF
(ADR-00027/00028), **`asr-participant-portal/`**, now covering all three surfaces:

- **Public intake** (`/`, `/register/:country`) — the anonymous two-column
  register page: country selector + the country's baked-in intake fields.
- **Applicant / member portal** (`/my-requests`,
  `/my-requests/:id`, `/my-requests/apply`, `/participant/*`) — the
  applicant's own applications list (its footer links to the public
  registration page for a further application), the application-status page (incl. SentBack), the 3-step edit
  wizard with the eHerkenning step-up / document upload, and — once a
  request is promoted — the Participant Overview / profile / systems
  screens.
- **Admin / back-office** (`/admin/*`) — dashboard, onboarding queue, request
  details with the live evaluation, lifecycle decisions, single intake on
  behalf of an applicant, bulk import, the Participant register, settings.

> **`asr-demo-frontend/` has been removed** (COMP-377). It was the throwaway
> static applicant surface — anonymous intake, the applicant edit loop, the
> eHerkenning step-up — before the portal grew its own. Those flows live in
> `asr-participant-portal/`; its sources remain in git history only.

Everything below is **dev/demo only**: the realms, users, seed data and the
simulated eHerkenning broker are imported by Quarkus dev services and never
ship to test or prod.

## Run

1. Start the API in dev mode (boots Keycloak + Postgres dev services, imports
   both realms, loads the demo seed, enables CORS for localhost origins):

   ```sh
   cd asr-service && ./mvnw quarkus:dev
   ```

   - ASR service: <http://localhost:8181>
   - Keycloak (both realms): <http://localhost:8888>
   - Mailpit (captures the applicant's email one-time code and set-password
     mail): <http://localhost:8025>
     (see [asr-service/README.md](../../../asr-service/README.md))

   **Start asr-service first, always.** Only its Compose Dev Service publishes
   Mailpit, and the Keycloak Dev Service resolves `mailpit` only when it joins
   that Compose network. A portal started without asr-service would get a
   Keycloak that cannot send the access-code mail, so in dev mode it refuses to
   start and says "start asr-service first".

2. Start the two portals (each a BFF + SPA, ADR-00033) — the participant
   portal serves the public, applicant and participant surfaces, the admin
   portal the admin one:

   ```sh
   cd asr-participant-portal && ./mvnw quarkus:dev        # participant portal
   cd asr-admin-portal && ./mvnw quarkus:dev    # admin portal
   ```

   - Public register (landing): <http://localhost:8081/>
   - Admin portal: <http://localhost:8082/admin>. `anneke` signs in there with
     her Admin Realm account, her only account: administrators have none in
     the participant realm, so she cannot sign in to the participant portal.
   - Both apps import the **same** realm files (asr-service's copy is
     leading), and Quarkus' shared-container discovery makes them reuse one
     Keycloak on :8888. **Start asr-service first**, for the Mailpit-network
     reason in step 1. If the portal logs
     `OIDC server is not available` warnings because it discovered Keycloak
     mid-boot, just restart it.
   - On Rancher Desktop, set `export TESTCONTAINERS_HOST_OVERRIDE=localhost`
     in your shell before starting the three apps. Without it, Testcontainers
     reports the Docker VM's IP (for example `192.168.205.2`) as the Keycloak
     host, while Keycloak runs with `KC_HOSTNAME=localhost`. The login then
     fails with Keycloak's "Cookie not found" page. Do not set
     `quarkus.oidc.auth-server-url` instead: with that set, the dev service
     does not start Keycloak.

That is the whole stack — the applicant flows no longer need a separately
served frontend.

## Golden paths

Five short walkthroughs that each hit one core ASR concept end to end —
**Onboarding request → Participant → System**. Everything past this section
(seeded orgs, login users, the broker realm, e2e wiring) is reference
material for these paths, not something you need to read first.

### 1. Register → sent back → resubmit → approved

Proves the full onboarding lifecycle, including a real (non-409) Approve.

1. Register a fresh NL org at <http://localhost:8081/> with an **unused**
   KvK number from KvK's published test list (e.g. `69599084`, `68727720`,
   `55344526` — not one in the seed tables below). Dev enriches against the
   real KvK test API, so a number off that list never finds a register entry
   and Approve then needs an override. *Register now* hands you straight into
   Keycloak's reset-credentials flow: enter the one-time code mailed to
   Mailpit, choose a password, and you land in the wizard.
2. Fill the 3-step wizard (German onboarding has no eHerkenning, so keep this
   one NL). Step 3 unlocks only once Step 2 has verification on file — an
   eHerkenning **match** or an uploaded document. The simulated broker only
   matches arda's KvK `90012345`, so upload a document here. Agree the terms
   on Step 3 and *Submit* → the request becomes **NeedsReview** and lands in
   the admin queue's **Needs action** tab immediately.
3. As `anneke` at <http://localhost:8082/admin>, open it and click **Send
   back** with a note.
4. Log back in as your new user: `/my-requests/:id` shows the amber *What we
   need from you* callout — edit the details and *Resubmit for review* →
   back to **NeedsReview**.
5. As `anneke` again: open the request (opening it runs a fresh Enrichment
   Run, which records the KvK register extract), answer the **Decision**
   panel's cards and *Approve* with a reason. NL does not gate approval on a
   verified KvK identifier (TDR-BDI-DEMONSTRATOR-0064): approving itself moves the pending
   primary and derived identifiers and every pending decision, the signed
   terms included, to `Verified`
   ([TDR-CORE-0071](../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0071-promotion-policy-per-association.md))
   — the applicant becomes an active Participant. A card answered *No*
   refuses the approval until it is answered *Yes*.

### 2. Promote a ready-to-approve request, and watch the applicant find out

Proves the notify-on-decision path for a request whose identifier is already
verified — no manual verify step needed.

1. As `anneke`, open **Grand Kontex B.V.** (seeded NEEDS
   REVIEW, owned by `arda` — see the seeded-requests table below) and
   *Approve* directly with a reason. It clears with no override: its KvK is
   pre-seeded `Verified`, it carries a signed-terms row, and `90001354` is on
   KvK's test list, so the Enrichment Run that opening it triggers finds the
   register entry.
2. Check Mailpit: `arda`'s mailbox gets a plain decision-notification mail
   (she already has an account, so this is not a set-password mail).
3. Log in at the portal as `arda` / `arda`. She now holds three Participants
   (the pre-existing North Sea Logistics and the *Suspended* Arda's Suspended
   Services B.V., plus this new one). **There is no in-app
   participant picker** — the session's token names exactly one organization,
   so the choice happens in the *Keycloak login flow* (the realm's
   *Browser - Conditional Organization* flow). Pick **Grand Kontex** there and
   `/participant` lands on that Participant's Overview screen. If a caller
   holds exactly one Participant the router fills the id in silently.

### 3. See an active Participant

`arda` is already a member of **North Sea Logistics B.V.**'s Keycloak
organization (the pre-seeded *Approved → Participant*, see below). Log in as
`arda` / `arda`, pick **North Sea Logistics B.V.** in Keycloak's organization
choice, and the portal lands on `/participant` — an **Overview** screen
(COMP-956) with a secondary nav: *Overview / My organisation / My systems*.
*My organisation* (`/participant/profile`) holds the live Participant
record's tabs *Organisation details / Identifiers / Documents / Contact*;
*My systems* is its own route (`/participant/systems`). Pick **Arda's
Suspended Services B.V.** instead to see a Suspended Participant: its
systems are read-only and *Add system* is disabled. The admin side has its
own read-only view of the same Participant — see golden path 4.

### 4. Admin: see all Participants

As `anneke`, open <http://localhost:8082/admin/participants> — the
**Participants** register (COMP-598): organisation, location, status and
registered-since for every promoted Participant. Click a row for
`/admin/participants/:id`, its read-only detail tabs (*Company details /
Documents / Contact / Systems*) plus the *Suspend* / *Reactivate* actions
(COMP-981). This is the
admin-side counterpart to the member-facing profile in golden path 3 above.

The same data is `GET http://localhost:8181/v1/participants` with an admin
token. That token must come from the `asr-admin` realm, and that realm has no
password-grant client that puts `association-admin` in the token, so there is
no one-line `curl` for it. Use the admin portal.

### 5. Register / see a System, and get it a token

A **System** is a Participant's own machine identity for the BDI network — a
Keycloak service-account client the ASR issues, carrying the Participant's
legal identifiers as a token claim so peers can trust it.

- **In the portal**: log in as `arda`, pick North Sea Logistics, and open
  *My systems* (`/participant/systems`). Two are already seeded (*LogiFlow*,
  *LogiFlow Backup*); *Add system* registers a new one.
- **As the System itself**, get an M2M token (the literal `secret` below holds in dev mode only; deployed
  environments read the demo systems' secrets from Key Vault) and inspect the claim it
  presents to the network:

  ```sh
  TOKEN=$(curl -s -X POST http://localhost:8888/realms/asr-participant/protocol/openid-connect/token \
    -d grant_type=client_credentials \
    -d client_id=system-00000000-0000-4000-8000-000000000e01 \
    -d client_secret=secret | jq -r .access_token)
  echo "$TOKEN" | cut -d. -f2 | tr '_-' '/+' | base64 -d 2>/dev/null | jq .legal_identifiers
  ```

## Admin portal walkthrough

Log in at <http://localhost:8082/admin> as `anneke` / `anneke`
(association-admin; the full user list is below). The public landing's
*Already registered? Log in* link works too: after login, `/home` sends an
admin to `/admin`, a Participant holder to `/participant`, a requestor with
one open request straight onto it, and everyone else to `/my-requests`.

1. **Dashboard** — open-task counts and recent activity, all live from the
   seeded database.
2. **Onboarding queue** — every application, in exactly one of four saved-view
   tabs: **Needs action** (NeedsReview, plus any Open-tab request that has
   gone overdue), **Open** (Created / InProgress / SentBack, not overdue),
   **Recently closed** (a terminal request — Approved / Declined / Cancelled —
   within its 14-day look-back), **Archive** (terminal and past that
   look-back, or explicitly archived by an admin). Click a row for its detail.
3. **Request details** — opening it runs a fresh Enrichment Run (a failed run
   shows as a banner). Then intake facts, evidence documents, the live
   **Decision** panel (one Yes/No card per acceptance decision, each check's
   evidence behind an evidence modal where an admin-decidable check takes a
   recorded judgement, plus a *How the review works* drawer), and the
   status-gated decisions on a NeedsReview request: *Approve* / *Decline* /
   *Send back* (each demands a note; a declined request's status shows as
   **Declined**). On most seeded NEEDS REVIEW requests Approve is **not
   clean**: every submitted request but Antwerp Freight Analytics carries a
   terms signature, and only Grand Kontex's is Approved; the others still
   await the admin's verdict, so `terms.signature-accepted` blocks until the
   signature is approved. Antwerp Freight Analytics carries none, so
   `terms.signed` blocks there. In NL and BE an admin may waive such a block — the Approve
   modal lists it under *Waive these checks to accept:* and the reason
   becomes the override — while a block no override clears (a DE signature
   not yet approved, an identifier another Participant already holds)
   disables Approve and names itself under the button. That refusal is
   correct behaviour, not a bug. The **Grand Kontex B.V.** request is the one
   that clears with no override — use it to demo a clean Approve. Arda's
   **Sent-Back Solutions** request carries a signature the admin rejected, so
   she has to sign again before she can resubmit.
4. **New request** — single intake *namens de aanvrager*; the country picks
   the identifier fields (KvK / enterprise number / German register triple).
   The contact person receives the set-password mail in Mailpit.
5. **Bulk upload** — imports an `.xlsx` all-or-nothing: a good file creates
   one request per row, a bad row rejects the whole file with a per-row
   report. *Download template* now fetches the workbook straight from
   asr-service (COMP-242), generated from the same columns its parser reads.
   Fill it in, or grab the filled test fixtures under
   `asr-service/src/test/resources/bulkimport/` (`valid-kvk.xlsx`,
   `invalid-row.xlsx`).
6. **Settings → Terms & conditions** (`/admin/settings`) — the T&C version
   register: upload a new PDF version per locale, see which one is *Current*,
   and *Set as current*. Only the current version is served to applicants, so
   this is where you change what Step 3 of the wizard asks them to agree to.
7. **Participants** (`/admin/participants`) — the full Participant register
   (COMP-598): organisation, location, status, registered-since; click a row
   for its detail screen and the *Suspend* / *Reactivate* actions. See golden
   path 4 above.
8. **Users** (`/admin/users`) — a deliberate placeholder today: it renders a
   *User management is coming soon* empty state. Users are managed in Keycloak
   (<http://localhost:8888>, realm `asr-participant`) for now.
9. **No access screen** — log in as `bob` / `bob` instead: any realm user can
   authenticate, but without the `association-admin` role the portal shows
   the bare *No access* card.

### For designers (UX)

The portal is the living implementation of the design exports — start the
stack above and play with real behaviour, then compare against the export:

- **Design source**: exports are versioned under
  [`asr-participant-portal/design/`](../../../asr-participant-portal/design/) (spec of record), with
  running commentary in
  [`asr-participant-portal/design/DESIGN-FEEDBACK.md`](../../../asr-participant-portal/design/DESIGN-FEEDBACK.md).
- **Theme tokens**: translated once into
  `portal-shared/src/theme/asrPreset.ts` (PrimeVue preset,
  single fixed scheme). Edit → the browser hot-reloads via Quinoa live
  coding; no rebuild needed.
- **Copy**: all UI text lives in the i18n catalogs under
  `portal-shared/src/i18n/locales/` — **three** locales now:
  `en-GB.json`, `nl-NL.json` and `de-DE.json`. Key parity across all three is
  enforced by the `localeKeyParity` spec, so a key added to one must be added
  to the others or the build goes red.
- **Play without a backend**: `VITE_DATA_SOURCE=mock ./mvnw quarkus:dev` in
  `asr-participant-portal/` binds the deterministic mock data behind the same screens
  (login still runs; only the data is canned) — handy for demoing screen
  states that are hard to reach with real data.
- **Play without any backend at all** (no Java, no Docker):
  `VITE_DATA_SOURCE=mock VITE_MOCK_USER=arda npm run dev` in a portal's `src/main/webui/`
  (`anneke` for the admin portal) signs you in as that preview test account without a
  BFF. Only the dev server honours it. Language changes, logout and the identity-link step
  have no backend to reach, so they do nothing.

## Run the e2e suites (real browser)

**Admin journeys** (`test-automation/`, Playwright + Chromium, tag
`@admin`): full-stack admin journeys — intake namens de aanvrager into the
live queue, bulk import both outcomes, and a refused sign-in for a non-admin.
They need the dev stack from *Run* steps 1–2 running:

```sh
cd test-automation
cp appsettings.example.json appsettings.json   # first time only
npm ci                                          # first time only
npx playwright test tests/00_testAutomation/admin --project=chromium
```

**The rest of the Playwright tree.** `tests/00_testAutomation/admin` is one
suite of several; all of them run against the same dev stack and are
selectable by tag:

| Path | Specs | Tag | What it covers |
|------|-------|-----|----------------|
| `tests/00_testAutomation/admin/` | 7 | `@admin` | admin login, intake on behalf of an applicant, terms-evidence, current-terms metadata and terms-version screens |
| `tests/00_testAutomation/participant/` | 13 | `@participant` | member-portal journeys: in-progress application, eHerkenning + document verification, requested information, terms acceptance, profile and systems |
| `tests/00_testAutomation/onboarding/` | 10 | `@onboarding` | registration and login journeys, per-country evaluation routes, decision/activation notification |
| `tests/00_testAutomation/xlsUpload/` | 13 | — | the bulk-import `.xlsx` gate, row by row |
| `tests/00_testAutomation/api/` | 8 | `@api`, `@security` | API contracts (worklist, evaluator outcomes, systems, audit records), plus the **security response headers** spec (`@security`) — asserts `content-security-policy` (no `unsafe-inline`), `strict-transport-security`, `x-content-type-options`, `x-frame-options` and the `set-cookie` flags (TDR-CORE-0044) |

```sh
npx playwright test --project=chromium --grep @security   # one tag
npx playwright test --project=chromium                    # everything
```

**Portal browser e2e** (the `*BrowserE2EIT` classes,
[ADR-00015](../../../bdi-core/docs/arc42/09-decisions/00015-e2e-playwright-chromium-failsafe.md)) drive
the asr-participant-portal through a real headless browser against a packaged BFF jar,
booting their own DevServices Keycloak. They run via Maven Failsafe on a Docker
host and are **SKIPPED** without Docker. The public register is no longer among
them: its form behaviour is proven by the `RegisterView` Vitest specs and its
anonymous persisted intake by `CtnNlOnboardingProviderTest` (COMP-613).

```sh
cd asr-service && ./mvnw verify          # Docker host: runs the e2e suite via Failsafe
cd asr-service && ./mvnw verify -DskipITs=true   # no Docker: e2e suite is SKIPPED (not green)
```

- On a Docker host (`-DskipITs=false`, the default) they run via Maven Failsafe
  alongside the DB integration tests; Chromium is installed automatically on the
  first run.
- Without Docker (`-DskipITs=true`) they are gated out by the `no-docker`
  profile's `excludedGroups=requires-database` and reported **SKIPPED** — never
  green.

Three such classes exist: `SelfServiceIntakeEmailOtpBrowserE2EIT` (the
self-service email-OTP round trip), `OrgSelectionLoginBrowserE2EIT` (the
Keycloak organization choice at login) and `BffLinkStepUpBrowserE2EIT` — the
applicant eHerkenning step-up of the portal wizard (Step 2, below), driven
through a real Keycloak login via the BFF, asserting both the **match** (302
to Step 2 with `stepup=matched`) and **mismatch** outcomes.

## Login users (`asr-participant` realm)

Imported from
[`asr-service/src/dev-services/keycloak/asr-participant-realm.json`](../../../asr-service/src/dev-services/keycloak/asr-participant-realm.json).
**Password = username** for every human user (e.g. `arda` / `arda`).

Administrators are not in this realm. `anneke` / `anneke` (Anneke
Boekeloo-van der Smit, `association-admin`, the back-office admin) lives only
in the `asr-admin` realm
([`asr-admin-realm.json`](../../../asr-service/src/dev-services/keycloak/asr-admin-realm.json))
and signs in to the admin portal only.

| User | Password | Full name | Email | Realm role | What it does in the ASR |
|------|----------|-----------|-------|------------|-------------------------|
| `arda` | `arda` | Arda Yilmaz | arda@demonstrator.bdinetwork.org | `requestor` (applicant) | Owns the pre-seeded *IN PROGRESS* and *NEEDS REVIEW* requests (see below) — drives the applicant wizard + eHerkenning step-up without the intake→email→password dance. A member of North Sea Logistics and Arda's Suspended Services, so she picks one at login. No admin role → admin portal shows *No access*. |
| `mira` | `mira` | Mira Multi | mira@demonstrator.bdinetwork.org | `requestor` | **Multi-organization user**: a member of *both* North Sea Logistics and Alpine Logistics SA — the session token names exactly one org, so she must pick in the Keycloak login flow (golden path 2). Picking North Sea lands on `/participant`; Alpine has no Participant, so picking it lands on `/my-requests`. No admin role → admin portal shows *No access*. |
| `bart` | `bart` | Bart Nieuwenhuis | bart@demonstrator.bdinetwork.org | — (none) | Plain user, no role → portal shows *No access*. |
| `bob` | `bob` | Bob Test | bob@demonstrator.bdinetwork.org | — (none) | Plain user, no role → portal shows *No access*. |
| `tess` | `tess` | Tess Boekeloo | tess@demonstrator.bdinetwork.org | — (none) | Plain user, no role → portal shows *No access*. |

The realm also seeds the test **personae** — `tonnie`, `famke`, `frits`,
`gerrit`, `gijs`, `gerda`, `ingrid`, `daan`, `bavo`, `eve`, `dieter`, `hans`
(each a member of their own Participant's organization), and `sven`, `dora`,
`udo` (requestors with a Declined or NEEDS REVIEW request) — all `requestor`,
password = username. Who they are and what each one tests:
[`test personae`](../01-introduction/personae/PERSONAE.md).

> Service-account users (`asr-service-admin`, `quarkus-app`,
> `external-claims-mapper`, and the two seeded System clients
> `system-…-e01` / `…-e02`) back M2M flows and are not for interactive login.
> `realm@admin.nl` is the Keycloak *realm-management* admin (client role
> `realm-admin`), for the Keycloak console at <http://localhost:8888> — not an
> ASR user.

> **Keycloak organizations.** The realm has `organizationsEnabled: true`:
> North Sea Logistics B.V. (members `arda`, `mira`), Alpine
> Logistics SA (members `bart`, `bob`, `mira`), Arda's Suspended Services B.V.
> (`arda`), and one per persona Participant. Membership is what the
> `organization` token claim carries, and what `/participant` resolves the
> caller's Participants from.

## Seeded organizations / onboarding requests

Loaded dev-only from
[`asr-service/src/main/resources/db/changelog/dev-seed/onboarding-demo-data.sql`](../../../asr-service/src/main/resources/db/changelog/dev-seed/onboarding-demo-data.sql).
Fixed UUIDs + delete-first make the seed idempotent; timestamps are relative to
`now()` so the queue always looks fresh. Business identifiers are stored as
self-describing Identifier URIs (ADR-00011): Dutch KvK under ISO 6523 `0106`,
Belgian KBO/BCE under `0208`, German entries as a BDI EUID.

**Existing / promoted organization** — one request is approved and promoted to
an active `participant` (id `…f01`):

| Org | Identifier | Role | Status |
|-----|-----------|------|--------|
| **North Sea Logistics B.V.** (Rotterdam, NL) | `urn:iso6523:0106:49158372` | DataProvider | **Approved** → Participant (Active / Standard / Verified) |

**Applicant the demo logs in as** — owned by user `arda`
(`applicant_user_id = d25d8f6b-…`). Yilmaz is *IN PROGRESS*, which is what the
applicant flows require: the wizard sends anything outside `Created`,
`InProgress` and `SentBack` to the read-only status page, and the eHerkenning
step-up start endpoint refuses it. Grand Kontex stays *NEEDS REVIEW* as the
Approve demo, so it opens read-only:

| Org | Identifier | Role | Status | Request id |
|-----|-----------|------|--------|-----------|
| **Yilmaz Container Services B.V.** (Maasvlakte Rotterdam, NL) | `urn:iso6523:0106:90012345` | DataProvider | **IN PROGRESS** — step-up + Save | `00000a08-0000-4000-8000-000000000a08` |
| **Grand Kontex B.V.** (Gouda, NL) | `urn:iso6523:0106:90001354` | — | **NEEDS REVIEW** — read-only | `00000a10-0000-4000-8000-000000000a10` |

Grand Kontex's identifier is seeded already `Verified` — it is the one seeded
request Approve accepts outright, no override needed. (The seed SQL still calls
this row "Groene Hart" in its comments; that was its name before COMP-711
renamed `legal_name` to **Grand Kontex B.V.**, the KVK test API's real
registered name for fictitious number `90001354`. The name must match the
register extract or `register.name-match` leaves the request FAILED rather than
approvable — so the UI shows Grand Kontex everywhere.)

Open Yilmaz in the wizard directly (after logging in as `arda`):
<http://localhost:8081/my-requests/apply?requestId=00000a08-0000-4000-8000-000000000a08>.
Grand Kontex is past editing, so reach it at
<http://localhost:8081/my-requests/00000a10-0000-4000-8000-000000000a10>; the
wizard URL redirects there anyway.

**Other applications in the back-office queue** (anonymous intakes, various
states — exercise the admin list/detail + status lifecycle):

| Org | Identifier | Role | Status |
|-----|-----------|------|--------|
| Rotterdam Cargo Solutions B.V. (NL) | `urn:iso6523:0106:68750110` | DataProvider | NEEDS REVIEW (fresh, ~2h) |
| Veluwe Transport & Logistiek V.O.F. (NL) | `urn:iso6523:0106:69599076` | DataOwner | NEEDS REVIEW (~3d) |
| Flevo Data Platform B.V. (NL) | `urn:iso6523:0106:73920485` | ServiceProvider | NEEDS REVIEW |
| Antwerp Freight Analytics BV (BE) | `urn:iso6523:0208:0314595873` | DataConsumer | NEEDS REVIEW (foreign applicant) |
| Snelkoerier Utrecht (NL) | `urn:iso6523:0106:32649810` | DataConsumer | Declined (may re-apply) |
| Rheinland Spedition GmbH (DE) | `urn:bdi:legal-id:euid:DEK1101R.HRB12345` | DataConsumer | NEEDS REVIEW (~1d) |
| Storingsdienst Demo B.V. (NL) | `urn:iso6523:0106:90004973` | — | NEEDS REVIEW (~1h) — **forced-error enrichment demo** (COMP-190): KvK `90004973` deliberately errors from the KVK test env, so the Enrichment Run that opening the admin details screen triggers FAILS and shows its failure banner |

The personae add nine Approved → Participant requests (one per persona
organization), Sven's Declined request, and two NEEDS REVIEW requests that
collide with an existing Participant's identifier — Dora's (Data Docks
Digital) and Udo's (Hansa Hafen Hamburg); see
[`test personae`](../01-introduction/personae/PERSONAE.md).

## Simulated eHerkenning broker (`eherkenning-sim` realm)

The eHerkenning step-up (ADR-00014, external-IdP federation per TDR-CORE-0108) runs
brokered end-to-end in dev: the `asr-participant` realm declares an `eherkenning-sim`
OIDC IdP that federates a **second** imported realm standing in for the
Signicat/eHerkenning broker. Realm import is multi-value and ordered —
`asr-participant-realm.json` first (it declares the IdP), then
[`eherkenning-sim-realm.json`](../../../asr-service/src/dev-services/keycloak/eherkenning-sim-realm.json).

**Broker login** (the "eHerkenning" login page):

| User | Password | Realm | eHerkenning facts |
|------|----------|-------|-------------------|
| `arda` | `arda` | `eherkenning-sim` | KvK **90012345** (matches arda's seeded *Yilmaz Container Services B.V.* request) — the out-of-box positive match |
| `stathex@demonstrator.bdinetwork.org` | `stathex` | `eherkenning-sim` | KvK **55505201** (`stathex@demonstrator.bdinetwork.org`) — clean demo identity for live onboarding / SCV flow |
| `sim-eherkenning` | `sim-eherkenning` | `eherkenning-sim` | no eHerkenning attributes — a bare login with no brokered claims |

Client `eherkenning-broker-client` (confidential, secret
`eherkenning-sim-secret`). Front-channel auth is reached via
`localhost:8888`, back-channel token/userinfo via the in-container
`:8080` — the split-horizon hostname pinning matters for the `iss` claim
(see ADR-00014 notes in `application.properties`).

### Claims the broker emits (and what the ASR validates)

The sim realm derives each brokered claim from the **logged-in acting person's
own user attributes** via per-user protocol mappers (`oidc-usermodel-attribute-mapper`,
#62) — not a realm-global hardcoded value — so different acting persons prove
different KvK numbers. The `asr-participant` realm copies each into a transient **user
session note** (never a persisted user attribute on the requestor account —
ADR-00003/00006) and re-emits it in the token the ASR verifies. Claim names are
best-effort Signicat-contract guesses, isolated to these mappers for an easy
real-broker swap. The values below are arda's acting-person attributes.

| Claim (URN) | arda's value | Meaning |
|-------------|--------------|---------|
| `urn:etoegang:1.9:EntityConcernedID:KvKnr` | `90012345` | Legal-subject **KvK number** — the control attribute matched against the request |
| `urn:etoegang:core:ActingSubjectID` | `as-pseudo-arda` | Acting-subject pseudonym (per-SP, not a name) |
| `urn:etoegang:core:assurance-class` | `substantial` | Assurance level EH3 / eIDAS Substantial (→ `SUBSTANTIAL`). Carried under this URN, **not** OIDC `acr`, which Keycloak reserves (#49). |
| `urn:etoegang:1.9:Representation` | `true` | Machtigingenregister flag: the actor is authorised to represent the company. Emitted as String (the session-note mapper drops non-string values), re-typed to boolean in the issued token. |

The **control** the ASR proves is the **KvK match**: the brokered KvK is
compared to the KvK in the onboarding request's `identifier_uri`. Outcomes
surface in the request's `attestation` summary (shown on the applicant's wizard
verification step and the admin by-id screen):

- **match** — brokered KvK equals the request's KvK → positive control attestation.
- **flagged mismatch** — they differ.
- **abandoned / not yet verified** — round started but no claims recorded.

> Note: the brokered flow matches **out of the box** — no KvK editing needed.
> arda owns the seeded *Yilmaz Container Services B.V.* request (id
> `00000a08-0000-4000-8000-000000000a08`, KvK **90012345**), and arda's
> acting-person login on the sim realm carries `kvk=90012345`, so a brokered
> step-up on that request yields a positive **match**. To demo a **mismatch**,
> run the step-up against a different request whose KvK is not `90012345`. The
> frontend's stubbed-claims path still lets you force match/mismatch directly by
> editing the prefilled KvK on the broker page.

## Applicant / public flows walkthrough (portal)

These now run in the portal itself (from *Run* steps 1–2 — no separately served
frontend). The admin side of each step is best watched in a second browser (or
private window) logged in as `anneke`.

1. **Anonymous intake** — open the public register at <http://localhost:8081/>.
   The country selector (NL/DE/BE) reshapes the identifier fields (KvK /
   Ondernemingsnummer / German register triple); fill org name + identifier +
   contact email and *Register now*. Success leaves the SPA for the BFF's
   `/reset-credentials?request-id=<uuid>&sub=<sub>` redirect into Keycloak
   (step 2 below); **400** field errors show inline per RFC 9457.
   A **duplicate** business-register identifier is **allowed with a soft
   warning** (COMP-15), not rejected — the intake answers 201 and the applicant
   still moves on to Keycloak (the duplicate warning surfaces on the admin/
   bulk side, not the public form); the form-level **409** banner remains wired
   for conflicts the backend does reject. The application then appears in the
   admin queue as **Created** (COMP-252), flips to *InProgress* on the applicant's
   first authenticated `/my-requests` read, and only reaches *NEEDS REVIEW* once they
   complete and submit the 3-step wizard (COMP-410: no admin claim step).
2. **Activation** (TDR-CORE-0110) — two routes, both captured in Mailpit
   (<http://localhost:8025>):
   - **In the browser, right after *Register now*** — the realm's
     reset-credentials flow (*reset credentials with email
     OTP*) picks the account from the `sub` query parameter, mails a one-time code, and
     asks for a new password; its `redirect_uri` is the wizard deep-link
     `/my-requests/apply?requestId=<uuid>`.
   - **The set-password mail** asr-service still sends on intake. Its
     action-token carries the same deep-link as its redirect target. A
     first-time applicant sets a password, then confirms *Update Account
     Information* (first/last name, pre-filled with a guess from the email
     address), lands on Keycloak's *Account updated* page, and follows *Back
     to Application*. The action-token flow starts no SSO session, so they
     sign in once with the new password and are then returned to the wizard
     at that deep-link.
3. **Applicant portal** — `/my-requests` lists your applications plus a card
   per open application, each carrying its own *Ref <short-id>* and last-saved
   date so two unnamed drafts stay apart. A row opens the application-status page
   (`/my-requests/:id`): one card per status (chip, headline, the status's own action such as
   *Continue your application*, Reference/Submitted meta), the collapsed
   *Your submitted details*, and a footer with *Contact* and *Cancel application*. When the association returns it (*SENT BACK*
   — use *Send back* in the admin queue) the page leads with the amber
   *What we need from you* callout, opens the editable details, and offers
   *Resubmit for review* (→ *NEEDS REVIEW*) behind an acknowledgement, plus
   *Save for later* (`PUT`). A document the admin rejected is listed with
   *Replace*, which re-uploads it as the same kind. A rejected automatic
   lookup has no *Replace*: on a BE request its remedy is the *register
   extract* upload beside it, a KBO extract PDF the admin then approves.
   A further application is started from the public registration page, which
   the list's footer links to.
4. **3-step wizard** (`/my-requests/apply?requestId=`) — Step 1 *Your details*
   (*Save* = per-country edit `PUT`; includes an optional **Website** field,
   COMP-988), Step 2 *Verification*, Step 3 *Complete your application*
   (accept T&C → *Submit*, returning to `/my-requests`). The step rail gates
   forward moves
   ([TDR-CORE-0057](../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0057-onboarding-wizard-step-progression-and-validation.md)):
   Step 2 unlocks once Step 1 is valid, and *Next* out of Step 1 saves first;
   Step 3 unlocks once Step 2 has verification on file (an eHerkenning match
   or an unflagged uploaded document). Unlocked steps stay reachable. The
   admin request-details screen (§3 of the admin walkthrough above) renders
   that Website value too (COMP-1009).
5. **eHerkenning step-up** (ADR-00014) — on Step 2, *Continue with eHerkenning*
   is a full-page redirect to the BFF one-shot step-up (`/link/{requestId}`).
   Log in at the simulated broker as `arda`; because arda's acting-person login
   carries `kvk=90012345` and arda owns the seeded *Yilmaz* request, the
   step-up returns a **match** out of the box (back to Step 2 as
   `?step=2&stepup=matched`; a differing KvK gives `mismatch`, an unfinished run
   `abandoned`). Only a match (or an uploaded document) unlocks Step 3.
   German onboarding has no eHerkenning, so the DE Step 2 offers document upload
   only. A BE Step 2 also offers a *register extract* upload for the KBO
   number. Once the admin approves it, it satisfies `register.entry-present`,
   and only that check.
   - **Shortcut:** log in as `arda` and open the pre-seeded request directly (id
     above) — skips the intake → email → password dance.
