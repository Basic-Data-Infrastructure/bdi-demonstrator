---
owner: BDI-DEMONSTRATOR
status: Proposed
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0025: Nightly workflows dispatched from Azure Container Apps jobs, not GitHub's `schedule:`

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0025 (`nightly-workflows-dispatched-from-azure`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: proposed · 2026-10-30 · COMP-1352 · amended 2026-11-17 (COMP-2352): `test-automation-e2e` runs on the self-hosted runners

Three workflows run nightly against preview or BrowserStack: `asr-service-browser-e2e` (cron 03:00 UTC), `test-automation-e2e` (04:00 UTC) and `browserstack-export` (05:30 UTC). GitHub starts scheduled workflows on a best-effort queue, and for this repository it starts them five to six hours late, between 08:30 and 10:30 UTC. The suites then run during the working day, on preview, with the same seeded admin account the testers use by hand, and each side breaks the other's tests. A later cron does not help: the delay is GitHub's, not ours. The trigger has to come from somewhere that keeps time.

## Decision

- **One Azure Container Apps job per workflow**, in the stack `azure-bootstrap/environments/nightly-trigger` → `modules/nightly-trigger`, with its own state key. The jobs share one Consumption-only environment without a workload profile or VNet, so nothing is billed while no job runs. Each execution runs `dispatch.sh` in a pinned `curlimages/curl` image: one `POST /repos/Basic-Data-Infrastructure/CNCL-BDI/actions/workflows/<file>/dispatches` with `{"ref":"main"}`, and a non-zero exit unless GitHub answers 204. One replica, at most one retry of the replica, five-minute timeout. The script itself does not retry: a `POST` that GitHub accepted can still come back as a timeout or a 5xx, and every retry after that is one more run. With the replica retry as the only one, a workflow is dispatched at most twice in a night.
- **The schedule is in UTC**, because Container Apps job crons have no time zone: `asr-service-browser-e2e` at 23:30, `test-automation-e2e` at 00:30, `browserstack-export` at 03:00, every day. In Dutch time that is 00:30, 01:30 and 04:00 in winter and an hour later in summer: always at night and in the old order. The gaps are one hour and two and a half hours; under `schedule:` they were one hour and one and a half hours (03:00, 04:00 and 05:30 UTC).
- **The workflows drop `schedule:`** and keep `workflow_dispatch`. A dispatch on `main` with no inputs behaves like the nightly did: `test-automation-e2e`'s one input (`grep`) defaults to empty, and `test-reports-publish`'s BrowserStack upload accepts any `main` run that is not a pull request. The dispatched run's completion fires `test-reports-publish`'s `workflow_run` as before, so the test-results site and the BrowserStack upload follow. One job did branch on `schedule`: the Teams alert of `test-automation-e2e` (COMP-1353). It now runs for every unfiltered dispatch on `main` and compares with the previous unfiltered dispatch, so a manual full run on `main` reports to Teams as the nightly does.
- **In `CNCL-TST`**, next to the test-results site and the CI report storage (TDR-BDI-DEMONSTRATOR-0020), which serve the same CI and test tooling. We cannot create RGs (TDR-BDI-DEMONSTRATOR-0001/D7). The deployer holds Contributor and Role Based Access Control Administrator there, which covers the Key Vault role assignments.
- **Not on the self-hosted runners.** TDR-BDI-DEMONSTRATOR-0019 admits per-job secrets only (its amendment of 2026-11-17), and a timer there would need the dispatch token stored on a machine that runs PR code. A workflow on GitHub-hosted runners cannot start itself on time either; that is the problem.
- **The token is a fine-grained personal access token** of a team member, for CNCL-BDI only, with `Actions: Read and write` and nothing else, expiring after at most a year. It lives as the secret `github-dispatch-token` in a Key Vault of its own (`cncl-bdi-nightly-kv`, RBAC, soft delete, no purge protection). Tofu does not create the secret, so the value is never in configuration or state; the person who creates the token sets it with `az keyvault secret set` (stack README) and records its expiry on the secret.
- **Each job reads the token through a Key Vault reference** (versionless, so a rotated token is picked up) with a user-assigned identity of its own, which holds Key Vault Secrets User on that vault and nothing else. User-assigned, because Container Apps resolves the reference when the job is created, before a system-assigned identity could hold a role. The deployer holds Key Vault Secrets Officer. The script hands the token to curl on stdin and never prints it.
- **The vault keeps public network access.** The environment has no VNet, so there is no private path to the vault. Access is limited by Entra RBAC alone.

## Consequences

- **Apply happens in two steps.** The job's Key Vault reference is resolved on create, so the secret must exist first: a targeted apply creates the vault, the identities and their roles; the token is set; a full apply creates the jobs (stack README).
- **No console logs are kept.** The environment has no Log Analytics workspace; each execution's status (Succeeded or Failed) is kept by Container Apps, but the HTTP status and GitHub's error message the script prints are not. The likely causes of a failure are few (expired token, revoked access, renamed workflow file) and can be checked by hand; a workspace (about USD 2–3 a GB, a few KB a night here) is added when failures need diagnosing after the fact.
- **Runs appear as `workflow_dispatch` by the token's owner**, not as `schedule`. The Actions list and `gh run list --event` filters change accordingly; the test-results site selects runs by branch and status, not by event, and is unaffected.
- **The token can do more than the three dispatches.** GitHub has no narrower permission than `Actions: Read and write` for a dispatch. Whoever holds the token can start every workflow in CNCL-BDI that has `workflow_dispatch`, on any branch, and can cancel, re-run or delete runs. That includes `visibility-dashboard-deploy` and `visibility-dashboard-infra`, whose environment `dashboard-dev` has no protection rules, and `design-preview-publish`, whose environment `design-preview` is limited by a branch policy. The token cannot read or change code, secrets or settings. What limits it is who can read it: the three job identities and the deployer, through RBAC on the vault. Required reviewers on `dashboard-dev` would close the deploy path and are not part of this change.
- **The token expires.** When it does, the dispatch fails with 401, the execution fails, and no nightly run appears on GitHub. Rotation is a new token and one `az keyvault secret set`; nothing in tofu changes. If its owner leaves the team, the token stops working with their access and must be replaced by someone else's.
- **Nobody is alerted on a failed trigger.** A missing nightly shows as a stale suite on the test-results site. An alert can be added when this proves to be a blind spot.
- **The self-hosted runners' maintenance still fits.** `asr-service-browser-e2e` (≤ 60 minutes from 23:30 UTC) ends long before the 02:30 UTC cleanup and the 05:30 UTC reboot. `test-automation-e2e` runs on a self-hosted runner from 00:30 UTC for up to 240 minutes, so it can still be running at the 02:30 UTC cleanup of its VM and ends by 04:30 UTC, before the reboot; the cleanup leaves images in use alone and skips workspaces while a job runs. Its `test-reports-publish` follow-up lands on a runner after it. `browserstack-export` (03:00 UTC, ≤ 10 minutes) does not use Docker. The comment in `modules/ci-runner/cloud-init.yaml.tftpl` that mentions the 03:00 run is left as it is, because changing `custom_data` replaces the runners.
- **Cost** is nil in practice: three executions a night of a few seconds at 0.25 vCPU stay inside the Consumption plan's monthly free grant, and Key Vault bills per 10,000 operations.

## Considered

- **Azure Logic Apps (Consumption)**, the first choice: a recurrence trigger with a named time zone and two HTTP actions, no code and no image. Rejected because `Microsoft.Logic` is not registered on the subscription and registering it needs a subscription admin (TDR-BDI-DEMONSTRATOR-0001/D7). `Microsoft.App` is registered, so Container Apps jobs need no admin request.
- **A later or earlier cron.** GitHub's delay is not fixed and not ours to control; any cron keeps the same problem.
- **A GitHub App instead of a personal token.** Not tied to a person and with short-lived installation tokens, but the job would have to sign the app's RS256 JWT, which needs more than curl in the image. Rejected for now; it is the first improvement if the personal token becomes a problem.
- **An Azure Function with a timer** (`Microsoft.Web` is registered). Supports a time zone, but needs a storage account, a Functions host and a deploy path of its own for one HTTP call.
- **A timer on the self-hosted runners.** Ruled out by TDR-BDI-DEMONSTRATOR-0019: no credentials stored on the runners.

## Revisit triggers

- GitHub starts scheduled workflows on time again → `schedule:` back, this stack destroyed.
- The token's owner leaves, or more than one repository needs a nightly trigger → a GitHub App.
- A workflow that deploys beyond the dashboard's dev environment gains `workflow_dispatch` → environment protection on that workflow before this token may exist next to it.
- A nightly trigger fails unnoticed for more than a day → add an alert, and a Log Analytics workspace for the script's output.
- A workflow's start time must follow Dutch clock time exactly → Logic Apps, once `Microsoft.Logic` is registered.
