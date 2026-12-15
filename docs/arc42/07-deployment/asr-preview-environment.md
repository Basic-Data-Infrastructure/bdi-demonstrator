# ASR preview environment — deployment & handover runbook

> Copied verbatim from the CNCL-BDI repository, Inlandbase arc42 `07-deployment/asr-preview-environment`, on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this document is maintained in the BDI demonstrator.

**Status:** live · 2026-07-09 · **Environment:** CNCL-DEV (dev spoke `dev-aks`)
**Public URL:** <https://asr.preview.demonstrator.bdinetwork.org>

> **2026-07-09 — migrated from `connectedtradenetwork.org` to `demonstrator.com`.** The public
> hosts moved to `asr.preview.demonstrator.bdinetwork.org` / `id.preview.demonstrator.bdinetwork.org`; the old
> `*.preview.connectedtradenetwork.org` hosts are decommissioned. Same cluster, same LB IP —
> only the hostnames (ingress, KC issuer, frontend build, realm redirect URI) and public DNS
> changed. Teardown of the old DNS records is in §4b.

> **2026-07-28 — the portal frontend replaced the demo frontend.** The static-nginx
> `asr-demo-frontend` is gone from the deployment; `asr.preview.demonstrator.bdinetwork.org` now serves
> **`asr-frontend`**, the Quarkus + Quinoa BFF (ADR-00027/ADR-00028) that hosts the Vue 3 SPA,
> runs the OIDC login server-side and proxies `/api/v1/*` to `demonstrator-asr-api`. The browser holds
> only the BFF session cookie — no token, no direct Keycloak call. The committed realm was
> refreshed from the leading dev realm in the same move (§4c).

This runbook documents how the **ASR** (`asr-service`, Quarkus) and its dependencies
(Keycloak, PostgreSQL, the portal frontend) are deployed to the CNCL-DEV AKS
platform and exposed publicly, so anyone can operate it, reproduce it, or take it
further toward production. Read `ota-aks-architecture.md` (CNCL-BDI Inlandbase docs, not carried over)
first for the platform (hub/spoke, VPN, ArgoCD) it sits on.

> **This is a disposable preview.** It exists to demonstrate the onboarding flow end to
> end. It takes deliberate shortcuts (see *Interim divergences*) that must NOT be carried
> into an acceptance or production environment. Nothing here is a security posture.

---

## 1. Access at a glance

| What                       | Where                                                                                 | Credentials                                                                    |
|----------------------------|---------------------------------------------------------------------------------------|--------------------------------------------------------------------------------|
| **Portal + ASR API**       | <https://asr.preview.demonstrator.bdinetwork.org>                                                  | anonymous registration is public; everything else logs in via the BFF          |
| **Keycloak**               | <https://id.preview.demonstrator.bdinetwork.org>                                                   | realm `asr-participant`; admin console user in secret `keycloak-admin` (ns `keycloak`) |
| **Admin portal**           | <https://asr-admin.preview.demonstrator.bdinetwork.org> (ADR-00033) — a 302 to the `asr-admin` realm | `anneke` / `anneke`, her Admin Realm account (role `association-admin`)        |
| **Applicant login (demo)** | `/my-requests` — same server-side redirect                                            | `arda` / `arda` (role `requestor`, pre-seeded request)                         |
| **ArgoCD**                 | <https://argocd.int.preview.demonstrator.bdinetwork.org> (VPN client addresses only; resolves only for a VPN profile that carries the hub DNS server). CLI: `argocd login argocd.int.preview.demonstrator.bdinetwork.org --grpc-web`. Break-glass: `kubectl -n argocd port-forward svc/argocd-server 8080:443` → <http://localhost:8080> (`argocd-port-forward.sh`) | user `admin`; the install-time pw in secret `argocd-initial-admin-secret` until it is rotated (below) |
| **Cluster API**            | `kubectl` (context `dev-aks`)                                                         | private API — requires the **hub VPN** connected                               |

Dev realm users all use **password = username** (`anneke`, `arda`, `bart`, `bob`, `tess`).
Two application realms (ADR-00033): `asr-participant` (applicants and participants, role `requestor`)
and `asr-admin` (association staff, role `association-admin`). anneke is in `asr-admin` only:
administrators have no account in `asr-participant`, so they sign in to the admin portal only.
`asr-admin` is imported on Keycloak's next restart; an existing `asr-participant` realm keeps its database
copy of the retired `association-admin` role until it is next reset, which `asr-service` makes
inert (it honours the role only from `asr-admin`).

### Who reaches the Argo CD login

Only P2S VPN clients, by address. The Argo CD Ingress admits only the hub's VPN client
address pool (`172.16.0.0/24`, `nginx.ingress.kubernetes.io/whitelist-source-range` in
`infrastructure/azure-cluster/argocd/values.yaml`); nginx answers 403 to every other source
that reaches the Ingress, including the hub and spoke subnets. That range must equal
`vpn_client_address_pool` in `infrastructure/azure-bootstrap/environments/hub/`: change both
together (`ingress-nginx-internal/test-render.sh` checks the range against
`terraform.tfvars.example`). The limit holds because the internal controller's Service has
`externalTrafficPolicy: Local`, so nginx sees the VPN client's own address; the VPN gateway does
no address translation on point-to-site connections. Nothing in the cluster uses the Ingress:
Argo CD's components talk to the `argocd-server` Service. The VPN is for operators only; single
sign-on for Argo CD is separate work.

Known limit: the address limit is on the Ingress, not on the Service. A pod in the cluster can
still reach the `argocd-server` Service directly and get the login, because the chart's
NetworkPolicy for `argocd-server` allows all ingress (`spec.ingress: [{}]`). Options, no decision
taken: tighten that NetworkPolicy to the components that need the Service (and the
`ingress-nginx-internal` controller); or single sign-on with the local `admin` disabled, so a
reachable login page grants nothing without an identity. See
CNCL-BDI Inlandbase TDR 0030 (not carried over).

Operator steps when the internal ingress goes live:

1. **Rotate the shared admin password at merge time.** Over the VPN:
   `argocd login argocd.int.preview.demonstrator.bdinetwork.org --grpc-web --username admin`, then
   `argocd account update-password`, then
   `kubectl -n argocd delete secret argocd-initial-admin-secret`. Verify: a login with the new
   password succeeds, one with the old password fails, and
   `kubectl -n argocd get secret argocd-initial-admin-secret` reports NotFound.
2. **Restrict the VPN to the operator group, in this order.** Applies only when the gateway
   uses the custom audience application `hub-vpngw-p2s-audience`
   (`azure-bootstrap/modules/hub/vpn-audience.tf`, `vpn_gateway_use_custom_audience`); with the
   Microsoft-managed audience this step does not apply.
   1. Assign the operator group. Entra admin center → Enterprise applications →
      `hub-vpngw-p2s-audience` → Users and groups → add the operator group. Verify: the group is
      listed there, and
      `az rest --url "https://graph.microsoft.com/v1.0/servicePrincipals(appId='<client id>')/appRoleAssignedTo"`
      returns it.
   2. Assign the bootstrap runner's service principal as well, by API or CLI (the portal cannot
      assign an application), with the default access role id
      `00000000-0000-0000-0000-000000000000`:
      `az rest --method POST --url "https://graph.microsoft.com/v1.0/servicePrincipals/<audience sp object id>/appRoleAssignedTo" --body '{"principalId":"<runner sp object id>","resourceId":"<audience sp object id>","appRoleId":"00000000-0000-0000-0000-000000000000"}'`.
      Without it the runner's unattended VPN join requests an app-only token and gets none.
      Verify: `appRoleAssignedTo` lists it.
   3. Only then, on the same enterprise application → Properties → set **Assignment required?**
      to Yes. Verify: `az ad sp show --id <client id> --query appRoleAssignmentRequired` prints
      `true`.
   4. Verify the result: an operator connects, the runner's join works, and a tenant account
      that is not assigned is refused at the VPN sign-in.

   The reverse order locks everyone out of the VPN, including the operators who would undo it.
   A switch made in the portal does not last: `vpn-audience.tf` declares the service principal
   without `app_role_assignment_required`, and the azuread provider treats an undeclared
   attribute as `false`, so the next hub `tofu apply` plans it back. The lasting form declares
   `app_role_assignment_required = true` and the two assignments in `vpn-audience.tf`; that
   Terraform change is separate work.

---

## 2. Architecture

```mermaid
flowchart TB
    subgraph internet [Public internet]
        U[Browser]
    end

subgraph dns [Azure DNS · zone preview.demonstrator.bdinetwork.org · RG cncl-tst]
A1["asr A → 20.160.4.65"]
A2["id A → 20.160.4.65"]
end

subgraph aks [AKS dev-aks · private cluster · Cilium CNI]
IGW["ingress-nginx (LoadBalancer 20.160.4.65 · reserved dev-pubgw-pip)<br/>TLS: LE DNS01 wildcard *.preview.demonstrator.bdinetwork.org (default SSL cert, TDR-BDI-DEMONSTRATOR-0014)"]

subgraph nsasr [ns asr]
FE["asr-frontend (participant portal) · Quarkus BFF + Vue 3 SPA<br/>(OIDC web-app, /api/v1/* proxy)"]
API[demonstrator-asr-api · Quarkus]
MIG[(init: liquibase-update<br/>backend image, prod context)]
end
subgraph nskc [ns keycloak]
KC[Keycloak 26.8.2<br/>realms: asr-participant, eherkenning-sim]
end
end

subgraph db [Azure PostgreSQL Flexible Server · private access]
PG[(cncl-bdi-dev-pg<br/>dbs: keycloak, asr)]
end

U -->|https|IGW
IGW -->|" host asr.… path / "|FE
IGW -->|" host asr.… path /v1,/q (machine callers) "|API
IGW -->|" host id.… "|KC
U -->|" OIDC login: BFF 302 → Keycloak "| A2
FE -->|" /api/v1/* + bearer (in-cluster) "|API
FE -->|" code exchange (issuer = id.…) "|KC
API -->|" validate token (issuer = id.…) "|KC
API --> PG
MIG --> PG
KC --> PG
```

