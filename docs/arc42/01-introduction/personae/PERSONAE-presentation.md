---
marp: true
theme: default
paginate: true
backgroundColor: #fff
footer: "Association Register (ASR) Test Personae"
---

<style>
  section img {
    position: absolute;
    top: 40px;
    right: 40px;
    width: 150px;
    height: auto;
    border-radius: 10px;
    box-shadow: 0 4px 10px rgba(0,0,0,0.2);
  }
  section h3, section ul, section p {
    margin-right: 200px;
  }
</style>

# Association Register Test Personae

> Copied verbatim from the CNCL-BDI repository, Inlandbase arc42 `01-introduction/personae/PERSONAE-presentation`, on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this document is maintained in the BDI demonstrator.

Catalog of synthetic personae and companies used for development, testing, and demonstration of the ASR.

Covering:
- Organizational structures
- Country-specific requirements (NL, BE, DE)
- Critical edge cases

---

## Target Audience

The Association Register is designed for **Hybrid Staff Roles** within logistics and transport organizations.

Primary users are responsible for:
- Managing digital identity
- Data-sharing capabilities
- Compliance and technical configuration

---

### 1. Administrative & Compliance Staff

*   **Roles**: Legal Signatories, Compliance Officers, Legal Counsel.
*   **Needs**: Verified organizational identity, legal standing proof (VAD), managing authorizations.
*   **Portal Usage**: Onboarding, managing legal entity details, designating administrators.

---

### 2. Operational & Technical Staff

*   **Roles**: IT Managers, Fleet Managers, Systems Administrators.
*   **Needs**: Managing machine-to-machine (M2M) credentials, registering API endpoints.
*   **Portal Usage**: System registration, client credential management, technical configuration.

---

### 3. Data Subjects (Drivers)

*   **Roles**: Truck Drivers, Terminal Operators.
*   **Needs**: While not primary users, their data is often the subject of shared infrastructure.
*   **Portal Usage**: Minimal or indirect.

---

## Persona Catalog Overview

The catalog includes personae covering:
- **Core States**: Arda (NL)
- **Traditional/Small Business**: Tonnie, Famke (NL)
- **Global Giants**: Gerrit, Ingrid, Daan (NL)
- **Cross-Border**: Bavo (BE), Dieter, Hans (DE)
- **Security/Adversary**: Eve (BE)

---

### 0. Arda (Lead Testing Persona) - NL

![Arda](img/personae/arda.png)

*   **Persona**: Arda Yilmaz
*   **Company**: North Sea Logistics B.V. / Yilmaz Container Services
*   **Identifier**: KvK 49158372 / 90012345
*   **Use Case**: **Comprehensive State Coverage**.
*   **Roles**: Admin.
*   **Username**: `arda`
*   **Password**: `arda`

---

### 1. Tonnie (Traditional Trucking) - NL

![Tonnie](img/personae/tonnie.png)

*   **Persona**: Tonnie de Trucker
*   **Company**: Tonnie's Traditioneel Transport B.V.
*   **Identifier**: KvK 90001001
*   **Use Case**: **Tech-Aversion**.
*   **Roles**: Admin.
*   **Username**: `tonnie`
*   **Password**: `tonnie`

---

### 2. Famke (Family Freight) - NL

![Famke](img/personae/famke.png)

*   **Persona**: Famke de Freighter
*   **Company**: Famke's Familie Vracht V.O.F.
*   **Identifier**: KvK 90001002
*   **Use Case**: **Small Business Delegation**.
*   **Roles**: Famke (Admin), Frits (Member/Driver).
*   **Username**: `famke`
*   **Password**: `famke`

---

### 3. Gerrit (Global Giant) - NL

![Gerrit](img/personae/gerrit.png)

*   **Persona**: Gerrit de Gigant
*   **Company**: Gerrit's Global Gateway N.V.
*   **Identifier**: KvK 90001003
*   **Use Case**: **Complex Multi-User Delegation**.
*   **Roles**: Gerrit (Signatory), Gijs (Admin), Gerda (Member).
*   **Username**: `gerrit`
*   **Password**: `gerrit`

---

### 4. Ingrid (Inland Interchange) - NL

![Ingrid](img/personae/ingrid.png)

*   **Persona**: Ingrid de Interchanger
*   **Company**: Ingrid's Inland Interchange B.V.
*   **Identifier**: KvK 90001004
*   **Use Case**: **Large Infrastructure**.
*   **Roles**: Admin, Member.
*   **Username**: `ingrid`
*   **Password**: `ingrid`

---

### 5. Daan (Data Docks) - NL

![Daan](img/personae/daan.png)

*   **Persona**: Daan de Data-aanbieder
*   **Company**: Data Docks Digital B.V.
*   **Identifier**: KvK 90001005
*   **Use Case**: **Data Provision**.
*   **Roles**: Admin.
*   **Username**: `daan`
*   **Password**: `daan`

---

### 6. Bavo (Belgian Bulk) - BE

