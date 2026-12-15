---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Superseded by TDR-BDI-DEMONSTRATOR-0081
---

# TDR-BDI-DEMONSTRATOR-0075: Unify RSIN Derivation Under Single Register Extract Evidence

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0075 (`unify-rsin-derivation-under-single-register-extract-evidence`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-10-08*  
*Status: Superseded by TDR-BDI-DEMONSTRATOR-0081*<br>
*Deciders: build team*

## Context and Problem Statement

When an applicant submits an onboarding request with a Dutch KvK number and company name, `NlKvkEnricher` queries the KvK API and yields two facts:
1. A `DerivedIdentifier` for the RSIN identifier.
2. A `RegisterFacts` record capturing the company's official business register attributes.

In the current implementation, `NlKvkEnricher` writes the derived RSIN identifier with evidence type `RegisterExtract` via `OnboardingRequestWriter.writeIdentifier()`, which creates an `Evidence` row attached to the RSIN identifier. Concurrently, `RegisterExtractArchival` creates a second `Evidence` row of type `RegisterExtract` attached to the KvK identifier to hold the structured register details.

Because the admin portal aggregates and renders all evidence records across all identifiers, the documents/evidence section displays two distinct items labeled *"Registeruittreksel"* (one on the primary KvK identifier and one on the derived RSIN identifier), causing user confusion and operational ambiguity.

## Considered Options

### Option 1: Unify under a single Register Extract Evidence (Chosen)
- **Description**: Mint the RSIN identifier and link it to the existing `RegisterExtract` evidence via the n:m `Attestation` link (with `AttestationType.DERIVED`), rather than creating a separate redundant `Evidence` entity.
- **Pros**:
  - Exactly aligns with ADR-00032's n:m attestation model where one physical/external evidence artefact can attest multiple attributes/identifiers.
  - Eliminates duplicate entries in the admin and participant portals, presenting one unified register extract document.
  - Maintains clean provenance without artificial duplicate evidence lifecycles.
- **Cons**:
  - Requires `NlKvkEnricher` / `OnboardingRequestWriter` to link the derived identifier to the already-recorded `RegisterExtract` evidence rather than generating a standalone evidence record per write.

### Option 2: Introduce a distinct `RsinDerivation` Evidence Type
- **Description**: Assign a unique evidence type (e.g. `RsinDerivation`) to the RSIN write, mirroring `EuidDerivation` and `VatDerivation`.
- **Pros**:
  - Simple, isolated change in `NlKvkEnricher` and `DefaultEvidenceTypeCatalogue`.
- **Cons**:
  - The RSIN is not an algorithmic offline derivation (unlike EUID or Belgian VAT); it is an explicit data point fetched directly from the single KvK register extract.
  - Still produces two separate evidence rows for a single register acquisition.

### Option 3: Filter derivation evidence in the Admin UI
- **Description**: Hide automatic derivation evidence in `RequestDetailsView.vue`.
- **Pros**:
  - No backend data model or enricher adjustments.
- **Cons**:
  - Leaves duplicate and ambiguous evidence records in the database.
  - Inconsistent across different portal consumers and API clients.

## Decision Outcome

**Chosen option**: Option 1.

The KvK register acquisition produces a single `RegisterExtract` Evidence artefact. That single evidence record attests:
- `present` and `active` on the primary KvK identifier (`urn:iso6523:0106`).
- `derived` on the associated RSIN identifier (`urn:bdi:legal-id:rsin`).
- `signatory` on `terms-and-conditions-accepted` (when statutory representation matches).

`OnboardingRequestWriter` and `NlKvkEnricher` will be updated so that the RSIN identifier references the primary register extract evidence rather than spawning a duplicate evidence record.

### Consequences
- **Positive**: Clear, single register extract item in the admin UI; eliminates cognitive load and administrative confusion; adheres strictly to ADR-00032 attestation mechanics.
- **Negative**: The write pipeline for register-backed derived identifiers must ensure the parent `RegisterExtract` evidence ID is passed and linked during enrichment writing.
- **Neutral**: TDR-CORE-0067 declarations for `RegisterExtract` already accommodate `AttestationType.DERIVED` for `RSIN_SCHEME`.

## Related Documents

- [ADR-00032](../../../../bdi-core/docs/arc42/09-decisions/00032-attributes-evidence-attestations.md) — Attributes, Evidence and Attestations.
- [TDR-CORE-0067](../../../../bdi-core/docs/arc42/09-decisions/tdr/TDR-CORE-0067-attestation-type-vocabulary.md) — The Attestation Type vocabulary and its per-country catalogue.
- [TDR-MARKETPLACE-0074](../../../../bdi-marketplace/docs/arc42/09-decisions/tdr/TDR-MARKETPLACE-0074-structured-register-extract-inspection.md) — Structured Register Extract Inspection.

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-10-08 | Proposed | Initial proposal drafted via grill-with-docs inquiry |
| 2026-10-16 | Superseded by TDR-BDI-DEMONSTRATOR-0081 | The CTN use case no longer derives or stores the RSIN (COMP-1671) |
