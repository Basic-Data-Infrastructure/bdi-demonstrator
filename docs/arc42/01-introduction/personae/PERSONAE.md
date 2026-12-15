# Association Register Test Personae

> Copied verbatim from the CNCL-BDI repository, Inlandbase arc42 `01-introduction/personae/PERSONAE`, on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this document is maintained in the BDI demonstrator.

This document catalogs the synthetic personae and companies used for development, testing, and demonstration of the Association Register (ASR). These test cases are designed to cover a wide range of organizational structures, country-specific requirements (NL, BE, DE), and critical edge cases.

## Target Audience

The Association Register is designed for **Hybrid Staff Roles** within logistics and transport organizations. The primary users of the portal are those responsible for managing the organization's digital identity and data-sharing capabilities.

### 1. Administrative & Compliance Staff
*   **Roles**: Legal Signatories, Compliance Officers, Legal Counsel.
*   **Needs**: Verified organizational identity, participant status and trustworthiness proof (VAD), managing authorizations, and ensuring compliance with network rules.
*   **Portal Usage**: Onboarding, managing legal entity details, and designating administrators.

### 2. Operational & Technical Staff
*   **Roles**: IT Managers, Fleet Managers, Systems Administrators.
*   **Needs**: Managing machine-to-machine (M2M) credentials, registering API endpoints, and configuring data-sharing integrations.
*   **Portal Usage**: System registration, client credential management, and technical configuration.

### 3. Data Subjects (Drivers)
*   **Roles**: Truck Drivers, Terminal Operators.
*   **Needs**: While not the primary users of the ASR portal, their data (e.g., driver IDs, professional qualifications) is often the subject of the data shared through the infrastructure.
*   **Portal Usage**: Minimal or indirect.

---

## Persona Catalog

### 0. Arda (Lead Testing Persona) - NL
*   **Persona**: Arda Yilmaz
*   **Photo**: ![Arda](img/personae/arda.png)
*   **Company**: North Sea Logistics B.V. / Yilmaz Container Services
*   **Identifier**: KvK 49158372 / 90012345
*   **Use Case**: **Comprehensive State Coverage**. Arda is the primary persona used to verify that the portal correctly handles every possible state of an onboarding request and participant.
*   **Testing Goal**: Verify UI rendering for all lifecycle states (Created to Archived) and participant statuses (Active, Suspended).
*   **Roles**: Admin.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: North Sea Logistics B.V. (Shared with **Mira**)
        *   `Suspended`: Arda's Suspended Services B.V.
    *   **Onboarding Requests**:
        *   `Approved`: North Sea Logistics B.V.
        *   `NeedsReview`: Yilmaz Container Services B.V.
        *   `NeedsReview`: Grand Kontex B.V.
        *   `Created`: Arda's New Venture
        *   `InProgress`: Arda's In-Progress Inc
        *   `SentBack`: Arda's Sent-Back Solutions
        *   `Declined`: Arda's Declined Depot
        *   `Cancelled`: Arda's Cancelled Cargo
        *   `Archived`: Arda's Archived Agency

### 1. Tonnie (Traditional Trucking) - NL
*   **Persona**: Tonnie de Trucker
*   **Photo**: ![Tonnie](img/personae/tonnie.png)
*   **Company**: Tonnie's Traditioneel Transport B.V.
*   **Identifier**: KvK 90001001
*   **Use Case**: **Tech-Aversion**. Tonnie is a veteran of the industry who prefers paper-based processes and phone calls.
*   **Testing Goal**: Verify the UI's simplicity and accessibility for non-digital natives. Tests the "minimum friction" onboarding path.
*   **Roles**: Admin.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Tonnie's Traditioneel Transport B.V.
    *   **Onboarding Requests**:
        *   `Approved`: Tonnie's Traditioneel Transport B.V.

### 2. Famke (Family Freight) - NL
*   **Persona**: Famke de Freighter
*   **Photo**: ![Famke](img/personae/famke.png)
*   **Company**: Famke's Familie Vracht V.O.F.
*   **Identifier**: KvK 90001002
*   **Use Case**: **Small Business Delegation**. A family-run company where Famke handles all administration, while Frits (Driver) performs the physical work.
*   **Testing Goal**: Test basic delegation and shared access within a small organization.
*   **Roles**: Famke (Admin), Frits (organization member/Driver).
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Famke's Familie Vracht V.O.F. (Shared between **Famke** and **Frits**)
    *   **Onboarding Requests**:
        *   `Approved`: Famke's Familie Vracht V.O.F.

