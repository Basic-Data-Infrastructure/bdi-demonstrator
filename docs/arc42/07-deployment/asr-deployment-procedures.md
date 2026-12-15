---
status: Review
lastUpdate: 2026-12-04
---

# CTN ASR Deployment Procedures

> Copied verbatim from the CNCL-BDI repository, Inlandbase arc42 `07-deployment/asr-deployment-procedures`, on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this document is maintained in the BDI demonstrator.

This document describes how the Association Register is built, deployed, configured and operated. The procedures are those of the stacks that exist today: **Preview** and the Interim Environments **dev**, **tst** and **acc**, all on the AKS cluster `dev-aks` (see the Deployment View (CNCL-BDI Inlandbase docs, not carried over)). There is no production environment yet. The ASR is packaged as portable OCI images and is **cloud-agnostic by intent**, but Azure is the only platform the procedures have been run on; the AWS and Vault examples further down are untested equivalents.

The operator's runbook, with every detail and caveat, is [`docs/arc42/07-deployment/asr-preview-environment.md`](asr-preview-environment.md). This document is the summary and must not contradict it.

> **Stack reminder.** [ADR-00002](../../../bdi-core/docs/arc42/09-decisions/00002-define-a-preferred-stack.md) selects **Quarkus + PostgreSQL + Keycloak**, packaged as an OCI image and deployed onto a managed container runtime. The procedures below assume that stack.

## Prerequisites

- **Java 25 LTS** (Temurin / Eclipse Adoptium recommended)
- **Maven**, through the wrapper: the repository-root `./mvnw` pins the Maven version, and the `mvnw` in each module delegates to it
- **Docker / Podman** for running local Dev Services and Testcontainers, and for a local image build
- **`yarn`**, only to build the Keycloak login theme (`keycloak-theme/`)
- **`az`** and **`kubectl`** for deploying: `az` signed in to the Topsector Logistiek tenant, `kubectl` with the `dev-aks` context
- **The hub VPN** (Azure VPN Client profile `hub-vnet`): the cluster's API server is private
- Push access to the container registry `cnclbdidashacr.azurecr.io`

## Local build and run

Run these from the module's own directory (`asr-service/` for the API):

```bash
./mvnw quarkus:dev      # run locally; Dev Services start PostgreSQL and Keycloak
./mvnw test             # unit tests
./mvnw verify           # adds the Testcontainers tier (needs Docker)
```

To build every module in one go, run `./mvnw verify` at the repository root; `-Drevision=x.y.z` versions every module at once.

## Deployment

### Build the OCI image

The `images` profile builds a portable OCI image from `asr-service/` with Jib:

```bash
# Build the JVM image with Jib (no Dockerfile, no Docker needed to build): loads bdi/asr into the
# local daemon for the host architecture
./mvnw -Pimages package -DskipTests

# Push a multi-arch (linux/amd64 + linux/arm64) manifest list to a registry instead; credentials come
# from the usual Docker credential helpers or quarkus.container-image.username/password
./mvnw -Pimages package -DskipTests \
       -Dquarkus.container-image.registry=<registry> \
       -Dquarkus.container-image.push=true \
       -Dquarkus.container-image.tag=$(git rev-parse --short HEAD)
```

The deployed stacks run four images from `cnclbdidashacr.azurecr.io`, all built with Jib by `release.sh deploy` and pushed straight to the registry:

| Image | Built from |
|---|---|
| `bdi/asr` | `asr-service/` — the API, and the changelog the `liquibase-update` init container applies |
| `bdi/asr-frontend` (Participant Portal) | `asr-participant-portal/` |
| `bdi/asr-admin-portal` | `asr-admin-portal/` |
| `bdi/keycloak` | `keycloak/docker/Dockerfile` with the keycloakify theme (`keycloak-theme/`), tagged `<keycloak.version>-<revision>` from the root `pom.xml` |

The tags are mutable (`1.0.0-SNAPSHOT` for Preview, `1.0.0-SNAPSHOT-<env>` for an Interim Environment); an environment runs an image by **digest**, never by tag. Every image carries its git revision as the label `org.opencontainers.image.revision`.

### Deploy the API and the portals

Argo CD deploys every environment from the Helm charts [`charts/bdi-asr`](../../../charts/bdi-asr) and [`charts/bdi-keycloak`](../../../charts/bdi-keycloak), with the values files [`demonstrator-deploy/envs/<env>/`](../../../demonstrator-deploy/envs) on `main`, where each image is pinned by digest. A new image reaches an environment only through a **release commit** on `main` that changes a digest there. [`pin-release.sh`](../../../pin-release.sh) makes that commit; [`release.sh`](../../../release.sh) `deploy` builds, pushes and then calls it. No GitHub Actions workflow builds, pushes or deploys these images.

