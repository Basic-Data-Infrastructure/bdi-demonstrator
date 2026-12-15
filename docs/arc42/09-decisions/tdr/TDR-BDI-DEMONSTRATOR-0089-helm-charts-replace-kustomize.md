---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0089: Helm Charts Replace Kustomize; Migrations Run as a Pre-Upgrade Job From the Backend Image

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0089 (`helm-charts-replace-kustomize`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-11-11*  
*Status: Proposed*  
*Deciders: Hartmut Benz, in the CI/CD delivery-plan grilling session of 2026-11-10/11*

## Context and Problem Statement

The environments are Kustomize overlays over Preview's manifests. That layout does not travel to the Sirrus Landing
Zone or to adopters of BDI core. The migrations are a separate `asr-migrations` image, one more image to build, copy,
scan and pin. For Keycloak, the choice is between the Keycloak Operator, a community chart, or our own chart.

## Considered Options

### Option 1: Keep Kustomize
- **Cons**: no packaged, versioned artifact for adopters; per-environment copies keep growing.

### Option 2: Helm charts, with the Keycloak Operator
- **Cons**: an operator and CRD lifecycle per cluster; the team has little and not-good experience with it.

### Option 3: Helm charts, with our own thin Keycloak chart
- **Pros**: the chart is ported from manifests the team already runs (ESO secrets, probes, memory tuning).

## Decision Outcome

**Chosen option**: Option 3.

- **`bdi-asr`**: backend, both portals, ESO `ExternalSecret`s, and routing. Routing renders an `Ingress` (ingress-nginx)
  today, because Gateway API is not enabled on the TSL cluster; `HTTPRoute`s follow once it is. Migrations run from
  the **backend image** in init-and-exit mode, as a Helm `pre-install,pre-upgrade` hook Job (an Argo CD PreSync),
  so schema and code are always the same version and no init container races the replicas. The Liquibase contexts
  are set per environment so a dev seed can never reach a deployed database. The `asr-migrations` image is retired.
- **`bdi-keycloak`**: our own thin chart, ported from `infrastructure/azure-cluster/keycloak/`. No Keycloak Operator.
- Charts are published as OCI artifacts. Per-environment values live in `ctn-deploy` and, for prod, `ctn-deploy-prod`
  ([TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md)).
- The new acc and `int` start on Helm directly. `tst` moves off Kustomize after a parity diff of `kustomize build`
  against `helm template`.
- **Connection pools are set explicitly**, as chart values with explicit defaults, never left to framework defaults:
  the ASR backend's Agroal pool (`min-size`, `max-size`, `acquisition-timeout`), Keycloak's `KC_DB_POOL_INITIAL_SIZE`,
  `KC_DB_POOL_MIN_SIZE` and `KC_DB_POOL_MAX_SIZE` (upstream's default maximum is 100, more than a small Flexible Server
  accepts), and small pools (for example a maximum of 2) for the migration and keycloak-config-cli Jobs. Per
  environment, Σ(replicas × max-size) over everything connecting to that server stays at or below its
  `max_connections` minus a reserve of about 10 for admin sessions; that budget is written down per environment in
  the environment's deploy repository, next to the server's SKU.
- **`database.host` is required** and has no default, so a missing value fails the render instead of pointing at
  another environment's server. Each environment has its own server
  (infra 0026 (not carried over)).
- **`postgres.bundled`** (off by default) runs a Postgres pod inside the release's namespace, for PR Environments
  only.
- **A read-only PostSync smoke Job** ships in both charts
  ([TDR-BDI-DEMONSTRATOR-0091](TDR-BDI-DEMONSTRATOR-0091-ci-tiers-and-pr-gating-under-the-current-github-plan.md)).
- Every chart change is checked with `helm lint`, kubeconform, KubeLinter and `trivy config`, run offline from pinned upstream tool images (the ci-toolbox of
  [TDR-CORE-0086](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0086-every-image-builds-on-a-laptop.md) replaces them once it exists). The chart checks also fail on an unset pool value and on `postgres.bundled` in the `tst`, `acc`, `int` or
  `prod` values.

- **Schema changes stay one release backward compatible.** The goal for every database change is that the previous
  release still runs on the new schema: expand in one release, contract in a later one. Then reverting the digest
  ([TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md)) is always a safe rollback, even though the
  pre-upgrade Job has already moved the schema forward. Two ways out exist for a change that cannot be made
  compatible, and the changeset's PR names which one it takes:
  - a Liquibase changeset with an **explicit rollback, proven by a test** that applies and rolls it back. Rolling
    back the schema becomes part of the revert;
  - a **backup taken immediately before the migration**, restored if the release is reverted. On a Flexible Server
    this is an on-demand backup or point-in-time restore; both restore into a new server, so the revert also points
    `database.host` at it, and data written after the backup is lost. Whether this is available depends on the
    server kind (infra 0026 (not carried over)
    leaves it open) and must be verified there before a change relies on it.

### Consequences
- **Positive**: one artifact per unit for every environment and for adopters; one image fewer.
- **Negative**: the parity diff and the cut-over of `tst` are manual, one-off work.
- **Negative**: pool sizes are one more thing to size per environment; the budget has to be redone when a server's
  SKU or a replica count changes.

## Related Documents

- [TDR-BDI-DEMONSTRATOR-0087](TDR-BDI-DEMONSTRATOR-0087-asr-and-keycloak-are-separate-release-units.md)
- [TDR-BDI-DEMONSTRATOR-0090](TDR-BDI-DEMONSTRATOR-0090-keycloak-realms-configured-by-keycloak-config-cli.md)

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-11-11 | Proposed | From the CI/CD delivery-plan grilling session; recorded under COMP-2178 |
| 2026-11-12 | Proposed | Amended: explicit connection pools and budget; required `database.host`; `postgres.bundled`; PostSync Job |
| 2026-11-13 | Proposed | Review of PR #1132: one-release backward-compatible schema rule, with proven Liquibase rollback or a pre-migration backup as the exceptions; routing, hook, contexts and chart-check tooling matched to the built charts |