### 3. Gerrit (Global Giant) - NL
*   **Persona**: Gerrit de Gigant
*   **Photo**: ![Gerrit](img/personae/gerrit.png)
*   **Company**: Gerrit's Global Gateway N.V.
*   **Identifier**: KvK 90001003
*   **Use Case**: **Complex Multi-User Delegation**. A large multinational with strict separation of duties between legal, IT, and operations.
*   **Testing Goal**: Verify complex organization member hierarchies. Includes a Legal Signatory (Gerrit), a Central IT Admin (Gijs), and a Branch Manager (Gerda).
*   **Roles**: Gerrit (Signatory), Gijs (Admin), Gerda (organization member/Branch Manager).
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Gerrit's Global Gateway N.V. (Shared between **Gerrit**, **Gijs**, and **Gerda**)
    *   **Onboarding Requests**:
        *   `Approved`: Gerrit's Global Gateway N.V.

### 4. Ingrid (Inland Interchange) - NL
*   **Persona**: Ingrid de Interchanger
*   **Photo**: ![Ingrid](img/personae/ingrid.png)
*   **Company**: Ingrid's Inland Interchange B.V.
*   **Identifier**: KvK 90001004
*   **Use Case**: **Large Infrastructure**. An inland terminal handling high volumes of data and multiple system integrations.
*   **Testing Goal**: Test high-volume system registration and robust client credential management.
*   **Roles**: Admin, organization member.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Ingrid's Inland Interchange B.V.
    *   **Onboarding Requests**:
        *   `Approved`: Ingrid's Inland Interchange B.V.

### 5. Daan (Data Docks) - NL
*   **Persona**: Daan de Data-aanbieder
*   **Photo**: ![Daan](img/personae/daan.png)
*   **Company**: Data Docks Digital B.V.
*   **Identifier**: KvK 90001005
*   **Use Case**: **Data Provision**. A technology-first company providing OpenAPI endpoints to the network.
*   **Testing Goal**: Focus on API endpoint registration, spec validation, and data sharing agreements.
*   **Roles**: Admin.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Data Docks Digital B.V.
    *   **Onboarding Requests**:
        *   `Approved`: Data Docks Digital B.V.

### 6. Bavo (Belgian Bulk) - BE
*   **Persona**: Bavo de Belg
*   **Photo**: ![Bavo](img/personae/bavo.png)
*   **Company**: Bavo's Belgische Bulk NV
*   **Identifier**: KBO 0900.001.006
*   **Use Case**: **Cross-Border (BE)**. A Belgian carrier operating in the port of Antwerp.
*   **Testing Goal**: Verify support for Belgian identifiers (KBO) and international address formats.
*   **Roles**: Admin.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Bavo's Belgische Bulk NV
    *   **Onboarding Requests**:
        *   `Approved`: Bavo's Belgische Bulk NV

### 7. Eve (Exploit Enterprise) - BE
*   **Persona**: Eve de Eerloze
*   **Photo**: ![Eve](img/personae/eve.png)
*   **Company**: Exploit Enterprise EESV
*   **Identifier**: KBO 0900.001.007
*   **Use Case**: **Adversary / Security**. An entity that attempts to exploit system weaknesses or bypass authorization.
*   **Testing Goal**: Test security boundaries, authorization bypass attempts, and audit log accuracy.
*   **Roles**: Admin.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Exploit Enterprise EESV
    *   **Onboarding Requests**:
        *   `Approved`: Exploit Enterprise EESV

### 8. Dieter (Detailed Dienstleistung) - DE
*   **Persona**: Dieter de Duitser
*   **Photo**: ![Dieter](img/personae/dieter.png)
*   **Company**: Dieters Detaillierte Dienstleistung GmbH
*   **Identifier**: HRB 12345 (Amtsgericht Hamburg)
*   **Use Case**: **Cross-Border (DE)**. A German transport company with specific regulatory requirements.
*   **Testing Goal**: Verify support for German identifiers (HRB) and localization (DE).
*   **Roles**: Admin.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Dieters Detaillierte Dienstleistung GmbH
    *   **Onboarding Requests**:
        *   `Approved`: Dieters Detaillierte Dienstleistung GmbH

### 9. Hans (Hansa Hafen) - DE
*   **Persona**: Hans de Havenmeester
*   **Photo**: ![Hans](img/personae/hans.png)
*   **Company**: Hansa Hafen Hamburg GmbH
*   **Identifier**: HRB 54321 (Amtsgericht Hamburg)
*   **Use Case**: **Large Infrastructure (DE)**. A large German terminal operator.
*   **Testing Goal**: Test international multi-user access and high-volume data sharing in a German context.
*   **Roles**: Admin, Signatory, organization member.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Hansa Hafen Hamburg GmbH
    *   **Onboarding Requests**:
        *   `Approved`: Hansa Hafen Hamburg GmbH