**Namespaces:** `asr`, `keycloak`, `ingress-nginx`, `cert-manager`, `external-secrets`, `argocd`, `kube-system` (Cilium).

**Container images** (in ACR `cnclbdidashacr`; `bdi/asr`, `bdi/asr-frontend` and `bdi/asr-admin-portal` are built by Jib inside `mvn package -Pimages` and pushed as `linux/amd64` + `linux/arm64` manifest lists, the migrations and Keycloak images are `linux/arm64` and built with `az acr build`):

| Image                                 | Source                                 | Notes                                                                                                            |
|---------------------------------------|----------------------------------------|------------------------------------------------------------------------------------------------------------------|
| `bdi/keycloak:26.8.2-1.0.0-SNAPSHOT`  | `keycloak/docker/`                     | base `quay.io/keycloak/keycloak:26.8.2`, `KC_DB=postgres`, keycloakify login theme + password blacklist baked in |
| `bdi/asr:1.0.0-SNAPSHOT`              | `asr-service/` (Jib)                   | built by `mvn package -Pimages`; no Dockerfile                                                                |
| `bdi/asr-frontend:1.0.0-SNAPSHOT`     | `asr-participant-portal/` (Jib)        | built by `mvn package -Pimages` (Quinoa bundles the Vite output into `quarkus-app/quarkus/`, which Jib copies); the deployed name predates the rename (ADR-00033) |
| `bdi/asr-admin-portal:1.0.0-SNAPSHOT` | `asr-admin-portal/` (Jib)              | same shape as the participant portal's                                                                       |

`bdi/asr-demo-frontend` is **retired** — the throwaway nginx image is no longer deployed, and
the `asr-demo-frontend/` sources were removed from the repo (COMP-377).

---

## 3. What is deployed, and from where

GitOps source of truth is the repo **default branch (`main`)**. The App-of-Apps root
(`infrastructure/azure-cluster/bootstrap/root-app.yaml`) syncs every child `Application`
under `azure-cluster/apps/`, which deploy the workloads. Manifests live under
`infrastructure/azure-cluster/`:

```
azure-cluster/
  bootstrap/root-app.yaml         App-of-Apps root (apply once) → layers/
  layers/{infra,platform,apps}.yaml   one App-of-Apps per layer (sync waves 0/1/2)
  infra/                          child Applications: cilium, ingress-nginx, cert-manager(+config), external-secrets(+config)
  platform/argocd.yaml            child Application: ArgoCD self-management
  apps/keycloak.yaml              child Application → keycloak/
  apps/asr.yaml                   child Application → asr/
  keycloak/                       Keycloak Deployment/Service/Ingress + realm import + ExternalSecrets (kustomize)
  asr/                            ASR (Quarkus-generated base) + frontend + ingress + ExternalSecrets (kustomize)
  cert-manager/issuers/           LE prod+staging issuers (DNS01) + wildcard Certificate
  external-secrets/config/        ClusterSecretStore → hub Key Vault (TDR-BDI-DEMONSTRATOR-0007)
  cilium/ argocd/ ingress-nginx/ cert-manager/ external-secrets/   values.yaml per component
```

- **PostgreSQL** — provisioned in IaC by the spoke module
  (`infrastructure/azure-bootstrap/modules/spoke/postgres.tf`, **TDR-BDI-DEMONSTRATOR-0013**): one private-
  access Flexible Server per spoke (`cncl-bdi-dev-pg`), databases `keycloak` + `asr`.
  Apply with `tofu apply` in `environments/dev` (`export ARM_USE_AZUREAD=true`).
- **Keycloak** — `azure-cluster/keycloak/`: imports the committed dev realms
  (`asr-participant`, `eherkenning-sim`) on start (`--import-realm`). `KC_HOSTNAME` pinned to the
  public URL so tokens carry a stable issuer.
- **ASR** — `azure-cluster/asr/base.yaml` is the **Quarkus-generated** manifest
  (`asr-service` `mvn package` → `target/kubernetes/kubernetes.yml`): app + the
  `liquibase-update` init container. **Regenerate it from that output — do not hand-edit.**
  The kustomization repoints images to our ACR and patches in the prod OIDC env.
- **Admin portal** — `azure-cluster/asr/admin-portal.yaml`: the `asr-admin-portal` BFF on its own
  host, `asr-admin.preview.demonstrator.bdinetwork.org` (its own Ingress in `ingress.yaml`, under the existing
  `*.preview.demonstrator.bdinetwork.org` wildcard certificate). Same env shape as the participant portal's,
  against the `asr-admin` realm; its client secret and token-state key are vaulted like the
  participant portal's (`secrets.tf`, ESO `asr-keycloak-clients`).
- **Participant portal** — `azure-cluster/asr/frontend.yaml`: the `asr-participant-portal` BFF (still deployed as `asr-frontend`, ADR-00033), served
  same-origin with the API (ingress path-splits `/v1`, `/q`, `/hello` → ASR for machine
  callers; everything else → the BFF, which proxies its own `/api/v1/*` to `demonstrator-asr-api`
  in-cluster). Hand-written — this module has no `quarkus-kubernetes` extension, so unlike
  `base.yaml` it is *not* generated and may be edited directly. Two env values carry the
  weight: `QUARKUS_HTTP_PROXY_PROXY_ADDRESS_FORWARDING` and `..._ENABLE_FORWARDED_HOST`.
  Without them the BFF sees plain `http` behind the TLS-terminating ingress, builds an
  `http://` `redirect_uri` that Keycloak rejects, and drops the `Secure` flag on its session
  cookie. The `SameSite=strict` cookie survives the Keycloak callback only because
  `id.preview…` and `asr.preview…` share the registrable domain `demonstrator.bdinetwork.org`.

### Which revision runs here

Every environment runs the images its values files on `main` pin by digest
(`demonstrator-deploy/envs/<env>/asr.values.yaml`, `keycloak.values.yaml`). The release commit that last
changed a digest there is the record of what runs; its body names each image's old and new
digest and its revision (`<sha>`, or `<sha>-dirty` from a working tree with uncommitted
changes). Since 2026-11-15 no `<env>/<UTC time>` deploy tags are written any more; the old ones
stay.

| Where | How to read it |
|---|---|
| the last release commit for the environment on `main` | `git fetch origin main && git log -1 origin/main -- demonstrator-deploy/envs/preview/` |
| annotation `bdinetwork.org/revision` on a Deployment an earlier `release.sh deploy` rolled (before 2026-11-15; nothing writes it now) | `kubectl -n asr get deploy -o custom-columns='NAME:.metadata.name,REV:.metadata.annotations.bdinetwork\.org/revision'` |
| image label `org.opencontainers.image.revision` | `az acr login -n cnclbdidashacr && docker buildx imagetools inspect cnclbdidashacr.azurecr.io/bdi/asr:1.0.0-SNAPSHOT --format '{{json .Image.Config.Labels}}'` |
| `git.properties` in each application jar (`/home/jboss/app/*.jar`) | `unzip -p <jar> git.properties` |

An annotation, not a label: labels are for selection, and the key is absent from the Argo-synced
manifests so self-heal leaves it alone. Ignore `app.quarkus.io/commit-id` on `demonstrator-asr-api`: it is
frozen into the generated `base.yaml` and names the revision that file was generated from.

### GitOps adoption (executed 2026-07-15, COMP-214)

Cilium, ArgoCD, ingress-nginx and cert-manager — originally `helm install`-ed by hand — are
now **ArgoCD-managed** via the layered App-of-Apps; `helm ls -A` lists no hand releases (the
stale helm release Secrets were deleted after adoption). The ingress Service is pinned to the
tofu-reserved static IP `dev-pubgw-pip` (**20.160.4.65**), so public DNS survives Service
recreation and cluster rebuilds.

Lessons encoded from the live takeover (relevant on any rebuild/re-adoption):

- **Pause the root app before stripping child finalizers** (`kubectl -n argocd patch
  application root --type merge -p '{"spec":{"syncPolicy":null}}'`): with `selfHeal` on, root
  re-adds the `resources-finalizer` from Git faster than you can repoint, and a repoint with
  finalizers present cascade-deletes the running workloads.
- **No uninstall was needed for ingress-nginx/cert-manager**: ArgoCD's selfHeal applied the
  pinned-IP annotations to the live Service and Azure re-bound the LB in place — zero pod
  restarts anywhere. Flip DNS immediately after the LB moves: the old AKS-managed ephemeral
  IP dies with the re-bind.
- **Diff noise is config, not drift**: the API server drops `directory: {recurse: false}`
  (defaults) from Application specs, and the AKS admission enforcer mutates webhook configs —
  both fixed in the manifests (removed defaults; `ignoreDifferences` on the cert-manager
  webhook).

