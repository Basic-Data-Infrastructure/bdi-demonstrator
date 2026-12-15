---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0064: Admin Judgement of Valid Registered Company Supersedes KvK Verified Check

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0064 (`valid-registered-company-judgement-supersedes-kvk-verified-check`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-09-21*  
*Status: Proposed*  
*Deciders: Hartmut Benz, Arjan Lamers*

## Context and Problem Statement

Under [TDR-MARKETPLACE-0056](../../../../bdi-marketplace/docs/arc42/09-decisions/tdr/TDR-MARKETPLACE-0056-per-scheme-identifier-verification-checks.md), per-scheme legal entity identifier verification checks were introduced to replace the monolithic `identifier.verified` check. As part of that decomposition, `CtnNlOnboardingEvaluator` configured `identifier.kvk.verified` (`IdentifierKvkVerifiedCheck`) under the acceptance decision **"Company registration is valid"** (`valid-registered-company`) with `acceptObs = Severity.BLOCKS`.

Because every newly submitted onboarding request starts with its legal entity identifiers in `validationStatus = Pending`, `identifier.kvk.verified` evaluated to `PENDING` on intake. Consequently, an administrator could not approve a clean, fully-enriched Dutch onboarding request without either:
1. Manually clicking "Verify" on the KvK identifier card in `RequestDetailsView.vue` prior to approval, or
2. Providing an approval override justification against `identifier.kvk.verified` (permitted under the Netherlands' raised override ceiling `approvalOverrideCeiling = BLOCKS`).

This requirement introduced unnecessary administrative friction and duplicate gating:
- **Equivalence with Admin Judgement**: In the admin review portal (`DecisionPanel.vue`), the administrator already reviews the organization's business register extract and records an explicit affirmative Yes/No judgement on `valid-registered-company`. Substantively, the administrator's judgement that the company registration is valid is equivalent to verifying the applicant's primary Dutch KvK identifier.
- **Register Check Gating**: The validity of the registration in the Dutch Chamber of Commerce is already independently evaluated by `register.entry-present` (`acceptObs = Severity.BLOCKS`), which prevents approval if the company is not found in the trade register, alongside `register.active` (`ADVISORY`) and `register.name-match` (`ADVISORY`).
- **Auto-Verification on Approval**: Under [TDR-CORE-0060](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0060-auto-verify-primary-and-derived-identifiers-on-approval.md), approving an onboarding request automatically transitions pending primary identifiers (including the KvK number for NL) to `validationStatus = Verified` before admitting the participant into Keycloak.

## Considered Options

### Option 1: Retain `identifier.kvk.verified` at `BLOCKS` in NL
- **Description**: Keep the configuration introduced in TDR-MARKETPLACE-0056 requiring explicit pre-approval verification or an override.
- **Pros**: Explicitly forces a pre-approval manual or override action on the identifier entity.
- **Cons**: High administrative friction; redundant with `valid-registered-company` judgement and `register.entry-present`; inconsistent with Belgium (`CtnBeOnboardingEvaluator`) which does not block on pending primary identifiers.

### Option 2: Downgrade `identifier.kvk.verified` to `ADVISORY` in NL
- **Description**: Keep `identifier.kvk.verified` in `CtnNlOnboardingEvaluator` but lower its severity from `BLOCKS` to `ADVISORY` (identical to Belgium's `kbo.verified`).
- **Pros**: Leaves the check visible in `DecisionPanel.vue` while unblocking approval; flags an explicitly `Rejected` identifier as `FAILED`.
- **Cons**: Still displays a pending check icon under `valid-registered-company` prior to approval; redundant when the administrator already makes an explicit judgement on the decision card.

### Option 3: Remove `identifier.kvk.verified` from `CtnNlOnboardingEvaluator` (Chosen)
- **Description**: Remove `identifier.kvk.verified` from the `companyAttributeRequirements` list in `CtnNlOnboardingEvaluator`. The administrator's recorded judgement on `valid-registered-company` represents the human verification of the company's registration and primary identifier.
- **Pros**:
  - Eliminates approval friction and duplicate manual steps on clean requests.
  - Aligns review semantics: the administrator's review card judgement on company registration validity governs the acceptance of the company and its primary identifier.
  - External register validity is strictly guarded by `register.entry-present` (`BLOCKS`).
  - Upon approval, TDR-CORE-0060 automatically promotes the pending KvK identifier to `Verified` and writes the audit trail.
- **Cons**: `identifier.kvk.verified` will no longer appear as an individual sub-check under `valid-registered-company` in the Netherlands.

## Decision Outcome

**Chosen option**: **Option 3: Remove `identifier.kvk.verified` from `CtnNlOnboardingEvaluator`**.

### Rationale
- The administrator's judgement on `valid-registered-company` is equivalent to verifying the primary KvK identifier. Recording a positive judgement on this acceptance decision card affirms that the organization is legitimate and properly identified.
- Registration existence in the Dutch trade register remains hard-gated by `register.entry-present` (`acceptObs = Severity.BLOCKS`).
- TDR-CORE-0060 ensures that upon approval, the pending primary KvK identifier transitions to `Verified` with full audit logging, meeting downstream Keycloak organization claim requirements without requiring a separate pre-approval click.
- The reusable check bean `IdentifierKvkVerifiedCheck` remains available in the codebase (per TDR-MARKETPLACE-0056) for any evaluator or diagnostic use, but is no longer wired into `CtnNlOnboardingEvaluator`.

### Consequences
- **Positive**:
  - Simplified Dutch onboarding review workflow without redundant identifier verification clicks or overrides.
  - Approval proceeds cleanly once register checks and required judgements are satisfied.
- **Negative**:
  - The check `identifier.kvk.verified` is no longer evaluated for Dutch onboarding requests.
- **Neutral**:
  - Auxiliary identifier verification checks (`identifier.euid.verified`, `identifier.lei.verified`, `identifier.vat.verified`) remain at `acceptObs = Severity.ADVISORY` under `valid-registered-company`.
  - Belgium follows the same decision: `CtnBeOnboardingEvaluator` composes no `identifier.kbo.verified` (`IdentifierKboVerifiedCheck`), since the `valid-registered-company` judgement equally covers the KBO/BCE number; its `identifier.euid.verified` and `identifier.lei.verified` stay `ADVISORY` on both axes. The `IdentifierKboVerifiedCheck` bean stays available, like `IdentifierKvkVerifiedCheck`.
  - The Germany evaluator is unaffected.

## Implementation Plan

1. **Evaluator Update**: Remove `IdentifierKvkVerifiedCheck` from the requirements list and constructor of `CtnNlOnboardingEvaluator`.
2. **Test Updates**:
   - Update `CtnNlOnboardingEvaluatorTest` to reflect the updated check sequence and remove tests expecting `identifier.kvk.verified` to block approval.
   - Update `OnboardingApproveAutoVerifyIdentifiersIT` to approve an NL request without an override for `identifier.kvk.verified`.
   - Update `AttributeLifecycleIT` and `OnboardingEvaluationEndpointTest` to exercise per-scheme checks without relying on `identifier.kvk.verified` in NL.
3. **Documentation**: Update [TDR-MARKETPLACE-0056](../../../../bdi-marketplace/docs/arc42/09-decisions/tdr/TDR-MARKETPLACE-0056-per-scheme-identifier-verification-checks.md) status history to reference this decision.

## Related Documents

- [TDR-MARKETPLACE-0056](../../../../bdi-marketplace/docs/arc42/09-decisions/tdr/TDR-MARKETPLACE-0056-per-scheme-identifier-verification-checks.md) — Per-Scheme Legal Entity Identifier Verification Checks
- [TDR-CORE-0060](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0060-auto-verify-primary-and-derived-identifiers-on-approval.md) — Auto-Verify Primary and Derived Identifiers on Approval
- [TDR-CORE-0018](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0018-revisable-acceptance-decision-answer.md) — Revisable Acceptance Decision Answers

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-09-21 | Proposed | Initial specification removing `identifier.kvk.verified` from `CtnNlOnboardingEvaluator` (COMP-1222) |
| 2026-10-16 | Proposed | COMP-1671 (TDR-BDI-DEMONSTRATOR-0081): `identifier.vat.verified` is removed; the line above no longer lists it as composed |
| 2026-11-23 | Proposed | COMP-2397: the same decision applied to Belgium — `identifier.kbo.verified` removed from `CtnBeOnboardingEvaluator` |
