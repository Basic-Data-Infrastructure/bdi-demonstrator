---
owner: BDI-DEMONSTRATOR
status: Accepted
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0023: Interim environments dev, tst and acc on the preview cluster

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0023 (`interim-environments-on-the-preview-cluster`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: accepted · **temporary** · 2026-10-01 · COMP-1345

**Temporary.** This holds until the Sirrus-managed platform arrives and is then retired with
the environments it describes. The Sirrus deployment gets its own names and layout; nothing
here is a precedent for it, and the names dev, tst and acc are not the DTAIP stages of
`GLOSSARY.md` (CNCL-BDI Inlandbase docs, not carried over).

Until then, more than one stack is needed: testers need a stable tst next to the developers'
preview, and dev and acc follow when needed. Preview was the only stack, with every coordinate
written as a literal: hosts, namespaces, databases, Key Vault keys and image tags. All four
stacks share the `dev-aks` cluster, its ingress IP and the `cncl-bdi-dev-pg` server.

## Decision

- **Preview stays the base.** Each Interim Environment is a Kustomize overlay
  (`azure-cluster/envs/<env>/`) over preview's unchanged apps. Components overwrite preview's
  literals from one local-config ConfigMap, the environment's coordinates. Preview's render
  stays byte-identical to `main` (amended 2026-11-25: preview deploys from the charts and its
  Kustomize copy is only the rollback layer, so its render may now differ; `check-envs.sh`
  reports a difference as information and still fails on a render error).
- **One stack per environment, with its own copy of everything:**
  - namespaces `asr-<env>`, `keycloak-<env>` and `mailpit-<env>`;
  - hosts `asr`, `id` and `mail` under `<env>.preview.inlandbase.com`;
  - its own Keycloak, realm copy and Mailpit.
- **Databases, not servers.** Each environment has its own databases, `asr_<env>` and
  `keycloak_<env>`, in the existing Flexible Server `cncl-bdi-dev-pg`. They use the same
  admin login as preview (TDR-BDI-DEMONSTRATOR-0013).
- **Key Vault keys carry the environment's prefix** in the shared hub vault (TDR-BDI-DEMONSTRATOR-0007):
  `tst-` and `acc-`, but `devenv-` for dev, because `dev-` is the tofu spoke's name and already
  holds preview's secrets.
- **One set of image tags for every environment** (amended 2026-11-15): a build pushes
  `1.0.0-SNAPSHOT` for the ASR images and `26.8.2-1.0.0-SNAPSHOT` for Keycloak, whichever
  environment it targets. An environment runs the digests its values files under
  `ctn-deploy/envs/<env>/` pin on `main`, never a tag, so one build is released to dev and
  promoted to tst and acc by digest. `pin-release.sh`'s revision check keeps branch and dirty builds
  out of tst and acc. The Kustomize overlays, the rollback layer, name the tags
  `1.0.0-SNAPSHOT-<env>` and `26.8.2-1.0.0-SNAPSHOT-<env>` that remain in ACR. No build
  pushes to those tags, so the Kustomize layer of dev, tst and acc runs the image those tags
  last pointed at; preview's Kustomize layer names the shared tag and so runs the most recent
  build pushed for any environment.
- **One certificate per host** from `letsencrypt-prod` (DNS01, TDR-BDI-DEMONSTRATOR-0014), each in its app's
  namespace. Preview's wildcard `*.preview.inlandbase.com` does not cover a second label.
  An Ingress can only use a Secret in its own namespace, so a `*.<env>` wildcard would be
  ordered once per namespace, three identical certificates against Let's Encrypt's
  five-per-week limit.
- **Argo CD is the on switch.** An environment is live when its three Applications are in
  `azure-cluster/apps/`; `apps-standby/` holds those not yet switched on. dev, tst and acc
  are all on (2026-10-14).
- **acc has no demo data and queries the real registers** (amended 2026-10-14, and 2026-10-15
  for the CTN members). dev and tst include the `demo-seed` component; acc does not. acc starts
  instead with the real CTN members, through its own `ctn-accept-seed` component: Liquibase
  context `ctn-accept`, applied once, so its database otherwise holds only what its users enter.
  They are kept out of the dev seed because a consortium starting from BDI must not inherit
  them. acc's realm copies drop the demo data too: no personae, seeded organizations or demo
  systems in the quarkus realm, only the CTN members' organizations and their password-less
  users (`envs/acc/keycloak/ctn-members.json`), and the asr-admin realm keeps only anneke, whose password comes
  from Key Vault (`acc-kc-anneke-password`) instead of a committed hash. acc alone gets the paid KvK Basisprofiel production key and a kbodata.app token
  (a production token against api.kbodata.app), as `acc-kvk-api-key` and `acc-kbodata-token` in Key Vault; every other environment
  stays on the public KvK test environment and has no KBO token.
- **`release.sh --env <preview|dev|tst|acc>`** deploys, resets and verifies one environment.
  The default is preview. `preview_select_env` in `preview-lib.sh` is the script's only
  definition of an environment's coordinates.

## Consequences

- Four stacks share one node pool, one database server and one ingress. A load or schema
  problem in one can affect the others.
- DNS needs no change per environment: `*.<env>.preview.inlandbase.com` already resolves to
  the ingress (COMP-1346).
- Switching an environment on is a provisioning step plus a file move: create its two
  databases and eleven Key Vault secrets (fifteen for acc, [TDR-BDI-DEMONSTRATOR-0031](TDR-BDI-DEMONSTRATOR-0031-acc-brokers-the-real-eherkenning-under-the-sim-alias.md)), then move its Applications into
  `apps/`.
- Every KvK lookup acc makes is billed (EUR 0.02/query).
- Each realm copy (`quarkus` and `asr-admin`) is hand-kept. `DevPreviewRealmSyncTest` and
  `AdminRealmFilesTest` hold them to preview's realms with only their own coordinates, and
  `azure-cluster/envs/check-envs.sh` fails on any coordinate
  in an environment's render that is not its own.

## Considered

- **A separate Postgres server per environment.** Stronger isolation, but a tofu change, more
  cost and more secrets for stacks that are temporary.
- **Restructure into a neutral base plus a preview overlay.** Cleaner, but it moves preview's
  live Argo CD paths, and the overlays are retired with the Sirrus move.
- **Templating (Helm or an ApplicationSet).** Fewer files, but a second deployment mechanism
  next to plain Kustomize, for a short-lived setup.
