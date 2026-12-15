---
owner: BDI-DEMONSTRATOR
status: Accepted
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0007: Secrets via Key Vault + External Secrets Operator + Workload Identity

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0007 (`secrets-keyvault-eso-workload-identity`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: accepted · 2026-06-29

Secrets are managed with **Azure Key Vault + External Secrets Operator (ESO) + Entra Workload
Identity** — in-cluster components (ESO, external-dns) get Azure API access with **no static
credentials**. **SOPS+age** is used only if a bootstrap secret must exist *before* ESO is running.

Considered: SOPS+age as primary (the reference repo's approach) — rejected as primary because the
handed-to-us cert (0006) lands naturally in Key Vault and ESO picks up renewals, whereas SOPS would
require a manual re-encrypt on every rotation. This is a deliberate deviation from the reference repo.

Why: Azure-native secret delivery with zero static cloud credentials and automatic cert rotation.

## Addendum — implemented for app secrets, interim identity (2026-07-16, COMP-218)

**Scope shift:** TDR-BDI-DEMONSTRATOR-0014 moved TLS to in-cluster cert-manager, so certs no longer flow through
Key Vault. This TDR's implementation targets **application secrets**: the four hand-created
Kubernetes Secrets of the preview runbook (§4a) — `keycloak-db`, `keycloak-admin`,
`ctn-asr-db-runtime`, `ctn-asr-db-migration`.

**Passwords are tofu-generated, never tfvars inputs.** The spoke module (`secrets.tf`) creates
them with `random_password` and publishes them to the hub Key Vault under env-prefixed names
(`dev-pg-admin-password`, `dev-kc-initial-admin-password`); the Postgres Flexible Server takes
its admin password from the same resource. This kills the class of problem where the live
password existed only in a gitignored `terraform.tfvars` (lost 2026-07, password unrecoverable
from IaC). Rotation = `tofu apply -replace=module.spoke.random_password.postgres_admin` — the
server and the vault update together, ESO propagates, pods need a restart (env-var consumption).

**`*-kc-initial-admin-password` is initial-only by design.** Keycloak creates the bootstrap
admin once, on an empty database; the live admin password lives in Keycloak's own DB and is
never driven by this secret. The value matters on first boot and on rebuild-from-scratch
(CNCL-BDI Inlandbase TDR 0012 (not carried over)).

**Interim identity — kubelet managed identity via IMDS, not Workload Identity.** Same
reasoning and same identity as the cert-manager DNS01 solver (TDR-BDI-DEMONSTRATOR-0014 addendum): `dev-aks`
has no OIDC issuer / workload-identity add-on, and enabling one is a live cluster mutation
reserved for the COMP-216 recreation window. The ESO `ClusterSecretStore` authenticates as the
kubelet identity (`authType: ManagedIdentity`), which holds **Key Vault Secrets User** scoped
to the vault only. Trade-off: IMDS is node-wide, so any pod on the node can read those vault
secrets — acceptable dev-tier. **At the COMP-216 recreation, switch to Workload Identity + a
federated credential for the ESO service account.** The deployer writes the secrets with
**Key Vault Secrets Officer** (hub `roles.tf`) — the vault is RBAC-authorized, so
management-plane Contributor alone grants no data-plane access.

## Addendum — Workload Identity implemented (2026-07-29, COMP-348)

The interim above is retired. ESO now authenticates as its **own** Entra Workload Identity:
a dedicated user-assigned identity (`dev-eso-identity`, spoke `workload-identity.tf`) with a
federated credential whose subject is `system:serviceaccount:external-secrets:external-secrets`,
trusting the cluster's OIDC issuer. The `ClusterSecretStore` moved to
`authType: WorkloadIdentity` + `serviceAccountRef`, and carries **no client id at all** — ESO
reads it from the service account's `azure.workload.identity/client-id` annotation, set in
`external-secrets/values.yaml` (which was an empty override on purpose until now). The
node-wide `Key Vault Secrets User` grant on the kubelet identity is removed, closing the path
rather than leaving it unused.

Two consequences worth recording:

- **The client id no longer churns on a cluster recreation.** The UAMI is not replaced with
  the cluster, so the value committed to Git survives the rebuild. Previously this was the
  reason the manifests had to be touched in any recreation window at all.
- **Grant scope stayed at the whole vault** rather than the seven individual secrets, though
  Key Vault RBAC supports object-level scope. The identity is already single-purpose and
  read-only, and per-secret assignments introduce a silent failure mode: every new
  `azurerm_key_vault_secret` would need a matching assignment or ESO 403s on it with no
  compile-time signal. Revisit if the hub vault ever serves spokes whose secrets must stay
  mutually invisible.

