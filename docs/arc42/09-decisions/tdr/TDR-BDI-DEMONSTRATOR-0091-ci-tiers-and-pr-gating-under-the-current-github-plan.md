---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0091: CI Tiers, Main-Red Alerts, Deploy Gates, and PR Gating Under the Current GitHub Plan

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0091 (`ci-tiers-and-pr-gating-under-the-current-github-plan`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-11-11*  
*Status: Proposed*  
*Deciders: Hartmut Benz, in the CI/CD delivery-plan grilling session of 2026-11-10/11*

## Context and Problem Statement

The repository is private on GitHub Free: branch protection and rulesets are unavailable (the API answers 403), and an
upgrade is under discussion. CI now runs on our own runners, so Actions minutes no longer limit how often we build.
When `main` breaks, nobody is told directly. A nightly run exists, but nothing obliges anyone to act on a red one,
nothing stops a deploy while CI is red, and nothing checks an environment after a deploy.

## Considered Options

### Option 1: Design around required checks and merge queues
- **Cons**: depends on a plan we do not have.

### Option 2: Design so nothing depends on them; switch them on when available
- **Pros**: works today; becomes stricter without a redesign.

## Decision Outcome

**Chosen option**: Option 2.

| Event | Runs |
|---|---|
| any push | fast tier: compile, Spotless, unit, portal lint and Vitest |
| ready PR | full tier on the merge ref: plus DB-IT, contract tests, SBOM, Trivy, CodeQL |
| push to `main` | everything, including the browser-e2e tier, then images `sha-<12>`; no deploy |
| PR labelled `pr-env` | images `pr-<n>-<sha>`, then that PR's PR Environment |
| nightly | the full `main` pipeline, then test-automation against `tst`, then a Trivy re-scan of the digests deployed to tst, acc, int and prod |

- **Merged-state green** (required checks plus "up to date", or a merge queue) is enabled when the plan provides it.
  Until then, the PR check on the merge ref is informative and post-merge `main` CI is the safety net.
- **Main red** alerts the person who merged: GitHub's failure mail to the triggering actor, plus a Teams post with a
  mention.
- **The nightly is green or explained.** A red nightly gets a Jira `Taak` labelled `nightly-red`, linked to the run.
  "Explained" means that ticket exists, not that it is fixed. While the latest nightly is red without one, promotion
  PRs to acc, int and prod are refused
  ([TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md)).
- **No deploy on red CI.** `promote-tst` refuses a tag whose commit is not green, and acc/int/prod promotions follow
  the nightly rule above. There is no override flag; an emergency is a hotfix tag, which must itself be green. The
  rule covers the promotion ladder only: a PR Environment deploys once its images are built, even with red tests,
  because it exists to demo work in progress.
- **A check after every deploy.** Every Argo sync of `tst`, `acc`, `int` and `prod` runs a read-only PostSync smoke
  Job, shipped in both charts: backend and portal readiness, Keycloak's OIDC discovery, and the running image digests
  equal to the pinned ones. It writes no data, so it is safe in prod. A failure fails the sync and alerts like a red
  `main`.
- **A functional smoke run after every promotion.** Besides the PostSync Job, the Playwright `@smoke` set of
  test-automation runs against `acc` and `int` after each promotion sync, and its result is added to the promotion
  PR's acceptance file. The acceptance file states, for every test result, which environment it came from, so
  results from the nightly on `tst` are not read as results from `acc`.
- **PR Environments (stretch goal).** An Argo CD ApplicationSet with the Pull Request generator on the TSL dev cluster
  creates one for a PR labelled `pr-env` and deletes it when the label goes or the PR closes. It renders the same
  `bdi-asr` and `bdi-keycloak` charts, with its own Keycloak (dev realms and the dev/tst seeds on) and its own
  in-namespace Postgres, under the dev wildcard certificate. At most two exist at once, and each is deleted three days
  after its last push.
- **Gates become blocking one at a time.** Steps 1 and 2 block from the first release after 1.0; the others follow
  in this order, each once the one before has been blocking without a false red for a release, and without fixed
  dates. Until required checks exist, "blocking" means a red gate makes the commit's CI red, so `promote-tst`
  refuses it; with required checks it also stops the merge:
  1. Spotless
  2. unit and DB-IT
  3. Trivy HIGH/CRITICAL, with an allowlist
  4. JaCoCo threshold
  5. SonarQube
  6. ZAP against `tst` before an acc promotion may be approved

### Consequences
- **Positive**: every push gets feedback; gating tightens without a redesign.
- **Negative**: until the plan changes, a red PR can still be merged.
- **Negative**: a red nightly with no ticket stops every acc, int and prod promotion until someone files one.
- **Neutral**: without a `main`-tracking environment, the first deployed check of a merge is the next `tst` tag.

## Related Documents

- [TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md)

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-11-11 | Proposed | From the CI/CD delivery-plan grilling session; recorded under COMP-2178 |
| 2026-11-12 | Proposed | Amended: no `dev` deploy; nightly green or explained; no deploy on red; PostSync check; PR Environments |
| 2026-11-13 | Proposed | Review of PR #1132: `@smoke` run against acc and int after each promotion; acceptance file names each result's environment; first two gates block from the first release after 1.0 |
