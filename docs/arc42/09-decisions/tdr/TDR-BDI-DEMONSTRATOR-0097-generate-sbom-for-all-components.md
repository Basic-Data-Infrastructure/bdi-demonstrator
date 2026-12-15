---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0097: Generate CycloneDX SBOM and Deployable Catalog for All Platform Components

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0097 (`generate-sbom-for-all-components`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-11-19*  
*Status: Proposed*  
*Deciders: Junie, Developer*

## Context and Problem Statement

The Connected Trade Network (CTN) and Association Register (ASR) operate in a federated data infrastructure ecosystem under European Union NIS2 Directive obligations (implemented in the Netherlands via the *Cyberbeveiligingswet*, Cbw). Under NIS2 Article 21(2)(d), supply-chain security assessments require operators and participants to maintain transparent, verifiable inventories of all third-party software dependencies and runtime components.

Historically, dependency SBOM generation was only partially configured for `asr-service` via Maven profiles, while portal frontend NPM packages, Keycloak extensions, and upstream container runtimes (PostgreSQL, Keycloak) lacked a unified, reproducible generation mechanism for local developers, security audits, and CI/CD pipelines. Furthermore, auditors and participants required a formal, human-readable Software Supply Chain Attestation & Component Catalog linking each deployable to its respective CycloneDX SBOM and cryptographic checksums.

We need a standardized script and strategy to generate Software Bill of Materials (SBOM) artifacts across all platform components (backend, frontends, database, and Keycloak) in the industry-standard CycloneDX format, alongside an automated Markdown-to-PDF pipeline that produces a formal supply-chain catalog.

## Considered Options

### Option 1: Native Build Tooling with Container Scanning Integration and Marp PDF Pipeline
- **Description**: Use native build tools (`cyclonedx-maven-plugin` via `./mvnw` for Java modules and `@cyclonedx/cyclonedx-npm` for WebUI packages, Trivy for the yarn-managed `keycloak-theme`), combined with Trivy or Syft for container runtime image layers (PostgreSQL and Keycloak). Centralize outputs into `dist/sbom/` with a SemVer-tagged manifest (`manifest.json`). Author a version-controlled component catalog in `docs/arc42/07-deployment/asr-deployable-components-and-sbom.md` compiled to PDF via Marp CLI (`scripts/render-deployable-doc.sh`).
- **Pros**:
  - Leverages exact build-time dependency resolution without relying on heuristics.
  - Reproducible on developer laptops with standard repository tooling (`./mvnw`, Node).
  - Integrates seamlessly with existing CI pipelines (such as Trivy scanning used in `visibility-dashboard-deploy.yml`).
  - Supports offline / container-less runs via flags (e.g. `--skip-containers`).
  - Produces both machine-readable SBOMs (CycloneDX 1.5 JSON) and an audit-ready PDF document with SHA-256 integrity verification.
- **Cons**:
  - Requires Node/npm for frontend WebUI scanning and Trivy, Syft or a Docker/Podman runtime (for containerised Trivy) for container image inspection.

### Option 2: Monolithic Unified Scanner (Filesystem & Image Scan Only)
- **Description**: Run a single external binary (such as `syft dir:.` or `trivy fs .`) across the entire repository without invoking Maven or NPM plugins.
- **Pros**:
  - Single binary execution.
- **Cons**:
  - May miss transitive dependencies resolved specifically by Maven profiles or multi-module POMs.
  - Produces a single opaque blob rather than modular, per-deployable component SBOMs required for granular attestation.

## Decision Outcome

**Chosen option**: **Option 1: Native Build Tooling with Container Scanning Integration and Marp PDF Pipeline** via `scripts/generate-sbom.sh` and `scripts/render-deployable-doc.sh`.

### Rationale
Native build plugins provide the highest fidelity for application-level dependencies by querying Maven's dependency tree and npm's exact package lockfiles. For runtime container images (PostgreSQL and Keycloak), Trivy / Syft scans extract operating system packages and base image vulnerabilities. Centralizing output into `dist/sbom/` with SemVer-tagged filenames and SHA-256 checksums in `manifest.json` enables automated verification. An automated rendering script (`scripts/render-deployable-doc.sh`) compiles the arc42 deployment catalog into a standalone PDF attestation document (`dist/bdi-asr-deployable-components-and-sbom.pdf`), with a `--sync` / `--sync-only` option that dynamically synchronizes embedded Markdown tables and SHA-256 hashes directly from `dist/sbom/manifest.json`.

### Key Outputs and Artifacts

| Component | Target Artifact | Generator / Tool | Output File (`dist/sbom/`) |
|---|---|---|---|
| `asr-service` (Backend) | Maven Dependencies | `cyclonedx-maven-plugin` via `./mvnw` | `asr-service-<SEMVER>.cdx.json` |
| `asr-admin-portal` (BFF) | Quarkus Maven Dependencies | `cyclonedx-maven-plugin` via `./mvnw` | `asr-admin-portal-backend-<SEMVER>.cdx.json` |
| `asr-admin-portal` (WebUI) | NPM Packages | `@cyclonedx/cyclonedx-npm` | `asr-admin-portal-frontend-<SEMVER>.cdx.json` |
| `asr-participant-portal` (BFF) | Quarkus Maven Dependencies | `cyclonedx-maven-plugin` via `./mvnw` | `asr-participant-portal-backend-<SEMVER>.cdx.json` |
| `asr-participant-portal` (WebUI) | NPM Packages | `@cyclonedx/cyclonedx-npm` | `asr-participant-portal-frontend-<SEMVER>.cdx.json` |
| `keycloak-theme` (IAM Theme Backend) | Maven Dependencies | `cyclonedx-maven-plugin` via `./mvnw` | `keycloak-theme-backend-<SEMVER>.cdx.json` |
| `keycloak-theme` (IAM Theme Frontend) | Keycloakify NPM Packages (yarn) | Trivy (`trivy fs` on `package.json` + `yarn.lock`; `cyclonedx-npm` reads only an npm lockfile) | `keycloak-theme-frontend-<SEMVER>.cdx.json` |
| `visibility-dashboard` (WebUI) | NPM Packages | `@cyclonedx/cyclonedx-npm` | `visibility-dashboard-frontend-<SEMVER>.cdx.json` |
| `bdi/keycloak` (IAM) | Deployed container image, by digest | `trivy` / `syft` (or Docker-wrapped Trivy) | `keycloak-iam-container-<SEMVER>.cdx.json` |
| `bdi/asr`, `bdi/asr-frontend`, `bdi/asr-admin-portal` | Deployed container images, by digest | `trivy` / `syft` (or Docker-wrapped Trivy) | one container SBOM per image |
| Platform Manifest | Summary Index & SHA-256 Hashes | `generate-sbom.sh` | `manifest.json` |
| Supply Chain Catalog (PDF) | Attestation & Framework Summary | `render-deployable-doc.sh` (Marp) | `dist/bdi-asr-deployable-components-and-sbom.pdf` |

### An SBOM describes what was deployed, never what was meant

An SBOM with a valid hash over a component that is not in the release is worse than no SBOM: it undermines trust in
the whole set. The release pipeline stays as it is (RELEASE.md (CNCL-BDI `RELEASE.md`)); the SBOM follows what it
produces, not the other way round.

- **Maven component versions are the built `<revision>`.** `release.sh` builds the images without `-Drevision`, so the
  jars inside a `1.0.0` release are `1.0.0-SNAPSHOT`. The Maven SBOMs record that same `<revision>` from the root
  `pom.xml`; the release version `<SEMVER>` appears only in the file name and the SBOM metadata, never as a component
  version. `generate-sbom.sh` must not pass `-Drevision=<SEMVER>` to the CycloneDX plugin.
- **Container SBOMs scan the deployed images by digest.** The subject is `bdi/<image>@sha256:…`, the digest the release
  commit pinned and `release.sh` tagged as `<SEMVER>` in ACR, not an upstream base image such as
  `quay.io/keycloak/keycloak`. The digests are read from git at the release tag
  (`v<SEMVER>:ctn-deploy/envs/dev/asr.values.yaml` and `keycloak.values.yaml`), not resolved from the ACR version
  tag: git is the reviewed record of what ran. The mutable image tag beside the digest (`26.8.2-1.0.0-SNAPSHOT`) is
  not the image's identity and is not used.
- **PostgreSQL has no container SBOM.** No environment runs a PostgreSQL container; every stack uses the Azure Database
  for PostgreSQL Flexible Server at the `postgres_version` of `infrastructure/azure-bootstrap/modules/spoke/variables.tf`.
  The catalog lists it as a managed service with that major version, without an SBOM or hash. The `postgres` image
  used by local Quarkus Dev Services is not a deployable.
- **Only a release tag renders without DRAFT.** `scripts/sbom-version.sh` derives the catalog's version from git at
  render time: a clean checkout of tag `vX.Y.Z` is release `X.Y.Z`; any other checkout renders with a DRAFT watermark
  and the version `<last tag>+<commits since>`, with `.dirty` for uncommitted changes (`0.0.0+<n>` with no reachable
  tag). `--version` names the SBOM files and the manifest version that `--sync` writes into the tracked catalog, but the
  rendered PDF takes its version and watermark from git alone, so a catalog rendered before the tag exists cannot pass
  for a release. On a clean release checkout, a `--version` or manifest of any other version fails the run.
- **Deployed images are gated on Trivy.** Each of the four deployed images is also scanned with
  `trivy image --scanners vuln` (a local `trivy`, else `aquasec/trivy:latest` through Docker or Podman) into
  `<image>-container-<version>.vuln.json`, hashed in the manifest and summarised in the catalog. Any CRITICAL finding,
  or a scan that cannot run, fails `generate-sbom.sh` before the catalog is synchronised or rendered. On a release
  checkout, an image that cannot be resolved or a missing scanner fails it too.

### Consequences
- **Positive**:
  - Every SBOM hash covers an artifact that is in the release; the SNAPSHOT component versions are stated, not hidden.
  - Complete, verifiable supply-chain transparency satisfying NIS2 Article 21(2)(d).
  - Self-contained CLI execution via `scripts/generate-sbom.sh` and `scripts/render-deployable-doc.sh`.
  - Standardized CycloneDX 1.5 JSON output compatible with dependency vulnerability management platforms (e.g. Dependency-Track, Trivy, DefectDojo).
  - Version-controlled Markdown source in `docs/arc42/07-deployment/` compiled to a clean PDF attestation.
- **Negative**:
  - Container scanning uses a local `trivy` or `syft` when installed, otherwise Trivy run in a container through Docker (if the daemon is up) or Podman; when none of these is available the container scans are skipped with a warning.
  - Container scanning needs pull access to ACR (`az acr login`) and a fetched release tag.
  - The Maven SBOMs show `-SNAPSHOT` component versions under a release file name for as long as `release.sh` builds
    without `-Drevision`; this is truthful, but a reviewer must read it as the built version, not as an error.
- **Neutral**:
  - `dist/sbom/` and generated PDFs under `dist/` are build artifacts and excluded from Git tracking via `.gitignore`.

## Implementation Plan

1. **Phase 1**: Provide `scripts/generate-sbom.sh` with options for SemVer tagging, output directory selection, and component skipping (`--skip-containers`, `--skip-maven`, `--skip-npm`).
2. **Phase 2**: Author `docs/arc42/07-deployment/asr-deployable-components-and-sbom.md` and provide `scripts/render-deployable-doc.sh` to compile to PDF using Marp CLI after validating `manifest.json` checksums.
3. **Phase 3**: Incorporate SBOM generation and PDF attestation rendering into release pipelines alongside Trivy vulnerability scanning.
4. **Phase 4**: Archive SBOM artifacts and the compiled PDF in release bundles and attach them to supply-chain compliance attestations for participants.

## Related Documents

- Deployable Components and SBOM Catalog (CNCL-BDI Inlandbase docs, not carried over)
- NIS2 Compliance Architecture Mapping (CNCL-BDI Inlandbase docs, not carried over)
- [ADR-00002: Define a Preferred Stack](../../../../bdi-core/docs/arc42/09-decisions/00002-define-a-preferred-stack.md)
- [ADR-00028: ASR Portal Frontend Stack](../../../../bdi-core/docs/arc42/09-decisions/00028-asr-portal-frontend-stack.md)
- [ADR-00033: Split Admin and Participant Portals and Realms](../../../../bdi-core/docs/arc42/09-decisions/00033-split-admin-and-participant-portals-and-realms.md)
- [TDR-CORE-0082: Portal Design Tokens on Tailwind's Scale](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md)
- [TDR-CORE-0086: Every Image Builds on a Laptop](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0086-every-image-builds-on-a-laptop.md)
- [TDR-BDI-DEMONSTRATOR-0087: ASR and Keycloak are Separate Release Units](TDR-BDI-DEMONSTRATOR-0087-asr-and-keycloak-are-separate-release-units.md)
- [TDR-BDI-DEMONSTRATOR-0091: CI Tiers and PR Gating](TDR-BDI-DEMONSTRATOR-0091-ci-tiers-and-pr-gating-under-the-current-github-plan.md)

## Status History

| Date | Status | Notes |
|---|---|---|
| 2026-11-19 | Proposed | Initial proposal drafted via grill-with-docs session and extended with deployable catalog & PDF pipeline |
| 2026-11-20 | Proposed | Release 1.0.0 review: SBOMs describe what was deployed — built `<revision>` for Maven components, deployed digests read from git at the release tag for containers, no PostgreSQL container SBOM (managed Flexible Server) |
| 2026-11-23 | Proposed | DRAFT watermark and `+<n>` version on every checkout except a clean release tag |

*Status flow: `Proposed → Accepted → Reviewed → Approved` (or `Rejected`). A superseded TDR keeps its file; only its status changes to `Superseded by TDR-NNNN`.*
