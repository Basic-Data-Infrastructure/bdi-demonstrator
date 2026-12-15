---
status: Draft
lastUpdate: 2026-12-08
derived-at: 40008880d
derived-from:
  - asr-service/src/main/resources/db/changelog/
  - asr-service/src/main/java/
  - bdi-core-runtime/src/main/resources/db/changelog/
  - bdi-core-runtime/src/main/java/
  - bdi-marketplace/
  - .claude/skills/living-architecture/scripts/asr-erd/
---

# ASR Data Model — As-Built ERD

The schema `asr-service` actually runs on. It is generated, not drawn: the Liquibase changelog is applied
(`--contexts=prod`, so the dev seed is excluded) to an empty PostgreSQL 17 and the diagram is read back from the
database catalog. Liquibase owns the schema and Hibernate validates nothing (`schema-management.strategy=none`), so
the changelog — not the JPA entities — is the authority here. For the target (SOLL) model and entity descriptions,
see [../../../bdi-core/docs/arc42/05-building-blocks/association-register-data-model.md](../../../bdi-core/docs/arc42/05-building-blocks/association-register-data-model.md).

**Interactive version** (zoom, pan, fold groups and tables, search, per-table details):
[asr-data-model-erd-as-built.html](asr-data-model-erd-as-built.html) — open it in a browser; GitHub shows it
as source only. Its groups are the Java modules that own each table's JPA entity.

Reading the diagram:

- Solid lines are database foreign keys, labelled with the FK column. `||` = NOT NULL, `|o` = nullable; `o|` on the
  child side means the FK column is unique (a 1:0..1 extension table).
- Dashed lines are plain-id references with no FK constraint.
- Columns referencing Keycloak (organization, user, client ids) carry a comment; there is no FK across that boundary.
- `meta audit` stands for the five standard columns `created_at`, `updated_at`, `created_by`, `updated_by`,
  `is_deleted` (soft delete). Tables with only some of them list them explicitly.

