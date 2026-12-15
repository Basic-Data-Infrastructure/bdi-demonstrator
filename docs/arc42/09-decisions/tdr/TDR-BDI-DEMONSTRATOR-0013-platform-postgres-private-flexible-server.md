---
owner: BDI-DEMONSTRATOR
status: Accepted
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0013: Platform PostgreSQL as a private-access Flexible Server per spoke

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0013 (`platform-postgres-private-flexible-server`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: accepted · 2026-07-08

Each spoke provisions **one Azure PostgreSQL Flexible Server** (`cncl-bdi-<env>-pg`) via the spoke
module, backing the platform apps that need a relational store — **Keycloak** and the **ASR** — as
separate databases (`keycloak`, `asr`) on that one server.

Access is **private only**: the server is VNet-integrated into a delegated subnet
(`PostgresSubnet`, `Microsoft.DBforPostgreSQL/flexibleServers`) with `public_network_access_enabled
= false`. A customer-managed private DNS zone (`<env>-pg.private.postgres.database.azure.com`) is
linked to both the **spoke** VNet (pods resolve in-cluster) and the **hub** VNet (operators resolve
over the VPN via the DNS Private Resolver, CNCL-BDI Inlandbase TDR 0002 (not carried over)/D5). Apps connect to
`cncl-bdi-<env>-pg.postgres.database.azure.com` with `sslmode=require`.

Why:
- Consistent with the private-AKS posture (CNCL-BDI Inlandbase TDR 0101 (not carried over)) — no public database endpoint, no firewall
  allowlist of egress IPs to maintain.
- One server, many databases keeps cost low (Burstable `B_Standard_B1ms` on dev) and matches the
  single-estate footprint; each app is isolated at the database level.
- Provisioned in IaC (OpenTofu) alongside the spoke, not clicked together out-of-band.

Superseded experiment: an earlier standalone `cncldevdb` (PG18, public access) was a manual
rights-check probe and is **deleted**. It was never referenced by any code.

Follow-ups (not blocking dev bring-up):
- **Least privilege:** apps currently connect with the server admin login (`pgadmin`). Introduce
  per-app roles (`keycloak`, `asr`) with grants scoped to their own database. Role creation needs
  network reach to the private server, so run it as an in-cluster bootstrap Job or a separate tofu
  stack over the VPN — decoupled from the Azure-resource apply.
- **Secret handling:** the admin password lives in gitignored `terraform.tfvars` and is injected to
  workloads as a Kubernetes Secret for now. Move to Key Vault + ESO/Workload Identity (TDR-BDI-DEMONSTRATOR-0007).
- **Version:** pinned to PG16 (provider-supported) rather than the probe's PG18.
