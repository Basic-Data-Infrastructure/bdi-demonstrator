---
owner: BDI-DEMONSTRATOR
lastUpdate: 2026-12-07
status: Proposed
---

# TDR-BDI-DEMONSTRATOR-0087: ASR and Keycloak Are Separate Release Units With a Declared Compatibility Range

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0087 (`asr-and-keycloak-are-separate-release-units`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

*Date: 2026-11-11*  
*Status: Proposed*  
*Deciders: Hartmut Benz, in the CI/CD delivery-plan grilling session of 2026-11-10/11*

## Context and Problem Statement

`release.sh` deploys ASR and Keycloak in one run. Their coupling is therefore implicit: the provider jars the realm
flows need, the OIDC clients, the theme. It has drifted before (theme-jar drift). Keycloak upgrades and realm changes
follow a different cadence from ASR features.

## Considered Options

### Option 1: One release unit for everything
- **Pros**: no compatibility question.
- **Cons**: every realm tweak releases ASR and vice versa; the coupling stays implicit.

### Option 2: Two units with independent versions and a declared range
- **Pros**: each unit has its own cadence; the coupling is written down and checked.
- **Cons**: a compatibility check to build.

## Decision Outcome

**Chosen option**: Option 2.

| Release unit | Images | Chart |
|---|---|---|
| **asr** | backend (it also runs the migrations), admin portal, participant portal | `bdi-asr` |
| **keycloak** | Keycloak with providers and theme baked in | `bdi-keycloak` |

- Each unit has its own SemVer and is promoted separately, by the same flow and scripts, parameterised by unit.
- Git tags carry the unit (`tst/asr/2.3.0`). Image tags cannot contain `/`, so they carry the version only.
- The `bdi-asr` chart declares `requires.keycloak: ">=x.y.z <N"`. Promotion refuses an asr version whose range the
  target environment's keycloak version does not satisfy.
- **The keycloak unit's version is our own SemVer, and the range compares only that.** The upstream Keycloak version
  is carried beside it, never inside it:

  | Artifact | Form | Example |
  |---|---|---|
  | unit version, `bdi-keycloak` chart `version`, git tag | plain SemVer, no build metadata | `1.3.0`, `tst/keycloak/1.3.0` |
  | chart `appVersion` | upstream Keycloak | `26.8.2` |
  | image tag | upstream, then the unit version | `bdi/keycloak:26.8.2-1.3.0` |

  A unit bump is the larger of the BDI change and the upstream change. **Major** is anything breaking for ASR,
  including an upstream major. **Minor** is a BDI addition: a theme change, a client or scope, a provider. **Patch** is
  a BDI fix or an upstream patch. An upstream change therefore always moves the unit version, so two images can never
  share one. The image tag sorts as a SemVer pre-release of the upstream version. That is harmless, because
  environments pin the image by digest ([TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md)) and no
  tool selects it by range.
- Realm **structure** belongs to the keycloak unit. When ASR needs a new client or scope, a keycloak release ships it
  first and asr raises its floor ([TDR-BDI-DEMONSTRATOR-0090](TDR-BDI-DEMONSTRATOR-0090-keycloak-realms-configured-by-keycloak-config-cli.md)).

### Consequences
- **Positive**: Keycloak can be patched without an ASR release; a mismatched pair is stopped before acc.
- **Negative**: two pipelines' worth of tags and PRs, though on the same building blocks.

## Amendment 1: the published BDI Core artifacts move in lockstep (2026-12-07)

The two units above are CTN's deployment through `release.sh` and ACR, and they stay as written. The **BDI Core
artifacts published to GitHub Packages and GHCR** (TDR-CORE-0092) are one release unit with one version, for as long as
that holds: the Maven libraries, the npm packages, the `bdi-keycloak` base image and the `bdi-asr` and `bdi-keycloak`
charts of one publish run all carry the version that run worked out.

Why: the two reasons for separate units carry little weight there. TDR-CORE-0092 releases on every merge, so a Keycloak
patch is simply a patch release of everything, at almost no cost. One run builds the image and both charts from one
commit, so they cannot drift apart.

What stays from the decision above, so a later split costs little:

- the image tag form `<upstream>-<version>` (e.g. `26.8.2-1.3.0`), and `bdi-keycloak`'s `appVersion` = upstream
  Keycloak; the published chart's default image is the one published in the same run;
- `bdi-asr`'s `requires.keycloak` range, which the publish sets to the version's x.y line (1.3.4 gives
  `">=1.3.0-0 <1.4.0"`), so the compatibility check keeps working;
- the published `bdi-asr` chart names no default image: CTN's are private and no neutral backend or portal image is
  published yet (TDR-BDI-DEMONSTRATOR-0100 §6), so the publish empties them and a render that sets none fails, naming the value to
  set; once neutral images are published, the defaults point at the ones of the same run, as `bdi-keycloak`'s do;
- **split** into separate versions only when the release speeds really differ, e.g. when one artifact must ship
  without the others.

Implemented by `scripts/publish/stamp-charts.sh` and `.github/workflows/reusable-oci-publish.yml`.

## Related Documents

- [TDR-BDI-DEMONSTRATOR-0088](TDR-BDI-DEMONSTRATOR-0088-gitops-promotion-by-digest-through-ctn-deploy.md)

## Status History

| Date | Status | Notes |
|------|--------|-------|
| 2026-11-11 | Proposed | From the CI/CD delivery-plan grilling session; recorded under COMP-2178 |
| 2026-11-12 | Proposed | Keycloak unit version scheme added: plain unit SemVer, upstream in `appVersion` and as the image-tag prefix |
| 2026-12-07 | Proposed | Amendment 1: the published BDI Core artifacts share one version; the x.y range and the image-tag form stay; recorded under COMP-2479 |
