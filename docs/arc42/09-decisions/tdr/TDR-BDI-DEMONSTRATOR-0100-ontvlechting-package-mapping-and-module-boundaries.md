---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0100: Decoupling (Ontvlechting) Package Mapping, Artifact Boundaries, and Multi-Repo Composition

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0100 (`ontvlechting-package-mapping-and-module-boundaries`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-11-30*  
*Status: Proposed*  
*Deciders: Arjan Lamers, Junie (grilling session under COMP-2381)*

## Context and Problem Statement

The Association Register (ASR) codebase in `CNCL-BDI` currently houses a monolithic mix of generic BDI framework foundations, reusable marketplace plugins, and association-specific logic (primarily Connekt/CTN). 
Under **COMP-2381 (Ontvlechting)**, the system must transition into a layered multi-repository ecosystem to satisfy five core requirements:
1. **Eclipse Foundation Delivery**: Deliver a clean, open-source **BDI Core** framework and **BDI Marketplace** containing zero association-specific (e.g., CTN/Connekt) leaks, branding, or proprietary business logic.
2. **Distinct Repository Ownership & Lifecycles**: Isolate the **BDI Demonstrator** (`bdi-demonstrator`) into its own repository separate from `ctn-asr`. Ownership of BDI components will transfer to the Eclipse Foundation / BDI, while CTN follows its own operational lifecycle and governance.
3. **Multi-Association Support & Future Divergence**: Enable distinct Association Registers (e.g., `ctn-asr`, `bdi-demonstrator`, and future instances like `mod-asr`) to be independently assembled from versioned BDI Core and Marketplace artifacts.
4. **Package Namespacing & Demonstrator Origin**: Maintain explicit package boundaries (`org.bdinetwork.asr.*` for core/marketplace vs. `nl.ctn.asr.*` for CTN). The BDI Demonstrator starts as a copy/fork of the Inlandbase ASR application and may subsequently change its naming, theming, and other application code; ongoing full functional parity is not required. Inlandbase is the new name for the CTN association; no repository, path, or code identifier is being renamed by this decision.
5. **Upstream-First Change Flow**: Make every shared enhancement and bug fix in BDI Core or Marketplace, and deliver it to CTN and the Demonstrator as a released artifact. Later application-owned changes may be ported selectively rather than kept in mandatory parity.

---

## Considered Options

### Option 1: Monolithic Changelogs and Fat Runtime Artifacts
- Keep all database tables in a single master schema and package all plugins into a single deployable toggled by runtime feature flags.
- **Cons**: Violates Eclipse Foundation open-source purity requirements; forces association-specific schema and dependencies into generic adopters' deployments; prevents independent versioning.

### Option 2: Hard Codebase Fork with Automated AST Transformation Pipeline
- Maintain two separate repositories by running automated AST rewrite scripts (e.g. OpenRewrite recipes) on every upstream commit to rename packages and replace string references.
- **Cons**: High ongoing maintenance tax; fragile across structural changes; high risk of merge conflicts and broken diffs over time.

### Option 3: Modular Multi-Repo Layering with Artifact Distribution and One-Way Transitional Sync (Chosen Direction)
- Split the system into three distinct layers:
  - Layer 1: `bdi-core` (generic runtime, SPI, base UI components, neutral Keycloak baseline).
  - Layer 2: `bdi-marketplace` (monorepo of reusable register, authentication, and communication plugins).
  - Layer 3: Association assembly repositories (`ctn-asr`, `bdi-demonstrator`, and future association instances).
- Distribute reusable building blocks as versioned Maven JARs, scoped NPM packages on public npmjs (`@bdinetwork/*`), and a theme-free Keycloak base image.
- Treat association repositories as application assemblies that compile their association-specific beans directly without publishing intermediate library JARs. The Demonstrator starts from a copy/fork of the Inlandbase application assembly.
- Change shared core and marketplace code upstream only and deliver it through published artifacts; port application-owned changes selectively when useful.
- **Pros**: Strict architectural isolation; clean Eclipse Foundation handover; independent release cadences; eliminates cross-association package confusion.

---

## Decision Outcome

**Chosen option**: Option 3 (Modular Multi-Repo Layering with Artifact Distribution and One-Way Transitional Sync).

### 1. Repository Topology and Ownership

```mermaid
graph TD
    subgraph Layer1 [Layer 1: bdi-core Repository - Public / Eclipse]
        Runtime[bdi-core-runtime.jar]
        BFF[bdi-portal-bff.jar]
        CoreUI["@bdinetwork/core-ui (NPM)"]
        AdminBase["@bdinetwork/admin-portal (NPM)"]
        PartBase["@bdinetwork/participant-portal (NPM)"]
        AdminRef[[bdi-admin-portal OCI]]
        PartRef[[bdi-participant-portal OCI]]
        BaseRealms[ASR realm starting templates]
        BaseKC[[bdi-keycloak OCI / Extensions]]
        BaseCharts[bdi-asr & bdi-keycloak Helm Charts]
        CoreWorkflows[Reusable CI/CD Workflows]
    end

    subgraph Layer2 [Layer 2: bdi-marketplace Repository - Monorepo / Shared Lifecycle]
        MktKvk[bdi-marketplace-kvk.jar]
        MktKbo[bdi-marketplace-kbo.jar]
        MktGleif[bdi-marketplace-gleif.jar]
        MktVies[bdi-marketplace-vies.jar]
        MktEh[bdi-marketplace-eherkenning.jar]
        MktDoc[bdi-marketplace-document.jar]
        MktEmail[bdi-marketplace-email.jar]
        MktChecks[bdi-marketplace-checks.jar]
    end

    subgraph Layer3 [Layer 3: Association Applications - Independent Lifecycles]
        CTN_Back[[ctn-asr-backend OCI]]
        CTN_Admin[[ctn-admin-portal OCI]]
        CTN_Part[[ctn-participant-portal OCI]]
        CTN_KC[[ctn-keycloak OCI]]
        CTN_Test[test-automation/ Playwright Tier 3]
        Demo_Back[[bdi-demonstrator-backend OCI]]
        Demo_Admin[[bdi-demonstrator-admin-portal OCI]]
        Demo_Part[[bdi-demonstrator-participant-portal OCI]]
        Demo_KC[[bdi-demonstrator-keycloak OCI]]
        Demo_Smoke[Demonstrator Smoke Tests]
    end

    subgraph Layer4 [Layer 4: Platform & Operations - Dedicated Repositories]
        InfraRepo[infrastructure Repository: Azure AKS OpenTofu/Bicep]
        DeployRepo[ctn-deploy & ctn-deploy-prod: GitOps Helm Values]
        DevAI[.claude / .junie: Repo-Local Profiles & Shared Skills]
    end

    Runtime --> MktKvk & MktKbo & MktGleif & MktVies & MktEh & MktDoc & MktEmail & MktChecks
    Runtime --> CTN_Back & Demo_Back
    MktKvk & MktKbo & MktEh & MktDoc & MktEmail & MktChecks --> CTN_Back & Demo_Back
    BFF --> CTN_Admin & CTN_Part & Demo_Admin & Demo_Part & AdminRef & PartRef
    CoreUI --> AdminBase & PartBase
    AdminBase --> CTN_Admin & Demo_Admin & AdminRef
    PartBase --> CTN_Part & Demo_Part & PartRef
    BaseRealms -.-> CTN_KC & Demo_KC
    BaseKC --> CTN_KC & Demo_KC
    BaseCharts --> DeployRepo
    CTN_Back & CTN_Admin & CTN_Part & CTN_KC --> DeployRepo
    DeployRepo --> InfraRepo
    CTN_Back & CTN_Admin & CTN_Part & CTN_KC -.-> CTN_Test
```

---

### 2. Exact Package & Folder to Artifact Matrix

#### Layer 1: `bdi-core` (Public Repository / Eclipse Foundation Delivery)

| Source Folder / Package | Target Artifact | Type | Contents & Responsibilities |
| :--- | :--- | :--- | :--- |
| `asr-service/src/main/java/org/bdinetwork/asr/{attribute, audit, backgroundtask, common, config, document, error, governance, me, onboarding, participant, persistence, system}` | `bdi-core-runtime` | Maven JAR | Core Quarkus backend runtime, domain services, REST endpoints, base entity models, JPA repositories, security filters. |
| `asr-service/src/main/resources/db/changelog/` (core base schema) | Packaged in `bdi-core-runtime` | Liquibase YAML | Flattened base schema: `001-core-base-schema.yaml` defining `participant`, `system`, `legal_entity_identifier`, `terms_and_conditions`, `terms_and_conditions_signature`, `onboarding_decision_attribute`, `participant_decision_attribute`, `audit_record`, `contact`, `background_task`, `attestation`, `onboarding_note`. |
| `portal-bff/` (`org.bdinetwork.portal.bff.*`) | `bdi-portal-bff` | Maven JAR | Shared Quarkus BFF runtime library (Jandex-indexed): OIDC confidential client, encrypted session cookies, CSRF protection, `/api/*` upstream proxy with bearer-token propagation, session refresher, security headers, SPA cache filters. |
| `portal-shared/` | `@bdinetwork/core-ui` | NPM Package (npmjs.org) | Shared Vue 3 UI component library, PrimeVue theme preset, design token definitions, API clients, shared composables. |
| `asr-admin-portal/` | `@bdinetwork/admin-portal` <br> `bdi-admin-portal` | NPM Package (npmjs.org) <br> OCI Image | Standard Admin Portal UI views, stores, and route definitions (NPM); reference runnable OCI image for BDI Demonstrator and vanilla evaluation. |
| `asr-participant-portal/` | `@bdinetwork/participant-portal` <br> `bdi-participant-portal` | NPM Package (npmjs.org) <br> OCI Image | Standard Participant Portal UI views, stores, and route definitions (NPM); reference runnable OCI image for BDI Demonstrator and vanilla evaluation. |
| `keycloak/core-realms/` | Core realm starting templates | YAML | User-free `asr-admin` and `asr-participant` configuration with reusable ASR clients, roles and flows, built-in Keycloak themes, and no association-specific IdPs or eHerkenning mappers. |
| `keycloak/` (extensions & base Dockerfile) | `bdi-keycloak` <br> `bdi-keycloak-extensions` | OCI Image <br> Maven JAR | Base Keycloak container definition embedding security blacklists and generic SPI plugins (e.g. `external-claims-mapper`). |
| `charts/bdi-asr/`, `charts/bdi-keycloak/` | `bdi-asr`, `bdi-keycloak` | OCI Helm Charts | Base application and identity Helm charts parameterised for multi-tenant and association deployments. |
| `.github/workflows/` (reusable CI) | `reusable-*.yaml` | GitHub Actions | Centralized reusable workflow templates for Java/Jib, NPM/Vite, Helm linting, SBOM generation, and vulnerability scanning. |

---

#### Layer 2: `bdi-marketplace` (Generic Plugins Monorepo)

*Hosted in a single monorepo with multiple Maven submodules released under a shared lifecycle.*

| Source Folder / Package | Target Artifact | Type | Contents & Responsibilities |
| :--- | :--- | :--- | :--- |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/onboarding/kvk/` | `bdi-marketplace-kvk` | Maven JAR | Dutch KvK Business Register acquisition & verification adapter; consumes `bdi-marketplace-checks` for shared register-extract archival. |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/onboarding/kbo/` | `bdi-marketplace-kbo` | Maven JAR | Belgian KBO / CBE SOAP Business Register adapter; consumes `bdi-marketplace-checks` for shared register-extract archival. |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/onboarding/gleif/` | `bdi-marketplace-gleif` | Maven JAR | Global Legal Entity Identifier (GLEIF) adapter. |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/vies/` | `bdi-marketplace-vies` | Maven JAR | EU VAT (VIES) validation adapter. |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/eherkenning/` | `bdi-marketplace-eherkenning` | Maven JAR | eHerkenning authentication, step-up verification, and `eherkenning_evidence` persistence + Liquibase changelog `db/changelog/marketplace-eherkenning.yaml`. |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/document/` | `bdi-marketplace-document` | Maven JAR | Document upload, virus scanning, `document_evidence`, `document_blob` persistence + Liquibase changelog `db/changelog/marketplace-document.yaml`. |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/email/` | `bdi-marketplace-email` | Maven JAR | SMTP email notifications & invite dispatching. |
| `asr-service/src/main/java/org/bdinetwork/marketplace/asr/checks/` and the direct source files in `asr-service/src/main/java/org/bdinetwork/marketplace/asr/onboarding/` | `bdi-marketplace-checks` | Maven JAR | Generic reusable onboarding checks and rules, plus the shared `BeEuidEnricher`, `BeVatEnricher`, `DefaultOnboardingEvaluator`, `NlEuidEnricher`, and `RegisterExtractArchival` classes. Depends on the document, eHerkenning, GLEIF, and VIES artifacts for the checks that compose their contracts. |

For this in-repository extraction, the five direct onboarding sources are owned by `bdi-marketplace-checks`; `RegisterExtractArchival` is shared by the KVK and KBO adapters, which therefore depend on checks. The remaining plugin modules depend on `bdi-core-runtime`. This dependency graph preserves the existing priority-based evaluator and provider selection semantics.

---

#### Layer 3: Association Applications (`ctn-asr`, `bdi-demonstrator`, `mod-asr`)

*Association repositories are **Application repositories**, not library publishers. They produce runnable deployables (OCI images) and publish zero intermediate shared Maven library JARs. Association-specific code compiles directly in the application module; the Demonstrator initially inherits that code from the Inlandbase application copy.*

| Source Package / Directory | Target Artifact | Type | Contents & Responsibilities |
| :--- | :--- | :--- | :--- |
| `nl.ctn.asr.*` (in `ctn-asr`) | `ctn-asr-backend` | OCI Image | Quarkus executable application assembling `bdi-core-runtime`, required marketplace plugins, and CTN CDI beans (`CtnPromotionPolicy`, bulk import, country-specific onboarding evaluators `be`, `de`, `nl`). Compiled directly into the application container without intermediate JAR publishing. |
| `ctn-asr/admin-portal` | `ctn-admin-portal` | OCI Image | Quinoa + Vue BFF consuming `@bdinetwork/admin-portal` and `@bdinetwork/core-ui` with CTN branding. |
| `ctn-asr/participant-portal` | `ctn-participant-portal` | OCI Image | Quinoa + Vue BFF consuming `@bdinetwork/participant-portal` and `@bdinetwork/core-ui` with CTN custom onboarding routes and styling. |
| `keycloak-theme/`, `ctn-asr/keycloak` | `ctn-keycloak` | OCI Image | CTN-owned Keycloakify theme and realm configuration, including eHerkenning mappers and test seeds. |
| `ctn-asr/src/main/resources/db/changelog/` | In `ctn-asr-backend` | Liquibase YAML | Master changelog `changelog-master.yaml` aggregating core, marketplace changelogs, and CTN seeds. |
| `test-automation/` | In `ctn-asr` repo | TypeScript / Playwright | Tier-3 Playwright E2E regression and integration suite testing the assembled CTN application against deployed/local environments. |
| Inlandbase application assembly, copied/forked into `bdi-demonstrator/*` | `bdi-demonstrator-*` | OCI Images | Demonstrator application deployables initially inherit Inlandbase application code, including association-specific onboarding and bulk import, and consume shared `bdi-core` and marketplace artifacts. Naming and branding may be adapted; the Demonstrator has its own safe sample data and smoke tests. |

`ExampleMarketplaceAssociationProvider` was an unused placeholder with example names and has been retired. The `AssociationProvider` interface and its only implementation, `CtnAssociationProvider`, are to be removed as well (still in the code; the removal is COMP-2443 work): nothing in Core, Marketplace or an association assembly injects the interface, and a placeholder extension point in the public Core would invite implementations of something that has no effect. An association-identity extension point is reintroduced, additively, when a consumer for it exists (see §5, Core Extension Points).

---

#### Layer 4: Platform & Operations Repositories (Independent Lifecycles)

| Source Folder / Concept | Target Repository | Type | Contents & Responsibilities |
| :--- | :--- | :--- | :--- |
| `infrastructure/` | `infrastructure` (or `ctn-infrastructure`) | OpenTofu / Bicep / AKS | Cloud platform IaC across DTAIP: Azure AKS clusters, Landing Zones, Azure Key Vaults, ACR, ingress controllers, cert-manager, managed PostgreSQL. Decoupled from application releases. |
| `ctn-deploy`, `ctn-deploy-prod` | `ctn-deploy`, `ctn-deploy-prod` | GitOps (ArgoCD / Flux) | Environment-specific Helm release values (`ci/*-values.yaml`), image digest pins, secrets bindings, and release promotion tags ([TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md)). |
| `.claude/`, `.junie/` | Repo-local in each repository + Shared Skills | AI Tooling & Guard Hooks | Repo-local `afkbuild-profile.md`, target-specific validation hooks (ArchUnit, OpenTofu, Playwright guards), and shared developer skills distributed via user plugins / global registries. |

---

### 3. Demonstrator Copy, Customization & Transitional Synchronization Model

#### Clean Identity Separation & Ownership
- **Repository Boundary & Initial Copy**: `bdi-demonstrator` lives in a separate repository under BDI/Eclipse governance and starts as a copy/fork of the Inlandbase ASR application assembly. It initially includes its association-specific onboarding and bulk-import code, rather than reimplementing those features or restricting the backend to configuration. Both applications consume the shared Core and Marketplace artifacts.
- **Sharing Review**: Before transferring or publishing the copy, verify rights to share inherited association-specific code and assets; review copied configuration, history, secrets, and data for the target repository and environment. This decision does not itself authorize disclosure of restricted material.
- **Package Namespacing**: Reusable foundations retain `org.bdinetwork.asr.*` (and `org.bdinetwork.marketplace.asr.*`); association-specific implementations remain application-owned. The copy may initially retain CTN names and packages. No renaming is performed by this decision.
- **Customization & Parity**: The Demonstrator may change naming, branding, CSS design tokens ([TDR-CORE-0082](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md)), realm configuration, copy, or application code. It inherits the application code at the copy point, but full functional parity with Inlandbase thereafter is not a requirement; inherited functionality still needs validation in its own environment.
- **Keycloak Copy**: The Demonstrator copies and modifies Inlandbase's application-owned Keycloakify theme, realm configuration and example-population mechanisms. It retains eHerkenning mappers and includes example users and organizations, using the same approach as Inlandbase. It maintains its own copies and may selectively port changes; review inherited sample data, credentials and sharing rights before transfer. It is not built from Core's neutral realm templates alone.

#### Upstream-First Change Flow
- **Upstream First**: A change to Core or Marketplace code — including a fix or feature that CTN needs — is made by a pull request in `bdi-core` or `bdi-marketplace`, never in `ctn-asr`. `ctn-asr` holds no Core code to change: it consumes Core and Marketplace only as published artifacts and never patches, vendors or shadows a Core class. "One-way" means exactly this: shared code is changed upstream and reaches every application (CTN, the Demonstrator) by release.
- **Cross-Repository Change Loop**: A story that touches Core and an application is developed locally against sibling checkouts (`./mvnw install` of the Core modules and the portals' local-first package overlay, as validated in COMP-2443). Release first: a pull request publishes no version ([TDR-CORE-0092](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0092-versioning-and-artifact-contract-after-the-split.md)). The Core pull request merges and Core releases a plain `x.y.z` at once; the application pull request then moves to that release (Renovate, or the developer), its CI tests the pair, and it merges. If the release does not fit the application, a follow-up Core change releases the next version.
- **Release on Every Merge**: `bdi-core` and `bdi-marketplace` cut a plain `x.y.z` release automatically on every merge to `main` (`scripts/publish/next-version.sh`, from the release tags and Conventional Commits, [TDR-CORE-0092](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0092-versioning-and-artifact-contract-after-the-split.md)), so no story waits for a release train; the cost of the split is one dependency bump per cross-repository story. Building this automation is a requirement on the publishing pipeline (COMP-2444).
- **One Ticket, One Pull Request per Repository**: A cross-repository story stays one Jira ticket. Each repository's branch name and commit subjects carry the same `COMP-<n>`, with one pull request per repository. The ticket is done when the application pull request merges, because only then does the behaviour exist in a deployable.
- **Later Associations**: When further association registers appear (e.g. `mod-asr`), each consumes Core and Marketplace releases the same way, on its own upgrade cadence (TDR-CORE-0092). No separate synchronization regime has to end.
- **Application Code**: Later Inlandbase-specific application changes may be ported to the Demonstrator selectively when useful. They do not automatically flow through shared artifacts, and the copy does not impose an ongoing parity or blanket synchronization obligation.

---

### 4. Liquibase Changeset Splitting and Execution Architecture

#### Classpath Aggregator Master
Liquibase runs natively inside Quarkus and resolves changelogs from the application classpath (including inside packaged JARs).
Each library exposes a dedicated, self-contained changelog:
- `bdi-core-runtime.jar`: `db/changelog/bdi-core/bdi-core-master.yaml`
- `bdi-marketplace-eherkenning.jar`: `db/changelog/marketplace/eherkenning-master.yaml`
- `bdi-marketplace-document.jar`: `db/changelog/marketplace/document-master.yaml`

The final deployable backend (`ctn-asr-backend` or `bdi-demonstrator-backend`) owns a single `changelog-master.yaml`. The following example illustrates the CTN assembly; review inherited seeds and environment configuration before deploying the Demonstrator:
```yaml
databaseChangeLog:
  - include:
      file: db/changelog/bdi-core/bdi-core-master.yaml
  - include:
      file: db/changelog/marketplace/eherkenning-master.yaml
  - include:
      file: db/changelog/marketplace/document-master.yaml
  - include:
      file: db/changelog/ctn/ctn-seeds.yaml
```

#### Base Schema Re-Carving and Flattening
1. **Flattening**: All historical delta changesets (`002` through `025`) are collapsed into the baseline table definitions.
   The baseline must also reflect the current schema, including the categorized-document schema from `COMP-2437`.
2. **Re-carving**:
   - `eherkenning_evidence` is extracted from the base schema into `bdi-marketplace-eherkenning`.
   - `document_evidence` and `document_blob` are extracted into `bdi-marketplace-document`.
   - `bdi-core` contains strictly the core domain schema.
3. **Changeset ID Namespacing**: All changeset IDs are strictly prefixed with their module namespace to eliminate collision risk:
   - Core: `core-001-base-schema-1`
   - Marketplace: `mkt-eh-001-eherkenning-evidence`, `mkt-doc-001-document-tables`
   - Association: `ctn-001-seed-data`

**Fresh-install boundary (COMP-2443)**: The new baseline targets empty databases only; migration of existing ASR data
and Liquibase history is out of scope. An existing environment may be cut over by replacing its database with an empty
one; this discards its existing data. The new changeset IDs and paths must not be treated as an in-place upgrade of
the old database. Compare fresh databases built from the old and new changelogs to verify equivalent schema, including
constraints and indexes, apart from deliberate module-boundary changes. Preserve the default document-type records
introduced by `COMP-2437` in a fresh CTN database.

For acceptance, verify that the freshly seeded database's users match the Keycloak realm. A database reset alone can
leave seeded requests referring to nonexistent Keycloak users; this decision does not authorize resetting Keycloak.

---

### 5. CDI Bean Discovery, Jandex Indexing & SPI Collision Resolution Mechanics

#### Composition Model (No Intermediate Library JARs)
- **Direct Application Compilation**: Downstream association repositories (such as `ctn-asr` and `bdi-demonstrator`) are standalone application projects. Association-specific classes (`nl.ctn.asr.*`, `CtnPromotionPolicy`, evaluators, bulk import services, DTOs) reside directly in `src/main/java/` of the backend application module.
- **Elimination of Intermediate JARs**: Publishing an intermediate library JAR (`ctn-asr-impl.jar`) is explicitly rejected as it adds build pipeline friction, versioning overhead, and registry maintenance without providing multi-consumer reuse value. Direct compilation ensures a fast inner development loop (`./mvnw quarkus:dev`) without requiring local `mvn install` passes across repository modules.
- **Maven Dependency Graph**: The association `pom.xml` imports `bdi-core-runtime` and selected `bdi-marketplace-*` artifacts from GitHub Packages; every marketplace plugin likewise depends on `bdi-core-runtime`.
- **One Core Backend Artifact (no separate `bdi-core-spi`)**: The extension interfaces ship inside `bdi-core-runtime`. A separate SPI JAR was built during COMP-2443 with three interfaces, but no consumer could depend on it alone: all eight marketplace plugins and the CTN assembly depend on `bdi-core-runtime`, implement thirteen Core interfaces of which only three were in the SPI JAR, and use 61–75 distinct Core types each. Compatibility is verified where it is consumed (TDR-CORE-0092: Renovate PRs, CTN CI as the compatibility test), not by an API check over a curated JAR, so the SPI JAR promised a boundary no consumer could use. The `bdi-core-spi` module is to be folded into `bdi-core-runtime`; it still exists until that COMP-2443 change lands. A curated contract JAR, with an API-compatibility gate, can be split out later as an additive change if external adopters need one.

#### Jandex Build-Time Indexing & External JAR Discovery Guarantees
- **Build-Time Scanning Constraint**: Quarkus build-time CDI (Arc) does not dynamically scan raw external JARs at runtime. To ensure build-time discovery of SPI implementations, CDI beans, JPA entities, and JAX-RS resources across external Maven JARs, all `bdi-core` and `bdi-marketplace` POMs **must include the `jandex-maven-plugin`** in their build lifecycle to generate `META-INF/jandex.idx`:
  ```xml
  <plugin>
      <groupId>io.smallrye</groupId>
      <artifactId>jandex-maven-plugin</artifactId>
      <executions>
          <execution>
              <id>make-index</id>
              <goals><goal>jandex</goal></goals>
          </execution>
      </executions>
  </plugin>
  ```
- **Third-Party & Unindexed JAR Fallback**: If an external third-party JAR lacks a pre-compiled `META-INF/jandex.idx` and does not contain `META-INF/beans.xml`, Quarkus silently ignores its CDI beans. Downstream assembly applications consuming such unindexed third-party artifacts must explicitly configure `quarkus.index-dependency` in `application.properties`:
  ```properties
  quarkus.index-dependency.<name>.group-id=com.example.thirdparty
  quarkus.index-dependency.<name>.artifact-id=unindexed-plugin
  ```

#### Core Extension Points

The documented contract of `bdi-core-runtime` for plugins and association assemblies is the set of Core interfaces they implement. Changing one of these is a breaking change for its implementers (a `feat!`/`fix!` commit under TDR-CORE-0092). Implementations counted on `feat/COMP-2381` at 2026-12-04:

| Interface | Package (`org.bdinetwork.asr.…`) | Implemented today by |
|---|---|---|
| `OnboardingProvider` | `onboarding` | CTN assembly (onboarding wizards) |
| `OnboardingCheck` | `onboarding` | marketplace plugins (19) |
| `EnrichmentStep` | `onboarding` | marketplace plugins (7) |
| `OnboardingEvaluator` | `onboarding` | CTN assembly (country evaluators), marketplace (1) |
| `PromotionPolicy` | `onboarding` | CTN assembly (`CtnPromotionPolicy`); Core default |
| `SubmissionEnricher` | `onboarding` | CTN assembly (2) |
| `ReviewEnricher` | `onboarding` | CTN assembly (2) |
| `EvidenceVerificationProvider` | `attribute` | marketplace, via `InteractiveEvidenceVerificationProvider` (eHerkenning) |
| `InteractiveEvidenceVerificationProvider` | `attribute` | marketplace (eHerkenning) |
| `EvidenceDetailsSPI` | `attribute` | marketplace (2) |
| `EvidenceTypeCatalogue` | `attribute` | CTN assembly (3 country catalogues) |
| `EmailProvider` | `common` | marketplace email (2) |
| `TaskOutcomeResp` | `backgroundtask.dto` | CTN assembly (bulk import, 2) |

No marker annotation or ArchUnit/API-compatibility rule enforces this list yet; keep it current when an extension point is added or removed.

#### SPI Classification, Bean Lifecycle, and Collision Semantics
Do not impose a uniform bean scope or discriminator rule on every SPI. Preserve each contract's current lifecycle and resolution semantics during extraction; review scope and collision behavior per SPI before changing them.

1. **Single-Instance CDI Selection (`PromotionPolicy`)**:
   - Preserve CDI alternative selection: the CTN `PromotionPolicy` implementation is an `@Alternative` bean with `@Priority(1)`. Core's default promotion policy remains an ordinary bean. Confirm priority values when extracting these artifacts rather than silently changing the existing contract.
   - A competing alternative at the same highest priority is a CDI ambiguity for single-bean injection; it is not a general rule for list-injected SPIs.

2. **Priority-Resolved Country SPIs (`OnboardingEvaluator`, `OnboardingEnricher`, `GuardEvaluator`)**:
   - The current services inject `@All List<T>` and select the first provider that supports the normalized country. CDI priority order is meaningful: country-specific providers coexist with a lowest-priority catch-all, and more than one provider may support a country.
   - Do not add blanket country-key uniqueness validation or replace this ordering with arbitrary classpath order. Equal-priority matches and any desired diagnostics need an explicit contract decision before changing behavior.

3. **Composed or Additive SPIs (`EvidenceTypeCatalogue`, evidence-detail providers, and other `@All` lists)**:
   - Classify each consumer before adding duplicate checks. Evidence type catalogues intentionally union declarations from every applicable catalogue; a uniqueness check or first-match resolution would drop valid contributions.
   - Other lists may select the first supporting provider or execute multiple providers. Their current consumer behavior, not the broad “1:N” label, determines whether duplicates are valid.

---

### 6. Frontend & Keycloak Assembly

#### Portal BFF Packaging, NPM UI Packages, and Downstream Assembly

Under [ADR-00028](../../../../bdi-core/docs/arc42/09-decisions/00028-asr-portal-frontend-stack.md) and [ADR-00033](../../../../bdi-core/docs/arc42/09-decisions/00033-split-admin-and-participant-portals-and-realms.md), each portal consists of a Vue 3 SPA and a Quarkus BFF runtime acting as the confidential OIDC client (encrypted session cookie, CSRF protection, `/api/*` reverse proxy with bearer-token propagation). To decouple the portals while preventing code duplication and configuration drift:

1. **Shared BFF Runtime Library (`bdi-portal-bff.jar`)**:
   - `bdi-core` publishes a single Jandex-indexed Maven JAR (`bdi-portal-bff`) under package `org.bdinetwork.portal.bff.*`.
   - Contains all reusable BFF filters, endpoints, and helpers: `ApiProxyResource`, `CrossSiteRequestFilter`, `LogoutResource`, `MeResource`, `RealmEndpoints`, `SessionTokenRefresher`, `SpaDocumentCacheFilter`, and cookie handlers.
   - Embeds sensible SmallRye/Quarkus configuration defaults (CSRF policies, cookie security flags, standard security response headers per [TDR-CORE-0044](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0044-configure-security-response-headers.md), and `/api/*` proxy routing defaults) so downstream portals only need to provide OIDC client credentials and upstream service URLs.

2. **Scoped NPM UI Packages on Public npmjs (`@bdinetwork/*`)**:
   - **Registry & Scope Selection**: Packages are published to the public npmjs registry (`registry.npmjs.org`) under the `@bdinetwork` scope.
     - *Why not GitHub Packages?* GitHub Packages (`npm.pkg.github.com`) strictly enforces that the `@scope` must match the GitHub owner/organization name (e.g. `@basic-data-infrastructure`), preventing clean brand/domain naming. Furthermore, GitHub Packages requires an authenticated token (`.npmrc` with `NODE_AUTH_TOKEN` / `GITHUB_TOKEN`) even to download *public* packages, adding authentication friction to downstream consumers and Quinoa builds.
     - *Scope Naming*: `@bdinetwork` aligns directly with the official BDI domain (`bdinetwork.org`), mirrors the Java Maven `groupId` (`org.bdinetwork.*`), and allows unauthenticated, zero-friction installations for downstream developers and CI pipelines.
     - *Amendment (2026-12-06)*: the packages are published to GitHub Packages (`npm.pkg.github.com`), not npmjs, under a new GitHub organisation `bdinetwork` that owns the `@bdinetwork` scope. The product side asked to focus on GitHub Packages, so the publishing stays on GitHub alone (COMP-2431). GitHub Packages requires the scope to match the owning organisation, which the new organisation satisfies without renaming the scope. The cost recorded above stands: consumers need a token (`.npmrc` with `NODE_AUTH_TOKEN`) even to install the public packages. Where this section, Option 3 or item 3 below says npmjs, read GitHub Packages.
   - `bdi-core` publishes three frontend packages to npmjs.org:
     - `@bdinetwork/core-ui`: Shared PrimeVue component wrappers, design token definitions, API clients, and shared composables.
     - `@bdinetwork/admin-portal`: Admin Portal views, Pinia stores, and route factory definitions for onboarding request reviews, verification queues, and bulk imports.
     - `@bdinetwork/participant-portal`: Participant Portal views, Pinia stores, and route factory definitions for public intake, request self-service, profile editing, and system management.
   - **Modular Route & Component Exports**: Packages export modular views, layout components, composables, and route factory functions rather than rigid pre-bundled blobs. Downstream applications mount these in their own Vue root, allowing custom route injections, step overrides, and localized form slots.
   - **In-Repository CTN Composition**: `portal-admin/` and `portal-participant/` hold the reusable source packages. Each portal resolves `@/` imports in this order: CTN application overrides, its portal package, then `@bdinetwork/core-ui`. Route factories receive screen components and association-owned error path/branding; the participant factory also receives its supported and default intake countries, and its auth guard receives the participant lookup callback rather than importing a CTN store. The CTN intake form and wizard, shells, and branding remain application-owned.
   - **Artifact Validation**: Until publishing is established, each CTN portal uses a local `file:` dependency for development. Validate both consumers against `npm pack` tarballs as well as local source links; this in-repository phase does not imply npm publication.

3. **Downstream Association Assembly via Quinoa**:
   - Association repositories (`ctn-asr`, `mod-asr`) configure standard Quarkus application modules (`ctn-admin-portal`, `ctn-participant-portal`):
     - **Java Dependency**: Imports `bdi-portal-bff` Maven artifact from GitHub Packages / Maven Central.
     - **Frontend Dependency**: `webui/package.json` imports `@bdinetwork/admin-portal` / `@bdinetwork/participant-portal` and `@bdinetwork/core-ui` from npmjs.org with zero authentication credentials required.
     - **Build Lifecycle**: Quinoa (`quarkus-quinoa`) builds the Vite SPA during Maven packaging (`npm ci && npm run build`), and Quarkus serves the Vite static output from the root while hosting the BFF proxy endpoints.
     - **Container Packaging**: Jib (`-Pimages`) packages the combined BFF runtime and SPA assets into a single deployable OCI container image per portal.

4. **Reference Demonstrator OCI Images**:
   - In addition to publishing library artifacts, `bdi-core` CI builds and publishes out-of-the-box reference OCI images (`bdi-admin-portal`, `bdi-participant-portal`) with neutral BDI branding.
   - Vanilla evaluators can deploy these reference containers directly via environment variables. They are not a substitute for the copied Demonstrator application portals when its application-specific screens or behavior are needed.

5. **Extensibility & Customization Seams**:
   - **Java / BFF Customization**: Downstream portals can supply additional JAX-RS endpoints or override default CDI beans using Quarkus `@Alternative` and `@Priority`.
   - **Design Tokens & Styling**: Design tokens and CSS variables are overridden at the association level adhering to [TDR-CORE-0082](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md).
   - **Routing & Steps**: Downstream `webui` supplies customized Vue router configurations and custom step components while inheriting standard workflow views from the `@bdinetwork/*` packages.

#### Keycloak Configuration, Base Extensions & Theme Decoupling

Under [TDR-BDI-DEMONSTRATOR-0087](TDR-BDI-DEMONSTRATOR-0087-asr-and-keycloak-are-separate-release-units.md) and [TDR-BDI-DEMONSTRATOR-0090](TDR-BDI-DEMONSTRATOR-0090-keycloak-realms-configured-by-keycloak-config-cli.md), Keycloak is a distinct release unit configured via `keycloak-config-cli`. Decoupling separates generic identity capabilities from association-specific branding and identity providers:

1. **Base Keycloak Image & Generic SPI Extensions (`bdi-core`)**:
   - `bdi-core` maintains the base Keycloak Docker definition (`keycloak/docker/Dockerfile`) extending upstream Keycloak (`quay.io/keycloak/keycloak`).
   - Packages generic Keycloak SPI plugins (such as `external-claims-mapper` under `keycloak/pom.xml`) and common security assets (password blacklists under `keycloak/password-blacklists/`).
   - Publishes the generic base container image `bdi-keycloak` and extension JARs.

2. **Baseline Realm Templates (`bdi-core`)**:
   - `bdi-core` maintains `asr-admin` and `asr-participant` starting templates under `keycloak/core-realms/`, with reusable ASR clients, roles, flows and token mappers but no eHerkenning mappers, supplied users, organizations, secrets or association-specific hosts. Keycloak may create internal users for enabled service-account clients.
   - Applications maintain complete realm-file copies, selectively porting Core improvements; no custom composition tool or automatic synchronization is required. `keycloak-config-cli` applies the application-owned configuration under [TDR-BDI-DEMONSTRATOR-0090](TDR-BDI-DEMONSTRATOR-0090-keycloak-realms-configured-by-keycloak-config-cli.md), including its safeguards for users and organizations.
   - Core's `quarkus-app` disables the implicit grant and parameterizes its redirect instead of providing Inlandbase's wildcard. Deployment must supply a specific URI; Inlandbase's existing settings remain tracked separately as `COMP-2119`.

3. **Themes**:
   - The Core image has no custom theme and its realm templates select Keycloak's built-in login and email themes. Core does not publish a separate neutral Keycloakify theme.
   - Inlandbase owns its current Keycloakify theme. The Demonstrator starts with a copy and maintains it independently, porting later fixes selectively rather than consuming a common theme source package.

4. **Association Keycloak Image & Customization (`ctn-asr` -> `ctn-keycloak`)**:
   - `ctn-asr` builds the deployable `ctn-keycloak` OCI container image:
     - Consumes `bdi-keycloak` base image.
     - Adds the application-owned CTN theme JAR (logos, styling, and localized copy).
     - Executes `keycloak-config-cli` on startup to apply CTN realm configuration, including association-specific Identity Providers (eHerkenning SAML/OIDC), user federation, and production client secrets.

---

### 7. Base Helm Charts and GitOps Deployment Repositories

Under [TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md), [TDR-BDI-DEMONSTRATOR-0089](TDR-BDI-DEMONSTRATOR-0089-helm-charts-replace-kustomize.md), and [TDR-CORE-0092](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0092-versioning-and-artifact-contract-after-the-split.md), application deployment is decoupled into reusable base Helm charts and environment-specific GitOps repositories:

1. **Base Helm Charts in `bdi-core` (`charts/bdi-asr`, `charts/bdi-keycloak`)**:
   - Parameterised Kubernetes templates defining backend deployments, portal BFF services, ingresses, TLS certificates, ExternalSecrets definitions, Liquibase pre-upgrade migration jobs, and smoke test hooks.
   - Published as versioned OCI Helm packages to GitHub Packages / ACR using SemVer tags (`bdi-asr:<semver>`, `bdi-keycloak:<semver>`).
   - Charts contain zero environment-specific hostnames or secret values.

2. **Dedicated GitOps Deployment Repositories (`ctn-deploy`, `ctn-deploy-prod`)**:
   - `ctn-deploy` (for dev, tst, preview, acc) and `ctn-deploy-prod` (for prod) contain environment values files (`ci/dev-values.yaml`, `ci/tst-values.yaml`, `ci/acc-values.yaml`, `ci/preview-values.yaml`), secret store references, and GitOps controller manifests (ArgoCD / Flux).
   - Deploys application containers strictly by immutable image digest (`sha256:...`) promoted across environments.

---

### 8. Cloud Infrastructure & AKS Platform Boundary (`infrastructure/`)

1. **Dedicated `infrastructure` Repository**:
   - The `infrastructure/` directory is extracted into its own private repository (`infrastructure` / `ctn-infrastructure`), decoupled from application build cycles.
   - Hosts OpenTofu / Bicep IaC provisioning the Azure DTAIP estate: AKS clusters, Landing Zones (TSL and Sirrus), Azure Key Vaults, Azure Container Registry (ACR), DNS zones, ingress controllers, cert-manager, and managed PostgreSQL databases.

2. **Platform vs. Application Separation**:
   - Application repositories (`ctn-asr`, `bdi-demonstrator`) and deployment repositories (`ctn-deploy`) treat the Kubernetes cluster and managed cloud services as target infrastructure. They do not contain cloud provisioning code.

---

### 9. Test Automation (Tier 3) Ownership & Repository Placement (`test-automation/`)

Under [ADR-00023](../../../../bdi-core/docs/arc42/09-decisions/00023-test-strategy.md), [ADR-000017](../../../../bdi-core/docs/arc42/09-decisions/000017-test-automation-using-playwright-with-typescript.md), and [TDR-CORE-0073](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0073-agents-fix-and-extend-test-automation-on-a-merged-test-branch.md):

1. **Assembled Application E2E Suite in `ctn-asr`**:
   - The full Playwright + TypeScript test suite (`test-automation/`) resides directly in `ctn-asr`.
   - **Rationale**: Tier 3 tests validate end-to-end integration across the assembled system (Keycloak authentication, eHerkenning step-up, portal BFF sessions, database persistence, and external register mocks). Because `ctn-asr` is the concrete assembled deployable, hosting Tier 3 tests here ensures regression protection across all integrated layers without introducing premature abstraction overhead.
   - Follows the TDR-CORE-0073 same-ticket test branch workflow (`test/COMP-<n>-*`).

2. **Demonstrator and Core Verification**:
   - `bdi-core` and `bdi-marketplace` rely on Tier 1 (unit) and Tier 2 (Quarkus `@QuarkusTest` / frontend Vitest with mocked backend) test suites co-located in their respective modules.
   - `bdi-demonstrator` maintains lightweight Playwright smoke tests verifying standard out-of-the-box intake, login, and profile flows.

---

### 10. CI/CD Pipelines & Reusable Workflows Architecture (`pipelines/`)

1. **Centralized Reusable Workflows**:
   - Centralized GitHub Actions workflow definitions (hosted in `bdi-core` or organization `.github` workflow repository) encapsulate standardized build steps:
     - Quarkus compilation, unit/integration testing, Jib OCI image build with SBOM generation.
     - Vite/Vue build, Vitest execution, and scoped NPM publishing to public npmjs.
     - Helm linting, unit testing, and OCI package publishing.
     - Container vulnerability scanning (Trivy) and secret scanning.
2. **Caller Workflows in Repositories**:
   - Each repository (`bdi-core`, `bdi-marketplace`, `ctn-asr`, `bdi-demonstrator`) maintains minimal caller workflows under `.github/workflows/` that invoke reusable templates.
3. **Pipeline Documentation**:
   - Tender requirements and pipeline briefing documents (`pipelines/docs/PIPELINE-BRIEFING.md`) are consolidated into central architecture documentation (`docs/arc42/` and `docs/ai/`).

---

### 11. Developer Tooling, AI Agents & Guard Hooks (`.claude/`, `.junie/`)

1. **Repo-Local Agent Configurations**:
   - Each repository maintains a dedicated `.claude/` (and `.junie/`) directory containing:
     - A repository-specific `afkbuild-profile.md` defining exact build, test, and lint commands, along with appropriate `readonlyScopes`.
     - Target-specific guard hooks (e.g., ArchUnit / API boundary checks in `bdi-core`, Playwright locator checks in `ctn-asr`, OpenTofu validation hooks in `infrastructure`).
     - Repo-specific guidelines and documentation indices.
2. **Shared Skills Distribution**:
   - Cross-cutting agent skills (such as `atlassian-cli`, `configure-grill-with-docs`, `portal-styling`) and AfkBuild orchestration workflows are maintained in shared skill plugin repositories or developer environments (`~/.junie/skills`), allowing consistent agent behavior across all repositories without code duplication.

---

### 12. Effort Minimization and High-Leverage Execution Principles

To maximize cumulative engineering output and permanently eliminate recurring maintenance toil across the multi-repository lifecycle, execution must adhere to six high-leverage principles:

1. **Execute All Refactoring and Renaming In-Place Before Repository Extraction**:
   - Refactoring within a single monorepo where compiler checks, IDE refactoring tools, and test suites run instantaneously is orders of magnitude faster and less error-prone than coordinating breaking changes across separate Git repositories.
   - Reorganize Java packages into `org.bdinetwork.asr.*`, `org.bdinetwork.marketplace.asr.*`, and `nl.ctn.asr.*` directly within `asr-service` before cutting repository boundaries.
2. **Flatten Liquibase Changesets Upfront**:
   - Collapse historical incremental changesets (`002` through `025`) into a clean baseline (`001-core-base-schema.yaml`) and separate plugin changelogs directly at baseline level. Starting new repositories from a clean schema eliminates complex migration chains and historical debugging drag.
3. **Start the Demonstrator from the Inlandbase Application**:
   - Copy/fork the application assembly, including its application-owned backend and portal code, while consuming shared capabilities from `bdi-core` and `bdi-marketplace`.
   - Adapt naming, branding, configuration, or code as needed; selectively port later Inlandbase application changes instead of requiring full parity.
4. **Prove Module Boundaries with Maven Submodules First**:
   - Structure the project into local Maven submodules (`bdi-core-runtime`, `marketplace-*`, `ctn-asr`) within the existing repository to verify Jandex indexing, CDI wiring, and packaging locally before introducing network boundaries (Git remotes, artifact registries).
5. **Standardize CI Pipelines with Reusable GitHub Workflows**:
   - Define centralized, reusable GitHub Actions workflow templates for Maven package publishing, Quinoa/NPM builds, Jib OCI image packaging, and SBOM generation so downstream repositories inherit pipeline improvements and security scanning automatically.
6. **Automate Dependency Propagation Early**:
   - Configure Renovate or Dependabot immediately upon repository extraction so new releases of `bdi-core` or `bdi-marketplace` trigger automated pull requests and CI verification in downstream consumer repositories (`ctn-asr`, `bdi-demonstrator`).

---

### 13. Backlog Sequencing & Milestone Analysis (Pre- vs. Post-Decoupling)

Because of the deadline, `COMP-2443` starts immediately and is not blocked by any other story. The stories below
describe areas of likely integration work, not prerequisites; subsequent work must adapt to the module structure.

#### Concurrent Foundation Work

1. **Core Schema & Data Model Baseline**:
   - **`COMP-2380` [Ready for dev]: Separate registry legal name from trading name**
     - *Blast Radius*: Directly alters columns on `participant` and `onboarding_request`, updating core JPA entities and REST DTOs.
     - *Sequencing*: `COMP-2443` may proceed before this story. `COMP-2380` must adapt its schema and code changes to the resulting modular structure.
2. **Evidence SPI & Document Storage Tables**:
   - **`COMP-1856` [Refinement] & `COMP-1943` [Refinement]: Categorised onboarding evidence & Uncategorised document requests**
     - *Blast Radius*: Modifies `document_evidence`, `document_blob` tables, metadata enums, and the `EvidenceVerificationProvider` SPI contract.
     - *Justification*: `TDR-BDI-DEMONSTRATOR-0100` carves out document persistence into `bdi-marketplace-document` with its dedicated changelog `marketplace-document.yaml`. Finalizing document classification and storage interfaces prior to extraction avoids multi-package release-bump churn and split changelog refactoring.
     - *Sequencing*: Neither `COMP-1856` nor `COMP-1943` blocks `COMP-2443`; both will adapt to the modular structure.
3. **Base Security & Realm Templates**:
   - **`COMP-2415` [To do]: System authenticates with a signed JWT instead of a client secret**
     - *Blast Radius*: Alters the Core Keycloak realm templates and `System` entity configuration in `bdi-core-runtime`.
     - *Justification*: Establishing private key JWT client authentication in the base realm templates before Eclipse Foundation delivery prevents having to backport fundamental security configuration changes to upstream repositories post-split.
     - *Sequencing*: `COMP-2415` does not block `COMP-2443`; preserve current authentication behavior during the split and adapt the JWT work later.
4. **Build & Release Semantics**:
   - **`COMP-2414` [To do] (1.0.1): Use build numbers instead of patches** & **`COMP-2395` [Doing] (1.0.1): VIES fair use resilience**
     - *Blast Radius*: CI/CD pipeline versioning semantics and marketplace adapter rate-limiting resilience.
     - *Justification*: Multi-repo artifact distribution and GitHub Packages publishing ([TDR-CORE-0092](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0092-versioning-and-artifact-contract-after-the-split.md)) depend on a unified build-numbering scheme.
     - *Sequencing*: Neither story blocks `COMP-2443`; local artifact validation uses the current versioning scheme and the split preserves existing VIES behavior.

#### Post-Decoupling Candidates (Safe / Advantageous to Defer)

1. **Marketplace Business Register Adapters**:
   - **`COMP-300`** (NL KvK validation), **`COMP-2378`** (BE KBO validation), **`COMP-2379`** (DE register validation), **`COMP-2425`** (GLEIF LEI verification).
   - *Reason*: The `OnboardingEnricher` and `OnboardingEvaluator` SPI seams are already mature and isolated. Enhancements in these modules are self-contained within their respective `bdi-marketplace-*` submodules.
2. **Downstream Application Domain Workflows**:
   - **`COMP-26`, `COMP-29`, `COMP-32`** (Participant profile editing, reassessment, suspension/termination lifecycle).
   - *Reason*: High-level domain workflows that build cleanly against stable core APIs in `ctn-asr` without cross-repository friction.
3. **Portal User & Signatory Management**:
   - **`COMP-34`, `COMP-345`, `COMP-35`, `COMP-36`, `COMP-37`, `COMP-1858`** (Signatory invitations, contact administration, multi-user portal management).
   - *Reason*: Frontend-heavy feature set best implemented directly within the isolated portal packages (`@bdinetwork/admin-portal`, `@bdinetwork/participant-portal`) and downstream assembly BFFs.
4. **Phase 2 Orchestration Register & Dossier Authorisation**:
   - *Reason*: A brand-new component that builds natively on top of the decoupled BDI Core and Marketplace artifact ecosystem.

---

## Consequences

### Positive
- **Eclipse Compliance**: Clean separation guarantees `bdi-core` and `bdi-marketplace` have zero proprietary CTN code or references.
- **Distinct Governance & Lifecycles**: `bdi-demonstrator`, `ctn-asr`, and `infrastructure` evolve on independent tracks, unblocking the open-source release of the BDI ASR.
- **Shared-Code Maintenance**: Direct artifact consumption shares Core and Marketplace improvements without duplicating those libraries in the two applications.
- **Pluggability**: New associations (e.g. `mod-asr`, `bdi-demonstrator`) can be built rapidly by composing core/marketplace JARs and configuring association beans.
- **Clean Database Schema**: Flattening removes legacy migration churn; classpath inclusion provides native Quarkus Liquibase compatibility and atomic pre-upgrade jobs ([TDR-BDI-DEMONSTRATOR-0089](TDR-BDI-DEMONSTRATOR-0089-helm-charts-replace-kustomize.md)).
- **Complete Asset Placement**: Every repository asset (test automation, infrastructure, charts, pipelines, Keycloak extensions, and AI tooling) has an unambiguous home and ownership boundary.

### Negative / Trade-offs
- **Multi-Repo Release Overhead**: Publishing versioned JARs and Helm charts requires CI pipelines with GitHub Packages / registry tokens, and NPM packages to public npmjs via OIDC.
- **Cross-Repo Verification**: Breaking changes to a Core extension point (§5) require downstream PR validation via Renovate or staged integration runs.
- **Application Copy Maintenance**: Application-owned code exists in both repositories after the copy; selective ports can require conflict resolution and the applications may diverge.
- **Existing Database Data**: The phase-one baseline does not upgrade existing databases; replacing one at cutover discards its data. The cutover is a full environment reset per ladder rung, approved per environment owner, with schema changes on `main` re-flattened at merge time; see the cutover rules in ctn-asr-deployment-procedures.md (CNCL-BDI Inlandbase docs, not carried over).

---

## Implementation Plan

1. **Phase 0: Concurrent Foundation Stories (In Monorepo)**
   - No other story is a prerequisite for `COMP-2443`; begin the module refactoring immediately.
   - Retain existing authentication and VIES behavior in the split, and use the current versioning scheme for local validation.
2. **Phase 1: In-Repo Module Refactoring & Schema Flattening**
   - Reorganize `asr-service` into clean Maven submodules (`bdi-core-runtime`, marketplace submodules, `ctn-asr`).
   - Re-carve and flatten `001-base-schema.yaml` into module-specific changelogs (`bdi-core`, `marketplace-eherkenning`, `marketplace-document`).
   - Add `jandex-maven-plugin` to library POMs.
   - Review collision behavior per SPI; preserve priority-based and additive composition contracts, and add validation only where the SPI explicitly requires unique keys.
   - Separate the base Keycloak extensions and Core realm starting templates from the application-owned Keycloakify theme and realm configuration.
   - Validate the CTN backend in a separate consumer build against locally installed Maven artifacts, not only reactor outputs.
   - Validate the CTN portals against locally packed `@bdinetwork/*` packages, not only workspace links.
   - Building and validating the Demonstrator application is deferred to Demonstrator work; it is not required for `COMP-2443`.
3. **Phase 2: Publishing & Multi-Repo Extraction**
   - Set up GitHub Actions workflows to publish Maven JARs and OCI Helm charts to GitHub Packages, and NPM packages (`@bdinetwork/*`) to public npmjs.
   - Extract `bdi-core` and `bdi-marketplace` into their respective Git repositories.
   - Extract `infrastructure` into its dedicated platform repository.
   - Convert `ctn-asr` to an autonomous assembly repository consuming versioned BDI artifacts and housing the Tier 3 Playwright suite.
4. **Phase 3: Demonstrator Repository & Eclipse Delivery**
   - Establish `bdi-demonstrator` in its dedicated repository from a copy/fork of the Inlandbase application assembly, consuming versioned Core and Marketplace artifacts. Review sharing rights and environment-specific material before transfer or publication; adapt naming and branding as needed.
   - Validate the copied application's selected demonstration flows in its own environment without imposing ongoing full functional parity.
   - Deliver `bdi-core` and `bdi-marketplace` to the Eclipse Foundation.
5. **Phase 4: Transitional Synchronization Operation & Post-Split Features**
   - Make Core and Marketplace changes upstream first and consume them in CTN by release (§3, Cross-Repository Change Loop); port application-owned changes to the Demonstrator selectively when useful.
   - Resume feature delivery (signatory management, registry enrichers, participant lifecycle) directly in their respective target repositories.

---

## Related Documents

- [ADR-000017](../../../../bdi-core/docs/arc42/09-decisions/000017-test-automation-using-playwright-with-typescript.md) — Test Automation Using Playwright with TypeScript
- [ADR-00023](../../../../bdi-core/docs/arc42/09-decisions/00023-test-strategy.md) — Test Strategy and Ownership Tiers
- [TDR-CORE-0001](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0001-liquibase-owns-schema.md) — Liquibase Owns Database Schema
- [TDR-CORE-0073](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0073-agents-fix-and-extend-test-automation-on-a-merged-test-branch.md) — Agents Fix and Extend `test-automation/` on a Same-Ticket Test Branch
- [TDR-CORE-0082](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md) — Portal Design Tokens Live Once, as Semantic Roles on Tailwind's Scale
- [TDR-CORE-0086](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0086-every-image-builds-on-a-laptop.md) — Every Image Builds on a Laptop
- [TDR-BDI-DEMONSTRATOR-0087](TDR-BDI-DEMONSTRATOR-0087-asr-and-keycloak-are-separate-release-units.md) — ASR and Keycloak Are Separate Release Units
- [TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md) — GitOps Promotion by Digest Through `ctn-deploy`
- [TDR-BDI-DEMONSTRATOR-0089](TDR-BDI-DEMONSTRATOR-0089-helm-charts-replace-kustomize.md) — Helm Charts Replace Kustomize; Migrations Run as Pre-Upgrade Job
- [TDR-BDI-DEMONSTRATOR-0090](TDR-BDI-DEMONSTRATOR-0090-keycloak-realms-configured-by-keycloak-config-cli.md) — Keycloak Realms Configured by keycloak-config-cli
- [TDR-CORE-0092](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0092-versioning-and-artifact-contract-after-the-split.md) — Versioning and Artifact Contract After Repository Split

---

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-11-30 | Proposed | Formulated and agreed during COMP-2381 decoupling grilling session |
| 2026-12-01 | Proposed | Extended with SPI discovery mechanics, Jandex/CDI external JAR guarantees, and single/multi-instance collision resolution rules |
| 2026-12-01 | Proposed | Integrated missing parts: test-automation, infrastructure, charts, pipelines, Keycloak extensions/theme, and AI agent tooling |
| 2026-12-01 | Proposed | Standardized NPM frontend and theme packages under `@bdinetwork` scope on public npmjs (`registry.npmjs.org`), eliminating GitHub Packages scope constraints and consumer auth friction |
| 2026-12-03 | Proposed | Clarified COMP-2443's fresh-install boundary, sequencing, local artifact-consumer validation, and SPI-specific collision semantics |
| 2026-12-03 | Proposed | Assigned shared marketplace onboarding helpers to `bdi-marketplace-checks` and kept the example association provider consumer-owned |
| 2026-12-03 | Proposed | Implemented the two portal source packages with CTN route injection and validated both consumers against packed artifacts |
| 2026-12-03 | Proposed | Clarified that the Demonstrator starts as an Inlandbase application copy, shares Core and Marketplace artifacts, and selectively ports later application changes without mandatory parity |
| 2026-12-03 | Proposed | Core uses built-in Keycloak themes and user-free ASR realm starting templates; applications own independent theme and realm copies, and the Demonstrator copies Inlandbase's eHerkenning and example-population approach |
| 2026-12-04 | Proposed | Folded `bdi-core-spi` into `bdi-core-runtime`, documented the thirteen Core extension points as the contract, and removed the unconsumed `AssociationProvider` (COMP-2381 wayfinder ticket COMP-2468) |
| 2026-12-04 | Proposed | Pointed the existing-database consequence at the cutover rules: full reset per ladder rung, per-environment approval, re-flatten at merge (COMP-2381 wayfinder ticket COMP-2463) |
| 2026-12-04 | Proposed | Replaced the transitional one-way sync with the upstream-first change flow: Core changes only by Core pull request, prerelease-pinned cross-repository loop, release on every merge, one ticket with one pull request per repository (COMP-2381 wayfinder ticket COMP-2458) |
| 2026-12-07 | Proposed | Amendment (2026-12-06) to §6: the `@bdinetwork` npm packages are published to GitHub Packages under the new `bdinetwork` GitHub organisation instead of npmjs, at the product side's request (COMP-2431); consumers need a token even for public packages |
| 2026-12-07 | Proposed | Cross-Repository Change Loop is release-first: no pull-request prerelease; the application moves to the Core release (COMP-2488, TDR-CORE-0092) |
