---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0090: Keycloak Realms Are Configured by keycloak-config-cli; Seeds Are Separate and Created Once

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0090 (`keycloak-realms-configured-by-keycloak-config-cli`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-11-11*  
*Status: Proposed*  
*Deciders: Hartmut Benz, in the CI/CD delivery-plan grilling session of 2026-11-10/11*

## Context and Problem Statement

Deployed Keycloak starts with `--import-realm`, which creates a missing realm and **skips an existing one**. Changes to
running realms are therefore made by hand-written scripts against the admin REST API (`apply-email-as-username.sh`
and others, each with its own `*ApplyScriptIT`). The realm files mix structure with seed data: in dev and tst the
participant realm carries 12 organizations, 26 users and 14 clients, and each environment keeps its own copy.

ASR also writes into Keycloak at runtime: `KeycloakParticipantOrganizations` creates and deletes organizations and
members, `KeycloakSystemProvisioner` creates and removes system clients (prefixed `SystemClientId.PREFIX`), and
`AdminRealmUsers` manages admin-realm users. The Keycloak seeds are paired with Liquibase seeds through fixed
`keycloak_organization_id` UUIDs. acc is seeded too, with the real CTN members of `ctn/ctn-accept-members.sql`;
that seed is temporary and is expected to stop between milestones 1.0 and 1.1.

## Considered Options

### Option 1: Keep `--import-realm` plus apply scripts
- **Cons**: every change is a new imperative script and a new IT; drift between environments goes unnoticed.

### Option 2: Ordered `kcadm.sh` scripts
- **Cons**: still imperative; idempotency is written by hand in every script.

### Option 3: keycloak-config-cli (adorsys), declarative
- **Pros**: the file is the desired state; re-applying corrects drift.
- **Cons**: it may delete what it manages, so its scope has to be drawn carefully.

## Decision Outcome

**Chosen option**: Option 3.

- **Structure only.** kcc owns realm settings, authentication flows, identity providers, client scopes, roles, and
  the static `asr-*` and portal clients. It manages the client-role grants of the service accounts of those clients
  (a `users` entry `service-account-<clientId>` per grant) and no other user. It never manages organizations,
  other users or `SystemClientId.PREFIX` clients, which ASR owns at runtime. kcc removes a granted role from a
  `users` entry whose role list no longer holds it, or which no longer names the role's client, but it leaves every
  grant of a service account whose `users` entry is gone: remote state does not cover users. A grant is therefore
  narrowed by shortening or emptying its list, never by deleting the entry
  (`KeycloakConfigCliRealmIT.aSecondRun_removesAGrantTheFileNoLongerLists_butNotOneWhoseUserEntryIsGone`, on
  `6.6.0-26.8.1`). `import.remote-state.enabled=true`, so kcc deletes only the clients and other objects it created
  itself. Remote state does not cover organizations: a file with an `organizations` list
  deletes every organization the list lacks, ASR's included, unless kcc runs with
  `IMPORT_MANAGED_ORGANIZATION=NO_DELETE` (spike finding (b3)). The structure files therefore carry no
  `organizations` key, and the realm-file test asserts it; that assertion, not remote state, is what keeps ASR's
  organizations safe.
- **One file per realm** in the keycloak release unit (`keycloak/realms/<realm>.yaml`). Environment differences are
  only `$(env:…)` variables, fed from Helm values and ESO secrets. Dev-only realms (`eherkenning-sim`,
  `quarkus-realm`) are switched on per environment, and never in acc, int or prod.
- **When it runs.** At deploy, as a `post-install,post-upgrade` hook Job, and at Keycloak startup, as a native sidecar
  in the Keycloak pod that waits for readiness, applies once and idles. Only one replica applies, so a rolling restart
  triggers one run. There is no schedule. The import cache is **off**, so an unchanged file still corrects drift. A
  failed import fails the deploy. `--import-realm` is dropped. The hook Job and the sidecar never run at once: the
  Job waits until the sidecar has applied, and a run that exits 1 on a 409 is retried once (spike finding (d)).
- **Image.** The upstream `adorsys/keycloak-config-cli` release built for our Keycloak, pinned by digest and copied
  into each Landing Zone's registry like every other image: `6.6.0-26.8.1` (built against Keycloak 26.8.1, with
  adorsys/keycloak-config-cli#1749 and #1658), digest
  `sha256:1fafe0823820981c5d33d0e7682a27a817f4a178ab6933387a5c2fca366f92f2`, in the TSL Landing Zone as
  `cnclbdidashacr.azurecr.io/bdi/keycloak-config-cli:6.6.0-26.8.1`. The digest is of its multi-arch index, which
  carries amd64 and arm64, so it runs on the arm64 AKS node pool (`Standard_D4ps_v6`). The tests pull the same digest
  from Docker Hub.
- **Seeds.** Users and clients may be seeded in PR Environments, tst and acc, never in int or prod. The acc seed (the
  CTN members of `ctn/ctn-accept-members.sql`) is temporary and is expected to stop between milestones 1.0 and 1.1;
  until then it is loaded as it is today, not through kcc. After that, only PR Environments and tst are seeded.
  - **Organizations are not seeded through kcc.** kcc creates organizations, but not with the fixed IDs the Liquibase
    seeds pair with: Keycloak's organization endpoint assigns its own ID (spike finding (a1)). Organization seeds
    matter only in dev and tst, and there the realm is wiped and reloaded rather than reconciled: the seeded
    organizations go in with the realm when it is created, which keeps their IDs (a2), so they still pair with the
    Liquibase seeds by `keycloak_organization_id`. No kcc file lists organizations, so FULL never deletes ASR's (b3).
  - Each Keycloak seed ships in the **asr** release unit next to its paired Liquibase seed, so the fixed IDs change
    in one commit.
  - The seed is applied by a kcc Job in `bdi-asr`.
  - It is **created once**: on `post-install` or an explicit environment reset, so what testers do to seeded data
    stands until the next reset. The Job never runs with remote state off: that deletes clients absent from the file,
    ASR's system clients included. It runs in kcc's no-delete mode only once an IT has proved that mode spares them.
- **Tests.** One IT starts a Testcontainers Keycloak and runs kcc over the realm files twice, the second time to prove
  idempotency. It carries the assertions of the three `*ApplyScriptIT`s, and the apply scripts are deleted once it is
  green.

### Consequences
- **Positive**: realm changes are diffs to a file; drift is corrected on every deploy and restart.
- **Negative**: a misdrawn scope could delete runtime data. That is why the scope is structure-only and the spike
  below comes first. A single `organizations` key in a structure file would delete ASR's organizations on the next
  run (b3).
- **Neutral**: the release-unit split of [TDR-BDI-DEMONSTRATOR-0087](TDR-BDI-DEMONSTRATOR-0087-asr-and-keycloak-are-separate-release-units.md) decides
  where each file lives.

## Implementation Plan

1. **Spike, tracked as COMP-2185**, against our pinned Keycloak 26.x. It must show:
   - (a) organizations import with fixed IDs; if not, organizations are not seeded (see Seeds);
   - (b) remote state leaves ASR-provisioned clients, organizations and users alone;
   - (c) the cache flag behaves as described;
   - (d) two concurrent runs end in the same state.

   The findings are written into this record.
2. **Migration, tracked as COMP-2186.** Split each realm file and its per-environment copies into structure and seeds;
   a diff proves every copy is covered.

## Spike findings

Spike COMP-2185, run by `KeycloakConfigCliSpikeIT` (`asr-service/src/test/java/org/bdinetwork/asr/config/`), one test
per question. It is opt-in and runs, alone, with `./mvnw -Pkeycloak-config-cli-spike verify` from `asr-service/`; a
plain `verify` skips it. Keycloak is the dev pin of `application.properties` (`quay.io/keycloak/keycloak:26.8.2`). The
findings below were recorded on the `edge` build of upstream `main` (6.5.2-SNAPSHOT, built against Keycloak 26.8.1,
pushed 2026-11-24), digest `sha256:ccd347e77c1944dee35b0b3c2e24f92dadbc3848e229273bd3c60b9ecd9c7e3c`, an amd64-only
image that `edge` has since moved past. `KeycloakConfigCli.IMAGE`, the one kcc pin in the tests, now names the
multi-arch release `6.6.0-26.8.1` instead; the spike re-run on it passed natively on arm64 on 2026-11-30 and passed
all nine tests on 2026-12-03, so the findings hold for the release. kcc is configured only through environment
variables (`IMPORT_REMOTESTATE_ENABLED`, `IMPORT_CACHE_ENABLED`, `IMPORT_MANAGED_ORGANIZATION`,
`IMPORT_FILES_LOCATIONS`).

| Question | Verdict | Evidence (test, observed output) |
|----------|---------|----------------------------------|
| (a1) Organizations with fixed IDs | **Disproved.** An `organizations` section creates the organization, with an ID Keycloak assigns; the ID in the file is not kept. | `a1_anOrganizationSection_createsTheOrganization_withAnIdKeycloakAssigns`: fixed id `7c0ffee0-0000-4000-8000-000000000001` imported, organization `spike-fixed-org` created with id `1afdfd3a-…`. |
| (a2) Who drops the ID | **Keycloak.** `POST /admin/realms/<realm>/organizations` with an `id` creates the organization with a new ID. `POST /admin/realms` with the organization in the realm keeps the ID. | `a2_theOrganizationEndpointAssignsItsOwnId_whileARealmCreatedWithTheOrganizationKeepsIt`, without kcc. |
| (a3) A refused organization | **The run still succeeds.** Keycloak refuses the second of two organizations sharing a domain (400); kcc logs a warning, imports no further organization, and exits 0. | `a3_aRefusedOrganization_stopsTheOrganizationImport_andKccStillExitsZero`: `WARN … Failed to import organizations for realm 'spike-a3'. … Domain spike-shared.example is already linked to organization spike-first-org`; only `spike-first-org` exists. |
| (b1) Remote state spares ASR objects | **Proved for a file without an `organizations` key.** An organization, its member, a user and client `system-spike-<realm>`, all created over the admin API, are present after a run with remote state on over a file naming none of them. For users this is what the test shows, not a property of the tool: kcc ships a user import service. | `b1_remoteStateOn_sparesTheOrganizationMemberUserAndClientAsrCreated`: all four present, kcc exit 0. |
| (b2) Detection is real | **Proved.** A client kcc created (`spike-kcc-client`), removed from the file, is deleted by the next run. With remote state **off**, the same run also deletes the ASR client and spares the other three, so the guard can fail. | `b2_aClientKccCreated_isDeletedWhenRemovedFromTheFile_andTheGuardFailsWithRemoteStateOff`: `ASR objects [client:system-spike-spike-b2-off, user:…, member:…, organization:…] -> survivors [user:…, member:…, organization:…]`. |
| (b3) Organizations under an `organizations` list | **Remote state does not cover them.** With `IMPORT_MANAGED_ORGANIZATION=FULL`, kcc's default, a file listing organizations deletes the ASR organization and its membership although remote state is on; the user and the client survive. With `NO_DELETE`, all four survive. | `b3_anOrganizationsList_deletesTheOrganizationAsrCreated_unlessManagedOrganizationIsNoDelete`: FULL `ASR objects [client:…, member:…, organization:…, user:…] -> survivors [client:system-spike-spike-b3-full, user:asr-user-spike-b3-full]`. |
| (c) Cache flag | **Proved.** Cache on: a drifted realm attribute survives a run over the unchanged file. Cache off: the attribute is back. kcc skips by an import checksum it stores in a realm attribute. | `c_cacheOffRevertsDrift_cacheOnLetsItStand`: `spikeMarker` `from-file` -> `drifted` (cache on, still `drifted`) -> `from-file` (cache off). |
| (d) Concurrent runs | **Proved for a fresh realm, with a failure to handle.** Of two simultaneous runs creating the same new realm, at least one exits 0, and the realm after both equals the realm after a single run. Observed, not asserted (timing-dependent): the other run exited 1 on `HTTP 409 Conflict` in `RealmRepository.create`. A concurrent run against an existing realm is not tested. | `d_twoConcurrentRuns_endInTheSameStateAsOne`: asserts at least one exit `0` and a partial export equal to that of a single run; the observed exit pair `0` and `1` is printed. |
| (e) Keys added outside the file | **Kept in client attributes and identity-provider config, removed from protocol-mapper config.** A changed value is reset in all three. | `e_aKeyAddedOutsideTheFile_survivesInClientAttributesAndIdpConfig_andIsRemovedFromAMapperConfig`: after the second run, `spikeForeign: added` is still in the client attributes and the IdP config, and absent from the mapper config. |

**Normalized export (d).** `POST /admin/realms/<realm>/partial-export?exportClients=true&exportGroupsAndRoles=true`,
with these removed or normalized: the keys `id`, `containerId` and `secret` at every depth; realm attributes starting with
`de.adorsys.keycloak.config.` (kcc's import checksum hashes the file, which differs by realm name); the realm name,
replaced by a constant; and every array sorted by its serialized elements, because Keycloak exports roles and scopes in no
fixed order.

**How these findings changed the decision.** The Decision Outcome above already carries them; this list says where.

- *Decision Outcome, "Structure only"*: remote state spares ASR clients and users, and spares organizations only
  where no file lists organizations (b1, b3). It must stay on, because with it off a client absent from the file is
  deleted (b2). The structure files carry no `organizations` key, and the realm-file test asserting that is the
  guard for ASR's organizations.
- *Decision Outcome, "Image"*: when the spike ran, no release supported Keycloak 26.8, and the `edge` image it pinned
  was amd64 only, while the cluster is arm64. The multi-arch 6.6.0 release closed both, so no image of our own is
  built.
- *Decision Outcome, "Seeds"*: organizations are not seeded through kcc, because kcc cannot carry the Liquibase ID
  (a1). They matter only in dev and tst, which wipe and reload the realm; a realm created with its organizations keeps
  their IDs (a2). Pairing by alias is not pursued. Remote state off is ruled out for the seed Job (b2). The
  `no-delete` mode for clients (the other `IMPORT_MANAGED_*` settings) is not tested here and must be proved by an IT
  before the Job runs that way.
- *Decision Outcome, "When it runs"*: the hook Job and the startup sidecar must not both create a realm at the same time:
  the loser fails with a 409. A run over an existing realm was not tested concurrently. The bullet now serializes
  the two.
- *Decision Outcome, "Tests"*: the harness of this spike (Keycloak and a one-shot kcc container on one Testcontainers
  network, kcc configured by environment) carries the idempotency IT. The wrapper `/bin/sh -c 'java -jar …; echo
  KCC_EXIT=$?'` is what keeps a failing run's logs readable.
- *Drift*: kcc resets every value its files hold, but a key someone adds to a client attribute or an identity-provider
  config outside the files stays (e). Drift correction covers values, not added keys there.
- *Consequences, Negative*: the spike answers the "misdrawn scope" risk for remote state, with the guard shown to fail,
  and shows that organizations sit outside that guard.

## Related Documents

- [TDR-BDI-DEMONSTRATOR-0089](TDR-BDI-DEMONSTRATOR-0089-helm-charts-replace-kustomize.md)

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-11-11 | Proposed | From the CI/CD delivery-plan grilling session; recorded under COMP-2178 |
| 2026-11-11 | Proposed | Spike findings recorded (COMP-2185): kcc 6.5.1 ignores organizations; remote state and cache flag verified; two concurrent runs on a fresh realm converge with one failing on 409, a concurrent run on an existing realm untested |
| 2026-11-12 | Proposed | Amended: seeds and dev-only realms never in `int`; PR Environments replace `dev` |
| 2026-11-13 | Proposed | Organizations are not seeded; organization import, if ever needed, goes upstream into keycloak-config-cli. The seed Job never runs with remote state off |
| 2026-11-13 | Proposed | Spike findings folded into the Decision Outcome: hook Job and sidecar serialized |
| 2026-11-13 | Proposed | Corrected (a): organization import exists upstream; the released 6.5.1 image drops it through a build bug fixed on upstream `main` (#1658), not yet released. Upstream contribution dropped from the plan; (a) is re-run on that release. No kcc release targets Keycloak 26.8 yet |
| 2026-11-25 | Proposed | Spike re-run on kcc `edge` (upstream `main` with #1749) against Keycloak 26.8.2, replacing the 6.5.1 findings: organizations import without their fixed IDs, which Keycloak's organization endpoint drops (a1, a2); a refused organization does not fail the run (a3); remote state does not cover organizations, `NO_DELETE` does (b3); added keys survive in client attributes and IdP config (e). Organizations stay unseeded; alias pairing and an arm64 kcc image are open |
| 2026-11-30 | Proposed | Organizations are not seeded through kcc. Their seeds matter only in dev and tst, where the realm is wiped and reloaded with its organizations, keeping their IDs (a2). Alias pairing dropped |
| 2026-11-30 | Proposed | Image: kcc release 6.6.0 (`6.6.0-26.8.1`, multi-arch) replaces `edge`; every spike and realm-file test passes on it natively on arm64. Copied into our registry (COMP-2419) |
| 2026-11-30 | Proposed | The acc seed (`ctn/ctn-accept-members.sql`) is temporary, expected to stop between milestones 1.0 and 1.1 |
| 2026-12-01 | Proposed | Structure files carry the client-role grants of the service accounts `asr-service-admin` and `external-claims-mapper` as `users` entries, so no seed has to grant them; no other users (COMP-2441) |
| 2026-12-03 | Proposed | The tests pin the kcc release `6.6.0-26.8.1` by its multi-arch digest instead of the untagged `edge` digest; the spike re-run on it is green, and the arm64 image is no longer open |
