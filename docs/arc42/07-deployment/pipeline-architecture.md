---
status: Published
lastUpdate: 2026-12-08
---

# CI/CD and Pipeline Architecture

> Copied verbatim from the CNCL-BDI repository, Inlandbase arc42 `07-deployment/pipeline-architecture`, on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this document is maintained in the BDI demonstrator.

This document describes the current build, test, and release flow for the BDI monorepo and the Demonstrator Association Register. It records the as-built workflow, not a future-state proposal. The original tender requirements and initial proposals are preserved in the historical pipeline briefing (CNCL-BDI Inlandbase docs, not carried over).

## Repository and build model

The repository contains Core, Marketplace, and Demonstrator-owned modules. Their ownership boundaries are documented in [TDR-BDI-DEMONSTRATOR-0100](../09-decisions/tdr/TDR-BDI-DEMONSTRATOR-0100-ontvlechting-package-mapping-and-module-boundaries.md). The root Maven reactor and wrapper build the Java modules together; the deployable ASR service and both portals are separate Quarkus applications.

- **Backend:** Quarkus on Java 25 with PostgreSQL and Keycloak. The root `./mvnw verify` runs the reactor; the service's database integration tier uses Testcontainers.
- **Portals:** separate Vue 3 + TypeScript SPAs served by Quarkus BFFs. Quinoa runs the frontend install, lint, Vitest, and Vite build inside each portal's Maven verification.
- **Images:** Jib builds the ASR service, participant portal, admin portal, and Keycloak OCI images. The release procedure publishes multi-platform images to the Demonstrator Azure Container Registry.
- **Infrastructure and deployment:** OpenTofu declares Azure resources; Helm charts and `demonstrator-deploy/` values describe the applications and their per-environment image digests. Argo CD reconciles those manifests on the AKS estate.

See the Deployment View (CNCL-BDI Inlandbase docs, not carried over), [ASR deployment procedures](asr-deployment-procedures.md), and [deployable components and SBOM catalog](asr-deployable-components-and-sbom.md) for the corresponding system, operator, and supply-chain details.

## Continuous integration

GitHub Actions runs path-scoped checks on pull requests and pushes to `main`. These workflows validate changes; they do not automatically build, push, or deploy the ASR release images.

| Area | Workflow | Current responsibility |
|---|---|---|
| ASR service | [`asr-service-ci.yml`](../../../.github/workflows/asr-service-ci.yml) | Maven build and tests, including the database Testcontainers tier; formatting and report-only security checks. The real-browser Playwright tier is not run in this workflow. |
| Participant portal | [`asr-participant-portal-ci.yml`](../../../.github/workflows/asr-participant-portal-ci.yml) | Root-reactor Maven verification, including Quinoa frontend checks and tests. |
| Admin portal | [`asr-admin-portal-ci.yml`](../../../.github/workflows/asr-admin-portal-ci.yml) | Root-reactor Maven verification, including Quinoa frontend checks and tests. |
| Test automation | [`test-automation-check.yml`](../../../.github/workflows/test-automation-check.yml) | TypeScript type-checking and ESLint for the Playwright suite; does not launch a browser. |
| Charts and release tooling | [`chart-checks.yml`](../../../.github/workflows/chart-checks.yml), [`bats.yml`](../../../.github/workflows/bats.yml) | Helm chart checks and shell-level release/SBOM regression tests. |
| Reactor build | [`laptop-build.yml`](../../../.github/workflows/laptop-build.yml) | Guard that the repository's documented clean-machine Maven/image build remains reproducible. |

The real-browser suite and deployed-environment checks have separate workflows; see the [workflow directory](../../../.github/workflows/) for their triggers and current scope. The complete test-tier and ownership policy is in Core's [test strategy](../../../bdi-core/docs/arc42/09-decisions/00023-test-strategy.md).

## Release and promotion

An operator runs [`release.sh`](../../../release.sh) according to the root [release checklist](../../../RELEASE.md) and the [deployment procedures](asr-deployment-procedures.md). A deploy builds and pushes images, then records their immutable digests in a release commit on `main`; Argo CD deploys the pinned digests. Promotion follows the configured `dev → tst → preview → acc` ladder, preserving the same image digests between environments.

The current deployment procedure has no production environment. A release to `dev` is the build step; subsequent promotions use the preceding environment as their source. A production rollout is not part of this as-built pipeline.

For versioned releases, the release process generates Maven, npm, and deployed-image SBOMs and vulnerability reports, then publishes the release catalog and attestation artifacts. The [SBOM catalog](asr-deployable-components-and-sbom.md) is the source for component and artifact details.

## Scope of the archived tender brief

The archived tender brief retains the original procurement requirements, including coverage, portability, and security aspirations, alongside its obsolete proposed toolchain and deployment assumptions. Those requirements may inform future planning, but they do not assert that every proposed gate or platform is implemented today. The current workflow definitions and linked owner documentation govern the as-built system.