```bash
./release.sh --env dev deploy --no-version                  # dev: jars → images (Jib) → release commit → verify
./release.sh --env dev deploy --no-version --skip-jars      # reuse the existing build output
./release.sh --env dev deploy --no-version --frontend-only  # only the two portals
./release.sh --env dev deploy --no-version --dry-run        # print the build and the release it would run
./release.sh --env dev deploy --version 0.9.1               # a versioned release (below)
./release.sh --env tst release --from dev --keycloak        # promote up the ladder: tst from dev,
./release.sh --env preview release --from tst --keycloak    #   preview from tst,
./release.sh --env acc release --from preview --keycloak    #   acc from preview
./release.sh verify                               # running images vs the digests main pins, plus smoke checks
./release.sh help                                 # the full surface
```

A build names its version or says it has none: `deploy` needs `--version X.Y.Z` or `--no-version`. `preview.sh` still works: it says "preview.sh is now release.sh" on stderr and runs `release.sh` with the same arguments. The old direct form `./release.sh --env tst --from dev` is a usage error; pinning is now the `release` command (`./release.sh --env tst release --from dev`), or `pin-release.sh` directly.

**The ladder.** A release climbs the environments [`demonstrator-deploy/ladder.yaml`](../../../demonstrator-deploy/ladder.yaml) lists, lowest first: dev, tst, preview, acc. `deploy` (the step that builds) goes only to dev, the first rung, with `--version` or `--no-version`. `release --from <env>` is allowed only from the rung directly below the target: tst from dev, preview from tst, acc from preview; `release` without `--from` only to dev. Every other combination, a missing or unreadable ladder, and an environment it does not list exit 2 and name the allowed source. The emergency path outside the ladder is `./pin-release.sh --env <env> …` run directly, which reads no ladder. `verify`, `reset` and `master-users` do not read it either.

A deploy:
1. Packages the jars and builds the images with Jib, pushing them to the registry.
2. Calls `pin-release.sh`, which resolves each image's digest, checks its revision label (**tst and acc take only a clean build of a commit on `origin/main`**), and pushes a release commit to `main` that changes only the digests in `demonstrator-deploy/envs/<env>/`.
3. Waits until Argo CD shows the environment Synced and Healthy at that commit and every running container runs the pinned digest, then runs the smoke checks.

### Versioned release

A versioned release gives one build a semantic version and records it three times: an annotated git tag `v<version>` on the built commit, a GitHub Release `v<version>`, and the ACR tag `<version>` on each of the four images dev pins (`bdi/asr`, `bdi/asr-frontend`, `bdi/asr-admin-portal`, `bdi/keycloak`; all four, whichever the run built). The tag message and the Release body are the release notes: `v<version> (<short sha>)`, then the `COMP-<n>` keys of the commits since the previous `v*` tag, one per line, from commit subjects only. Merges, the second parent of a merge that only re-records history, and release commits (commits that change only `demonstrator-deploy/`) do not count. [`scripts/release/release-notes.sh`](../../../scripts/release/release-notes.sh) `<from> <to> <version>` prints them from git alone.

```bash
# The first version: no v* tag exists, so --notes-since starts its notes (the revision every environment ran before).
./release.sh --env dev deploy --version 0.9.0 --notes-since c0bb0e32d
# Every later version takes its notes from the previous v* tag.
./release.sh --env dev deploy --version 0.9.1
# Then promote dev's digests; the release commit reads "release <env> v0.9.1 …".
./release.sh --env tst release --from dev --keycloak
./release.sh --env preview release --from tst --keycloak
./release.sh --env acc release --from preview --keycloak
```