---

## Negative Personae (Onboarding Blocked)

### 10. Sven (Sanctioned Shipper) - NL
*   **Persona**: Sven de Snoodaard
*   **Photo**: ![Sven](img/personae/sven.png)
*   **Company**: Sven's Snode Scheepvaart B.V.
*   **Identifier**: KvK 90005555
*   **Use Case**: **Sanctioned Entity**. The organization appears on a financial sanction list.
*   **Testing Goal**: Verify that the compliance evaluator correctly blocks approval and triggers the appropriate refusal workflow.
*   **Result**: Approval Blocked (Sanction List).
*   **Test Data Access**:
    *   **Onboarding Requests**:
        *   `Declined`: Sven's Snode Scheepvaart B.V.

### 11. Dora (Duplicate Docks) - NL
*   **Persona**: Dora de Dubbele
*   **Photo**: ![Dora](img/personae/dora.png)
*   **Company**: Data Docks Digital B.V.
*   **Identifier**: KvK 90001005
*   **Use Case**: **Duplicate Registration**. Dora attempts to onboard the same company that Daan has already registered.
*   **Testing Goal**: Verify the system detects the duplicate Identifier URI and prevents a second participant from being created for the same legal entity.
*   **Result**: Intake Rejected (Duplicate Identifier).
*   **Test Data Access**:
    *   **Onboarding Requests**:
        *   `NeedsReview`: Data Docks Digital B.V.

### 12. Udo (Unauthorized Udo) - DE
*   **Persona**: Udo de Unbevoegde
*   **Photo**: ![Udo](img/personae/udo.png)
*   **Company**: Hansa Hafen Hamburg GmbH
*   **Identifier**: HRB 54321 (Amtsgericht Hamburg)
*   **Use Case**: **Unauthorized Applicant**. Udo tries to onboard Hansa Hafen, but he is not a registered legal signatory for this company.
*   **Testing Goal**: Verify that the eIDAS/eHerkenning proof-of-representation check fails and blocks the request.
*   **Result**: Verification Failed (Unauthorized Representative).
*   **Test Data Access**:
    *   **Onboarding Requests**:
        *   `NeedsReview`: Hansa Hafen Hamburg GmbH

---

## Supporting Personae (Shared Access)

These personae represent secondary users within the organizations listed above, used to test delegation, multi-user access, and role-based permissions.

### 13. Frits (Operational Staff) - NL
*   **Persona**: Frits de Freighter
*   **Photo**: ![Frits](img/personae/frits.png)
*   **Company**: Famke's Familie Vracht V.O.F.
*   **Use Case**: **Operational Staff**. Frits is a driver who uses the digital keys and credentials managed by the organization.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Famke's Familie Vracht V.O.F. (Shared with **Famke**)

### 14. Gijs (Technical Admin) - NL
*   **Persona**: Gijs de Graaf
*   **Photo**: ![Gijs](img/personae/gijs.png)
*   **Company**: Gerrit's Global Gateway N.V.
*   **Use Case**: **IT Administration**. Gijs is responsible for the technical registration of systems and client credentials.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Gerrit's Global Gateway N.V. (Shared with **Gerrit** and **Gerda**)

### 15. Gerda (Branch Management) - NL
*   **Persona**: Gerda de Groot
*   **Photo**: ![Gerda](img/personae/gerda.png)
*   **Company**: Gerrit's Global Gateway N.V.
*   **Use Case**: **Limited Management**. Gerda represents a manager with visibility into a specific branch's onboarding and systems.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: Gerrit's Global Gateway N.V. (Shared with **Gerrit** and **Gijs**)

### 16. Anneke (Back-Office Admin) - NL
*   **Persona**: Anneke the Admin
*   **Photo**: ![Anneke](img/personae/anneke.png)
*   **Company**: Association staff (no Participant organization)
*   **Use Case**: **System Administration**. Anneke is the primary internal user for the Association Register, performing compliance reviews and audits.
*   **Test Data Access**: an account in the `asr-admin` realm only (role `association-admin`); she signs in to the admin portal, not the participant portal, and sees every Participant from there.

### 17. Mira (Standard organization member) - NL
*   **Persona**: Mira the Member
*   **Photo**: ![Mira](img/personae/mira.png)
*   **Company**: North Sea Logistics B.V.
*   **Use Case**: **Read-Only / Basic Access**. Mira represents a standard organization member used to test limited access roles.
*   **Test Data Access**:
    *   **Participants**:
        *   `Active`: North Sea Logistics B.V. (Shared with **Arda**)
