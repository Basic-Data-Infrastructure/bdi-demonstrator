---
owner: "BDI-DEMONSTRATOR"
status: Proposed
lastUpdate: 2026-12-15
---

# TDR-BDI-DEMONSTRATOR-0103: Keep demonstrator brand tokens in per-portal overrides

*Date: 2026-12-15*  
*Status: Proposed*<br>
*Deciders: BDI Demonstrator builders*

## Context and Problem Statement

[TDR-CORE-0082](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md)
keeps portal design token values in the shared Core stylesheet, with the corresponding PrimeVue values in its preset.
The demonstrator needs its own BDI brand while the shared portal package remains generic for other consumers. The
participant and admin portals also need distinct accents and the admin-specific navy sidebar. The current brand
overrides and PrimeVue presets consequently repeat the demonstrator palette in this repository rather than changing
Core's shared values.

## Considered Options

### Option 1: Put the demonstrator theme in the shared portal package

- **Description**: Add a selectable BDI Demonstrator theme to Core's shared stylesheet and preset.
- **Pros**: Keeps the shared package as the single source for theme values.
- **Cons**: Couples a demonstrator-specific identity to a shared package and its release cycle; other consumers could
  accidentally select or inherit the association theme.

### Option 2: Keep theme overrides in each demonstrator portal

- **Description**: Define each portal's brand tokens and PrimeVue palette in its local `theme/brand.css` and
  `theme/bdiPreset.ts`.
- **Pros**: Keeps the demonstrator identity isolated from Core and Marketplace and allows the admin and participant
  portals to retain separate accents.
- **Cons**: The CSS tokens and PrimeVue palette repeat values and require tests to keep them aligned.

## Decision Outcome

**Chosen option**: Option 2 — keep the BDI demonstrator theme in per-portal overrides in this repository.

### Rationale

The demonstrator owns its identity, while the shared package is consumed outside this application. A local theme avoids
rebranding those consumers and makes the admin/participant distinction explicit. The palette duplication is bounded to
the two portal theme pairs and checked by `bdiBrand.spec.ts` in each portal.

### Consequences

- **Positive**: Demonstrator brand changes do not alter Core's shared tokens or other consumers.
- **Negative**: Each PrimeVue preset repeats palette values from its portal stylesheet; tests must fail if they drift.
- **Neutral**: This is a demonstrator-specific exception to the shared-token rule in TDR-CORE-0082, not a change to
  that Core decision.

## Implementation Plan

1. **Phase 1**: Keep the participant and admin brand tokens in their respective `theme/brand.css` files.
2. **Phase 2**: Keep the matching PrimeVue palettes in the respective `theme/bdiPreset.ts` files.
3. **Phase 3**: Pin each preset to its CSS tokens in portal tests and review both surfaces when the palette changes.

## Related Documents

- [TDR-CORE-0082](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0082-portal-design-tokens-one-source-on-tailwinds-scale.md)
- [Participant brand stylesheet](../../../../asr-participant-portal/src/main/webui/src/theme/brand.css)
- [Admin brand stylesheet](../../../../asr-admin-portal/src/main/webui/src/theme/brand.css)

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-12-15 | Proposed | Initial proposal following the COMP-2513 code review. |

---

*TDR format based on Michael Nygard's ADR template, scoped to builder-level decisions.*