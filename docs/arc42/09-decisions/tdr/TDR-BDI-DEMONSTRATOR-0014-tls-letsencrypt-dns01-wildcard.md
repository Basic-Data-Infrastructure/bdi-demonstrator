---
owner: BDI-DEMONSTRATOR
status: Accepted
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0014: TLS via cert-manager + Let's Encrypt DNS01 wildcard

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0014 (`tls-letsencrypt-dns01-wildcard`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: accepted · 2026-07-15 · supersedes 0006 (not carried over)

Per-env **wildcard TLS certs are issued and renewed in-cluster by cert-manager** using **Let's
Encrypt DNS01**, solving the challenge in an **Azure public DNS zone we control** (today
`preview.inlandbase.com`, RG `CNCL-TST`; the zone name follows the base-domain parameter, A5).
cert-manager authenticates with an **Entra Workload Identity** granted `DNS Zone Contributor` on
that zone only. The resulting wildcard Secret backs both Cilium Gateways (0004) — including
**VPN-only hosts**, since DNS01 validates via a public TXT record and never touches the host.

## Why 0006 is superseded

0006 chose "CNCL PKI drops a wildcard in Key Vault, ESO syncs it" **because** DNS01 was blocked —
we assumed no public-DNS-API rights (0005/D10). That premise is dead, proven live during the
COMP-110 preview build:

- We hold **Contributor + Role Based Access Control Administrator on `CNCL-DEV`, `CNCL-TST` *and*
  `CNCL-NET`** (verified 2026-07-15), and full write on the public zone `preview.inlandbase.com`
  (records created via `az network dns` for the preview).
- The 0006 hand-off (A4, issue #124) was never delivered and has no owner or ETA; it would put an
  external renewal process and ESO on the TLS critical path.
- 0006's own addendum documented DNS01 as the path to adopt "if the rights model changes". It has.

## Consequences

- **HTTP01 per-host certs (the interim preview setup) are replaced** by one wildcard per env.
  HTTP01 cannot cover VPN-only hosts and sprawls one cert per host.
- **ESO is decoupled from TLS.** Secrets work (0007, issue #130) rescopes to application secrets
  (DB credentials, Keycloak admin) — no longer a TLS dependency.
- **A4 / issue #124 (wildcard into Key Vault) is obsolete** for any env whose hostnames live under
  a zone we control.
- **cert-manager is a permanent platform component** (was "deferred" in 0006) and must move from
  hand-helm to GitOps management.
- The cert-manager workload identity + role assignment belong in the spoke/hub tofu, same pattern
  as external-dns (0005 follow-up).

## Addendum — interim solver identity (2026-07-16, COMP-217)

The implementation authenticates the DNS01 solver with the **kubelet managed identity via IMDS**
(`azureDNS.managedIdentity.clientID`), not the Workload Identity named above: `dev-aks` has no
OIDC issuer / workload-identity add-on, and enabling one is a live cluster mutation reserved for
the **COMP-216 recreation window**. The grant is unchanged (`DNS Zone Contributor`, zone-scoped,
spoke `roles.tf`). Trade-off: IMDS is node-wide, so any pod on the node can assume the kubelet
identity and write that zone — acceptable dev-tier. **At the COMP-216 recreation, switch to
Workload Identity + federated credential for the cert-manager service account.**

## Fallback for domains we do not control (acc/prod)

If an environment's hostnames land under a CNCL-owned zone with no API rights:

1. **First choice — CNAME delegation** (0006 addendum): zone owner adds one stable
   `_acme-challenge.<env>.<domain> CNAME <handle>.<zone-we-control>`; cert-manager solves in the
   delegated zone. One-time grant, no standing access.
2. **Fallback — the 0006 path**: CNCL PKI wildcard into Key Vault, ESO syncs it to the gateway
   Secret. Kept documented, not built until forced.

## Revisit triggers

- Base-domain decision (A5) lands on a CNCL-controlled zone → apply the fallback ladder above.
- Let's Encrypt policy/rate-limit changes affecting wildcard issuance.
- 0005 (manual public DNS / private-only external-dns) shares the dead premise and must be
  re-decided when external-dns is implemented (issue #132) — this TDR does not decide DNS
  automation scope.

## Addendum — Workload Identity implemented (2026-07-29, COMP-226)

The interim solver identity above is retired. cert-manager's DNS01 solver authenticates as a
dedicated Entra Workload Identity (`dev-certmanager-identity`, spoke `workload-identity.tf`)
with a federated credential whose subject is `system:serviceaccount:cert-manager:cert-manager`.
The `DNS Zone Contributor` grant moved to that identity, zone-scoped as before, and the
node-wide kubelet grant is removed.

Implementation notes that are easy to get wrong:

- `azureDNS.managedIdentity.clientID` is **still the correct field** under Workload Identity —
  it overrides the client id the workload-identity webhook injects via env vars. Only its
  value changes.
- The cert-manager chart needs both the `azure.workload.identity/use: "true"` **pod** label and
  the client-id **service-account** annotation; either alone does nothing.
- `securityContext.fsGroup: 1001` is required. The projected token at
  `/var/run/secrets/azure/tokens/azure-identity-token` is otherwise unreadable by
  cert-manager's non-root UID, and the failure surfaces as an opaque "permission denied" that
  does not look like an identity problem.
- Like the ESO case (TDR-BDI-DEMONSTRATOR-0007 addendum), the client id now survives a cluster recreation,
  because the UAMI is not replaced with the cluster.

