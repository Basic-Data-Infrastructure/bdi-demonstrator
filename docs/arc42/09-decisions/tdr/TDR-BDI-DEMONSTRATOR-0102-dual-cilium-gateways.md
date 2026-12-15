---
owner: BDI-DEMONSTRATOR
status: Accepted
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0102: Public and private Cilium Gateways, TLS at the gateway

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0102 (`dual-cilium-gateways`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: accepted · 2026-06-29 · amended 2026-11-30: Envoy Gateway implements it in the Sirrus Landing Zone

Each cluster exposes two Cilium **Gateways** in a `gateways` namespace: a **Public Gateway** (Azure
Standard LB with a **reserved static public IP**) and a **Private Gateway** (Azure **internal** LB,
private IP in the spoke VNet, reachable only over the VPN). **TLS terminates at the gateway** — we do
**not** use Azure Application Gateway. Route attachment is gated by a **namespace label**
(`cncl.nl/gateway: public|private`) so nothing is exposed publicly by accident. The public gateway is
only wired into DNS when a cluster's public-exposure toggle is on (expected to drop to T/A later).

The static public IP keeps manual public DNS records (see 0005) valid across cluster rebuilds.
Initial scope is HTTP(S)/Gateway-API only; raw TCP/UDP would be added later as plain LoadBalancer
Services.

Why: clean public/VPN separation with a single TLS termination point we control.

## Amendment 2026-11-30: Envoy Gateway in the Sirrus Landing Zone

Cilium's Gateway API needs kube-proxy replacement, and AKS only lets a cluster drop its own
kube-proxy through the preview feature `KubeProxyConfigurationPreview` (Microsoft's
"Configure kube-proxy (Preview)" page, updated 2026-07-03). Preview features carry no SLA, and the
flag is not registered on the Sirrus subscription. The acc cluster therefore implements this
record with **Envoy Gateway** instead of Cilium. The decision itself stands unchanged: Gateway API,
public and private Gateways, TLS at the gateway, and route attachment gated by the
`cncl.nl/gateway` namespace label. Once kube-proxy replacement is available without a preview,
moving to Cilium's implementation swaps the GatewayClass; Gateways and HTTPRoutes stay. The old
estate keeps ingress-nginx as its interim edge until it is retired.
