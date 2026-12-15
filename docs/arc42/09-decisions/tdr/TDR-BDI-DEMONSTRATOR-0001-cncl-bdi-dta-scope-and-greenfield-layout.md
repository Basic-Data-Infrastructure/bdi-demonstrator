---
owner: BDI-DEMONSTRATOR
status: Accepted
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0001: CNCL/BDI DTA scope, env naming, greenfield repo layout

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0001 (`cncl-bdi-dta-scope-and-greenfield-layout`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: accepted · 2026-06-29 · **environment half superseded 2026-08-31** (the repo-layout half stands)

> **Superseded in part.** The three-environment **DTA** estate below — `dev` / `tst` / `acc`, build
> `dev` first — is no longer how the estate is shaped. The ladder is **DTAIP** (Development, Test,
> Acceptance, Integration, Production), agreed under COMP-110 and defined in
> ../../12-glossary/infrastructure-glossary.md (CNCL-BDI Inlandbase docs, not carried over), and it is not five clusters: **D** is off-estate (developer
> laptops), **T** and **A** share one cluster, **I** may join them, and **P** is always its own.
> There is no separate `tst` spoke.
>
> The move to a new tenant and subscription (COMP-392) rebuilds the estate in two phases: phase 1 is
> one non-production spoke carrying T and A (COMP-222), and phase 2 is Production on its own cluster
> as a scaled copy of it (COMP-903, targeted October 2026).
>
> **Still valid:** everything below about the repo being greenfield and mirroring the
> `azure-bootstrap/` + `azure-cluster/` split. That half of this decision has not changed.

This repo bootstraps the **CNCL / BDI** AKS platform across a three-environment estate
(**DTA** = Development, Test, Acceptance), named `dev` / `tst` / `acc` in resources (avoid `ota`).
We build **dev first** (vCPU quota blocks more), with `tst`/`acc` reachable as one tfvars file away.
The repo is treated as **greenfield**, discarding the existing `opentofu/` experiment and its local
state, and mirrors the reference repo `~/workspaces/hetzner-kubernetes-bootstrap`: an
`azure-bootstrap/` (OpenTofu) half and an `azure-cluster/` (GitOps) half. The leftover `.bicep`
files (KNVB/CTN engagements) are throwaway and never committed.

Why: one canonical vocabulary prevents resource/namespace/DNS drift; the reference repo is a proven
shape, so matching it lowers risk and review cost.