The order is fixed: build, release to dev, verify, and only then the git tag (pushed as that one ref, `git push origin refs/tags/v<version>`), the GitHub Release (`gh release create --verify-tag`) and the ACR tags (`az acr import` from the digest, never `--force`). Before anything is built, `--version` is refused when it is not `MAJOR.MINOR.PATCH`, when `v<version>` exists locally or on origin, when it is not higher than the highest `v*` tag, when the build is not of a clean commit on `origin/main`, when the ACR tag exists, for an environment other than dev, and when nothing an image is built from changed since the previous `v*` tag (the five image modules, `portal-shared` and the root build files, tests and Markdown aside; a chart, values or realm change is already live through Argo CD). `--force` skips only that last check; `--notes-since` is required for the first version and refused after it. A refusal suggests the next patch and the next minor version. After the three records, a fourth step records the version in Jira (project COMP): Jira version `<version>` is created as released (dated the day of the tag) when it does not exist, and never released when it already exists unreleased, a planned version such as the 1.0 milestone `1.0.0`; it is added, add-only, as Fix Version to every ticket in the release notes that does not carry it yet, so Fix Version lists every release a ticket shipped in (never the same version twice); Fix Version `1.0.0` and any other are kept. The tickets are read from the same notes file as the tag and the Release, so Jira and the GitHub Release cannot disagree. It calls the Jira REST API with an API token from the environment (`JIRA_EMAIL`, `JIRA_API_TOKEN`; `JIRA_BASE_URL` defaults to `https://topsectorlogistiek.atlassian.net`; setup in [`RELEASE.md`](../../../RELEASE.md)). `--dry-run` lists the planned Jira changes and makes none, and a second run for the same tag changes nothing. A Jira failure or a missing token does not fail the release: the run names the tickets not updated and the retry, `./release.sh jira-versions v<version>`, which reads the keys from the tag annotation. This is the one write to Epics, Stories and Bugs besides `--parent` and links, see [`issue-tracker.md`](../../../bdi-core/docs/agents/issue-tracker.md).

A refused or failed release creates no tag; if tagging fails part-way, the run names which of the three exist. It never deletes or moves a tag. A promotion names `v<version>` in its commit subject when every digest it promotes carries the same `X.Y.Z` tag in ACR; otherwise it warns, naming the images without that tag, and promotes as before.

The deploy restarts nothing itself; Argo CD rolls the pods when the release commit changes a digest. The script switches the `az` subscription and connects the VPN when the private API server is unreachable. `deploy-preview.sh`, `deploy-keycloak.sh` and `reset-preview.sh` are thin wrappers over it.

**Two paths reach an environment.** The *images* are built from your working tree and reach the environment through a release commit. The *charts, the values files and the Keycloak realm files* come from `origin/main` through **Argo CD**; the App-of-Apps root and the platform components stay under `infrastructure/azure-cluster/` (CNCL-BDI Inlandbase docs, not carried over). A chart or values change therefore deploys by merging to `main`, not by running the script; the script's preflight warns when your checkout and the synced revision differ.

