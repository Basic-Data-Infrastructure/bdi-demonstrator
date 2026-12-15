# Connecting a system to the BDI Demonstrator Association

> Adapted from the CNCL-BDI repository, Inlandbase arc42 `05-building-blocks/connecting-a-system`, on 2026-12-15 (COMP-2513).
> Terminology and links were updated for the BDI demonstrator, which maintains this copy.

This guide is for developers who connect an IT system to the BDI Demonstrator Association: at a terminal, at Portbase, or at any other participant. It covers two roles. A **data consumer** calls another participant's API and has to prove who it is. A **data provider** receives such calls and has to check that proof. Many parties are both.

It describes what runs on the Preview test environment on 12 November 2026. Section 9 lists what is not built yet and what may still change. Read that section before you plan your work.

## 1. How it works

The Association Register (ASR) knows which organisations are admitted to the BDI Demonstrator Association and which business identifiers have been verified for each of them. A participant registers its IT systems in the ASR. Each system gets its own credentials. With those credentials the system asks the demonstrator identity provider for an access token. The token is a signed JWT that states which participant the system belongs to. The system sends that token with every call to a data provider. The data provider checks the signature and decides for itself what this participant may see.

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Participant's administrator
    participant Portal as ASR participant portal
    participant System as Your system (data consumer)
    participant IdP as Demonstrator identity provider (Keycloak)
    participant Provider as Data provider API

    Admin->>Portal: Register the system
    Portal-->>Admin: Client ID and client secret
    Admin->>System: Configure the credentials

    System->>IdP: POST token request (client credentials, scope legal_identifiers)
    IdP-->>System: Access token (JWT, valid 10 minutes)

    System->>Provider: API call with the token in the Authorization header
    Provider->>IdP: Fetch public keys (JWKS), cached
    IdP-->>Provider: Public keys
    Provider->>Provider: Check signature, issuer, expiry
    Provider->>Provider: Authorise on legal_identifiers
    Provider-->>System: Data, or 401 / 403
```

Three points follow from this design:

- **The token says who you are, not what you may do.** Authorisation is the data provider's own decision.
- **The data provider never calls the ASR for a request.** It validates the token offline with the public keys.
- **The ASR and the identity provider never see the data** that flows between the two parties.

## 2. Before you start

You need:

- An organisation that is admitted as a participant on the demonstrator environment you use.
- A user of that organisation who can sign in to the participant portal.
- For a data consumer: a place to store a client secret safely, such as a secrets manager.
- For a data provider: a JWT library that supports RS256 and JWKS. Every mainstream language has one.

## 3. Endpoints

Configure **one** address in your system: the discovery document of the identity provider. Read every other address from it at start-up. Do not hard-code the token endpoint or the key endpoint. On Preview the realm name changed in November 2026, and with it every address below it; a system that read the discovery document only had to change one setting.

| Environment | Discovery document |
|---|---|
| Preview (test) | `https://id.preview.demonstrator.bdinetwork.org/realms/asr-participant/.well-known/openid-configuration` |

The fields you need from that document:

| Field | Meaning | Value on Preview |
|---|---|---|
| `issuer` | The exact value of the `iss` claim in every token | `https://id.preview.demonstrator.bdinetwork.org/realms/asr-participant` |
| `token_endpoint` | Where a system requests a token | `https://id.preview.demonstrator.bdinetwork.org/realms/asr-participant/protocol/openid-connect/token` |
| `jwks_uri` | Where a data provider fetches the public keys | `https://id.preview.demonstrator.bdinetwork.org/realms/asr-participant/protocol/openid-connect/certs` |

The participant portal on Preview is at `https://asr.preview.demonstrator.bdinetwork.org`.

## 4. Data consumer, step 1: register your system

1. Sign in to the participant portal.
2. Open **Systems** and choose **Add system**.
3. Enter a **System name**, for example `Production TMS`. The **Note / reference** field is optional and is meant for your own reference, such as an asset tag.
4. Open the system you created. Under **API Credentials** you find the **Client ID**, the **Client secret** and the **Token endpoint**.

The client ID has the form `system-<uuid>`. The secret is generated for you.

Treat the secret like a password. Anyone who has it can act as this system, and so as your organisation. Register a separate system for each application and for each environment, so that you can withdraw one without affecting the others.

## 5. Data consumer, step 2: request a token

Send a client credentials request to the token endpoint. Always ask for the scope `legal_identifiers`. Without that scope the token does not say which participant you are, and a data provider will refuse it.

```bash
curl -s -X POST \
  "https://id.preview.demonstrator.bdinetwork.org/realms/asr-participant/protocol/openid-connect/token" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials" \
  -d "client_id=system-3fa85f64-5717-4562-b3fc-2c963f66afa6" \
  -d "client_secret=$CLIENT_SECRET" \
  -d "scope=legal_identifiers"
```

The response, leaving out fields you do not need:

```json
{
  "access_token": "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6Ii4uLiJ9...",
  "expires_in": 600,
  "token_type": "Bearer",
  "scope": "legal_identifiers"
}
```

A token is valid for 10 minutes. There is no refresh token: when the token is about to expire, request a new one the same way. Reuse a token until shortly before it expires. Do not request a new token for every API call.

If the request fails:

| Response | Cause |
|---|---|
| `401` with `"error": "invalid_client"` | The client ID or secret is wrong, the system is suspended or archived, or you are calling a realm where the system does not exist |
| `400` with `"error": "invalid_scope"` | The requested scope does not exist. Check the spelling of `legal_identifiers` |
| `404` | The address is wrong. Read it from the discovery document |

## 6. Data consumer, step 3: call the data provider

Send the token in the `Authorization` header of every request:

```http
GET /containers/MSKU1234567 HTTP/1.1
Host: api.dataprovider.example
Authorization: Bearer eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6Ii4uLiJ9...
```

A `401` from the data provider means the token was not accepted: request a new one and retry once. A `403` means the token was accepted but your organisation is not allowed to see this data. Retrying does not help; contact the data provider.

## 7. Data provider: validate the token

Validate every request before you look at what it asks for.

```mermaid
flowchart TD
    A[Request received] --> B{Authorization header<br/>with Bearer token?}
    B -- no --> R401[401 Unauthorized]
    B -- yes --> C{Signature valid with a key<br/>from jwks_uri, algorithm RS256?}
    C -- no --> R401
    C -- yes --> D{iss equals the<br/>configured issuer?}
    D -- no --> R401
    D -- yes --> E{exp in the future?}
    E -- no --> R401
    E -- yes --> F{legal_identifiers present<br/>and not empty?}
    F -- no --> R403[403 Forbidden]
    F -- yes --> G{Is one of the identifiers allowed<br/>to see this data, by your own rules?}
    G -- no --> R403
    G -- yes --> OK[Handle the request]
```

The checks in detail:

1. **Signature.** Verify it with the public key from `jwks_uri` whose `kid` matches the `kid` in the token header. Accept only `RS256`. Never take the algorithm from the token itself, and never accept `none` or an `HS` algorithm.
2. **Issuer.** `iss` must equal the issuer from the discovery document, character for character.
3. **Expiry.** `exp` must be in the future. Allow at most a minute of clock difference.
4. **Participant.** `legal_identifiers` must be present and hold at least one identifier.
5. **Authorisation.** Decide with your own rules whether this participant may see what it asks for. Section 8 explains the identifiers.

Fetch the keys once and cache them. When a token arrives with a `kid` you do not have, fetch the keys again once; that is how a new signing key reaches you. Do not fetch the keys for every request.

Do not check the `aud` claim for now. Tokens for systems carry no audience yet. Section 9 explains what that means.

An illustration in Python with PyJWT. It has not been run against Preview; treat it as a sketch of the checks above, not as finished code.

```python
import jwt  # PyJWT

ISSUER = "https://id.preview.demonstrator.bdinetwork.org/realms/asr-participant"
JWKS_URI = ISSUER + "/protocol/openid-connect/certs"  # better: read jwks_uri from the discovery document

keys = jwt.PyJWKClient(JWKS_URI, cache_keys=True)


def participant_identifiers(token: str) -> list[str]:
    """Return the caller's verified identifiers, or raise if the token is not acceptable."""
    signing_key = keys.get_signing_key_from_jwt(token)
    claims = jwt.decode(
        token,
        signing_key.key,
        algorithms=["RS256"],
        issuer=ISSUER,
        leeway=60,
        options={"require": ["exp", "iat", "iss"], "verify_aud": False},
    )
    identifiers = claims.get("legal_identifiers") or []
    if not identifiers:
        raise PermissionError("token does not identify a participant")
    return identifiers
```

## 8. What is in the token

The payload of a token for a system:

```json
{
  "exp": 1794480600,
  "iat": 1794480000,
  "jti": "trrtcc:107def32-8560-eab0-d052-85ba484e45f2",
  "iss": "https://id.preview.demonstrator.bdinetwork.org/realms/asr-participant",
  "typ": "Bearer",
  "azp": "system-3fa85f64-5717-4562-b3fc-2c963f66afa6",
  "scope": "legal_identifiers",
  "legal_identifiers": [
    "urn:iso6523:0106:68750110",
    "urn:bdi:legal-id:euid:NLNHR.68750110"
  ]
}
```

| Claim | Meaning | Use it for |
|---|---|---|
| `iss` | The identity provider that issued the token | Validation |
| `exp`, `iat` | Expiry and issue time, in seconds since 1970 | Validation |
| `jti` | Unique ID of this token | Logging |
| `typ` | Always `Bearer` | — |
| `azp` | The client ID of the system that requested the token | Logging and tracing a call back to one system |
| `scope` | The scopes that were granted | — |
| `legal_identifiers` | The verified business identifiers of the participant the system belongs to | Authorisation |

A token can hold more claims than these, such as `sub`. Ignore claims you do not know, and do not reject a token because it holds one.