![Bavo](img/personae/bavo.png)

*   **Persona**: Bavo de Belg
*   **Company**: Bavo's Belgische Bulk NV
*   **Identifier**: KBO 0900.001.006
*   **Use Case**: **Cross-Border (BE)**.
*   **Roles**: Admin.
*   **Username**: `bavo`
*   **Password**: `bavo`

---

### 7. Eve (Exploit Enterprise) - BE

![Eve](img/personae/eve.png)

*   **Persona**: Eve de Eerloze
*   **Company**: Exploit Enterprise EESV
*   **Identifier**: KBO 0900.001.007
*   **Use Case**: **Adversary / Security**.
*   **Roles**: Admin.
*   **Username**: `eve`
*   **Password**: `eve`

---

### 8. Dieter (Detailed Dienstleistung) - DE

![Dieter](img/personae/dieter.png)

*   **Persona**: Dieter de Duitser
*   **Company**: Dieters Detaillierte Dienstleistung GmbH
*   **Identifier**: HRB 12345 (HH)
*   **Use Case**: **Cross-Border (DE)**.
*   **Roles**: Admin.
*   **Username**: `dieter`
*   **Password**: `dieter`

---

### 9. Hans (Hansa Hafen) - DE

![Hans](img/personae/hans.png)

*   **Persona**: Hans de Havenmeester
*   **Company**: Hansa Hafen Hamburg GmbH
*   **Identifier**: HRB 54321 (HH)
*   **Use Case**: **Large Infrastructure (DE)**.
*   **Roles**: Admin, Signatory, Member.
*   **Username**: `hans`
*   **Password**: `hans`

---

## Supporting Personae

These personae represent secondary users within organizations, used to test delegation and role-based permissions.

- **Frits**: Operational Staff
- **Gijs**: Technical Admin
- **Gerda**: Branch Management
- **Anneke**: Back-Office Admin
- **Mira**: Standard Member

---

### 13. Frits (Operational Staff) - NL

![Frits](img/personae/frits.png)

*   **Persona**: Frits de Freighter
*   **Company**: Famke's Familie Vracht V.O.F.
*   **Use Case**: **Operational Staff**. Frits is a driver using digital keys.
*   **Username**: `frits`
*   **Password**: `frits`

---

### 14. Gijs (Technical Admin) - NL

![Gijs](img/personae/gijs.png)

*   **Persona**: Gijs de Graaf
*   **Company**: Gerrit's Global Gateway N.V.
*   **Use Case**: **IT Administration**. Technical registration of systems.
*   **Username**: `gijs`
*   **Password**: `gijs`

---

### 15. Gerda (Branch Management) - NL

![Gerda](img/personae/gerda.png)

*   **Persona**: Gerda de Groot
*   **Company**: Gerrit's Global Gateway N.V.
*   **Use Case**: **Limited Management**. Visibility into specific branch.
*   **Username**: `gerda`
*   **Password**: `gerda`

---

### 16. Anneke (Back-Office Admin) - NL

![Anneke](img/personae/anneke.png)

*   **Persona**: Anneke the Admin
*   **Company**: Association staff — admin portal only (`asr-admin` realm)
*   **Use Case**: **System Administration**. Internal user for compliance and audits.
*   **Username**: `anneke`
*   **Password**: `anneke`

---

### 17. Mira (Standard Member) - NL

![Mira](img/personae/mira.png)

*   **Persona**: Mira the Member
*   **Company**: North Sea Logistics B.V.
*   **Use Case**: **Read-Only / Basic Access**.
*   **Username**: `mira`
*   **Password**: `mira`

---

## Negative Personae

Entities used to verify that the system correctly blocks unauthorized or invalid onboarding requests.

- **Sven**: Sanctioned Entity
- **Dora**: Duplicate Registration
- **Udo**: Unauthorized Applicant

---

### 10. Sven (Sanctioned Shipper) - NL

![Sven](img/personae/sven.png)

*   **Persona**: Sven de Snoodaard
*   **Company**: Sven's Snode Scheepvaart B.V.
*   **Identifier**: KvK 90005555
*   **Result**: Approval Blocked (Sanction List).
*   **Username**: `sven`
*   **Password**: `sven`

---

### 11. Dora (Duplicate Docks) - NL

![Dora](img/personae/dora.png)

*   **Persona**: Dora de Dubbele
*   **Company**: Data Docks Digital B.V.
*   **Identifier**: KvK 90001005
*   **Result**: Intake Rejected (Duplicate Identifier).
*   **Username**: `dora`
*   **Password**: `dora`

---

### 12. Udo (Unauthorized Udo) - DE

![Udo](img/personae/udo.png)

*   **Persona**: Udo de Unbevoegde
*   **Company**: Hansa Hafen Hamburg GmbH
*   **Identifier**: HRB 54321 (HH)
*   **Result**: Verification Failed (Unauthorized Representative).
*   **Username**: `udo`
*   **Password**: `udo`
