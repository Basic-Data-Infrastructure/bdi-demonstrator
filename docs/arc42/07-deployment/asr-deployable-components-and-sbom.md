---
marp: true
theme: default
paginate: true
backgroundColor: #ffffff
header: "BDI / ASR — Deployable Components & SBOM Catalog (NIS2 Supply-Chain Attestation)"
footer: "Basic Data Infrastructure — Software Supply Chain Attestation (CycloneDX 1.5)"
style: |
  section {
    font-size: 18px;
    padding: 32px 48px;
    line-height: 1.45;
  }
  table {
    font-size: 14px;
    width: 100%;
    border-collapse: collapse;
  }
  th, td {
    padding: 6px 10px;
  }
  th {
    background-color: #f1f5f9;
  }
  h1 {
    font-size: 28px;
    color: #0f172a;
    margin-bottom: 12px;
  }
  h2 {
    font-size: 22px;
    color: #1e293b;
    margin-bottom: 10px;
    border-bottom: 2px solid #e2e8f0;
    padding-bottom: 4px;
  }
  h3 {
    font-size: 17px;
    color: #334155;
    margin-bottom: 6px;
  }
  code {
    background-color: #f1f5f9;
    color: #0f172a;
    font-size: 13px;
    padding: 2px 4px;
    border-radius: 4px;
  }
  .lead {
    font-size: 20px;
    color: #475569;
  }
  .tag {
    display: inline-block;
    padding: 2px 8px;
    border-radius: 4px;
    font-size: 12px;
    font-weight: 600;
  }
  .tag-backend { background-color: #e0f2fe; color: #0369a1; }
  .tag-frontend { background-color: #fef3c7; color: #b45309; }
  .tag-infra { background-color: #f3e8ff; color: #7e22ce; }
  /* render-deployable-doc.sh adds class: draft unless it renders a clean checkout of a release tag.
     !important: the backgroundColor directive writes an inline background-image: none on every slide. */
  section.draft {
    background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='1200' height='700'><text x='600' y='350' text-anchor='middle' dominant-baseline='middle' transform='rotate(-28 600 350)' font-family='Helvetica, Arial, sans-serif' font-size='300' font-weight='700' fill='rgb(220,38,38)' fill-opacity='0.13'>DRAFT</text></svg>") !important;
    background-repeat: no-repeat;
    background-position: center;
    background-size: 90% auto;
  }
---

# Basic Data Infrastructure (BDI)

> Copied verbatim from the CNCL-BDI repository, Inlandbase arc42 `07-deployment/asr-deployable-components-and-sbom`, on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this document is maintained in the BDI demonstrator.
## Association Register (ASR) — Deployables & SBOM Catalog

**Document Role**: Software Supply Chain Attestation & Component Catalog  
**Regulatory Scope**: EU NIS2 Directive (Art. 21(2)(d)) / Dutch *Cyberbeveiligingswet* (Cbw)  
**Standard**: CycloneDX 1.5 JSON Bill of Materials  
**Decision Authority**: [TDR-BDI-DEMONSTRATOR-0097](../09-decisions/tdr/TDR-BDI-DEMONSTRATOR-0097-generate-sbom-for-all-components.md)<br>
**Date**: 2026-11-20 | **Version**: SemVer 1.0.0

---

## 1. Executive Summary & Compliance Context

The Basic Data Infrastructure (BDI) Association Register (ASR) is a federated identity and onboarding platform for transport and logistics organisations. Under European Union **NIS2 Directive (Article 21(2)(d))** and the Dutch **Cyberbeveiligingswet (Cbw)**, essential and important entities must establish and maintain verifiable software supply chain security measures.

### Supply Chain Security Objectives
- **Complete Inventory**: Exhaustive catalog of all deployed services, frontends, identity engines, and data stores.
- **Machine-Readable SBOMs**: CycloneDX 1.5 JSON manifests capturing direct and transitive dependencies.
- **Cryptographic Auditability**: SHA-256 integrity verification across all build artifacts.
- **Version Traceability**: SBOM filenames use the platform release version; Maven components retain their built revision and container SBOMs identify deployed images by digest.

For release 1.0.0, Maven components report the built pom revision `1.0.0-SNAPSHOT`; `1.0.0` is used in the SBOM filenames and release metadata. Container SBOMs describe the deployed image digests pinned at the release tag.

---

## 2. Multi-Tier Deployables Architecture

```
                    ┌───────────────────────────────────────────────┐
                    │          Client Web Browsers / SPAs           │
                    └───────────────┬───────────────────────────────┘
                                    │ HTTPS (OIDC Session)
                    ┌───────────────┴───────────────────────────────┐
                    │               Reverse Proxy / Ingress          │
                    └───┬───────────────────────┬─────────────────┬─┘
                        │                       │                 │
        ┌───────────────▼────────┐  ┌───────────▼────────────┐    │
        │   ASR Admin Portal     │  │ ASR Participant Portal │    │
        │ (Quarkus BFF + Vue 3)  │  │ (Quarkus BFF + Vue 3)  │    │
        └───────────────┬────────┘  └───────────┬────────────┘    │
                        │                       │                 │
                        └───────────┬───────────┘                 │
                                    │ REST (JWT)                  │
                        ┌───────────▼────────────┐                │
                        │   ASR Core Backend     │                │
                        │   (Quarkus / Java 25)  │                │
                        └───────────┬────────────┘                │
                                    │                             │
        ┌───────────────────────────┴───────────────┐             │
        │ SQL (TLS)                                 │ OIDC Tokens │
┌───────▼─────────────────┐                 ┌───────▼─────────────▼─┐
│ Azure Database for      │                 │ Keycloak 26 IAM Engine│
│ PostgreSQL Flexible Svr │                 │ (Theme JAR + ReactUI) │
└─────────────────────────┘                 └───────────────────────┘
```

---

## 3. Core Backend Service (`asr-service`)

<span class="tag tag-backend">Backend REST API</span> <span class="tag tag-infra">OCI Deployable</span>

The central domain service providing REST endpoints, participant onboarding, federation logic, verification workflows, and database persistence.

### Curated Framework Stack

| Layer / Role | Technology & Framework | Version | Purpose |
|---|---|---|---|
| Language & Runtime | Java (OpenJDK LTS) | 25 | High-performance modern Java platform |
| Application Framework | Quarkus | 3.36.x | Supersonic Subatomic Java Framework |
| HTTP & REST Engine | RESTEasy Reactive | 3.36.x | Non-blocking reactive RESTful API layer |
| Object Mapping | Jackson (quarkus-resteasy-reactive-jackson) | 2.21.x | JSON serialization and deserialization |
| Persistence & ORM | Hibernate ORM with Panache | 7.3.x | Reactive / Active Record data mapping |
| Database Migration | Liquibase Database Migrations (`quarkus-liquibase`) | 4.33.x | Version-controlled schema migrations |
| Security & Identity | SmallRye JWT / Quarkus OIDC | 3.36.x | Token verification and RBAC enforcement |
| OpenAPI Specification | SmallRye OpenAPI (Swagger-UI) | 3.36.x | API schema generation and documentation |

### CycloneDX SBOM Artifact
- **Relative Path**: `dist/sbom/asr-service-1.0.0.cdx.json`
- **SHA-256 Checksum**: `0577fc9a4e37ea26479d6bb6e3f22923a3041e105d49f7d119533b045980e6b4`
- **File Size**: `628,083 bytes` (613 KB)

---

## 4. Admin Portal (`asr-admin-portal`)

<span class="tag tag-frontend">Vue 3 SPA</span> <span class="tag tag-backend">Quarkus BFF</span> <span class="tag tag-infra">OCI Deployable</span>

Administrative console for association staff to manage onboarding requests, participant verifications, certificates, and system configuration.

### Curated Framework Stack

| Layer / Role | Technology & Framework | Version | Purpose |
|---|---|---|---|
| BFF Runtime | Quarkus + Java 25 | 3.36.x | Backend-for-Frontend with OIDC session handling |
| SPA Integration | Quinoa (`io.quarkiverse.quinoa`) | 2.8.x | Single-artifact bundling of Vite UI with Quarkus |
| UI Framework | Vue.js (Composition API) | 3.5.x | Reactive component-driven user interface |
| Build Tool | Vite | 6.x | Fast ESM module bundling and HMR |
| Language | TypeScript | 5.8.x | Static typing for enterprise UI logic |
| Design System | Tailwind CSS + Shared Tokens | 4.3.x | Utility-first styling ([TDR-CORE-0082](../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md)) |
| State Management | Pinia | 2.3.x | Type-safe centralized state management |
| Routing | Vue Router | 4.5.x | Client-side client navigation and route guards |

### CycloneDX SBOM Artifacts
- **BFF Backend SBOM**: `dist/sbom/asr-admin-portal-backend-1.0.0.cdx.json` (374,479 bytes)
  - `SHA-256`: `a1ef72e1c5f9a8f567dea03c29fd6d7e6f7a32fc07a3e817a808230c02592a59`
- **WebUI Frontend SBOM**: `dist/sbom/asr-admin-portal-frontend-1.0.0.cdx.json` (1,049,351 bytes)
  - `SHA-256`: `fbe501f9c532dac1b12dee132fa8dba045576dddf9136333bb3642c7e2d6d1ec`

---

## 5. Participant Portal (`asr-participant-portal`)

<span class="tag tag-frontend">Vue 3 SPA</span> <span class="tag tag-backend">Quarkus BFF</span> <span class="tag tag-infra">OCI Deployable</span>

Self-service portal for transport and logistics organisations applying for association membership, managing organizational identity, and certificates.

### Curated Framework Stack

| Layer / Role | Technology & Framework | Version | Purpose |
|---|---|---|---|
| BFF Runtime | Quarkus + Java 25 | 3.36.x | Secure session and identity token mediation |
| SPA Integration | Quinoa (`io.quarkiverse.quinoa`) | 2.8.x | Single-artifact bundling of Vite UI with Quarkus |
| UI Framework | Vue.js (Composition API) | 3.5.x | Reactive client-side application |
| Build Tool | Vite | 6.x | Frontend build and bundling pipeline |
| Language | TypeScript | 5.8.x | Static typing and interface contracts |
| Design System | Tailwind CSS + Shared Tokens | 4.3.x | Design tokens and responsive layouts |
| State Management | Pinia | 2.3.x | Reactive store for intake and applicant state |
| Routing | Vue Router | 4.5.x | Navigation flow and onboarding wizard steps |

### CycloneDX SBOM Artifacts
- **BFF Backend SBOM**: `dist/sbom/asr-participant-portal-backend-1.0.0.cdx.json` (374,503 bytes)
  - `SHA-256`: `cba92d8f3761944c138a6023b6a22bcc545fcde97f786bc8db5aeef90c603766`
- **WebUI Frontend SBOM**: `dist/sbom/asr-participant-portal-frontend-1.0.0.cdx.json` (1,065,947 bytes)
  - `SHA-256`: `71b8bd0981bad0139347807ebd0f1aee358ebe7fefaf7c05db13b9e1fded6e6f`

---

<style scoped>table { font-size: 0.55em; } td, th { padding: 2px 6px; } ul, p { font-size: 0.8em; }</style>

## 6. Keycloak IAM & Theme Extension (`keycloak-theme`)

<span class="tag tag-infra">IAM Engine</span> <span class="tag tag-frontend">Keycloakify Theme</span> <span class="tag tag-backend">Theme JAR</span>

Identity and Access Management engine providing OIDC authentication, federation with external identity providers (eHerkenning, iSHARE), and custom branded themes.

### Curated Framework Stack

| Layer / Role | Technology & Framework | Version | Purpose |
|---|---|---|---|
| IAM Core Runtime | Keycloak (Quarkus Distribution) | 26.8.x | OpenID Connect / OAuth 2.0 Identity Provider |
| Theme Generator | Keycloakify (`keycloakify`) | 11.x | React-to-FreeMarker theme compilation pipeline |
| UI Runtime | React & React-DOM | 18.3.x | Component runtime for Keycloak login pages |
| Theme Packaging | Maven Keycloak Theme Extension | 1.0.x | JAR distribution deployed to Keycloak `providers/` |
| Container Image | `bdi/keycloak@sha256:bf9157a80c13bc0e3d01b2aee60bfc72916b00b4c1b660fa74592a3603c5c982` | Release-pinned digest | Deployed Keycloak image including the custom theme and providers |

### CycloneDX SBOM Artifacts
- **Theme Backend JAR SBOM**: `dist/sbom/keycloak-theme-backend-1.0.0.cdx.json` (2,645 bytes)
  - `SHA-256`: `81faf382b2231438278b2ea9def7f67396aa2a679c64d48212e0a1a1f756a720`
- **Theme Frontend WebUI SBOM**: `dist/sbom/keycloak-theme-frontend-1.0.0.cdx.json` (1,631,247 bytes)
  - `SHA-256`: `fc70936460b01683a4bea3c27c862576e31add7d07af9c636760ed173f23280d`
- **Keycloak Container (deployed) SBOM**: `dist/sbom/keycloak-iam-container-1.0.0.cdx.json` (776,693 bytes)
  - `SHA-256`: `1654e00f0fca37582e4b584484516d281c00036d72b564ba75ac5333608ec195`

---

## 7. PostgreSQL Database & Visibility Dashboard

### PostgreSQL Relational Database (Azure Database for PostgreSQL Flexible Server)
<span class="tag tag-infra">Database Tier</span>

- **Role**: Primary ACID relational data store for ASR domain entities and Keycloak IAM schemas.
- **Runtimes & Packages**: PostgreSQL 16.x on Azure Database for PostgreSQL Flexible Server (managed service).
- **SBOM**: Not applicable; this is a managed database service, not a deployed PostgreSQL container image. No container SBOM or image hash is claimed.

### Visibility Dashboard (`visibility-dashboard`)
<span class="tag tag-frontend">Observability WebUI</span>

- **Role**: Operational observability and analytics frontend for transaction tracking and onboarding insights.
- **Frameworks**: Node.js, React 18, TypeScript 5.x, Vite 5.x.
- **Frontend SBOM**: `dist/sbom/visibility-dashboard-frontend-1.0.0.cdx.json` (817,711 bytes)
  - `SHA-256`: `b9385189b89f2a8a85818f1f07264145a21b1cb2936caa834e5485c9493386b9`

---

## 8. Platform Frameworks Master Summary

| Framework / Tool | Version | Ecosystem | Architectural Role | Used In |
|---|---|---|---|---|
| **Java (LTS)** | 25 | Java SE | Primary backend programming language | `asr-service`, BFF portals |
| **Quarkus** | 3.36.x | Java EE / MicroProfile | Core microservice & BFF framework | All Java deployables |
| **Vue.js** | 3.5.x | JavaScript / TypeScript | Client-side reactive SPA framework | Admin & Participant Portals |
| **Quinoa** | 2.8.x | Quarkus Extension | Single-deployment BFF-to-SPA bridge | Admin & Participant Portals |
| **Vite** | 6.x | Node.js | Frontend build tool and asset bundler | All frontend SPAs |
| **Tailwind CSS** | 4.3.x | CSS / Design Tokens | Responsive UI styling and design system | Portals, Shared UI |
| **TypeScript** | 5.8.x | JavaScript | Type safety across client applications | All frontend SPAs |
| **Keycloak** | 26.8.x | Identity / OIDC | Identity Provider and federation engine | `keycloak` service |
| **Keycloakify** | 11.x | React / FreeMarker | Custom branded theme generation | `keycloak-theme` |
| **PostgreSQL** | 16.x | Managed RDBMS | Persistent relational database storage | Azure Database for PostgreSQL Flexible Server |

---

<style scoped>table { font-size: 0.5em; } td, th { padding: 2px 6px; } p { margin: 0.2em 0; }</style>

## 9. CycloneDX SBOM Inventory & Integrity Matrix

All SBOM files are generated in standard **CycloneDX 1.5 JSON** format and located under `dist/sbom/`.

| Component / Subsystem | Artifact Filename (`dist/sbom/`) | Size (Bytes) | SHA-256 Checksum |
|---|---|---|---|
| ASR Core Service | `asr-service-1.0.0.cdx.json` | 628,083 | `0577fc9a4e37ea26479d6bb6e3f22923a3041e105d49f7d119533b045980e6b4` |
| Admin Portal (Backend) | `asr-admin-portal-backend-1.0.0.cdx.json` | 374,479 | `a1ef72e1c5f9a8f567dea03c29fd6d7e6f7a32fc07a3e817a808230c02592a59` |
| Admin Portal (WebUI) | `asr-admin-portal-frontend-1.0.0.cdx.json` | 1,049,351 | `fbe501f9c532dac1b12dee132fa8dba045576dddf9136333bb3642c7e2d6d1ec` |
| Participant Portal (Backend) | `asr-participant-portal-backend-1.0.0.cdx.json` | 374,503 | `cba92d8f3761944c138a6023b6a22bcc545fcde97f786bc8db5aeef90c603766` |
| Participant Portal (WebUI) | `asr-participant-portal-frontend-1.0.0.cdx.json` | 1,065,947 | `71b8bd0981bad0139347807ebd0f1aee358ebe7fefaf7c05db13b9e1fded6e6f` |
| Keycloak Theme (Backend) | `keycloak-theme-backend-1.0.0.cdx.json` | 2,645 | `81faf382b2231438278b2ea9def7f67396aa2a679c64d48212e0a1a1f756a720` |
| Keycloak Theme (WebUI) | `keycloak-theme-frontend-1.0.0.cdx.json` | 1,631,247 | `fc70936460b01683a4bea3c27c862576e31add7d07af9c636760ed173f23280d` |
| ASR Core Service (deployed container) | `asr-service-container-1.0.0.cdx.json` | 742,694 | `9b23f5cb3397dd26a490bf7c8592a40f50951eaed6f7d75dc1b81af08d8c19c7` |
| Participant Portal (deployed container) | `asr-participant-portal-container-1.0.0.cdx.json` | 618,606 | `f3c8058ae4c0e9086720a73ee25a75adc8d81b73b544da04f033b07947740bf9` |
| Admin Portal (deployed container) | `asr-admin-portal-container-1.0.0.cdx.json` | 618,646 | `42d8936f24e134f4c937fadebfb8c0aa56cf2d40281be913b60bc3ceb54b904c` |
| Visibility Dashboard (WebUI) | `visibility-dashboard-frontend-1.0.0.cdx.json` | 817,711 | `b9385189b89f2a8a85818f1f07264145a21b1cb2936caa834e5485c9493386b9` |
| Keycloak Container (deployed) | `keycloak-iam-container-1.0.0.cdx.json` | 776,693 | `1654e00f0fca37582e4b584484516d281c00036d72b564ba75ac5333608ec195` |

---

<style scoped>table { font-size: 0.5em; width: 100%; } table code { font-size: 1em; } td, th { padding: 3px 6px; } p { font-size: 0.8em; }</style>

### Container Vulnerability Scan (Trivy)

`generate-sbom.sh` scans every deployed image with Trivy (`--scanners vuln`) and fails when any image has a CRITICAL finding, so a catalog rendered by it lists none. The counts below are filled in from `dist/sbom/manifest.json` by the sync step.

| Deployed Image | Report (`dist/sbom/`) | Critical | High | Medium | Low |
|---|---|---|---|---|---|
| — | No scan recorded yet | — | — | — | — |

---

<style scoped>pre { font-size: 0.55em; margin: 0.2em 0; } p, li { font-size: 0.75em; } h3 { margin: 0.2em 0; }</style>

## 10. Audit Verification & Generation Pipeline

### Automated Reproduction & Build Commands

1. **Generate All Component SBOMs & Sync Document**:
   ```bash
   az acr login --name cnclbdidashacr
   ./scripts/generate-sbom.sh --version 1.0.0 --render
   ```
   Reads deployed image digests from the release commit that follows the `v1.0.0` git tag (`release.sh` tags the built commit, then pins the new dev digests in the next commit on `origin/main`, so the tag itself still pins the previous release), or from `origin/main` while that tag does not exist yet. `--pins-ref <REF>` overrides both; on a clean checkout of the tag it may name only that release commit or the tag. The run then scans the corresponding ACR images, outputs CycloneDX JSON files, generates `dist/sbom/manifest.json`, synchronizes this catalog, and compiles `dist/bdi-asr-deployable-components-and-sbom.pdf`. Maven component versions remain the built pom revision. The PDF carries a DRAFT watermark and a version such as `1.0.0+12` unless it is rendered from a clean checkout of the release tag. A component whose generator fails fails the run on that clean checkout, naming the component, before anything is synchronised or rendered; on a draft the run succeeds and its last line warns about the missing component.

2. **Synchronize Document Tables from Manifest**:
   ```bash
   ./scripts/render-deployable-doc.sh --sync-only
   ```
   Automatically updates SemVer references, file sizes, and SHA-256 hashes in this document directly from `dist/sbom/manifest.json`. The deployed Keycloak image digest is taken from the recorded Keycloak container scan, and a draft leaves the row as it is when none was recorded; on a release a missing scan fails the sync, so the attestation never carries an unchecked digest. A component the manifest lacks is marked as not produced, or as skipped when `componentStatus` in the manifest records a `--skip-*` flag for it; an entry the step cannot find fails the sync and leaves the document unchanged.

3. **Verify Checksum Integrity**:
   ```bash
   # Validate SHA-256 hashes against manifest.json
   jq -r '.components[] | "\(.sha256)  dist/sbom/\(.file)"' dist/sbom/manifest.json | shasum -a 256 -c
   ```

4. **Render PDF Supply-Chain Attestation**:
   ```bash
   ./scripts/render-deployable-doc.sh --sync
   ```
   Synchronizes document tables and compiles to `dist/bdi-asr-deployable-components-and-sbom.pdf`.

---

## 11. Governance, Maintenance & Related Decisions

### Governance & Review Cycle
This document and its companion SBOM inventory are regenerated on every major/minor platform release or security baseline update. Any architectural shift in frameworks or container base images requires updating this catalog and referencing the corresponding decision record.

### Related Architecture & Technical Decision Records
- [TDR-BDI-DEMONSTRATOR-0097: Generate CycloneDX SBOM for All Platform Components](../09-decisions/tdr/TDR-BDI-DEMONSTRATOR-0097-generate-sbom-for-all-components.md) — Mandates CycloneDX generation across all platform tiers.
- [ADR-00002: Define a Preferred Stack](../../../bdi-core/docs/arc42/09-decisions/00002-define-a-preferred-stack.md) — Establishes Quarkus (Java 25), PostgreSQL, and Keycloak.
- [ADR-00028: ASR Portal Frontend Stack](../../../bdi-core/docs/arc42/09-decisions/00028-asr-portal-frontend-stack.md) — Adopts Vue 3 + TypeScript with Quinoa BFF.
- [ADR-00033: Split Admin and Participant Portals and Realms](../../../bdi-core/docs/arc42/09-decisions/00033-split-admin-and-participant-portals-and-realms.md) — Decouples portal deployables and realms.
- [TDR-CORE-0082: Portal Design Tokens on Tailwind's Scale](../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md) — Unified design tokens and Tailwind CSS.
- [TDR-BDI-DEMONSTRATOR-0087: ASR and Keycloak are Separate Release Units](../09-decisions/tdr/TDR-BDI-DEMONSTRATOR-0087-asr-and-keycloak-are-separate-release-units.md) — Independent lifecycle for IAM and ASR.
