---
status: Draft
lastUpdate: 2026-12-15
---

# BDI Demonstrator glossary

Terms specific to the BDI demonstrator. The canonical glossary is BDI Core's
[`GLOSSARY.md`](../../../bdi-core/docs/arc42/12-glossary/GLOSSARY.md); this file never redefines a Core term. Entries
marked `[candidate]` are not yet in the canonical arc42 glossary.

## Association

- **BDI Demonstrator Association** `[candidate]` — The one association this repository runs: an instance of the
  generic Core _Association_, operated as a demonstrator of the Basic Data Infrastructure. It is the name presenters,
  participants and administrators see in both portals, both Keycloak realms and every outgoing email, in every locale
  (the name is not translated). In code and identifiers it is shortened to _demonstrator_: the package
  `org.bdinetwork.demonstrator.asr`, `Demonstrator*` classes, the onboarding keys `demonstrator-nl`, `demonstrator-be`
  and `demonstrator-de`, and the `TDR-BDI-DEMONSTRATOR-NNNN` decision series. Hosted under
  `*.demonstrator.bdinetwork.org`. _Avoid_: "CTN", "Connected Trade Network", "Inlandbase" (the network this code was
  copied from), and "the register" or "ASR" for the association itself (ASR names the product, not the association).
