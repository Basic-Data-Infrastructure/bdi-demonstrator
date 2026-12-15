---
owner: BDI-DEMONSTRATOR
status: Proposed
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0020: Test-results site: Allure 3, static, on Azure Static Web Apps behind an Entra group

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0020 (`test-results-site`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: proposed · 2026-09-25 · COMP-1269

A red test has so far been visible only to whoever opened the CI log. The team wants one place that shows, per test, its description, status, run time and failure reason, with enough history to recognise a regression (green → red between two runs on `main`) and a flaky test. It supports a test-first way of working: a red test is visible to everyone, not buried in a job log.

## Decision

- **Allure Report 3** (Apache-2.0, npm `allure`, pinned at 3.18.0) generates the reports. It is the most widely used open-source test reporter, reads the JUnit XML that surefire, failsafe and Vitest already write — so no Allure adapter in the Java or TypeScript code — and produces a static site, so there is no server or database to run. Reports are built in single-file mode, which keeps each suite at one HTML file, well inside the Static Web Apps limit of 15,000 files per site.
- **Test names are the `@DisplayName`**: surefire and failsafe phrase the testcase name only. File and suite names stay FQCNs, because `tools/build-timing/analyze.py` keys on the suite class and AfkBuild counts reports by file name.
- **Every CI run** puts its failing tests with their reasons on the run's summary page and uploads an Allure report plus the raw JUnit XML (`.github/actions/test-report`). This works per run with no hosting at all.
- **One shared site, `tests.preview.inlandbase.com`**, built by `.github/workflows/test-reports-publish.yml` after any suite finishes on `main`: one report per suite (asr-service, asr-frontend, browser e2e) from that suite's latest completed run, and an index page with each suite's status. A suite is regenerated only when its source run changed, so its history gets one point per real run.
- **History lives in the GitHub Actions cache** (`history.jsonl` per suite, the last 30 runs), not in Azure storage. Losing the cache resets the trend lines and nothing else; that trade is worth one fewer Azure resource and role assignment.
- **Hosting: Azure Static Web Apps, Standard plan**, in CNCL-TST next to the `preview.inlandbase.com` zone, provisioned by its own OpenTofu stack (`azure-bootstrap/environments/test-reports`). Standard is required because only Standard accepts a custom Entra registration; the Free plan's preconfigured Entra provider admits any Microsoft account.
- **Access: members of the Entra group `CNCL-BDI-Test-Reports-Readers` only.** A single-tenant app registration whose service principal requires assignment, with the group as the one assigned principal (Entra ID P1, which the tenant has). Membership is declared in tofu, so it is reviewed like code. The reports show test names, stack traces and internal paths, so they are not public.
- **Publishing uses the site's deployment token** as the GitHub secret `TEST_REPORTS_SWA_TOKEN`, passed to the deploy step's environment only. It can replace this one site's content and nothing else — narrow enough for the self-hosted runner (TDR-BDI-DEMONSTRATOR-0019), which holds no Azure login.

## Consequences

- About USD 9 a month for the Standard plan. The content itself fits comfortably (single-file reports of a few MB per suite; 500 MB limit per environment on Standard).
- The app registration's client secret lives in the site's app settings and in the tofu state (encrypted, AAD-only access — CNCL-BDI Inlandbase TDR 0009 (not carried over)); it expires after two years and is rotated with `tofu apply -replace` on the password resource.
- Reports are published only from `main`. A PR's red tests are on that PR's run summary and in its artifacts, which is where a PR author looks.
- Adding someone to the site is a tofu change to `reader_object_ids`, not a portal click.

## Considered

- **ReportPortal** — strongest failure triage (ML auto-analysis), but a server with Postgres, RabbitMQ and OpenSearch to run, upgrade and back up; too much operating weight for what the team needs now.
- **CTRF reporters only** — light and modern, but history only through GitHub artifacts; no shared site.
- **GitHub Pages** — not available for a private repository on the organisation's Free plan.
- **Static Web Apps Free with invitations** — free, but invitations are per person, expire after seven days, cap at 25 and are managed by hand in the portal; any Microsoft account can still sign in and reach the invitation flow.
- **History in blob storage** — more durable than the Actions cache, but an extra storage account and an Azure role for the publish job, whose deploy token is otherwise its only credential.

## Revisit triggers

- The team wants PR-level reports on the site → per-PR preview environments (Standard allows 10).
- Failure triage becomes the bottleneck → reconsider ReportPortal.
- The organisation moves to a paid GitHub plan → GitHub Pages is an alternative host.
