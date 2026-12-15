---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0004: asr-service CI is a single path-scoped workflow, deferring the two-layer reusable-workflow split

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0004 (`asr-service-ci-single-path-scoped-workflow`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-06-24*  
*Status: Proposed*  
*Deciders: Hartmut Benz*

## Context and Problem Statement

The submitted PvAs and the pipeline handoff (`PIPELINE-HANDOFF.md`) commit to a **two-layer** CI/CD
structure to satisfy **SVP14** (portable CI/CD, no vendor lock-in):

- **Bottom layer** — generic, reusable composite actions / reusable workflows (envisioned in a shared
  `bdi-actions` / `.github` repo), so a platform switch only rewrites the thin top layer.
- **Top layer** — per-repo workflows that call the bottom layer.

That design assumes the multi-repo split also described in the handoff (`bdi-core`, `bdi-marketplace`,
`bdi-ctn`, `bdi-actions`, …). **None of those repos exist yet.** Reality today is a single monorepo,
`CNCL-BDI`, containing `asr-service` (Quarkus), `asr-demo-frontend` (static), `visibility-dashboard`,
`keycloak`, and `keycloak-theme`. A colleague has already established the house pattern for CI in this
monorepo: **path-scoped single workflows** (`visibility-dashboard-deploy.yml`,
`visibility-dashboard-infra.yml`) triggered on changes under their own subtree.

We are standing up the **first installment** of the asr-service build pipeline (auto-build on push/PR +
security analysis + a format-gate placeholder; no deploy, no SonarQube yet). The question: do we build
the committed two-layer abstraction now, or follow the monorepo house pattern and defer the split?

## Considered Options

### Option 1: Build the two-layer reusable-workflow structure now
- **Description**: Author bottom-layer reusable workflows / composite actions and a thin `asr-service`
  caller, as the handoff sketches.
- **Pros**: Matches the PvA/SVP14 commitment verbatim; no later refactor; sets the pattern for sibling
  components early.
- **Cons**: Invents reusable-workflow plumbing for exactly **one** consumer — premature abstraction.
  Cannot actually deliver SVP14's intent (swap the top layer on platform change) until the repos split,
  so the portability benefit is notional. Diverges from the existing monorepo house pattern, creating two
  competing CI styles in one repo.

### Option 2: Single path-scoped workflow, internally well-factored, defer the split (chosen)
- **Description**: One `asr-service-ci.yml`, triggered on `push`/`pull_request` to `main` scoped to
  `asr-service/**` (+ the workflow file). Keep the jobs (`build`, `security`, `format`) cleanly separated
  so extraction into reusable workflows later is mechanical.
- **Pros**: Matches the monorepo house pattern; no plumbing for a single consumer; fast to ship for the
  Sprint-0 milestone; clean job boundaries keep the eventual extraction cheap.
- **Cons**: Does not yet satisfy SVP14's two-layer letter; requires a future refactor when the repos
  split; the deferral must be tracked so it is not forgotten.

## Decision Outcome

**Chosen option**: Option 2 — a single path-scoped `asr-service-ci.yml`, deferring the two-layer
reusable-workflow split until the multi-repo structure actually exists.

### Rationale

SVP14's real intent is *portability under a platform change*, realised by isolating generic build steps
from the GitHub-specific wrapper. With one repo and one consumer, the two-layer split delivers none of
that benefit today and only adds reusable-workflow indirection. The cheaper path that preserves the
option is to keep job boundaries clean inside one workflow; extracting `build`/`security` into a reusable
workflow is then a mechanical move once `bdi-actions` and the component repos exist. Following the
established monorepo house pattern also avoids two competing CI idioms in the same repository.

### Consequences
- **Positive**: First installment ships fast; CI reads the same as the colleague's dashboard workflows;
  internal job factoring keeps the future extraction low-cost.
- **Negative**: SVP14's two-layer letter is not yet met; a refactor is owed when repos split. Tracked via
  a follow-up issue and this TDR.
- **Neutral**: The two-layer split becomes its own decision at repo-split time, where the bottom-layer
  boundary can be drawn against real multiple consumers rather than guessed.

## Implementation Plan

1. **Phase 1 (this installment)**: One `asr-service-ci.yml` with separated `build` / `security` /
   `format` jobs, path-scoped to `asr-service/**`. Inline comments mark every deferral.
2. **Phase 2**: File a follow-up issue to revisit SVP14 / the two-layer split when the multi-repo
   structure (`bdi-core`, `bdi-actions`, …) is created.
3. **Phase 3**: At repo-split time, extract the generic jobs into reusable workflows in the shared actions
   repo and reduce per-repo workflows to thin callers; this TDR is then superseded or promoted to an ADR
   if the split turns out to be board-relevant.

## Related Documents

- `PIPELINE-HANDOFF.md` (two-layer design, SVP14) — pipeline working directory, not in-repo.
- [ADR-00009](../../../../bdi-core/docs/arc42/09-decisions/00009-layered-source-code-structure.md) — layered source structure
  the eventual repo split mirrors.
- Sibling house pattern: `.github/workflows/visibility-dashboard-deploy.yml`,
  `.github/workflows/visibility-dashboard-infra.yml`.

## Status History

| Date       | Status   | Notes            |
|------------|----------|------------------|
| 2026-06-24 | Proposed | Initial proposal |

---

*TDR format based on Michael Nygard's ADR template, scoped to builder-level technical decisions.*
