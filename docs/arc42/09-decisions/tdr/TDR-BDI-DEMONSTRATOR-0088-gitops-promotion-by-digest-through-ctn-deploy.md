---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0088: GitOps Promotion by Image Digest Through the ctn-deploy and ctn-deploy-prod Repositories

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0088 (`gitops-promotion-by-digest-through-ctn-deploy`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-11-11*  
*Status: Proposed*  
*Deciders: Hartmut Benz, in the CI/CD delivery-plan grilling session of 2026-11-10/11*

## Context and Problem Statement

Today Argo CD syncs Kustomize overlays from the source repository's `main` with mutable `1.0.0-SNAPSHOT[-env]` tags,
and every deploy is manual. Every promotion needs a bot to commit the new digest somewhere. acc, int and prod need a
human approval that leaves a trace. The current GitHub plan offers no enforceable branch protection on a private
repository.

## Considered Options

### Option 1: Environment values in the source repository
- **Cons**: bot commits on `main` retrigger CI and fight branch protection; approvers must look in a busy repository.

### Option 2: A separate private `ctn-deploy` repository, created now, before the repository split
- **Pros**: clean source history; one place for approvers to look; survives the split unchanged.
- **Cons**: one more repository to administer. GitHub grants write access per repository, so whoever may change
  `envs/tst` may change `envs/prod`; only CODEOWNERS with branch protection, on a paid plan, narrows that.

### Option 3: Option 2, with prod split off into its own `ctn-deploy-prod` repository
- **Pros**: the permission boundary sits where trust changes, prod against everything else, and holds on any plan;
  the paid plan is needed only for the prod repository; the client's organisation holds its production
  configuration; the prod Argo CD's read credential covers prod alone; prod's history lists prod releases only.
- **Cons**: the int-to-prod hop crosses repositories and organisations; the prod PR no longer diffs against `int`;
  shared values and workflows exist twice and can drift.

## Decision Outcome

**Chosen option**: Option 3.

- **Two deploy repositories**, both private, each holding `envs/<env>/<unit>.values.yaml` with **image digests**:
  - `ctn-deploy`: `tst`, `acc` and `int`, in the `Basic-Data-Infrastructure` organisation.
  - `ctn-deploy-prod`: `prod` only, in the Inlandbase organisation.

  Together they hold the ladder `tst`, `acc`, `int`, `prod` in promotion order. The order of environments is data.
  There is no `envs/dev`: nothing tracks `main`
  (infra 0026 (not carried over)).
- **Flow, per unit:**
  1. Every `main` build pushes `sha-<12>`. No environment follows it.
  2. A human tags `tst/<unit>/<semver>`, with the version proposed by gitver. `promote-tst` **refuses the tag unless
     the tagged commit's CI is green**. The image is built if missing and `envs/tst` is bot-committed.
  3. The digest is pre-staged into the Sirrus registry
     (infra 0027 (not carried over)). Copying at PR open, not on
     merge, avoids racing the sync into `ImagePullBackOff`.
  4. A devops PR to `envs/acc` opens. Its body is the acceptance file: changelog, test results, the latest nightly's
     status and the ticket explaining it if red, SBOM, scan results, the keycloak-compatibility check, and a go/no-go
     box.
  5. Merging it tags `acc/<unit>/<semver>` and `acc-<semver>`, then opens the PR to `envs/int`.
  6. Merging that tags `int/<unit>/<semver>` and `int-<semver>`, then opens the PR to `envs/prod` in
     `ctn-deploy-prod`. Every release, hotfixes included, passes `int`.
- **The cross-repository hop.** A GitHub App installed in both organisations opens the prod PR. In
  `ctn-deploy-prod` it may push a branch and open a pull request, never merge one; branch protection enforces that.
  Because the prod PR cannot diff against `int`, its body carries the `int` reference: the `int-<semver>` tag, the
  digests promoted from `envs/int`, and the acceptance file. A check in `ctn-deploy-prod` refuses the PR when its
  digests differ from those in `ctn-deploy`'s `envs/int` at that tag. Values shared by every environment (chart
  versions, the shape of the pool budget) are checked for drift between the two repositories.
- **No deploy on red.** A promotion PR to `envs/acc`, `envs/int` or `envs/prod` is refused while the latest nightly
  is red without a linked `nightly-red` ticket ([TDR-BDI-DEMONSTRATOR-0091](TDR-BDI-DEMONSTRATOR-0091-ci-tiers-and-pr-gating-under-the-current-github-plan.md)).
  There is no override flag: an emergency goes through a hotfix tag, which must itself be green. PR Environments are
  off the ladder and exempt.
- **Tags.** Humans push only `tst/<unit>/<semver>`. Only automation writes `acc/*`, `int/*` and `prod/*`; a
  human-pushed one is ignored with a warning. Hotfixes are tagged from `release/<unit>/<minor>`. Releases come only from commits on `main`
  or on a release branch.
- **Access.** Write access to `ctn-deploy` gives no access to `ctn-deploy-prod`. Each repository grants it only to
  the people who maintain its values; approvers are the only humans who merge promotions.
- **Approval.** Team `ctn-acc-approvers` is CODEOWNER of `envs/acc/**` and `envs/int/**` in `ctn-deploy`;
  `ctn-prod-approvers` of `ctn-deploy-prod`. Members: Léarco and Ramon in both teams; the tester (Shanice) may be added to `ctn-acc-approvers`.
  For acc and int, until the GitHub plan allows enforcement, it is a **soft gate**: the merge workflow checks for an
  approval by a team member, and without one it does not tag, does not open the next PR, and warns loudly.
- **A hard gate before production.** A soft gate is not acceptable for `prod`. Before the first promotion runs
  through `ctn-deploy-prod`, enforced CODEOWNERS review and required checks are on there. That needs the paid GitHub
  plan, which is arranged on the Inlandbase organisation and expected in January 2027, which is why
  `ctn-deploy-prod` lives in that organisation; `ctn-deploy` needs no paid plan. Until then production releases go out the existing way: a manual deploy.
  This is a prod gate in the same sense as the private registry in
  infra 0029 (not carried over).

### Consequences
- **Positive**: every environment's content is a reviewable diff, and rollback is a revert. That holds across a
  schema change only under the backward-compatibility rule of
  [TDR-BDI-DEMONSTRATOR-0089](TDR-BDI-DEMONSTRATOR-0089-helm-charts-replace-kustomize.md), or the exception its changeset names.
- **Negative**: until the plan changes, anyone with write access can bypass the soft gate on acc and int; prod
  stays off this path until the hard gate exists.
- **Neutral**: environment tags are labels; the digest pin is the truth.

## Before Acceptance

This record binds the client on who approves a release. It moves to Accepted only once the client's agreement is
recorded here, next to the deciders.

## Related Documents

- infra 0026 (not carried over)
- infra 0028 (not carried over)
- [TDR-BDI-DEMONSTRATOR-0087](TDR-BDI-DEMONSTRATOR-0087-asr-and-keycloak-are-separate-release-units.md)

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-11-11 | Proposed | From the CI/CD delivery-plan grilling session; recorded under COMP-2178 |
| 2026-11-12 | Proposed | Amended: no `envs/dev`; an `int` hop between acc and prod; deploys refused on red |
| 2026-11-13 | Proposed | Review of PR #1132: approver members named; hard gate before prod in the Inlandbase organisation; client agreement required before acceptance |
| 2026-11-13 | Proposed | Prod split off into `ctn-deploy-prod` in the Inlandbase organisation; cross-repository hop by a GitHub App that cannot merge |