---

## 4. Out-of-band state (NOT in git — reproduce on a rebuild)

The cluster relies on a handful of imperative steps. On a fresh cluster these must be
re-run (until they are moved to ESO / realm-as-code — see follow-ups).

**a. Kubernetes Secrets** — **none by hand anymore** (COMP-218, TDR-BDI-DEMONSTRATOR-0007): the four app
Secrets (`keycloak-db`, `keycloak-admin`, `demonstrator-asr-db-runtime`, `demonstrator-asr-db-migration`) are
materialized by the **External Secrets Operator** from the hub Key Vault `cnclbdidashhubkv`.
The passwords are tofu-generated in the spoke stack (`modules/spoke/secrets.tf`) and written
to the vault as `dev-pg-admin-password` / `dev-kc-initial-admin-password`; ESO reads them with
its **own Entra Workload Identity** (`eso-identity`, since COMP-348 — see §4d) and rebuilds the
Secrets on a fresh cluster with no operator action. There is no password in any tfvars.

The former IMDS interim is gone: since 2026-07-29 the kubelet identity holds no Key Vault role
at all, so the `ClusterSecretStore` has no fallback to silently succeed on. Six ExternalSecrets
(the four above plus `keycloak-client-secrets` and `asr-keycloak-clients`) now sync this way.

To rotate the Postgres admin password: `tofu apply -replace=module.spoke.random_password.postgres_admin`
in `environments/dev`, wait for ESO's refresh (≤1h, or annotate the ExternalSecrets with
`force-sync`), then `kubectl rollout restart` the consumers (env-var consumption — pods do not
pick up Secret changes live).

**b. Public DNS records** — in Azure DNS zone `preview.demonstrator.bdinetwork.org` (RG `cncl-tst`,
already delegated to Azure DNS at the registrar):

```sh
az network dns record-set a add-record -g cncl-tst -z preview.demonstrator.bdinetwork.org -n asr -a 20.160.4.65
az network dns record-set a add-record -g cncl-tst -z preview.demonstrator.bdinetwork.org -n id  -a 20.160.4.65
# 20.160.4.65 = the tofu-reserved static IP dev-pubgw-pip (survives rebuilds; the ingress
# Service is pinned to it via azure-pip-name annotations since COMP-214)

# Teardown of the old connectedtradenetwork.org hosts (RG ctn, post-migration):
az network dns record-set a remove-record -g ctn -z preview.connectedtradenetwork.org -n asr -a 104.45.78.106
az network dns record-set a remove-record -g ctn -z preview.connectedtradenetwork.org -n id  -a 104.45.78.106
```

**c. Keycloak realm client redirect URI** — the public origin
`https://asr.preview.demonstrator.bdinetwork.org/*` is **committed** in the `asr-frontend` (BFF)
client in `keycloak/realms/asr-participant-realm.json`, so a fresh
`--import-realm` accepts the browser login with no out-of-band patch.

That file is a **copy of the leading dev realm**
(`asr-service/src/dev-services/keycloak/asr-participant-realm.json`) and was refreshed from it on
2026-07-28 — it had drifted and was missing the `asr-frontend` client entirely. Refresh it the
same way whenever the dev realm changes: copy the file, then re-apply the only two deliberate
preview divergences:

1. the `https://asr.preview.demonstrator.bdinetwork.org/*` redirect URI (+ `post.logout.redirect.uris`) on
   the two frontend clients;
