---
owner: BDI-DEMONSTRATOR
status: Proposed
lastUpdate: 2026-12-07
---

# TDR-BDI-DEMONSTRATOR-0019: Self-hosted GitHub Actions runner: standalone VM, repo-scoped, no credentials

> Copied verbatim from the CNCL-BDI repository, Inlandbase TDR 0019 (`self-hosted-ci-runner`), on 2026-12-15 (COMP-2513).
> Only ids and links were adjusted; from here on this record has its own lifecycle in the BDI demonstrator.

Status: proposed · 2026-09-24 · COMP-1253 · amended for design-preview-publish by CNCL-BDI Inlandbase TDR 0024 (not carried over) (2026-10-23) · amended 2026-11-17 for scheduled workflows that carry secrets, COMP-2355, see [Amendment](#amendment-2026-11-17--scheduled-workflows-that-carry-secrets-temporary)

The organisation `Basic-Data-Infrastructure` is on the GitHub Free plan: 2,000 Actions minutes a month for private repositories, shared across the organisation. CNCL-BDI's CI spent them in the first week of September 2026 and has started no job since; demand is estimated at 8,000–10,000 minutes a month, mostly `asr-service-ci` (Maven verify with Postgres and Keycloak Testcontainers) and `asr-participant-portal-ci`. Trimming the workflows (same ticket) takes off roughly a fifth, which is not enough. CI therefore moves to **one self-hosted Linux runner in Azure**, with GitHub-hosted runners kept as the fallback behind a single repository variable (`RUNNER`).

## Decision

- **Plain Ubuntu 24.04 VMs, four of them, one job each** (`Standard_D2ds_v5`, 2 vCPU / 8 GiB, 128 GiB Premium SSD P10; amended 2026-09-25, COMP-1278 — first built as one `Standard_D4ds_v5`). The disk tier matters as much as its size: on the first rollout three runners had 64 GiB P6 disks (240 IOPS) and all three stopped responding mid-build, while the one on P10 (500 IOPS) built green at the same VM size. A full asr-service verify took ~21 minutes on 4 vCPU and ~21 on GitHub-hosted 2 vCPU, because the suite runs mostly serially; the queue, not the build, was the bottleneck, so four small runners buy twice the parallelism of two large ones for the same money. The `ds` variant because the subscription has no Dsv5 quota in westeurope (DDSv5 has 25), provisioned by its own OpenTofu stack, `azure-bootstrap/environments/ci-runner` → `modules/ci-runner`, with its own state key. It shares nothing with the hub or the spokes, so replacing it never plans against either.
- **In a pre-provisioned RG** (`CNCL-NET`) — we cannot create RGs (TDR-BDI-DEMONSTRATOR-0001/D7).
- **A standalone VNet, never peered** (`10.10.0.0/24`, allocated in CNCL-BDI Inlandbase TDR 0016 (not carried over)'s table all the same). The runner executes pull-request code; the private AKS API, Postgres and Key Vault must not be one hop from it.
- **No inbound path at all.** The NSG has no custom rules (the platform defaults deny inbound from the internet), the NIC has no public IP, and egress leaves through a NAT gateway. Management is `az vm run-command` over ARM; there is no Bastion. Password SSH is disabled, and the one SSH key Azure insists on is break-glass only.
- **Repo-level registration** against CNCL-BDI, not organisation-level. The organisation has many public repositories and a runner that public-repo workflows can reach is a known remote-code- execution path; repo scope also needs only repo-admin, not an organisation owner. Labels: `self-hosted, linux, x64, cncl`.
- **The VM holds no credentials of ours and its identity holds no roles.** Every job can reach IMDS and mint a token for the VM's system-assigned identity, so any role given to it is given to all PR code. Deploys authenticate with GitHub OIDC per job, as `visibility-dashboard-*` already does. The identity exists so that a future need is a role assignment, not a rebuild — and that need would come back through a TDR. Secrets that a job brings with it are a separate matter: since 2026-11-17 three scheduled workflows do, as a temporary exception (see the amendment below).
- **Registration is out of band.** cloud-init installs tooling only; the registration token (single- use, one hour) is passed as an argument to `runner-ctl.sh register` through run-command. Anything in `custom_data` is readable from the VM model and the tofu state.
- **Persistent, not ephemeral.** The tool cache, Maven repository and Docker layers survive between jobs, which is most of the speed-up. A daily timer prunes Docker (`until=48h`) and idle workspaces; unattended-upgrades applies security patches and reboots at 05:30 UTC when a patch needs it.

## Consequences

- **The `runner` user is in the `docker` group**, which Testcontainers requires and which is root-equivalent on this host. "No sudo" keeps a job from casually changing the machine; it is not an isolation boundary. The boundary is that nothing on the VM is worth stealing — hence no roles, no secrets, no peering. The amendment below weakens "no secrets" for a limited set of workflows and for a limited time.
- **Jobs share one machine.** A job can leave state behind for the next (files in the tool cache, a poisoned `~/.m2`). Acceptable for a private repository whose contributors are all team members; it is the reason fork PRs and `pull_request_target` must never be routed here, with one accepted exception, `design-preview-publish` (CNCL-BDI Inlandbase TDR 0024 (not carried over)).
- **Deploy workflows stayed on GitHub-hosted runners until 2026-11-17.** `visibility-dashboard-deploy` and `-infra` log in to Azure and ACR; the CLI caches (`~/.azure`, `~/.docker/config.json`) would survive the job on a persistent runner and be readable by the next PR. They use a few minutes a month. With no GitHub-hosted runner available they could not run at all, so they moved too, with the caches under `RUNNER_TEMP`; see the amendment below.
- **Steps that assume a GitHub-hosted image need adjusting** for the fallback to stay transparent: anything calling `sudo` (Trivy's install, Playwright's `--with-deps`) either moves to a user- writable path or relies on what `install.sh` preinstalled.
- **Google Chrome is preinstalled for the Playwright suites,** because a job cannot install it without sudo. Nothing upgrades it: unattended-upgrades allows Ubuntu's origins only, so Chrome stays at the installed version until someone upgrades it by hand or Google's origin is added.
- **A job must leave the workspace as the next job's checkout expects it.** A non-cone sparse checkout does not: after `chart-checks` ran one on a runner, every later job on that VM got a tree without the repository's files. `chart-checks` therefore does a full checkout on a self-hosted runner, and `scripts/test/chart-checks-workflow.bats` holds it to that.
- **Four runners, four jobs at a time.** Each has its own disk and Docker daemon, so jobs never share a cache, a port or a reboot; network, NSG and NAT are shared. More runners is `runner_count`; the subnet (/26) caps it at 10.
- **Cost** is roughly USD 520 a month pay-as-you-go for four runners (VMs ≈ 397, disks ≈ 87, NAT gateway ≈ 33, IP ≈ 4), about USD 360 with one-year VM reservations; each runner adds ≈ 121 — see the stack README.

## Amendment 2026-11-17 — scheduled workflows that carry secrets (temporary)

On 17 November 2026 GitHub stopped starting jobs on GitHub-hosted runners for this organisation: the included minutes were spent, and the team cannot change the plan or the spending limit (that takes an organisation owner). Every workflow that can run on the self-hosted runners was moved there. Three of them carry secrets, which the decision above did not allow.

| Workflow | Trigger | What it brings onto the runner |
|---|---|---|
| `nightly-gate` | called from a scheduled workflow, or manual dispatch | The Jira API token, base URL and account e-mail, as environment variables of one step. |
| `test-automation-smoke`, `test-automation-e2e` | schedule or dispatch | The Preview test settings and two OIDC client secrets, written to a file for the run and removed in an `always()` step; the Teams webhook; a short-lived Azure token (GitHub OIDC) for the CI report storage. |

**Accepted for now**, under these conditions:

- **Never on `pull_request` or `push`.** On their schedule these workflows run the code of `main`; a manual dispatch can name a branch, and then runs that branch's code with these secrets. A workflow that reads a repository secret and runs on a pull request does not go to the self-hosted runners.
- **No long-lived cloud credential.** The Azure login stays GitHub OIDC per job; no `docker login` with a password and no stored service principal. The two dashboard workflows below are the exception to this condition and to the previous one.
- **Nothing on the VM changes.** The identity still holds no roles and the VNet is still not peered. The cluster, Postgres and Key Vault are not reachable from a runner, with or without these secrets.

**The risk that is accepted.** The runners are persistent and the `runner` user is root-equivalent. Code that ran in an earlier job can stay behind and read what a later job brings: the secrets in the table. The realistic path is a compromised dependency or action in an ordinary pull request build. A team member with write access is not a new path: that person can already read every repository secret from a workflow on a branch. Fork pull requests still never reach these runners.

**What the secrets are worth.** They give access to the Preview test accounts and OIDC clients, to Jira as the token's account, to one Teams channel, and for the lifetime of one token to the report storage. None of them is a credential for the cluster or for an environment other than Preview. If one leaks, it is rotated in GitHub and at its source.

### The visibility dashboard workflows (COMP-2362)

GitHub-hosted minutes are not expected back soon: the plan and the spending limit belong to the organisation's owners, and nothing has been announced. Waiting means that `visibility-dashboard-infra`, `visibility-dashboard-deploy` and `laptop-build-guard` do not run at all. `laptop-build-guard` holds no credential and simply moves. The two dashboard workflows move as a further exception, because they break two of the conditions above.

| Workflow | Trigger | What it brings onto the runner |
|---|---|---|
| `visibility-dashboard-infra` | `pull_request` (plan), push to `main` and dispatch (apply) | A GitHub OIDC token that Azure exchanges for the `gh-visibility-dashboard` identity: Contributor on `CNCL-DEV` and Storage Blob Data Contributor on the state account. OpenTofu holds it in memory; nothing is written to disk. |
| `visibility-dashboard-deploy` | manual dispatch | The same identity through `azure/login`, and the ACR admin password through `docker login`. |

What the workflows do about it:

- **No credential in the runner's home.** The deploy sets `AZURE_CONFIG_DIR` and `DOCKER_CONFIG` to directories under `RUNNER_TEMP` before the first login, and a final `always()` step logs out, removes both directories and removes the images it built. The runner also empties `RUNNER_TEMP` between jobs.
- **A fork pull request never reaches the runner** for the plan, as for every other workflow.

What they cannot do anything about:

- **The plan runs pull-request code with an Azure identity.** That was already so on a GitHub-hosted runner, where the machine is discarded afterwards. On a persistent runner the same pull request can leave something behind.
- **Anything alive on the runner during the job can use the job's identity.** This is the risk described above, with a larger prize: Contributor on `CNCL-DEV` is more than the Preview test secrets, and `CNCL-DEV` holds more than the dashboard. The sentence above that no secret reaches beyond Preview does not hold for these two workflows.

This part of the exception weighs more than the first, and it ends the same way. If it is judged too much before the dedicated runner exists, the alternative is to leave the two dashboard workflows where they are and run a dashboard deploy or apply by hand from a laptop until then.

**What ends the exception.** One runner set apart for these workflows, with its own label, so that pull request builds never run on the machine that sees the secrets (COMP-2356). Until then this amendment is the record that the exception exists; a fourth workflow with secrets does not join the list without a change here.

## Considered

- **Raise the GitHub spending limit instead.** Cheaper at today's volume, no VM to maintain; rejected because the team chose to own the capacity (faster 4-vCPU builds, no metering of AfkBuild bursts). It remains the fallback: `RUNNER` unset sends every job back to GitHub-hosted.
- **Peer the runner to the hub.** Would let CI reach the private AKS API and so sidestep COMP-365 (the unattended VPN join that does not work). Rejected for now: it puts PR code inside the private network. Revisit with a separate, deploy-only runner that never runs PR code.
- **Ephemeral runners** (`--ephemeral`, re-registered per job, ideally a fresh VM or container each time). Stronger isolation, but loses the caches and needs an autoscaler (e.g. ARC on AKS, or a VM scale set with a registration service) that must itself hold a GitHub credential. Not built; revisit if the repository ever accepts outside contributions.
- **Organisation-level registration with a restricted runner group.** Needs an organisation owner, and adds nothing while CNCL-BDI is the only consumer.
- **Bicep.** This subtree's IaC is OpenTofu; the `*.bicep` files here are throwaway (TDR-BDI-DEMONSTRATOR-0001).
- **A public IP with a deny-all NSG instead of a NAT gateway.** About USD 30 a month cheaper and, with no inbound rule, not reachable either; rejected for defence in depth — one wrong NSG rule would then expose SSH directly.

## Revisit triggers

- Contributors outside the team, or fork PRs → ephemeral runners.
- A deploy job that needs the private network → a separate deploy runner, peered, that never runs PR code; not this one.
- The dedicated runner for workflows with secrets exists → remove the amendment's exception and describe that runner here.
- The GitHub plan changes (Team, Enterprise) → re-run the cost comparison.
