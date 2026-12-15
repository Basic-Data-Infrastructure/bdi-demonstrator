---
owner: BDI-DEMONSTRATOR
status: Accepted
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0008: ArgoCD as VPN-only GitOps Controller, hub on Dev then Acc

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0008 (`argocd-gitops-controller`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: accepted · 2026-06-29

**ArgoCD** manages the whole estate from a single instance, **VPN-only** (private gateway, no public
endpoint ever), running on **Dev** now and **migrated to Acc** later. The OpenTofu bootstrap installs
Cilium then ArgoCD then applies a root **App-of-Apps** that fans into `infra` → `platform` → `apps`
layers; ArgoCD **manages itself**. Cross-cluster management (Dev → tst/acc private API servers) is
reached over **spoke-to-spoke VNet peering** (spokes do not peer transitively through the hub). The
hub identity is **parameterized** so the Dev→Acc migration is config, not a rewrite.

Why: one declarative control plane with Git as source of truth, supporting the DR story and the
planned hub relocation.