**Force an Argo CD sync** (Argo CD has no public endpoint; reach it over the VPN at <https://argocd.int.preview.demonstrator.bdinetwork.org>, which resolves only for a VPN profile that carries the hub DNS server). Sync the application (asr, keycloak, mailpit, or <app>-<env>) in the UI. Break-glass when that name does not resolve:
```bash
kubectl -n argocd port-forward svc/argocd-server 8080:443   # then http://localhost:8080
```

> **Built ahead of its decision records.** The Helm charts ([TDR-BDI-DEMONSTRATOR-0089](../09-decisions/tdr/TDR-BDI-DEMONSTRATOR-0089-helm-charts-replace-kustomize.md)) and promotion by image digest ([TDR-BDI-DEMONSTRATOR-0088](../09-decisions/tdr/TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-demonstrator-deploy.md)) are in use, while both records are still Proposed. As built, the migration runs in the `liquibase-update` init container, not as TDR-BDI-DEMONSTRATOR-0089's pre-upgrade Job (the chart supports both through `migrations.mode`), and the values files live in this repository's `demonstrator-deploy/` directory, not in TDR-BDI-DEMONSTRATOR-0088's separate deploy repositories.

### Deploy the portals (frontend)

The portals are two Quarkus applications that each serve a Vue 3 SPA and run the OIDC login server-side as a backend-for-frontend ([ADR-00027](../../../bdi-core/docs/arc42/09-decisions/00027-frontend-auth-bff-via-quarkus-oidc.md), [ADR-00028](../../../bdi-core/docs/arc42/09-decisions/00028-asr-portal-frontend-stack.md), [ADR-00033](../../../bdi-core/docs/arc42/09-decisions/00033-split-admin-and-participant-portals-and-realms.md)): the Participant Portal (`asr-participant-portal/`, deployed as `asr-frontend`) and the Admin Portal (`asr-admin-portal/`). They are built and deployed as OCI images by the same `release.sh deploy`; there is no static-site host or CDN. `mvn package` runs the whole frontend pipeline (npm ci, ESLint, Vitest, Vite build) through Quinoa, so a lint or unit-test failure means no image can be built.

### Deploy Keycloak

Keycloak is deployed by the same script: it builds the keycloakify login theme, builds `bdi/keycloak` (Keycloak 26.8.2 with the theme baked in), releases its digest like the other images and checks the `asr-participant` realm's OIDC discovery document.

```bash
./release.sh --env dev deploy --no-version --keycloak       # the ASR and Keycloak
./release.sh --env dev deploy --no-version --keycloak-only  # only Keycloak
```

Realm files are imported with `--import-realm`, which **skips a realm that already exists**. A changed realm file reaches a running Keycloak only through the Admin REST API or a realm reset (below); an Argo CD sync alone does not promote it.

### Reset an environment

```bash
./release.sh reset                     # realms + asr database, then re-import, re-migrate and re-seed
./release.sh reset --db-only | --keycloak-only | --no-seed | --dry-run
```

A new build in a freshly reset environment takes two runs: release it first (`deploy` or `release`), then `reset`, so the replay runs in the image `main` now pins; `deploy --reset` is refused.

A reset **destroys** every onboarding, participant, system, organization and non-seeded user in that environment. It drops the `asr` database's `public` schema and deletes the non-master realms, so Liquibase replays the whole changelog and Keycloak re-imports the committed realm files. Preview, dev and tst come back with the dev demo seed; acc comes back with the real CTN members only.

### Verify Deployment

The Quarkus health endpoints are on the **management port (9000)**, which the ingress does not expose; Kubernetes uses them as liveness, readiness and startup probes.

- **Liveness**: `GET /q/health/live`
- **Readiness**: `GET /q/health/ready`
- **Startup**: `GET /q/health/started`
- **OpenAPI**: `GET /q/openapi` on the management port only; it is not served on the public business port

Check them through a port-forward:
```bash
kubectl -n asr port-forward deploy/demonstrator-asr-api 9000:9000
curl http://localhost:9000/q/health/ready
```

From outside, `./release.sh verify` checks the image digests and the public URLs, and the `deployment-smoke-preview` workflow probes Preview every two hours: both portals answer 200, the `asr-participant` realm answers 200, and the admin API refuses an anonymous caller. The `test-automation-smoke` workflow runs the `@smoke` Playwright subset against Preview once a day. It also listens for a `preview-deployed` dispatch, but nothing sends that yet, so a deploy is smoke-tested at the next scheduled run.

To see **which revision runs**, read the last release commit for the environment on `main` (`git log -1 origin/main -- demonstrator-deploy/envs/<env>/`; its body names each image's digest and revision) or the image label `org.opencontainers.image.revision`; the mutable image tag says nothing.

## Database Migrations

The application uses **Liquibase** (built into Quarkus, [TDR-CORE-0001](../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0001-liquibase-owns-schema.md)). The CTN application master at `asr-service/src/main/resources/db/changelog/changelog-master.yaml` aggregates the core master from `bdi-core-runtime` and the selected eHerkenning and document masters from their marketplace artifacts. Liquibase resolves these resources from the assembled application classpath; the seeds remain CTN-owned and are included last.

The **dev and test profiles** (local runs and tests) apply the changelog at application startup (`quarkus.liquibase.migrate-at-start=true`). **A deployed stack never migrates from the serving process** (`%prod.quarkus.liquibase.migrate-at-start=false`): the init container `liquibase-update` of the `demonstrator-asr-api` pod runs the same backend image (same digest) in Quarkus init-and-exit mode (`QUARKUS_INIT_AND_EXIT=true`, `QUARKUS_LIQUIBASE_MIGRATE_AT_START=true`) before the app container starts; it applies the changelog and exits, and a non-zero exit blocks the app container. Every rollout therefore migrates first.

The Liquibase contexts (`migrations.contexts` in `demonstrator-deploy/envs/<env>/asr.values.yaml`) decide which seed data an environment gets:

| Environment | Contexts | Effect |
|---|---|---|
| Preview | `prod` (the image's pinned default) | schema only; `./release.sh reset` applies the dev demo seed afterwards with a second init-and-exit run under `prod,dev` |
| dev, tst | `prod,dev` | the dev demo seed (`999-dev-demo-seed.yaml`) on every rollout, when missing or changed |
| acc | `prod,ctn-accept` | the real CTN members (`ctn/999-ctn-accept-seed.yaml`), applied once |

### COMP-2443 fresh-install baseline

The modular baseline is for an **empty database only**. It is not an in-place upgrade from the previous ASR changeset history; do not point it at a database containing ASR data or old `DATABASECHANGELOG` rows. A cutover requires a planned replacement of the ASR database, and all data in that database is lost. Coordinate a maintenance window: a normal rollout attempts migration before the new application starts and must not run this baseline against the old database. The previous changelog is retained as a test-only schema comparison fixture, not as a production upgrade path.

**Cutover rules** (decided in the COMP-2381 wayfinder ticket COMP-2463):

1. **Full reset, never `--db-only`.** Each environment cuts over with the full `./release.sh --env <env> reset`: it drops the `asr` schema, deletes and re-imports the non-master realms, re-migrates and re-seeds. `--db-only` is not used for the cutover: it leaves Keycloak organizations and system clients pointing at participants that no longer exist.
2. **The cutover rides the ladder.** When the first build of the modular reactor climbs the ladder, each rung (dev, tst, preview, acc) gets `release` and then `reset` back to back in one announced slot, as for any fresh build ([Reset an environment](#reset-an-environment)). There is no separate cutover day. A rung that receives the modular build without its reset fails closed: the baseline's first `createTable` fails on the existing schema, the `liquibase-update` init container exits non-zero, and the old pod keeps serving (rolling update) with its data untouched.
3. **Approval before the reset.** dev and preview: a team announcement is enough (demo-seeded, reset routinely). tst: the test engineer approves, because the test data and accounts are hers. acc: the PO approves, because acc comes back with the real CTN member seed only and everything onboarded there by testers or the PO is lost. Record each approval on COMP-2463 before that rung is reset.
4. **Acceptance identities.** Before resetting acc, check that the participant, owner and applicant IDs of the `ctn-accept` seed exist in the acc participant realm file that the reset re-imports; `CtnAcceptSeedAppliedTest` checks the committed seed against the committed realm fixture, not the deployed realm. On a mismatch, stop and coordinate the identity change separately.
5. **Schema changes on `main` before the merge are re-flattened at merge time.** Until `feat/COMP-2381` merges, `main` keeps receiving legacy changesets (e.g. `027`). The merge folds every changeset `main` gained since the flattening into the module baselines and adds it to the test-only legacy fixture, so `LiquibaseSchemaEquivalenceIT` still proves the two schemas equal. There is no schema freeze on `main`. After the merge, schema changes are ordinary new changesets on the module changelogs.

```bash
# Dev mode applies the changelog (dev context, incl. demo seed) at startup (run in asr-service/):
./mvnw quarkus:dev

# Out-of-band via the Liquibase CLI against a database you can reach. The search path
# must contain the application and all selected module changelog resources under their
# classpath-relative paths, so the CLI records the same logical filenames as the image.
# --contexts is MANDATORY: a context-less run also applies the dev demo seed.
liquibase --search-path=<assembled-resource-root> update \
  --url=jdbc:postgresql://<host>:5432/<db> \
  --username=<user> --password=<password> \
  --changelog-file=db/changelog/changelog-master.yaml \
  --contexts=prod
```

The deployed databases are private and not reachable from a laptop. `release.sh` runs SQL and Liquibase CLI commands against them from a throwaway pod (`liquibase/liquibase:4.33`, since the backend image carries no CLI) and applies the demo seed from a second throwaway pod on the backend image, both with the same `demonstrator-asr-db-migration` Secret the init container uses; no credential leaves the cluster.

To verify applied changesets:
```sql
SELECT orderexecuted, id, author, dateexecuted, exectype
FROM databasechangelog
ORDER BY orderexecuted DESC
LIMIT 10;
```

## Configuration

### Environment variables

Quarkus resolves configuration in this order: profile-specific properties → `application.properties` → environment variables → command-line. Secrets are injected at runtime from the configured secret store; properties refer to them indirectly (`${...}`).

Environment variables the deployed `demonstrator-asr-api` gets (from the `bdi-asr` chart's [`backend-deployment.yaml`](../../../charts/bdi-asr/templates/backend-deployment.yaml) and the environment's values file; secret values come from Key Vault through the External Secrets Operator):

| Variable | Purpose |
|---|---|
| `QUARKUS_DATASOURCE_JDBC_URL` | PostgreSQL JDBC URL (Secret `demonstrator-asr-db-runtime`) |
| `QUARKUS_DATASOURCE_USERNAME` | DB username (Secret `demonstrator-asr-db-runtime`) |
| `QUARKUS_DATASOURCE_PASSWORD` | DB password (Secret `demonstrator-asr-db-runtime`) |
| `QUARKUS_OIDC_AUTH_SERVER_URL` | Keycloak issuer URL of the Participant Realm (`.../realms/asr-participant`) |
| `QUARKUS_OIDC_CLIENT_ID` | OIDC client ID (`quarkus-app`) |
| `QUARKUS_OIDC_CREDENTIALS_SECRET` | OIDC client secret (Secret `asr-keycloak-clients`) |
| `QUARKUS_OIDC_ADMIN_AUTH_SERVER_URL` | Keycloak issuer URL of the Admin Realm (`.../realms/asr-admin`) |
| `QUARKUS_KEYCLOAK_ADMIN_CLIENT_*` | Keycloak Admin API access for the Participant Realm: in-cluster server URL, realm, client `asr-service-admin`, its secret, grant type |
| `ASR_ADMIN_REALM_ADMIN_CLIENT_CLIENT_SECRET` | Client secret for Keycloak Admin API access to the Admin Realm (Secret `asr-keycloak-clients`) |
| `ASR_MAIL_FROM` | The one sender of every mail the register sends, `Display Name <address>`; default `BDI Demonstrator Association <noreply@demonstrator.bdinetwork.org>`. It feeds `quarkus.mailer.from`. Keycloak's two realms take the same sender from `ASR_MAIL_FROM_ADDRESS` and `ASR_MAIL_FROM_NAME` (the `smtpServer.from` / `fromDisplayName` placeholders); the charts set all three from `mailFrom` in `demonstrator-deploy/envs/<env>/asr.values.yaml` and `keycloak.values.yaml` |
| `QUARKUS_MAILER_HOST` / `_PORT` / `_USERNAME` / `_PASSWORD` | SMTP relay; every deployed stack points at its in-cluster Mailpit catcher |
| `EHERKENNING_TOKEN_PUBLIC_KEY_LOCATION` | Key file that verifies the eHerkenning step-up token. Only the simulated-data stacks (Preview, dev, tst) set it, to the dev asr-participant realm key, which verifies the simulated eHerkenning token; its private half is committed. Every other stack must leave it unset ([TDR-MARKETPLACE-0096](../../../bdi-marketplace/docs/arc42/09-decisions/tdr/TDR-MARKETPLACE-0096-eherkenning-step-up-trusts-the-own-realm-pinned-to-issuer-and-client.md)) |
| `EHERKENNING_TOKEN_TRUST_OWN_REALM` | `true` on acc only: trust the stack's own asr-participant realm's JWKS, at `QUARKUS_OIDC_AUTH_SERVER_URL` + `/protocol/openid-connect/certs`. On every prod-profile stack the token must also carry `iss` = `QUARKUS_OIDC_AUTH_SERVER_URL` and `azp` = `asr-frontend`. A stack with neither variable (production, until KEYC-1192) refuses every eHerkenning token. `infrastructure/azure-cluster/envs/asr-env-contract.sh` enforces both variables per environment |
| `ASR_ONBOARDING_PARTICIPANT_PORTAL_BASE_URI` | **Required, no default.** The participant portal's public origin, used to build every link mailed to an applicant (the invitation's access-code link and each status mail's call-to-action). The service fails at boot when it is unset. Replaces `ASR_ONBOARDING_KEYCLOAK_ACTIVATION_REDIRECT_BASE_URI` ([TDR-CORE-0076](../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0076-invited-applicant-claims-account-via-email-otp-from-asr-sent-invitation.md)); an environment that still sets only the old name fails at boot |
| `KVK_API_KEY` | KvK API key (from the secret store on acc; Preview, dev and tst use the key KvK publishes for its public test environment; unset ⇒ `NlKvkEnricher` inactive and the NL review run reports nothing-to-run) |
| `KVK_API_BASE_URL` | KvK endpoint — defaults to the paid production register; set to `https://api.kvk.nl/test/api/v1` for a demo deployment on KvK's public test environment (Preview, dev and tst; acc uses production) |

### Secret stores (cloud-specific examples)

**Azure Key Vault (as built):** secrets live in the hub Key Vault `cnclbdidashhubkv`, one key prefix per stack (`dev-` for Preview, `devenv-`, `tst-`, `acc-`). The External Secrets Operator materialises them as Kubernetes Secrets; nobody creates a Secret by hand. Passwords that OpenTofu generates (the PostgreSQL admin password, the Keycloak bootstrap admin password) are rotated through OpenTofu, not with `az keyvault secret set`:
```bash
cd infrastructure/azure-bootstrap/environments/dev
tofu apply -replace=module.spoke.random_password.postgres_admin

# Wait for the External Secrets Operator to refresh (up to one hour), then restart the consumers:
# pods read the Secret as environment variables and do not pick up a change live
kubectl -n asr rollout restart deployment/demonstrator-asr-api
```

The two examples below are untested equivalents for other platforms.

**AWS Secrets Manager:**
```bash
aws secretsmanager update-secret \
  --secret-id ctn-asr/postgres-password \
  --secret-string "<new-password>"
```

**HashiCorp Vault:**
```bash
vault kv put secret/ctn-asr postgres-password=<new-password>
```

In every case the application picks up the new value on the next restart.

## Monitoring

### Logs

The services log plain text to stdout/stderr (no JSON log extension is installed). No central log platform is connected: the platform stacks declare no Log Analytics workspace or Container Insights. Read logs from the cluster:
```bash
kubectl -n asr logs deploy/demonstrator-asr-api -c demonstrator-asr-api -f
kubectl -n asr logs deploy/demonstrator-asr-api -c liquibase-update    # the migration init container
kubectl -n asr logs deploy/asr-frontend
kubectl -n asr logs deploy/asr-admin-portal
```
For an Interim Environment the namespace is `asr-<env>`.

### Metrics

Not built. `asr-service` ships no metrics extension, so there is no `/q/metrics` endpoint, and no metric platform is connected. The target is Prometheus-format metrics through `quarkus-micrometer-registry-prometheus` on the management port, scraped by the platform's metric service; that is not decided or scheduled.

### Standard alerts

No alert rules exist. The table is the intended starting set for when a metric platform is in place. Until then the only automatic signals are the scheduled smoke and end-to-end workflows.

| Alert (target) | Threshold |
|---|---|
| API 5xx errors | > 10 in 5 min — critical |
| Request rate | > 1000 / 5 min — warning |
| Memory usage | > 80% of limit for 15 min — warning |
| P95 response time | > 5s — warning |

## Troubleshooting

### API returns 5xx

1. Check liveness: `curl /q/health/live` on the management port (see "Verify Deployment").
2. Check readiness: `curl /q/health/ready` — failed readiness usually means a downstream (database, Keycloak, KvK API) is unreachable.
3. Pull the recent logs for stack traces.
4. Verify the running pods and rollout (`kubectl -n asr get pods`; `kubectl -n asr rollout history deployment/demonstrator-asr-api`). A pod stuck in `Init` means the `liquibase-update` init container failed: read its log.

### Workload not scaling

No autoscaling is configured: every workload runs one replica, set in the manifests. To scale, change `replicas` in the manifest and merge it to `main`; a manual `kubectl scale` is reverted by Argo CD's self-heal within seconds.

### Database connection issues

```bash
# Are the database Secrets materialised and in sync?
kubectl -n asr get externalsecret
# What did the migration and the app say when they connected?
kubectl -n asr logs deploy/demonstrator-asr-api -c liquibase-update
kubectl -n asr logs deploy/demonstrator-asr-api -c demonstrator-asr-api
```

The database has no public endpoint, so it cannot be probed from a laptop. Common causes: secret rotation not propagated to the workload (restart it), an ExternalSecret that failed to sync, the environment's database missing on the server.

### New route not working

1. Verify the resource class exists and is annotated (`@Path`, HTTP-verb annotation).
2. Verify the deployed image contains the change (compare the digest the environment's values file pins with the image you built).
3. Verify the new route appears in `/q/openapi` on the management port (not reachable through the public ingress) — if not, the build did not include the change.

### Environment still serving an old version

A deploy that "succeeds" but does not change runtime behaviour almost always means the release did not land or the old pods are still serving, not that the build was wrong. Diagnose in order:

1. Compare the deployed revision (the last release commit under `demonstrator-deploy/envs/<env>/` on `main`, or the image label `org.opencontainers.image.revision`) against the commit you built. The image tag is mutable and proves nothing.
2. Confirm the new pods are actually running the pinned digest and Ready (`./release.sh verify` compares each running image with the digest `main` pins; `kubectl -n asr rollout status deployment/demonstrator-asr-api`); check that Argo CD shows the app `Synced`/`Healthy`.
3. If Argo CD has not reached the release commit yet, re-sync it; a `rollout restart` does not help, because the pods already run whatever digest is pinned.
4. If the change is in a manifest or a realm file rather than in an image, check that it is merged to `main`: those reach the cluster through Argo CD, not through `release.sh`. There is no CDN or other cache in front of the ingress.

## Rollback

### Application

Roll back by **reverting the release commit** on `main`; Argo CD then deploys the previous digests. `pin-release.sh` prints the exact command after every release; from any checkout:
```bash
d=$(mktemp -d) && git fetch origin main && git worktree add --detach "$d" origin/main \
  && git -C "$d" revert --no-edit <release-sha> && git -C "$d" push origin HEAD:refs/heads/main; git worktree remove --force "$d"
```

**Charts, values and realm files:** revert the commit on `main` and let Argo CD reconcile.

### Database migration

The policy is **roll-forward only** (TDR-CORE-0001), and it also binds an application rollback: the reverted older image runs against the newer schema: changesets carry no `rollback` blocks, and `liquibase rollback` is not used. Roll back by **applying the inverse change as a new forward changeset**. Never delete or edit an already-applied changeset.

```sql
-- Verify the schema state after the corrective changeset
SELECT id, author, dateexecuted, exectype
FROM databasechangelog
ORDER BY orderexecuted DESC
LIMIT 5;
```

## Infrastructure as Code

Cloud resources are provisioned with **OpenTofu**; the Kubernetes workloads are delivered by **Helm charts + Argo CD** (GitOps). Both live next to the application code:

- `infrastructure/azure-bootstrap/modules/` — `hub` (VNet, VPN Gateway, DNS resolver, Key Vault), `spoke` (AKS, PostgreSQL, static public IP, identities, secrets), `ci-runner`, `test-reports`, `design-preview`
- `infrastructure/azure-bootstrap/environments/` — one stack per directory (`hub`, `dev`, `ci-runner`, `test-reports`, `design-preview`, `public-dns`), each with its own key in the remote state
- `infrastructure/azure-cluster/` — the GitOps root: the App-of-Apps root, the platform components and the Argo CD Applications (`apps/`) that deploy the charts
- `charts/` and `demonstrator-deploy/envs/<env>/` — the ASR and Keycloak Helm charts, and each environment's values with the pinned image digests
- `infrastructure/bootstrap-runner/` — the container that bootstraps a fresh cluster (Cilium, Argo CD, the root application)

Provision the cloud resources (an operator runs this; the platform stacks have no pipeline):
```bash
cd infrastructure/azure-bootstrap/environments/dev
export ARM_USE_AZUREAD=true
tofu init -backend-config=backend.hcl
tofu plan
tofu apply
```

Argo CD then reconciles the workloads onto the cluster; see "Deploy the API and the portals" above. AKS is the Azure reference; the manifests are plain Kubernetes, but the OpenTofu modules are Azure-specific.

## Additional Resources

- **Environment URLs**: `https://asr.preview.demonstrator.bdinetwork.org` (Participant Portal and API), `https://asr-admin.preview.demonstrator.bdinetwork.org` (Admin Portal), `https://id.preview.demonstrator.bdinetwork.org` (Keycloak), `https://mail.preview.demonstrator.bdinetwork.org` (Mailpit); for an Interim Environment insert `<env>.` before `preview`.
- **CI pipelines** are defined under `.github/workflows/` (GitHub Actions): `asr-service-ci`, `asr-participant-portal-ci` and `asr-admin-portal-ci` build and test on pull requests and on `main`; the scheduled suites run against Preview. None of them builds an image, runs `tofu apply` for the platform or deploys the ASR. See the Deployment View (CNCL-BDI Inlandbase docs, not carried over) and CI/CD Authentication (CNCL-BDI Inlandbase docs, not carried over).
- **The operator's runbook**: [`docs/arc42/07-deployment/asr-preview-environment.md`](asr-preview-environment.md).

## Quick Reference

```bash
# Deploy, verify, reset (repository root; --env dev|tst|acc for an Interim Environment)
./release.sh --env dev deploy --no-version
./release.sh --env tst release --from dev
./release.sh verify
./release.sh reset --dry-run

# Status
kubectl -n asr get pods,ingress
kubectl -n keycloak get pods,ingress

# Health and OpenAPI (management port only; not public)
kubectl -n asr port-forward deploy/demonstrator-asr-api 9000:9000
curl http://localhost:9000/q/health/ready
curl http://localhost:9000/q/health/live
curl http://localhost:9000/q/openapi
```
