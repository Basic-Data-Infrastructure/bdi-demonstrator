---
owner: BDI-DEMONSTRATOR
status: Proposed
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0031: acc brokers the real eHerkenning under the `eherkenning-sim` alias

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0031 (`acc-brokers-the-real-eherkenning-under-the-sim-alias`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: proposed · 2026-11-17 · COMP-2160

acc carries the real CTN members ([TDR-BDI-DEMONSTRATOR-0023](TDR-BDI-DEMONSTRATOR-0023-interim-environments-on-the-preview-cluster.md)),
so it offered no eHerkenning at all: a simulated login must never confirm a KvK number for a real
member. acc now needs a working eHerkenning step-up, against Signicat's pre-production environment.

## Decision

- acc's asr-participant realm declares one OIDC identity provider, `eherkenning-sim`, brokering
  the real eHerkenning (issuer `https://auth.kcsignicat.first8.nl/auth/open`).
- `eherkenning-sim` keeps preview's alias on purpose: the participant portal's step-up links by it
  (`kc_action=idp_link:eherkenning-sim`), so the portal links to the same alias in every
  environment. Renaming the alias everywhere is deferred to a later refactoring.
- The broker speaks OIDC to Signicat, not SAML to eHerkenning, which COMP-2160 first planned.
  Preview's simulator is an OIDC broker too, so acc stays as close to preview as it can. Keycloak's
  session-note mappers only exist for OIDC, so a SAML broker would need user attributes to carry the claims,
  and Keycloak should not store them (ADR-00003/00006). It also needs no saml-extended plugin.
- `represents` is hard-coded to `true`: eHerkenning only authenticates a person who holds an
  authorization (machtiging) for the requested service on behalf of the company, and Signicat
  sends no separate representation claim.
- The level of assurance arrives in Signicat's standard `acr` claim, so its session note is keyed
  `acr` (the mapper keys a note by its claim name). Preview avoids `acr` because Keycloak reserves
  it. In acc, the step-up token's `loa` was observed to carry Signicat's value, not Keycloak's own.
- acc still imports no `eherkenning-sim` simulator realm
  (`envs/acc/keycloak/eherkenning-sim-realm-delete-patch.yaml`). The alias no longer means
  "simulated" in acc; the issuer does.
- Its client secret comes from the hub Key Vault ([TDR-BDI-DEMONSTRATOR-0007](TDR-BDI-DEMONSTRATOR-0007-secrets-keyvault-eso-workload-identity.md)),
  `acc-kc-eherkenningsim-external-client-secret`, through the ExternalSecret
  `keycloak-eherkenning-brokers` (`envs/acc/keycloak/eherkenning-broker-secrets.yaml`) and the
  Keycloak env var the realm names as `${EHERKENNING_SIM_EXTERNAL_CLIENT_SECRET}`.

## Consequences

- `AccRealms` and `DevPreviewRealmSyncTest` take acc's identity providers from acc's own realm
  file and pin that every one of them uses the real issuer and a vaulted secret, in place of the
  earlier check that acc declares no `eherkenning-sim` provider.
- Switching acc on needs fifteen Key Vault secrets, not fourteen.
- acc's Keycloak is deployed by Argo CD from `charts/bdi-keycloak`, so the broker's ExternalSecret
  and env var are declared twice: in `ctn-deploy/envs/acc/keycloak.values.yaml` (what runs) and in
  the Kustomize overlay `envs/acc/keycloak` (what `charts/bdi-keycloak/parity-all.sh` compares the
  chart against, through the fixture `charts/bdi-keycloak/ci/acc-values.yaml`).
- This decision covers Keycloak only. Trusting the broker's step-up tokens in acc's ctn-asr-api is
  COMP-2350's: it trusts tokens signed by acc's own asr-participant realm, pinned to its issuer and
  to `azp` = `asr-frontend`
  ([TDR-MARKETPLACE-0096](../../../../bdi-marketplace/docs/arc42/09-decisions/tdr/TDR-MARKETPLACE-0096-eherkenning-step-up-trusts-the-own-realm-pinned-to-issuer-and-client.md),
  `envs/acc/asr/eherkenning-env-acc-own-realm-patch.yaml`), so the step-up confirms a KvK number
  in acc end-to-end.
- Keycloak substitutes the secrets on a fresh `--import-realm` only; on a running acc, rotating
  one means changing it in Keycloak too.
- Reading the alias `eherkenning-sim` no longer tells you the broker is simulated; check the
  environment's issuer.

## Considered

- **Rename the alias to `eherkenning` in acc only.** Cleaner names, but acc would then differ from
  preview in the step-up's link target as well, which the portal hard-codes.
- **Keep acc without eHerkenning.** Safe, but leaves the step-up untestable against the real
  provider before production.