<!-- erd:mermaid:begin -->
```mermaid
erDiagram
    document ||--o{ terms_and_conditions : "document_id"
    evidence ||--o| register_extract : "evidence_id"
    onboarding_decision_attribute ||--o{ onboarding_request_decision_attribute : "onboarding_decision_attribute_id"
    onboarding_request ||--o{ onboarding_request_decision_attribute : "onboarding_request_id"
    onboarding_request ||--o{ enrichment_run : "onboarding_request_id"
    onboarding_request ||--o{ onboarding_note : "onboarding_request_id"
    onboarding_decision_attribute ||--o{ participant_decision_attribute : "onboarding_decision_attribute_id"
    participant ||--o{ participant_decision_attribute : "participant_id"
    legal_entity_identifier ||--o{ onboarding_request_legal_entity_identifier : "legal_entity_identifier_id (cascade)"
    onboarding_request ||--o{ onboarding_request_legal_entity_identifier : "onboarding_request_id"
    legal_entity_identifier ||--o{ participant_legal_entity_identifier : "legal_entity_identifier_id (cascade)"
    participant ||--o{ participant_legal_entity_identifier : "participant_id"
    evidence ||--o| attestation : "evidence_id"
    legal_entity_identifier |o--o| attestation : "legal_entity_identifier_id"
    onboarding_decision_attribute |o--o| attestation : "onboarding_decision_attribute_id"
    terms_and_conditions_signature |o--o{ evidence : "terms_and_conditions_signature_id"
    participant |o--o{ onboarding_request : "participant_id"
    document_type ||--o| document_type_attestation : "document_type_code"
    document_type |o--o{ document : "document_type_code"
    legal_entity ||--o{ contact : "legal_entity_id"
    participant ||--o{ system : "participant_id"
    participant ||--o{ legal_entity : "participant_id"
    terms_and_conditions ||--o{ terms_and_conditions_signature : "terms_and_conditions_id"
    evidence ||--o| eherkenning_evidence : "evidence_id"
    document ||--o{ document_evidence : "document_id"
    evidence ||--o| document_evidence : "evidence_id"
    document ||--o| document_blob : "document_id"
    evidence |o..o{ evidence : "superseded_by_evidence_id (id ref, no FK)"
    evidence |o..o{ evidence : "examined_evidence_id (id ref, no FK)"

    attestation {
        uuid attestation_id PK
        uuid evidence_id FK,UK
        uuid legal_entity_identifier_id FK,UK "nullable"
        uuid onboarding_decision_attribute_id FK,UK "nullable"
        text attestation_type UK
        meta audit "created/updated at+by, is_deleted"
    }
    audit_record {
        uuid audit_record_id PK
        text entity_type
        text entity_key "id of any audited row (polymorphic)"
        text action
        text performed_by "nullable"
        timestamptz created_at
        jsonb payload "nullable"
        text reason "nullable"
        text actor_role "nullable"
    }
    background_task {
        uuid background_task_id PK
        text kind
        text label
        int4 total
        uuid owner_sub "Keycloak user id, no FK"
        text state
        text outcome_key "nullable"
        jsonb outcome_params "nullable"
        timestamptz started_at
        timestamptz finished_at "nullable"
    }
    contact {
        uuid contact_id PK
        uuid legal_entity_id FK
        text contact_type
        text other_contact "nullable"
        text full_name "nullable"
        text email "nullable"
        text phone "nullable"
        uuid keycloak_user_id "nullable; Keycloak user id, no FK"
        meta audit "created/updated at+by, is_deleted"
    }
    document {
        uuid document_id PK
        text document_type_code FK "nullable"
        text content_type
        text file_name
        int8 size_bytes
        date expiry_date "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    document_blob {
        uuid document_id PK,FK
        bytea bytes
    }
    document_evidence {
        uuid document_evidence_id PK
        uuid evidence_id FK,UK
        uuid document_id FK
        meta audit "created/updated at+by, is_deleted"
    }
    document_type {
        uuid document_type_id PK
        varchar code UK
        text name
        text expiry_policy
        bool active
        int4 sort_order
        meta audit "created/updated at+by, is_deleted"
    }
    document_type_attestation {
        uuid rule_id PK
        varchar document_type_code FK,UK
        text attestation_type UK
        text target_attribute UK
        meta audit "created/updated at+by, is_deleted"
    }
    eherkenning_evidence {
        uuid eherkenning_evidence_id PK
        uuid evidence_id FK,UK
        jsonb claims "nullable"
        text assurance_level "nullable"
        text acting_subject_pseudonym "nullable"
        bool represents
        text evidence "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    enrichment_run {
        uuid enrichment_run_id PK
        uuid onboarding_request_id FK
        text trigger_kind
        text status
        text failure_reason "nullable"
        jsonb blocked_writes "nullable"
        jsonb enricher_outcomes "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    evidence {
        uuid evidence_id PK
        text validation_status
        text source
        text type "nullable"
        text reason "nullable"
        uuid terms_and_conditions_signature_id FK "nullable"
        timestamptz superseded_at "nullable"
        uuid superseded_by_evidence_id "nullable; id ref, no FK"
        uuid examined_evidence_id "nullable; id ref, no FK"
        text reason_code "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    legal_entity {
        uuid legal_entity_id PK
        uuid participant_id FK
        text primary_legal_name "nullable"
        text postal_code "nullable"
        text city "nullable"
        text country_code "nullable"
        bool verified
        text street "nullable"
        text house_number "nullable"
        text addition "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    legal_entity_identifier {
        uuid legal_entity_identifier_id PK
        text identifier_uri
        text validation_status
        meta audit "created/updated at+by, is_deleted"
    }
    lei_scheme_keycloak_pending {
        uuid keycloak_organization_id PK
    }
    onboarding_decision_attribute {
        uuid onboarding_decision_attribute_id PK
        varchar type
        text validation_status
        bool is_judgement
        meta audit "created/updated at+by, is_deleted"
    }
    onboarding_note {
        uuid onboarding_note_id PK
        uuid onboarding_request_id FK
        text text
        meta audit "created/updated at+by, is_deleted"
    }
    onboarding_request {
        uuid request_id PK
        uuid participant_id FK "nullable"
        uuid applicant_user_id "nullable; Keycloak user id, no FK"
        text applicant_email "nullable"
        text applicant_name "nullable"
        text legal_name "nullable"
        text postal_code "nullable"
        text city "nullable"
        text country_code "nullable"
        text intake_country "nullable"
        text status
        timestamptz submitted_at "nullable"
        timestamptz reviewed_at "nullable"
        uuid reviewed_by "nullable; Keycloak user id, no FK"
        text last_decision_note "nullable"
        text applicant_locale "nullable"
        text street "nullable"
        text house_number "nullable"
        text addition "nullable"
        timestamptz flagged_at "nullable"
        uuid flagged_by "nullable; Keycloak user id, no FK"
        text flagged_reason "nullable"
        timestamptz last_reminder_at "nullable"
        uuid last_reminder_by "nullable; Keycloak user id, no FK"
        text representative_role "nullable"
        text representative_phone "nullable"
        text website "nullable"
        timestamptz last_decided_at "nullable"
        bool awaiting_holder_confirmation
        text cancellation_reason "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    onboarding_request_decision_attribute {
        uuid onboarding_request_decision_attribute_id PK
        uuid onboarding_request_id FK
        uuid onboarding_decision_attribute_id FK
        varchar type
        bool live
        bool is_judgement
        meta audit "created/updated at+by, is_deleted"
    }
    onboarding_request_legal_entity_identifier {
        uuid onboarding_request_legal_entity_identifier_id PK
        uuid onboarding_request_id FK
        uuid legal_entity_identifier_id FK
        meta audit "created/updated at+by, is_deleted"
    }
    participant {
        uuid participant_id PK
        uuid keycloak_organization_id UK "nullable; Keycloak organization id, no FK"
        uuid owner_user_id "nullable; Keycloak user id, no FK"
        text status
        jsonb profile_attributes "nullable"
        timestamptz admitted_at "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    participant_decision_attribute {
        uuid participant_decision_attribute_id PK
        uuid participant_id FK
        uuid onboarding_decision_attribute_id FK
        meta audit "created/updated at+by, is_deleted"
    }
    participant_legal_entity_identifier {
        uuid participant_legal_entity_identifier_id PK
        uuid participant_id FK
        uuid legal_entity_identifier_id FK
        meta audit "created/updated at+by, is_deleted"
    }
    participant_profile_attribute_schema {
        uuid participant_profile_attribute_schema_id PK
        text attribute_key UK
        text label
        text value_type
        jsonb allowed_values "nullable"
        bool closed
        meta audit "created/updated at+by, is_deleted"
    }
    register_extract {
        uuid register_extract_id PK
        uuid evidence_id FK,UK
        text official_name "nullable"
        text address "nullable"
        date registration_end_date "nullable"
        text alternative_names "nullable"
        bool entry_found
        text registration_number "nullable"
        text statutory_name "nullable"
        text legal_form "nullable"
        text rsin "nullable"
        text establishment_number "nullable"
        date registration_start_date "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    system {
        uuid system_id PK
        uuid participant_id FK
        text name "nullable"
        uuid keycloak_client_id UK "nullable; Keycloak client id, no FK"
        text note "nullable"
        meta audit "created/updated at+by, is_deleted"
    }
    terms_and_conditions {
        uuid terms_and_conditions_id PK
        text version
        bool is_current
        uuid document_id FK
        text locale
        meta audit "created/updated at+by, is_deleted"
    }
    terms_and_conditions_signature {
        uuid terms_and_conditions_signature_id PK
        uuid terms_and_conditions_id FK
        uuid signer_user_id "Keycloak user id, no FK"
        meta audit "created/updated at+by, is_deleted"
    }
```
<!-- erd:mermaid:end -->