2. the `eherkenning-sim` identity-provider split-horizon: `authorizationUrl` and `issuer` must
   be the **public** `https://id.preview.demonstrator.bdinetwork.org/...` (the browser goes there, and
   `KC_HOSTNAME` pins the brokered token's `iss` to it), while `tokenUrl` / `userInfoUrl` /
   `jwksUrl` stay on `http://localhost:8080` — Keycloak calls its own sibling realm from
   inside its own pod, which also avoids hairpinning through the Azure LoadBalancer.
3. the `legal_identifiers` client scope's `external-claims-mapper` `remoteEndpoint`: preview
   must use the in-cluster `http://demonstrator-asr-api.asr.svc:80/v1/participantinfo`, **not** the dev
   realm's `http://host.docker.internal:8181/...` endpoint. That literal is correct for Dev
   Services and wrong everywhere else; from AKS it is a black hole, so every
   `scope=legal_identifiers` token request stalled ~70s and then returned the token with the
   claim silently absent (COMP-1086). The mapper has no timeout of its own, so
   `keycloak/deployment.yaml` also pins the HttpClient SPI connect/socket timeouts as a guard —
   with those in place the same misconfiguration degrades in under a second instead of hanging.

The refresh also brought in `emailTheme`, realm i18n (`supportedLocales: [en, nl]`, default
`en`) and — required by the eHerkenning step-up — the `manage-account-links` composite on the
`requestor` role.

On an **existing** Keycloak the imported realm is not re-applied on restart — either patch the
live realm once via the Admin REST API, or delete + re-import the realm:

```sh
# get an admin token from https://id.preview.demonstrator.bdinetwork.org/realms/master, then PUT the client
# with redirectUris += https://asr.preview.demonstrator.bdinetwork.org/*  (webOrigins already "*")
```

This is why an ArgoCD sync is **not** a realm promotion. A realm-file change does roll the
Keycloak pod (the ConfigMap name carries a content hash), but `--import-realm` is skip-if-exists,
so the live realm keeps whatever it already had. Two ways to actually promote one:

- **Surgical** — `PUT /admin/realms/asr-participant/client-scopes/{id}/protocol-mappers/models/{id}` for
  the one mapper that changed. Keeps every user, organization and per-system client. Use this for
  a single-field change; it is what COMP-1086 needs.
- **Wholesale** — `./release.sh reset --keycloak-only`, which deletes the two non-master realms
  and restarts Keycloak so `--import-realm` puts the committed files back. This is the only way
  the committed realm becomes authoritative again, but it discards every hand-patch *and* every
  live realm object; see the reset caveats below before reaching for it.

**The `external-claims` client scope** is not defined by any realm file; a live Participant Realm
(`asr-participant`) may still have it from an earlier realm import, together with a mapper calling a `/v1/userinfo`
endpoint that does not exist. On every live Keycloak (preview, dev, tst, acc) run, with a fresh
master admin token:

```sh
KEYCLOAK_URL=https://id.preview.demonstrator.bdinetwork.org KC_ADMIN_TOKEN=<token> \
  scripts/keycloak/remove-external-claims-scope.sh           # check: exit 3 while the scope is present
KEYCLOAK_URL=... KC_ADMIN_TOKEN=... \
  scripts/keycloak/remove-external-claims-scope.sh --apply   # detaches and deletes it
```

The check writes nothing and prints `PRESENT` lines per attachment, or `absent`. `--apply` removes the
scope from the realm default and optional default scopes and from every client, then deletes it; a second
run is a no-op. A request that answers non-2xx stops the script with exit 1 and an
`error: <METHOD> <path> answered <status>` line. Every lookup runs before the first write, so a failed lookup changes
nothing.
The `legal_identifiers` scope and the `external-claims-mapper` client are not touched.

**The asr-service audience mappers** are a surgical promotion with a script of their own. Every
caller of asr-service must name it in the token's `aud` before asr-service starts enforcing that,
and two clients only carry it from a realm file onwards: `asr-admin-portal` (Admin Realm) and
`external-claims-mapper` (Participant Realm). On every live Keycloak — preview, dev, tst, acc —
run, with a fresh master admin token (it lives ~60s; dev/tst/acc are `id.<env>.preview.demonstrator.bdinetwork.org`):

```sh
KEYCLOAK_URL=https://id.preview.demonstrator.bdinetwork.org KC_ADMIN_TOKEN=<token> \
  scripts/keycloak/apply-asr-service-audience-mappers.sh          # adds what is missing
KEYCLOAK_URL=... KC_ADMIN_TOKEN=... \
  scripts/keycloak/apply-asr-service-audience-mappers.sh --check  # exit 0 = everything below present
```

Since Keycloak 26.8 an audience mapper's `included.client.audience` reaches the token only when a client
of that name exists in the realm (26.7 emitted it regardless). The realm files therefore carry a bearer-only
`asr-service` client in both register realms, and the script creates it in a live realm that lacks it (`--check`
prints `MISSING  <realm> has no client asr-service`, exit 3). Rolling `bdi/keycloak:26.8.2-1.0.0-SNAPSHOT` onto a live realm
without running the script drops `aud=asr-service` from every token and asr-service then refuses them.

Since Keycloak 26.8 the Admin REST API also refuses (401) a token without the audience the built-in
`kc-admin-api` client scope adds, and the 26.8 migration gives that scope to `admin-cli` and
`security-admin-console` only. asr-service calls the Admin API as `asr-service-admin` in both register
realms (system provisioning, admin accounts), so the realm files give that client the scope, and the script
attaches it in a live realm (`--check` prints `MISSING  <realm>/asr-service-admin has no kc-admin-api scope`,
exit 3). The scope only exists once a realm runs on 26.8, so before the upgrade the script prints `skip` for it.
The Participant Realm export lists its own client scopes, so it also defines `kc-admin-api` itself: a realm
import adds the built-in one only after the clients are linked, and a client naming it would lose it silently.

**Order for a 26.7 → 26.8 upgrade:** run the script before rolling out `bdi/keycloak:26.8.2-1.0.0-SNAPSHOT` (it adds the
`asr-service` client), roll out, then run it again straight away (it attaches `kc-admin-api`, which the upgrade
has just created). Until the second run, asr-service's Admin API calls fail with 401.

It only adds what is missing, so a re-run is harmless.

`--check` also guards the second audience asr-service's Participant Realm tenant accepts,
`external-claims-mapper` (the claims mapper's callback token). Keycloak puts that audience in a token
only for a holder of an `external-claims-mapper` client role or through an audience mapper naming
it, so the tenant-wide acceptance is safe only while neither reaches anyone else. Two more lines:

```text
ok       asr-participant/external-claims-mapper roles are held by its own service account only
ok       asr-participant has no audience mapper naming external-claims-mapper
```

When one fails, `--check` prints an `EXPOSED  asr-participant …` line per offender instead and exits 4
(exit 3 still means only a missing mapper). The offender is a user or group holding an
`external-claims-mapper` role, a realm, client or default role (`default-roles-asr-participant`) that
includes one as a composite, or a client or client scope with an audience mapper naming
`external-claims-mapper`. Neither mode repairs it: until it is gone, that offender's tokens are
accepted by asr-service. Find out who added it and why, then remove the role mapping, the
composite or the mapper in the admin console (realm `asr-participant`) and re-run `--check` until both
lines read `ok`. If something genuinely needs the claims mapper's role, raise it as a design
question rather than granting it: asr-service would accept that holder's tokens as its own.

Record the `--check` result per environment, as a comment on COMP-1780 and in the table below;
audience enforcement must not ship before every row reads `ok` for both clients. A row that says
"both `ok`" predates the two `external-claims-mapper` lines; "all four `ok`" includes them.

| Environment | Keycloak                           | Applied by / date        | `--check` result     |
|-------------|------------------------------------|--------------------------|----------------------|
| preview     | `id.preview.demonstrator.bdinetwork.org`        | Hartmut Benz, 2026-10-27; extended `--check` 2026-10-28 | exit 0, all four `ok` |
| dev         | `id.dev.preview.demonstrator.bdinetwork.org`    | Hartmut Benz, 2026-10-27 | exit 0, both `ok`    |
| tst         | `id.tst.preview.demonstrator.bdinetwork.org`    | Hartmut Benz, 2026-10-27 | exit 0, both `ok`    |
| acc         | `id.acc.preview.demonstrator.bdinetwork.org`    | Hartmut Benz, 2026-10-27 | exit 0, both `ok`    |

**The Participant Realm password grant** is turned off the same way. No client of realm `asr-participant`
needs direct access grants: users sign in through the browser, systems and services authenticate
as themselves with `client_credentials`. The realm files carry `directAccessGrantsEnabled: false`
on every client, but a live realm keeps whatever it had, including the runtime-created
`system-…` clients that Keycloak gave the grant by default. On every live Keycloak — preview,
dev, tst, acc — run, with a fresh master admin token:

```sh
KEYCLOAK_URL=https://id.preview.demonstrator.bdinetwork.org KC_ADMIN_TOKEN=<token> \
  scripts/keycloak/disable-participant-realm-password-grants.sh          # turns it off where on
KEYCLOAK_URL=... KC_ADMIN_TOKEN=... \
  scripts/keycloak/disable-participant-realm-password-grants.sh --check  # exit 0 = none offers it
```

It sweeps every client of the realm and only writes where the grant is on, so a re-run is
harmless. Record the `--check` result per environment, as a comment on COMP-1783 and in the table
below.

| Environment | Applied by / date        | Clients turned off                   | `--check` result          |
|-------------|--------------------------|--------------------------------------|---------------------------|
| preview     | Hartmut Benz, 2026-10-27 | 19 (3 base, 2 seeded, 14 `system-…`) | exit 0, none offers it    |
| dev         | Hartmut Benz, 2026-10-27 | 5 (3 base, 2 seeded `system-…`)      | exit 0, none offers it    |
| tst         | Hartmut Benz, 2026-10-27 | 5 (3 base, 2 seeded `system-…`)      | exit 0, none offers it    |
| acc         | Hartmut Benz, 2026-10-27 | 3 (base only; acc has no `system-…`) | exit 0, none offers it    |

The base three are `admin-cli`, `asr-service-admin` and `quarkus-app`.

**d. Workload Identity client IDs** — the one piece of tofu output that is *copied by hand* into
Git-tracked manifests, so it is listed here even though it needs no action on a normal rebuild.
Client IDs are identifiers, not secrets.

| UAMI | Client ID | Consumed by |
|---|---|---|
| `certmanager-identity` | `8f878551-1a23-4fa0-bf6e-2773f5e9cd1e` | `cert-manager/values.yaml` (SA label), both `issuers/clusterissuer-letsencrypt*.yaml` (`clientID` in the DNS01 solver) |
| `eso-identity` | `e6083ea9-5169-45b7-a7c9-5b08dfe67559` | `external-secrets/values.yaml` (SA label) |

`external-secrets/config/cluster-secret-store.yaml` deliberately carries **no** `clientID` — it
authenticates purely through the labelled ServiceAccount. That absence is what makes an ESO sync
meaningful evidence: there is no IMDS path for it to fall back to.

**These survive a cluster recreation.** The UAMIs are declared with no dependency on the cluster,
so `tofu apply` updates the two federated credentials *in place* onto the new OIDC issuer URL
rather than replacing the identities (verified on the COMP-216 rebuild, 2026-07-29). Re-copy them
only if the UAMIs themselves are destroyed — the values are `tofu output`
`certmanager_identity_client_id` / `eso_identity_client_id` in `environments/dev`.

---

## 5. Interim divergences from the TDRs (must revisit before A/prod)

| Area       | Decided (TDR)                                       | What the preview does instead                                                                                                                                                                           | Why                                                                                                                         |
|------------|-----------------------------------------------------|---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------------------------------------------------------------------------------------|
| Ingress    | Dual **Cilium Gateways**, TLS at gateway (TDR-BDI-DEMONSTRATOR-0102) | **ingress-nginx** on a LoadBalancer IP                                                                                                                                                                  | Cilium Gateway needs kube-proxy-replacement, and disabling the AKS kube-proxy addon needs the `kubeProxyConfig` **preview feature** registered on the subscription — not granted (admin request #10 / **COMP-362**). Tracked as **COMP-357**; no longer CNI surgery, just blocked on a rights grant |
| TLS        | LE **DNS01 wildcard** via cert-manager (TDR-BDI-DEMONSTRATOR-0014, supersedes 0006) | **as decided** since COMP-217 + COMP-226: wildcard `*.preview.demonstrator.bdinetwork.org` in ns `ingress-nginx`, served as the controller **default SSL certificate**; solver identity is the **cert-manager Workload Identity** (§4d) — no longer a divergence | —                                                                                                                           |
| Public DNS | Manual by zone owner (CNCL-BDI Inlandbase TDR 0005 (not carried over))                     | `az network dns` writes (we hold the rights)                                                                                                                                                            | rights model is better than CNCL-BDI Inlandbase TDR 0005 (not carried over) assumed                                                                                |
| CDN/edge   | —                                                   | **Azure Front Door was the first choice** but is **blocked**: `Microsoft.Cdn` needs a subscription-level RP registration we lack (`Microsoft.Cdn/register/action` denied — the TDR-BDI-DEMONSTRATOR-0001 rights ceiling) | register the RP (admin action) to switch to Front Door managed certs later                                                  |
| Secrets    | Key Vault + ESO + Workload Identity (TDR-BDI-DEMONSTRATOR-0007)      | **as decided** since COMP-218 + COMP-348: ESO reads the hub KV as its own federated identity (§4d) — no longer a divergence                                                                             | —                                                                                                                           |
| DB roles   | per-app least privilege                             | apps use the `pgadmin` admin login (dev)                                                                                                                                                                | least-priv roles are a TDR-BDI-DEMONSTRATOR-0013 follow-up                                                                                   |

---

## 6. Operations

Everything below is `./release.sh` at the repo root (`./release.sh help` prints the surface).
`deploy-preview.sh`, `deploy-keycloak.sh` and `reset-preview.sh` still exist as thin wrappers
over it — same flags as before, plus `reset --no-seed`, and a build names `--version X.Y.Z` or
`--no-version`. `preview.sh` is a shim: it says "preview.sh is now release.sh" on stderr and runs
`release.sh` with the same arguments. The old direct form `./release.sh --env tst --from dev` is a
usage error: pinning is the `release` command (`./release.sh --env tst release --from dev`), or
`pin-release.sh` run directly.

**The ladder.** A release climbs the environments [`demonstrator-deploy/ladder.yaml`](../../../demonstrator-deploy/ladder.yaml) lists, lowest first: dev, tst, preview, acc. `deploy` (the step that builds) goes only to dev, the first rung, with `--version` or `--no-version`. `release --from <env>` is allowed only from the rung directly below the target: tst from dev, preview from tst, acc from preview; `release` without `--from` only to dev. Every other combination, a missing or unreadable ladder, and an environment it does not list exit 2 and name the allowed source. The emergency path outside the ladder is `./pin-release.sh --env <env> …` run directly, which reads no ladder. `verify`, `reset` and `master-users` do not read it either.

**How a build reaches an environment.** Argo CD deploys every environment from the Helm charts
with the values files on `main`, where each image is pinned by digest. A new image reaches an
environment only through a **release commit** on `main` that changes a digest in
`demonstrator-deploy/envs/<env>/`. `pin-release.sh` makes that commit (`./release.sh --env <e> release` is the
same command); `deploy` builds, pushes and then calls it. One environment per run.

`pin-release.sh`, in order (`./pin-release.sh help` lists every flag):

1. Resolves each image's digest in ACR (from the shared tags, `--tag`, `--image
   <name>=<tag|sha256:…>`, or `--from <env>`, which copies what another environment pins on
   `origin/main`) and checks that the registry holds it.
2. Reads each image's `org.opencontainers.image.revision` label. **tst and acc take only a build
   of a commit on `origin/main` that is not `-dirty`**; dev and preview also take branch and
   dirty builds. The output states the check.
3. Writes only the digest keys, in a temporary worktree on a freshly fetched `origin/main`
   (never in your checkout), and prints the diff and the commit message. No change: "Nothing to
   release", exit 0. `--dry-run` stops here.
4. Asks (`--yes` skips it), commits `chore(<ticket>): release <env> …` (default: the standing
   release ticket, `RELEASE_TICKET` in `pin-release.sh`; `--ticket` overrides it) and pushes it to
   `main` as a plain fast-forward. If `main` moved, it re-fetches and rebuilds the commit, up to
   three times, unless the new commits changed this environment's values files: then it stops,
   names them and pushes nothing, so it never overwrites another release. If `main` by then pins
   exactly these digests (a push that landed although git reported a failure), it verifies that
   commit. It never force-pushes.
5. Waits (default 900 s, `--timeout`) until the environment's two Applications are Synced and
   Healthy at a revision containing the release commit and every running container (backend,
   `liquibase-update`, both portals, Keycloak) runs the pinned digest. Timeout or mismatch: exit 1.
   Either way it prints the rollback command.

**Rollback** is `git revert` of the release commit on `main`; Argo CD then deploys the previous
digests. `pin-release.sh` prints the exact command; from any checkout:

```sh
d=$(mktemp -d) && git fetch origin main && git worktree add --detach "$d" origin/main \
  && git -C "$d" revert --no-edit <release-sha> && git -C "$d" push origin HEAD:refs/heads/main; git worktree remove --force "$d"
```

A release never resets anything: no realm is dropped, recreated or re-imported, and no Keycloak
or ASR database is touched. A new Keycloak digest restarts Keycloak, whose `--import-realm` skips
every realm that exists.

```sh
./release.sh --env dev release --dry-run              # what the shared tags would release; changes nothing
./release.sh --env dev release --image api=sha256:<64 hex>
./release.sh --env tst release --from dev --keycloak  # promote dev's four pinned digests to tst
./pin-release.sh --env preview --image api=sha256:<64 hex>   # emergency path outside the ladder
```

**Build and release the current checkout** (jars → three ACR images → release → smoke test):

```sh
./release.sh --env dev deploy --no-version                  # build + push + release + verify
./release.sh --env dev deploy --no-version --skip-jars      # skip the clean, so Quarkus re-augments from the existing build output and Jib pushes the images again
./release.sh --env dev deploy --no-version --dry-run        # print the build and the release it would run
./release.sh verify                              # running images vs the digests main pins + smoke test
```

`deploy` restarts nothing itself and writes no deploy tag. It passes the revision it built as
`--expect-revision`, so the release refuses a tag another push moved meanwhile. For tst and acc
it refuses **before building** unless HEAD is a commit on `origin/main`, the working tree is clean
(untracked files count) and neither `--skip-jars` nor `--skip-theme` is set: the revision label
is only as true as the build behind it.

**Versioned release.** `--env dev deploy --version X.Y.Z` builds, releases to dev and verifies,
and only then records the version: an annotated git tag `vX.Y.Z` on the built commit (pushed as
that one ref), a GitHub Release `vX.Y.Z`, and the ACR tag `X.Y.Z` on each of the four digests dev
pins (all four, whichever the run built). The tag message and the Release body are the release
notes from `scripts/release/release-notes.sh`: `vX.Y.Z (<short sha>)`, then the `COMP-<n>` keys
of the commits since the previous `v*` tag (subjects only; no merges, no history-only merge
parents, no release commits that change only `demonstrator-deploy/`). The first version has no previous
tag and takes `--notes-since <commit-ish>`.

```sh
./release.sh --env dev deploy --version 0.9.0 --notes-since c0bb0e32d   # the first version
./release.sh --env dev deploy --version 0.9.1                           # every later one
./release.sh --env tst release --from dev --keycloak       # commit subject: release tst v0.9.1 …
./release.sh --env preview release --from tst --keycloak
./release.sh --env acc release --from preview --keycloak
```

Before anything is built, `--version` is refused when it is not `MAJOR.MINOR.PATCH`, when
`vX.Y.Z` exists locally or on origin, when it is not higher than the highest `v*` tag, when the
build is not of a clean commit on `origin/main`, when the ACR tag exists, and for any environment
but dev; `--notes-since` is required for the first version and refused after it. A refusal
suggests the next patch and the next minor version. A refused or failed release leaves no git tag,
no GitHub Release and no ACR tag; if tagging fails part-way, the run names which of the three
exist. It never deletes or moves a tag and never uses `--force`. A promotion names `vX.Y.Z` in
its commit subject when every digest it promotes carries the ACR tag `X.Y.Z`; otherwise it warns,
naming the untagged images, and promotes as before.

**Keycloak** (keycloakify theme → `bdi/keycloak` image from `keycloak/docker/Dockerfile` → release →
OIDC-discovery smoke test). The image tag is `<keycloak.version>-<revision>` from the root `pom.xml`;
`KC_VERSION` and `KC_REVISION` override the two parts, and `KeycloakVersionPinTest` keeps the pom's tag equal to `keycloak/deployment.yaml`:

```sh
./release.sh --env dev deploy --no-version --keycloak       # the ASR *and* Keycloak
./release.sh --env dev deploy --no-version --keycloak-only  # only Keycloak
./release.sh --env dev deploy --no-version --keycloak-only --skip-theme
```

**Full reset back to a first-boot state** — deletes the two non-master realms, drops the `asr`
database's `public` schema, lets Keycloak re-import and Liquibase re-migrate, then applies the
`context:dev` demo seed:

```sh
./release.sh reset                   # realms + database (prompts: type "reset preview")
./release.sh reset --db-only         # only the asr database
./release.sh reset --keycloak-only   # only the asr-participant + eherkenning-sim realms
./release.sh reset --no-seed         # leave the database empty
./release.sh reset --dry-run         # print the plan, touch nothing
```

**A new build in a freshly reset environment** takes two runs: release it first (`deploy` or
`release`), then `reset`, so the changelog replay and the seed run in the image `main` now pins.
`deploy --reset` is refused: a deploy restarts nothing, and a wipe in the same run would race the
rollout Argo CD makes for the release commit.

**"The current checkout" reaches preview along two paths**, and only one of them is the
script's. Images are built from your working tree; the K8s manifests and the ~110 KB realm
ConfigMap come from `origin/main` through Argo CD. For each app the preflight reads
`status.sync.revision` and `spec.source.path`, then diffs **that path** between the synced
revision and your checkout (uncommitted and untracked files under it count as drift). Heed the
warning before a reset in particular, since the re-import brings back Argo's realm file, not the
one you are reading.

It deliberately does **not** compare commit SHAs. That version warned on every run — a `HEAD`
carrying nothing but `release.sh` edits was reported as "manifests and realm files are NOT what
you are reading", which was false and trained the operator to ignore the one line that matters.
Path-scoped, it also discriminates usefully: promoting the realm shows `argocd/keycloak` as
drifted while `argocd/asr` stays green.

**What a reset puts back.** The initContainer runs the backend image in init-and-exit mode with
the `prod` context, which deliberately skips the `context:dev` seed changeset
(`999-dev-demo-seed.yaml`), so the script applies it afterwards with a second init-and-exit run of
the same backend image under `QUARKUS_LIQUIBASE_CONTEXTS=prod,dev` —
by then every prod changeset is already in `DATABASECHANGELOG`, so only the seed applies.
Preview therefore comes back with the same demo dataset dev mode has. The seed's two `system`
rows point at Keycloak clients and `archived` is derived from the client existing, so until
COMP-577 promoted the dev realm into preview those systems came back **archived**; the promoted
realm carries the clients, so they now come back registered.

**The wipe terminates the database's sessions rather than scaling the app down.** `DROP SCHEMA`
needs an exclusive lock on every table, and one idle-in-transaction connection is enough to hang
it — but scaling `demonstrator-asr-api` to zero cannot hold it down, because the `asr` Application has
`selfHeal: true` and Argo reverts `replicas=0` within seconds (measured 2026-08-13: the
replacement pod was Running 8s after the scale, which turned a `wait --for=delete` barrier into a
120s timeout and aborted the run *after* the realms had been deleted). `pg_terminate_backend`
over the database's own sessions is the only barrier that does not depend on winning that race.
The realm deletion is now also covered by an `EXIT` trap that restarts Keycloak if the run dies
before the re-import, since a preview with no `asr-participant` realm cannot log anyone in and
`asr-frontend` will not even boot.

Three things about it are load-bearing:

- **Both halves belong together.** A `participant` row holds `keycloak_organization_id` and a
  `system` row holds `keycloak_client_id`. Wiping only the database leaves orphan Keycloak
  organizations and per-system clients; deleting only the realms leaves participants pointing at
  organizations that no longer exist.
- **It drops the schema, it does not truncate.** `DATABASECHANGELOG` lives in that same schema, so
  truncating would leave Liquibase believing every changeset is applied and re-initializing
  *nothing* — empty tables plus whatever schema drift had accumulated.
- **It is the only way the committed realm file becomes authoritative again.** `--import-realm` is
  skip-if-exists, so a realm that already exists is never touched by a deploy, and every hand-patch
  ever applied to the live realm survives indefinitely. Deleting the realm first is what makes the
  re-import happen. It also re-resolves the realm JSON's
  `${ASR_SERVICE_ADMIN_CLIENT_SECRET}` / `${ASR_FRONTEND_CLIENT_SECRET}` placeholders from the same
  ESO-materialized values the ASR reads, so client secrets come back matched by construction.

Two mechanisms inside it are worth knowing, because both are reusable:

- **SQL against the private-endpoint database, without psql or a port-forward.** It runs a
  throwaway pod from `liquibase/liquibase:4.33` (the backend image carries no CLI) with the same
  `demonstrator-asr-db-migration` Secret wired in, and passes the statement as `LIQUIBASE_COMMAND_SQL` to
  `liquibase execute-sql`. Query output is printed. No credential ever reaches the laptop. The
  seed runs the backend image the initContainer uses in a second throwaway pod, with
  `imagePullPolicy: Always` — the tag is mutable, so the default `IfNotPresent` could run a
  cached *outgoing* changelog.
- **Keycloak admin access without a password.** The `keycloak-admin` Secret is a *first-boot*
  bootstrap only — once an admin exists, Keycloak ignores `KC_BOOTSTRAP_ADMIN_*` and that
  password is not a valid credential. The script mints a throwaway master admin with
  `kc.sh bootstrap-admin user` and removes it from an `EXIT` trap, so it goes away on failure
  paths too.

  **Mint it in a separate pod, never by `exec` into the serving one.** `bootstrap-admin` boots a
  second Quarkus runtime; inside the keycloak container (limit **1Gi**, with the serving JVM
  already sized against it) that second JVM pushes the cgroup over and the kubelet **OOMKills
  the serving Keycloak** — measured 2026-08-13, preview's IdP went down and restarted mid-reset,
  and the `exec` returned exit 137. Master-realm admins live in Keycloak's database, so a
  one-shot pod on the same image and the same `keycloak-db` credentials creates the same user
  with its own memory budget, and needs no `KC_HTTP_PORT`/`KC_HTTP_MANAGEMENT_PORT` overrides
  (those only ever avoided binding against the serving instance).

  The temp username carries a per-run suffix, and each run sweeps leftovers matching
  `preview-tmp-admin*`: a run killed between minting and cleanup leaves an admin whose password
  nobody knows, and a fixed username would make that leftover block every later mint.

After a `--no-seed` reset, **preview has no participants**: the demo seed is `context:dev` and the
initContainer runs the `prod` context, so a fresh onboarding must be driven through to approval to
get one. A default reset seeds it instead (see *What a reset puts back* above).

Both deploy scripts switch the az subscription, start the `hub-vnet` VPN when the private AKS API is
unreachable, and fail when a running pod's image digest is not the one `main` pins. The individual
steps, for partial rebuilds (a `rollout restart` alone brings back the pinned digest; the new
image runs only after a release):

```sh
# status
kubectl -n asr get pods,ingress,certificate
kubectl -n keycloak get pods,ingress,certificate
kubectl -n ingress-nginx get svc ingress-nginx-controller   # the public LB IP

# rebuild and push the ASR image with Jib (multi-arch, straight to ACR), then restart the workload.
# `./release.sh deploy` does the same for all three images; by hand, Jib needs a registry token:
export QUARKUS_CONTAINER_IMAGE_USERNAME=00000000-0000-0000-0000-000000000000
export QUARKUS_CONTAINER_IMAGE_PASSWORD="$(az acr login --name cnclbdidashacr --expose-token --output tsv --query accessToken)"
mvn -B -ntp -f asr-service/pom.xml package -DskipTests -Pimages \
  -Dquarkus.container-image.registry=cnclbdidashacr.azurecr.io -Dquarkus.container-image.push=true
./pin-release.sh --env preview --image api=1.0.0-SNAPSHOT   # pin what was just pushed

# rebuild the portal frontend — same command with the portal's pom; `package` runs the whole Quinoa
# pipeline (npm ci, ESLint, Vitest, vite build), so it fails on a lint or unit-test error
mvn -B -ntp -f asr-participant-portal/pom.xml package -DskipTests -Pimages \
  -Dquarkus.container-image.registry=cnclbdidashacr.azurecr.io -Dquarkus.container-image.push=true
./pin-release.sh --env preview --image frontend=1.0.0-SNAPSHOT

# logs
kubectl -n asr logs deploy/demonstrator-asr-api -c demonstrator-asr-api
kubectl -n asr logs deploy/demonstrator-asr-api -c liquibase-update   # migration init container
kubectl -n asr logs deploy/asr-frontend
```

**Keycloak image gotcha:** the ACR dependency scanner rejects a bash-style default
expansion in a `FROM`. `keycloak/docker/Dockerfile` therefore takes a plain `${KC_VERSION}`
with no default (there is no separate ACR Dockerfile any more); `./mvnw -Pimages package`
and `release.sh` both pass it from `<keycloak.version>` in the root `pom.xml`.

**ASR build gotcha:** the image is built inside `mvn package -Pimages` from `target/quarkus-app`,
so a failing test-less `package` means no image. The repo needs **JDK 25** (`maven.compiler.release=25`).
Without `-Dquarkus.container-image.push=true` the image is loaded into the local Docker daemon for the
host architecture instead. The revision label comes from `-Dasr.image.revision`; the commit-id plugin's
fallback describes the main checkout when run from a linked worktree.

**Frontend build gotcha:** the SPA is *not* in the application jar — Quinoa bundles the Vite output under
`META-INF/resources` inside `target/quarkus-app/quarkus/generated-bytecode.jar`, which Jib copies as part of
`quarkus-app`. Because `package` runs ESLint and Vitest, a red `asr-participant-portal-ci` on `main` means
no deployable image can be built at all.

---

## 6a. Environments dev, tst and acc

Three more full stacks (ASR + frontend, Keycloak, Mailpit) run on the same cluster as
preview, each under its own subdomain: the **Interim Environments** of
`GLOSSARY.md` (CNCL-BDI Inlandbase docs, not carried over), decided in TDR-BDI-DEMONSTRATOR-0023. They are **temporary** and stay only until
the Sirrus-managed platform arrives, which gets its own names. **dev, tst and acc are all
switched on**, and like preview they run `main`, the build base (the `targetRevision` of its Applications).

| Environment | Hosts | Namespaces | Databases | Key Vault prefix | Image tag | Argo CD |
|---|---|---|---|---|---|---|
| preview | `asr` / `asr-admin` / `id` / `mail` `.preview.demonstrator.bdinetwork.org` | `asr`, `keycloak`, `mailpit` | `asr`, `keycloak` | `dev-` | `1.0.0-SNAPSHOT` | `apps/` |
| tst | `asr` / `asr-admin` / `id` / `mail` `.tst.preview.demonstrator.bdinetwork.org` | `asr-tst`, `keycloak-tst`, `mailpit-tst` | `asr_tst`, `keycloak_tst` | `tst-` | `1.0.0-SNAPSHOT` | `apps/` |
| acc | `asr` / `asr-admin` / `id` / `mail` `.acc.preview.demonstrator.bdinetwork.org` | `asr-acc`, `keycloak-acc`, `mailpit-acc` | `asr_acc`, `keycloak_acc` | `acc-` | `1.0.0-SNAPSHOT` | `apps/` |
| dev | `asr` / `asr-admin` / `id` / `mail` `.dev.preview.demonstrator.bdinetwork.org` | `asr-dev`, `keycloak-dev`, `mailpit-dev` | `asr_dev`, `keycloak_dev` | `devenv-` | `1.0.0-SNAPSHOT` | `apps/` |

The prefix for dev is `devenv-`, not `dev-`, because `dev-` is the tofu spoke's name and
already holds preview's secrets. Every environment uses the same image tags, `1.0.0-SNAPSHOT`
and `bdi/keycloak:26.8.2-1.0.0-SNAPSHOT`: an environment runs the digests its
`demonstrator-deploy/envs/<env>/` values pin, so one build is released to dev and promoted to tst with
`pin-release.sh --env tst --from dev`. The Kustomize overlays, the rollback layer, name the tags
`1.0.0-SNAPSHOT-<env>` and `26.8.2-1.0.0-SNAPSHOT-<env>` that remain in ACR. No build pushes
to those tags, so the Kustomize layer of dev, tst and acc runs the image those tags last
pointed at; preview's Kustomize layer names the shared tag and so runs the most recent build
pushed for any environment.

**Where it lives.** Preview's apps (`azure-cluster/{asr,keycloak,mailpit}/`) are the base, and
each environment is an overlay over them:

- `azure-cluster/envs/<env>/coordinates/coordinates.yaml` holds every value that differs from
  preview.
- The components in `azure-cluster/envs/components/` write those values over preview's
  literals.
- `envs/<env>/keycloak/realms/` holds that environment's copies of the `asr-participant` and
  `asr-admin` realms. Each is preview's realm with the environment's hosts and namespaces, and
  `DevPreviewRealmSyncTest` holds it to exactly that.
- dev and tst include `envs/components/demo-seed`: their `liquibase-update` initContainer gets
  `QUARKUS_LIQUIBASE_CONTEXTS=prod,dev`, so every rollout applies the dev demo seed (`999-dev-demo-seed.yaml`)
  when it is missing or its SQL has changed. preview stays on the image's pinned `prod` context. acc includes
  `envs/components/ctn-accept-seed` instead: `QUARKUS_LIQUIBASE_CONTEXTS=prod,ctn-accept` applies the real CTN
  members (`ctn/999-ctn-accept-seed.yaml`) once, and never again, so acc's users can act on them.
  `./release.sh reset --env acc` never applies the dev seed.
- acc's realm copies carry no demo data: the asr-participant realm has only the register's service
  accounts and the CTN members' organizations, each with one user who has no password
  (`envs/acc/keycloak/ctn-members.json`; no personae or `system-*` demo clients). Like any
  realm change, they reach a running acc only through a realm reset or the Admin REST API
  (§4c). The asr-admin realm keeps only `anneke`, whose password Keycloak substitutes from
  `${ASR_ADMIN_ANNEKE_PASSWORD}` (`envs/acc/keycloak/anneke-password.yaml`, Key Vault
  `acc-kc-anneke-password`) on a fresh import. `AccRealms` in the asr-service tests is the
  one definition of that difference. acc has no simulated eHerkenning at all: its Keycloak imports no
  `eherkenning-sim` realm, and its asr-participant realm brokers the real eHerkenning under the
  `eherkenning-sim` alias (preview's alias, kept so the portal links to the same alias in every
  environment; client secret from Key Vault `acc-kc-eherkenningsim-external-client-secret`,
  `envs/acc/keycloak/eherkenning-broker-secrets.yaml`). Its demonstrator-asr-api trusts eHerkenning step-up
  tokens signed by acc's own asr-participant realm only: it drops the base's
  `EHERKENNING_TOKEN_PUBLIC_KEY_LOCATION` and sets
  `EHERKENNING_TOKEN_TRUST_OWN_REALM=true` (`envs/acc/asr/eherkenning-env-acc-own-realm-patch.yaml`,
  `demonstrator-deploy/envs/acc/asr.values.yaml`). The realm's JWKS URL and the issuer the token must carry
  are both derived from `QUARKUS_OIDC_AUTH_SERVER_URL`, a key rotation needs no change, and the
  token must also carry `azp` = `asr-frontend` (TDR-MARKETPLACE-0096). acc never trusts the dev key, whose
  private half is committed: real member data and a committed private key must never combine
  into "KvK number confirmed". `envs/asr-env-contract.sh` is safe by default: only Preview, dev
  and tst may name a key file, only acc trusts its own realm, and any other environment must
  carry neither. `check-envs.sh` and `check-charts.sh` enforce it.
- acc alone queries the real registers: `envs/acc/asr/register-env-patch.yaml` points
  demonstrator-asr-api at KvK Basisprofiel production and gives it a kbodata.app production token
  (so KBO goes to the production `api.kbodata.app`, the prod profile's default), both
  from the ExternalSecret `asr-register-credentials` (`register-credentials.yaml`). Every KvK
  lookup there is billed (EUR 0.02/query). preview, dev and tst keep the public KvK test
  environment (`asr/kvk-env-patch.yaml`) and have no KBO token, so their BE enricher is off.
- The master realm's people (the admins who sign in to the admin console) come from Key Vault,
  not from a realm file: `--import-realm` skips master, which always exists. The keycloak
  chart (`charts/bdi-keycloak/templates/master-users.yaml`) materializes `<prefix>-kc-master-users` in an
  ExternalSecret, and the `keycloak-master-users` Job partial-imports it, skipping users that
  already exist. **The Job is an operator step, not an Argo CD sync hook:** the chart renders it
  only with `masterUsers.runJob`, which no Application sets (`charts/bdi-keycloak/master-users-run.yaml`
  sets it for the operator's render and the offline gates). Run it with
  `./release.sh --env dev|tst|acc master-users [--dry-run] [--yes]`: it renders the environment's
  Application with the run file, creates that one Job under a name of its own
  (`keycloak-master-users-<UTC stamp>-<n>`), waits for it, prints its log (`added N` / `skipped M`)
  and deletes it; a failed or unfinished Job is kept for diagnosis and the command exits non-zero.
  The Job's `ttlSecondsAfterFinished` (one hour) removes a finished Job whose operator run was
  killed before it could delete it, a kept failed Job included. `reset` runs the same step after it
  restarts Keycloak (not with `--db-only`), reports its counts or its failure in the summary, and
  exits non-zero when the step failed. preview enables no master users and the command refuses it,
  naming `masterUsers.enabled`; a `masterUsers.enabled` that `yq` cannot read as `true` or `false`
  stops the command and a reset before anything changes. The command renders from your checkout, so
  it refuses when the chart, the environment's values file or its Application differ from
  `origin/main`, and it needs `helm` (or Docker) and `yq` on `PATH`. It also refuses, before it
  creates the Job, when the Job's Keycloak image is not the image `deployment/keycloak` runs, or
  when that Deployment cannot be read: the Job boots Keycloak against the environment's database,
  and a newer image (a release commit that Argo CD has not synced yet) could migrate that database
  under the serving pod. The image compared is that of the container named `keycloak`, wherever it
  stands in the Deployment. It refuses as well while the rollout of `deployment/keycloak` is in
  progress, as `kubectl rollout status` judges it (generation not yet observed, or not every replica
  updated and available, or an old replica still present): keycloak is `strategy: Recreate` because
  migrations must not run concurrently, so during a rollout the Deployment already names the new
  image while the new pod may still be migrating. Wait until `argocd/keycloak-<env>` is Synced and
  Healthy and `kubectl -n keycloak-<env> rollout status deploy/keycloak` reports it done, then run
  the command again. `reset` makes the same image and rollout check before it destroys anything,
  together with the source, tool and `yq` refusals, so a reset started between a release commit and
  its sync stops before the wipe; the step checks again after reset's own Keycloak restart, once
  `rollout status` has returned. `reset --dry-run` makes that check too (a local render and a
  read-only get) and reports a refusal without exiting; `master-users --dry-run` renders nothing and
  says the check runs at execution time. When the step fails inside a reset, the reset still
  finishes its other steps, its summary prints the step as FAILED with the command that repeats it,
  its headline says the reset FAILED in its master-users step instead of "reset complete", and it
  exits non-zero. Run it after an environment is switched on (step 4 of "Switching an environment
  on" below), after the environment's Keycloak database is lost or restored, and after
  `<prefix>-kc-master-users` changes in Key Vault; a reset runs it itself. The Kustomize component
  under `envs/components/keycloak/` is the rollback layer: it carries the Job as an Argo CD
  PostSync hook, no Application deploys it, and the parity checks compare the chart with it. The
  Job does not
  sign in as the first-boot `keycloak-admin` credential (Keycloak ignores it once any admin exists,
  which made acc's Job fail `invalid_grant`): it mints its own `master-users-tmp-admin-*` admin with
  `kc.sh bootstrap-admin` in its own pod (own memory limit, never an `exec` into the serving pod),
  deletes it from an `EXIT` trap, fails loudly if that delete fails, and sweeps leftovers of that
  prefix on the next run. To add someone,
  export them from an environment's master realm (with `kc.sh export` in a separate pod),
  add them to the JSON, and update the secret for every environment.
- Each app component issues one `letsencrypt-prod` certificate per Ingress, for exactly that
  Ingress's host (`asr.<env>…`, `asr-admin.<env>…`, `id.<env>…`, `mail.<env>…`), in the app's
  namespace, and the Ingress names that Secret. A new Ingress needs its own `certificate.yaml`
  entry in the component; `check-envs.sh` fails on any environment Ingress without one.
  Preview's wildcard `*.preview.demonstrator.bdinetwork.org` does not cover a second label. An Ingress can only use a Secret in its own namespace, so the alternative, one
  `*.<env>` wildcard, would have to be ordered once per namespace: three identical
  certificates against Let's Encrypt's five-per-week limit. Preview keeps the controller's
  default wildcard.

**Check offline** (no cluster needed). The check renders preview and reports any difference from `origin/main`
as information (a `DIFF` line and the diff, plus a GitHub Actions warning), because preview deploys
from the charts and its Kustomize copy is only the rollback layer; a render error still fails. It
renders every overlay and fails on any coordinate that is not the environment's
own, and checks every Argo CD Application:

```sh
infrastructure/azure-cluster/envs/check-envs.sh
```

**Release and reset** take `--env`; a build goes to dev only, and tst gets it by promotion (the ladder):

```sh
./release.sh --env dev deploy --no-version            # build + push *:1.0.0-SNAPSHOT, release to dev, verify
./release.sh --env tst release --from dev --keycloak  # promote dev's digests to tst, verify
./release.sh --env tst release --from dev --dry-run   # print the diff and the commit, change nothing
./release.sh --env tst reset             # wipe tst's realms + asr_tst (confirm with "reset tst"); runs master-users
./release.sh --env tst master-users      # add the master realm's people (keycloak-master-users Job; dev, tst, acc)
./release.sh --env tst master-users --dry-run  # print the render command and the Job name, create nothing
```

`master-users` is for a new environment, a lost or restored Keycloak database, and a changed
`<prefix>-kc-master-users`; see "The master realm's people" under **Where it lives** above.

Without `--env` the script acts on preview. The script builds and releases, but the stack
itself comes from Argo CD, so for an environment that is not switched on it stops before
building and names the Applications to move. The wrappers (`deploy-preview.sh`,
`reset-preview.sh`, `deploy-keycloak.sh`) pass `--env` through. The script's tests are in
`scripts/test/` (`nix-shell -p bats jq yq-go python3 --run 'bats scripts/test/'`; `release.bats` covers
`pin-release.sh`).

**Switching an environment on** (all three are on; this is how they were switched on, and how
the next one is):

1. Provision what the cluster cannot create itself:
   - the databases `asr_<env>` and `keycloak_<env>` on `cncl-bdi-dev-pg`;
   - the fourteen Key Vault secrets `<prefix>-pg-admin-password`, `<prefix>-kc-initial-admin-password`,
     `<prefix>-kc-client-secret-{quarkus-app,external-claims-mapper,asr-service-admin,asr-frontend,asr-admin-portal,asr-admin-realm-service-admin,demo-system-e01,demo-system-e02}`,
     `<prefix>-asr-frontend-token-state-key`, `<prefix>-asr-admin-portal-token-state-key`,
     `<prefix>-mailpit-smtp-password` and `<prefix>-kc-master-users` (a copy of an existing
     environment's: the same people for every environment);
   - for acc only, four more: `acc-kc-anneke-password` (a generated password for the one
     administrator), `acc-kvk-api-key` (the paid KvK Basisprofiel production key) and
     `acc-kbodata-token` (a production token from https://en.login.kbodata.app; a sandbox
     token is not supported, because the sandbox answers in a shape the client does not read). Without them
     the `asr-register-credentials` Secret is never created and demonstrator-asr-api cannot start. And
     `acc-kc-eherkenningsim-external-client-secret`, the client secret of acc's real eHerkenning
     broker at Signicat ([TDR-BDI-DEMONSTRATOR-0031](../09-decisions/tdr/TDR-BDI-DEMONSTRATOR-0031-acc-brokers-the-real-eherkenning-under-the-sim-alias.md)).
     Without it the `keycloak-eherkenning-brokers` Secret is never created and acc's Keycloak cannot
     start.

   DNS is already in place: `*.dev`, `*.tst` and `*.acc.preview.demonstrator.bdinetwork.org` resolve to the
   ingress (wildcard CNAMEs to `ingress.preview.demonstrator.bdinetwork.org`, checked with `dig` on
   2026-10-01).
2. Move the three Applications into `apps/` and merge to `main`:
   `git mv infrastructure/azure-cluster/apps-standby/{asr,keycloak,mailpit}-<env>.yaml infrastructure/azure-cluster/apps/`
3. Once Argo CD has synced, give the environment its first images: for dev a build
   (`./release.sh --env dev deploy --no-version --keycloak`), for any other rung a promotion from
   the rung below (`./release.sh --env <env> release --from <rung below> --keycloak`).
4. Once Argo CD has synced that release (`argocd/keycloak-<env>` Synced and Healthy), run
   `./release.sh --env <env> master-users` to add the master realm's people. It prints
   `added N` / `skipped M`.

---

## 7. Follow-ups / path to production

Roughly in priority order:

1. ~~**Codify ingress-nginx + cert-manager** as GitOps~~ — **done 2026-07-15 (COMP-214)**: all
   four hand-helm components ArgoCD-managed (§3), ingress pinned to the reserved static IP.
2. ~~**Secrets → Key Vault + ESO**~~ — **done 2026-07-16 (COMP-218)**: hand-created Secrets and
   the tfvars password are gone (§4a). ~~Workload Identity for ESO waits on the COMP-216
   recreation.~~ **Also done 2026-07-29 (COMP-226/COMP-348)**: ESO and cert-manager authenticate
   as their own federated identities, and the kubelet identity's Key Vault and DNS grants have
   been deleted — it now holds `AcrPull` and nothing else. TDR-BDI-DEMONSTRATOR-0007's addendum is spent.
3. **Least-privilege DB roles** (TDR-BDI-DEMONSTRATOR-0013): separate DDL (`demonstrator-asr-db-migration`) and DML
   (`demonstrator-asr-db-runtime`) roles per app instead of the shared `pgadmin` admin.
4. ~~**Realm-as-code**~~ — **done 2026-07-28**: the public redirect URIs and the broker
   split-horizon are committed (§4c). What remains is the *drift* problem: the preview realm is
   a hand-copied dev realm, and nothing detects when the two diverge again. A check that
   diffs the two files (modulo the two documented divergences) belongs in CI.
5. **Preview secrets for the BFF**: `frontend.yaml` inlines the dev-realm client secret and the
   token-state encryption secret. They are preview-grade like the ASR's OIDC env, and move to
   ESO together with it.
6. **Target ingress**: implement the **Cilium dual-gateway** design (TDR-BDI-DEMONSTRATOR-0102) — **COMP-357**,
   blocked on the `kubeProxyConfig` preview registration (COMP-362). The TLS half is already
   done (§5). Front Door stays off the table until the `Microsoft.Cdn` RP registration is
   granted.
7. **Origin lock**: the ASR + Keycloak are directly reachable on the internet. Restrict to
   the intended front layer (Front Door FDID header / NSG) once one exists.
8. **RBAC-propagation race** (spoke `aks.tf`): consider a `time_sleep` between the role
   assignments and cluster create if cluster provisioning ever fails intermittently.
9. ~~**Mail**: no SMTP relay in-cluster — onboarding e-mails fail at runtime until one is wired.~~
   — **done (COMP-945)**: a Mailpit catcher runs in its own `mailpit` namespace, exposed at
   `mail.preview.demonstrator.bdinetwork.org` (public DNS record is manual per CNCL-BDI Inlandbase TDR 0005 (not carried over) — ask the zone owner).
   Keycloak's realm SMTP block and `demonstrator-asr-api`'s `QUARKUS_MAILER_HOST/PORT` both point at the
   in-cluster `mailpit.mailpit.svc:1025` Service. Caveat: Keycloak's realm import
   (`--import-realm`) only applies on a **fresh** import — an already-provisioned realm needs a
   rebuild or a manual Admin REST/kcadm update to pick up the new SMTP host.
   **Sender (COMP-2148)**: one value, `mailFrom` (`Display Name <address>`, default
   `BDI Demonstrator Association <noreply@demonstrator.bdinetwork.org>`), set per environment in the `bdi-asr` and
   `bdi-keycloak` values. It renders `ASR_MAIL_FROM` for `demonstrator-asr-api` and `ASR_MAIL_FROM_ADDRESS` /
   `ASR_MAIL_FROM_NAME` for Keycloak, which the realms' `smtpServer.from` / `fromDisplayName`
   placeholders read. The Kustomize tree mirrors them in `keycloak/deployment.yaml` and
   `asr/mailer-env-patch.yaml`. Like the SMTP host, the sender applies on a fresh realm import only.
10. ~~**Service-CIDR / hub-VNet overlap**: the AKS service CIDR `10.0.0.0/16` overlaps the hub
   VNet; fixing needs cluster recreation.~~ — **done 2026-07-29 (COMP-216)**: the recreation
   moved it to `10.96.0.0/16` (`dnsServiceIp 10.96.0.10`), so ClusterIPs no longer shadow hub
   addresses. Both fields are replacement-forcing, which is why it had to wait for a rebuild.
11. ~~**KvK register lookup**: nobody ever hung the KvK channel on the preview, so every NL
   Review Enrichment Run reported `CtnNlReviewEnricher = NOTHING_TO_RUN` — `NlKvkEnricher` is
   gated on `kvk.api.key`, which only `%dev` sets.~~ — **done**: `asr/kvk-env-patch.yaml` points
   the prod image at the **public KvK test environment** (`api.kvk.nl/test/api/v1`) with the key
   KvK publishes for it, the same pair `%dev` uses. Demo lookups therefore return KvK's
   *fictitious* test companies (68750110; 90004973 as the forced-error case) — a preview lookup
   of a real KvK number will NOT resolve. Wiring the paid production register instead means a
   real key in Key Vault via ESO and EUR 0.02 per query; that is a separate decision.
   GLEIF (`gleif.enabled`) is on by default in every environment, preview included, so the NL
   review chain runs KvK + VIES + GLEIF. GLEIF has no test register: the lookup queries
   production GLEIF by the request's KvK registration number.

---

## 8. Handover notes

- **Keycloak for production** is explicitly out of scope here and tracked separately in
  **Jira KEYC-1192** (Hartmut Benz). The federation topology (Path A/B), key source, and a
  production-grade realm are decided there — the preview deliberately runs a **dev-grade**
  Keycloak (well-known dev passwords, imported dev realms). Do not lift this Keycloak into
  A/prod; coordinate via KEYC-1192.
- **Deployment / platform** work is tracked under **COMP-110** (Epic COMP-108,
  *Bootstrapping*). The decisions are indexed in the Demonstrator TDR tree (CNCL-BDI Inlandbase docs, not carried over).
- The onboarding domain, seeded users/organisations and the eHerkenning step-up are
  documented in [`dev-demo-walkthrough.md`](dev-demo-walkthrough.md) and
  [`docs/arc42/07-deployment/asr-deployment-procedures.md`](asr-deployment-procedures.md).
