---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0081: Remove Redundant CTN Admin Review Checks and the RSIN From the CTN Use Case

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0081 (`remove-ctn-admin-review-checks-and-rsin`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-10-16*  
*Status: Proposed*  
*Deciders: build team*

## Context and Problem Statement

The NL and BE evaluators composed a presence check per derived identifier next to its verification check
(`identifier.euid-present` beside `identifier.euid.verified`, `identifier.lei-present` beside `identifier.lei.verified`),
a second VAT line (`identifier.vat.verified`) beside `identifier.vat-valid`, and, for NL only, `identifier.rsin-present`.
All four sat at `ADVISORY` on both axes. They restated what a neighbouring row already said, so the admin review panel
showed up to four rows that decided nothing: an absent LEI is the normal case for an SME and left
`identifier.lei-present` waiting indefinitely, and the EUID row duplicated the verification row that follows it.

The RSIN (TDR-BDI-DEMONSTRATOR-0075) was derived from the KvK Basisprofiel only to feed `identifier.rsin-present` and to be displayed. No
CTN admission, matching or admin decision reads it.

`identifier.alias-scheme` (exactly one identifier of the country's primary scheme) is a technical prerequisite of
admission. It sat at `submitObs = ADVISORY`, so a request with zero or several identifiers of that scheme could be
submitted and only failed at approval, where `BLOCKS_TECHNICAL` refuses it for good, and the row was shown to the admin
though nothing there is the admin's to judge.

## Decision Outcome

1. **Remove four checks** from the CTN use case: `identifier.euid-present`, `identifier.lei-present`,
   `identifier.vat.verified` and `identifier.rsin-present` (classes `EuidPresentCheck`, `LeiPresentCheck`,
   `IdentifierVatVerifiedCheck`, `RsinPresentCheck` are deleted; they were composed only by the NL and BE evaluators).
   The EUID, LEI and VAT identifiers are still derived and stay visible through `identifier.euid.verified`,
   `identifier.lei.verified` and `identifier.vat-valid`. BE kept `identifier.kbo.verified` (since removed, TDR-BDI-DEMONSTRATOR-0064); it no longer composes a VAT presence check (the check and its class are deleted, as `identifier.vat-valid` already shows the VAT identifier).
2. **Raise `identifier.alias-scheme` to `submitObs = BLOCKS`** in the NL, BE and DE evaluators (`acceptObs` stays
   `BLOCKS_TECHNICAL`). Submit is refused with the check's message when the intake carries none, or more than one,
   identifier of the country's scheme; approval stays impossible, override or not. Because a submit-enforced check is
   hidden from the admin review panel unless the approve-blocked banner names it, the row no longer shows there.
3. **Remove the RSIN from the CTN layer**: `NlKvkEnricher` mints no RSIN identifier and puts no RSIN on the register
   facts (`register_extract.rsin` is no longer written), `CtnNlEvidenceTypeCatalogue` no longer declares the `DERIVED`
   attestation on the RSIN scheme, and the register-extract details and evidence modal carry no RSIN row.
   The generic core (`SchemeMint`, `SchemeDisplay`, the nullable `rsin` column and record component) keeps the scheme;
   removing the column is a separate schema decision.
4. **Admin order** of the kept checks: `identifier.available`, `register.entry-present`, `register.active`,
   `register.name-match`, `identifier.euid.verified`, `identifier.lei.verified`, `register.no-blocked-writes`,
   `identifier.vat-valid`.

### Consequences
- **Positive**: a shorter review panel with only rows an admin can act on; an unusable intake is refused at submit, not
  at approval; one fewer paid-register output to explain.
- **Negative**: the evaluation response and the tier-3 expected check-key lists change (consumers keying on the removed
  ids must follow). Register extracts written before this change keep their stored RSIN, which is no longer shown.
- **Neutral**: existing derived RSIN identifiers on in-flight requests stay as ordinary identifiers; nothing reads them.

## Related Documents

- [TDR-BDI-DEMONSTRATOR-0075](TDR-BDI-DEMONSTRATOR-0075-unify-rsin-derivation-under-single-register-extract-evidence.md) — superseded by this record.
- [TDR-MARKETPLACE-0056](../../../../bdi-marketplace/docs/arc42/09-decisions/tdr/TDR-MARKETPLACE-0056-per-scheme-identifier-verification-checks.md) — per-scheme verification checks (the VAT scheme
  check named there is removed by this record).
- [ADR-00024](../../../../bdi-core/docs/arc42/09-decisions/00024-onboarding-evaluator-seam.md) — the two-axis severity model.

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-10-16 | Proposed | Specified for COMP-1671; supersedes TDR-BDI-DEMONSTRATOR-0075 |
| 2026-11-23 | Proposed | COMP-2397: the `identifier.kbo.verified` BE kept here is removed from the Belgian evaluator (TDR-BDI-DEMONSTRATOR-0064) |