## Constraints the diagram cannot show

Partial unique indexes — the "one live row" rules:

<!-- erd:unique:begin -->
| Table | Index | Unique on | Where |
|---|---|---|---|
| `onboarding_request_decision_attribute` | `uq_onboarding_decision_attribute_live` | `onboarding_request_id, type` | `(live = true) AND (is_judgement = false)` |
| `onboarding_request_decision_attribute` | `uq_onboarding_decision_attribute_live_judgement` | `onboarding_request_id, type` | `(live = true) AND (is_judgement = true)` |
| `participant_decision_attribute` | `uq_participant_decision_attribute_live` | `participant_id, onboarding_decision_attribute_id` | `is_deleted = false` |
| `terms_and_conditions` | `idx_terms_and_conditions_is_current_unique` | `locale, is_current` | `(is_current = true) AND (is_deleted = false)` |
| `terms_and_conditions` | `idx_terms_and_conditions_version_locale_unique` | `version, locale` | `is_deleted = false` |
<!-- erd:unique:end -->

Foreign keys are `NO ACTION` unless the diagram labels them `(cascade)`.

## Drift from the code

<!-- erd:drift:begin -->
- `lei_scheme_keycloak_pending` exists in the schema but **no JPA entity** maps it.
<!-- erd:drift:end -->

`audit_record` has no FK by design: `entity_type` + `entity_key` address any audited row.

## Regenerating

Everything between the `erd:*` markers, and the whole HTML file, is generated — edit
[`generate.sh`](../../../.claude/skills/living-architecture/scripts/asr-erd/generate.sh) and its `build.py` /
`template.html`, never the output. From anywhere in the repo (needs Docker):

```bash
.claude/skills/living-architecture/scripts/asr-erd/generate.sh          # rewrite doc + HTML
.claude/skills/living-architecture/scripts/asr-erd/generate.sh --check  # exit 1 when stale
```

Run it whenever a changeset lands in the changelog or an `@Entity` is added, removed or moved.