### The identifiers

`legal_identifiers` is a list of URIs. Each URI names a register and the organisation's number in that register:

| Scheme | Register | Example |
|---|---|---|
| `urn:iso6523:0106` | KvK (Dutch Chamber of Commerce) | `urn:iso6523:0106:68750110` |
| `urn:iso6523:0208` | KBO/BCE (Belgian company register) | `urn:iso6523:0208:0123456789` |
| `urn:bdi:legal-id:euid` | EUID (European Unique Identifier) | `urn:bdi:legal-id:euid:NLNHR.68750110` |
| `urn:iso6523:0199` | LEI (Legal Entity Identifier) | `urn:iso6523:0199:` followed by the 20-character LEI |
| `urn:bdi:legal-id:vat` | VAT number | `urn:bdi:legal-id:vat:NL001234567B01` |
| `urn:bdi:legal-id:eori` | EORI (customs) | `urn:bdi:legal-id:eori:NL123456789` |
| `urn:bdi:legal-id:rsin` | RSIN (Dutch tax administration) | `urn:bdi:legal-id:rsin:001234567` |

What you can rely on:

- The list holds **only identifiers the association has verified**. An identifier that a participant entered but that is not verified yet is left out.
- The list is read from the ASR **at the moment the token is issued**. A change in the ASR shows in the next token, so within 10 minutes.
- One participant can have several identifiers. All of them name the same organisation.

To authorise, keep your own list of which identifiers may see which data, and compare on the full URI. Compare the whole string; do not cut the number out and compare that alone, because the same number can exist in two registers.

## 9. What is not built yet, and what may change

| Topic | Situation now | What it means for you |
|---|---|---|
| Audience | A token names no intended recipient (`aud`). A token you send to one data provider is technically valid at every other data provider until it expires | Data consumer: send a token only to parties you trust. Data provider: never pass a received token on to another party. A per-provider audience is under discussion; if it is introduced, the token request gets one extra parameter and data providers must check `aud` |
| Token exchange and BVAD tokens | Not built. The only flow is the client credentials flow of this guide | Do not build against token exchange. The discovery document lists the grant type because the identity provider software supports it, not because the demonstrator offers it |
| Client authentication | Client ID and secret only. No signed client assertion (`private_key_jwt`) and no mutual TLS for systems | Protect the secret |
| Secret rotation | A system's secret cannot be replaced. To get a new secret, archive the system and register a new one, which also gives a new client ID | Plan a short changeover, and tell data providers if they log or filter on `azp` |
| Withdrawal | Suspending or archiving a system stops new tokens at once. A token that was already issued stays valid until it expires, at most 10 minutes later | Data providers that need a faster stop must arrange that with the association |
| Changes to addresses and keys | There is no notice period yet for changes to the issuer, the addresses or the signing keys on Preview | Read the discovery document, refetch keys on an unknown `kid`, and expect an announcement by e-mail at best |
| Other environments | Only Preview is open to connecting parties. Acceptance and production addresses are not published yet | Keep the discovery address a setting per environment |
| Test data | Preview is a test environment. Its data can be reset, and a reset can remove the systems you registered | Be ready to register your system again |

## 10. The life of a system

```mermaid
stateDiagram-v2
    [*] --> Active: Add system
    Active --> Suspended: Suspend, or the participant is suspended
    Suspended --> Active: Unsuspend
    Active --> Archived: Archive
    Suspended --> Archived: Archive
    Archived --> [*]

    note right of Active
        Can request tokens
    end note
    note right of Suspended
        Token requests are refused
        Credentials are kept
    end note
    note right of Archived
        Credentials are deleted
        Cannot be undone
    end note
```

- **Suspend** a system when you suspect its secret has leaked, or when it should stop for a while. You give a reason, which is kept in the system's activity log.
- **Unsuspend** makes the same credentials work again. A suspension that the association imposed can only be lifted by the association.
- **Archive** is final. The credentials are deleted and the system stays in the list for the record.
- When the association **suspends a participant**, all its systems are suspended with it, and its users can no longer read the client secrets in the portal.

## 11. Troubleshooting

| What you see | Likely cause | What to do |
|---|---|---|
| `404` on the token or key endpoint | You are using an old address, for example the former realm `quarkus` | Read the addresses from the discovery document in section 3 |
| `invalid_client` on the token request | Wrong secret, or the system is suspended or archived | Check the system's status and credentials in the portal |
| Token has no `legal_identifiers` | `scope=legal_identifiers` was not requested, or the participant has no verified identifier | Add the scope. If it is there, ask the association to check the participant's identifiers |
| Data provider rejects every token since a certain date | The issuer or the signing key changed | Compare `iss` in a fresh token with your configured issuer, and refetch the keys |
| Token accepted, but `403` | The data provider does not allow your organisation to see this data | Contact the data provider |
| Token rejected as expired right after it was issued | Clock difference between the systems | Synchronise the clock (NTP) |
