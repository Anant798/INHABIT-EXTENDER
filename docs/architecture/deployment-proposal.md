# Inhabit — Deployment Architecture Proposal

| | |
|---|---|
| **Document type** | Architecture proposal (future direction) |
| **Status** | Draft for discussion |
| **Date** | December 2026 |
| **Scope** | How Inhabit rooms are deployed, managed, updated and secured across multiple client sites |

> **How this document is used in the repo:** it sets the **direction**, not current work. Nothing here is
> built unless the owner asks. Every change must stay compatible with it; the rules that apply today
> (offline-first, outbound-only, identity, supervisable processes, telemetry, licensing, privacy) are in
> [`../rules/engineering-rules.md` §18](../rules/engineering-rules.md#18-sites-offline-and-privacy).
> How the single-room demo works today: [`overview.md`](overview.md).

---

## 1. Summary

The current platform is built for a single room, set up and run by hand. To sell Inhabit to many clients, we need a way to deploy, monitor, update and support rooms remotely, without going to the site for every problem and without the risk that one outage takes down every room.

**Proposal:** an **edge + control plane** architecture.

- **Edge (at each client site):** the rendering PC, tracking cameras and Unreal application run **locally**. The room works fully with no internet.
- **Control plane (our servers):** one central system manages every site: monitoring, updates, licensing, remote support and analytics.
- **Agent:** a small background service that we write and install on each PC. It connects the PC to the control plane and supervises the Unreal app.

Rule: **if our servers go down, every room keeps working.** Rooms only stop receiving updates until the servers are back.

---

## 2. Background and options considered

### 2.1 Option 1: Sell a standalone PC + hardware + software
- ✅ Low latency, works offline, simple
- ❌ No visibility after installation; hardware can be misused; problems can't be fixed without a site visit; no recurring revenue

### 2.2 Option 2: Render everything on our servers (cloud rendering)
- ❌ **Latency.** Head-tracked parallax needs motion-to-photon latency under roughly 20 ms, and a cloud round trip (camera data → render → 6 video streams → decode) usually takes 40–100+ ms. The illusion breaks and some viewers get motion sickness.
- ❌ Needs very high, stable bandwidth at every site (6 synchronized high-resolution streams)
- ❌ Single point of failure: one outage takes down every room
- ❌ High ongoing cloud GPU cost per room-hour
- **Rejected** for real-time rendering.

### 2.3 Option 3 (proposed): Local rendering + central management
Keeps the strengths of Option 1 (latency, offline operation) and addresses its weaknesses through remote management. This is the usual pattern for location-based immersive businesses (VR arenas, immersive art installations, simulators, arcade systems) and closely matches **IoT fleet management** (see Section 5).

---

## 3. Proposed deployed architecture

### 3.1 High-level diagram

```
┌──────────────────────────── CLIENT SITE (one per client) ────────────────────────────┐
│                                                                                      │
│   6× tracking cameras ──► ┌───────────────────────────────────────────┐              │
│                           │            RENDER PC (Windows)            │              │
│                           │                                           │ ──► 6 screens│
│                           │  ┌─────────────────┐   ┌───────────────┐  │              │
│                           │  │  Unreal App     │◄──│  Inhabit      │  │              │
│                           │  │  (render +      │   │  Agent        │  │              │
│                           │  │   head tracking)│   │  (service)    │  │              │
│                           │  └─────────────────┘   └───────┬───────┘  │              │
│                           │   Kiosk-mode OS, locked down   │          │              │
│                           └────────────────────────────────┼──────────┘              │
│                                                            │ outbound only (TLS)     │
└────────────────────────────────────────────────────────────┼─────────────────────────┘
                                                             │  internet
┌────────────────────────────── CONTROL PLANE (ours) ────────┼─────────────────────────┐
│                                                            ▼                         │
│   ┌──────────────┐   ┌───────────────┐   ┌──────────────┐   ┌────────────────────┐   │
│   │  API server  │──►│   Database    │   │  Build &     │   │ Admin dashboard    │   │
│   │ (heartbeats, │   │ (sites, keys, │   │  content     │   │ (fleet status,     │   │
│   │  commands,   │   │  versions,    │   │  storage     │   │  alerts, deploys)  │   │
│   │  licensing)  │   │  logs)        │   │  (S3-type)   │   └────────────────────┘   │
│   └──────────────┘   └───────────────┘   └──────────────┘                            │
│          │                                                                           │
│          └──► Alerts (WhatsApp / Telegram / email)                                   │
└──────────────────────────────────────────────────────────────────────────────────────┘

        Remote support path: Team laptop ──► Private VPN (Tailscale/ZeroTier) ──► Render PC
```

### 3.2 Edge components (per site)

| Component | Responsibility |
|---|---|
| **Unreal application** | 6-screen rendering, head tracking, experience logic. Must run with **zero internet dependency**. |
| **Inhabit Agent** | Background Windows service, written in-house (Python / Go / C#). Supervises Unreal and talks to the control plane. |
| **Locked-down OS** | Windows IoT Enterprise or Windows kiosk mode, auto-login, auto-start, no client admin access. |
| **Remote access client** | Tailscale/ZeroTier VPN + RustDesk/Parsec for hands-on support by our team. |
| **Local cache** | Current build, previous build (for rollback), content packs, offline log buffer. |
| **Power** | Pure sine wave inverter / UPS so the PC can shut down cleanly on power loss. |

**The agent's responsibilities:**
1. **Watchdog:** start Unreal on boot, detect crashes and hangs, restart automatically.
2. **Heartbeat & telemetry:** report online status, FPS, GPU temperature and load, camera health, disk space, app version.
3. **Command handling:** receive and run commands (restart, switch content, update, collect logs).
4. **Updates:** download new builds and content in the background, verify signatures, install when the room is idle, roll back if the new build fails to start.
5. **Licensing:** hold and verify the site's license, with an offline grace period.
6. **Log shipping:** upload crash reports and logs to the control plane.

The agent is separate from Unreal on purpose. If Unreal crashes, something still has to be running to notice, restart it and report it.

### 3.3 Control plane components (central)

| Component | Responsibility |
|---|---|
| **API server** | Receives heartbeats, returns pending commands, issues and validates licenses, tells each site its target version. |
| **Database** | Clients, sites, devices, keys, licenses, versions, session counts, event logs. |
| **Object storage** | Signed Unreal builds and content packs (S3 / Cloudflare R2 / similar). Downloaded via short-lived signed URLs. |
| **Admin dashboard** | All sites at a glance: online/offline, version, health, alerts. Push updates to one site, a group, or all. |
| **Alerting** | Notifies the team on WhatsApp/Telegram/email when a site goes offline, crashes repeatedly or overheats. |
| **Client portal (later)** | Client-facing view: usage stats, content selection, scheduling. |

### 3.4 Communication model

**Phase 1 (recommended start): HTTPS polling**
- The agent calls `POST /heartbeat` every 30–60 s over HTTPS.
- The response contains any pending commands (e.g. `update to v1.4`, `restart`).
- Simple, well understood by the team, nothing extra to operate.
- Trade-off: commands can take up to a minute to arrive. That's acceptable for restarts and updates.

**Phase 2 (if instant control is needed): WebSocket or MQTT**
- A persistent outbound connection from the agent lets the server push commands instantly.
- MQTT is the standard IoT protocol for this (see Section 5).

In both phases **the PC always connects outbound**. No ports are opened on the client's network.

### 3.5 Update pipeline

```
Developer ─► Build Unreal package ─► Sign build with Inhabit private key ─► Upload to storage
          ─► Mark version as "target" for site(s) in dashboard
Agent     ─► Sees new target version ─► Downloads in background ─► Verifies signature + checksum
          ─► Waits until room is idle ─► Swaps build ─► Health check
          ─► Healthy? report success : roll back to previous build and report failure
```

- **Staged rollouts:** release to one internal or test site first, then a few clients, then everyone.
- **Content vs code:** scenes and content packs can be updated without replacing the whole engine build, which keeps downloads small and changes fast.
- Large builds (tens of GB) are **never** sent through the messaging channel. The message only says that an update is available, and the file comes from object storage.

### 3.6 Failure behaviour

| Failure | Behaviour |
|---|---|
| Client internet down | Room runs normally. Telemetry is buffered and uploaded when the connection returns. License grace period covers it. |
| Our servers down | All rooms keep running. No updates or monitoring until they recover. |
| Unreal crashes | Agent restarts it within seconds and logs and reports the crash. |
| Bad update | Agent rolls back automatically to the previous build. |
| Hardware failure | Dashboard alerts us; a spare unit is swapped in. |
| Power cut | Inverter/UPS keeps the PC up long enough for a clean shutdown; the system boots straight back into the app. |

### 3.7 Commercial model this architecture supports

| Model | Client pays | Client owns | Our leverage |
|---|---|---|---|
| **A. Outright purchase + software subscription** | Full setup (room + PC + cameras) + monthly software/content fee | All hardware and the room | Software license, updates, content, support |
| **B. Split ownership** | Setup fee (room build, installation, calibration) + monthly tech fee | The room; we own PC and cameras | Hardware lease + software |
| **C. Revenue share** | Little or nothing upfront; we take a % of ticket sales | Provides the space | Everything; we carry the capex |

Model A is likely the easiest to sell. In every model the **software license** gives us control, because the system won't run without a valid license from our control plane.

---

## 4. Security

Security has to protect **two parties**:
- **The client:** their network, their premises, their customers' privacy.
- **Inhabit:** our software and IP, our servers, our revenue, our reputation.

### 4.1 Threat overview

| Threat | Who is hurt | Mitigation (section) |
|---|---|---|
| Attacker reaches the render PC from the internet | Client, us | 4.2 outbound-only, 4.4 VPN |
| Render PC used as a way into the client's network | Client | 4.2 network isolation |
| Stolen or copied Unreal build / IP | Us | 4.5 encryption, licensing |
| Malicious update pushed to all sites | Client, us | 4.3 signed builds |
| Compromised server controls all rooms | Client, us | 4.3, 4.6 |
| Client tampers with hardware/software, or runs unlicensed | Us | 4.5, 4.7 |
| Camera footage of visitors leaks | Client's customers, us (legal) | 4.8 privacy |
| Someone impersonates a site / fake heartbeats | Us | 4.3 device identity |

### 4.2 Network security (protects the client)
- **Outbound-only connections.** The PC connects out to our servers over TLS. **No inbound ports are opened** on the client's router. This is the single most important control.
- **Network isolation:** ask the client to put the render PC on its own VLAN or guest network, separate from their business systems. Document this as an installation requirement.
- **Host firewall:** Windows Firewall blocks all inbound traffic; outbound traffic is allowed only to our domains, the VPN and Windows Update.
- **No default or shared passwords** anywhere, which is the main cause of real-world IoT compromises.

### 4.3 Device identity and communication security
- **TLS everywhere** (HTTPS / WSS / MQTT over TLS on 8883). Never plain HTTP or unencrypted MQTT (1883).
- **Unique credentials per device:** each PC gets its own key or client certificate at provisioning. If one PC is compromised, revoke **only that device**.
- **Certificate pinning** (optional, recommended): the agent trusts only our server's certificate, which blocks interception.
- **Authorization scoping:** a device can read and write only its own data (e.g. `sites/site-07/*`). It can't see or control other sites.
- **Signed builds and commands:**
  - All builds and content packs are signed with an Inhabit private key kept **offline / in a secrets manager**, not on the API server.
  - The agent refuses anything that isn't signed. **Even if our server is hacked, an attacker can't push malware to rooms.**
  - Sensitive commands (e.g. remote shutdown, license revoke) can also be signed.
- **Replay protection:** commands carry timestamps or nonces so captured messages can't be resent.

### 4.4 Remote access security
- Remote support goes **only** through a private VPN (Tailscale/ZeroTier). Never expose RDP or VNC to the internet.
- **SSO + MFA** for every team member on the VPN and remote desktop tools.
- Access is **per person**, with no shared team accounts, and removed the same day someone leaves.
- Remote sessions are logged (who connected, when, to which site).
- Optional: the client gets a visible notice or approval prompt when our team connects.

### 4.5 Protecting our software and IP
- **Software licensing:** the app needs a valid, signed license token tied to the device's identity. Tokens are renewed periodically via the control plane.
- **Offline grace period:** e.g. 7–14 days without contact before the app goes into a restricted mode. This protects honest clients during outages while still enforcing payment.
- **Remote disable** for non-payment or contract breach (backed by the contract, see 4.9).
- **Build protection:** encrypted/packaged Unreal content (pak encryption), stripped debug symbols, no source or editor on site machines.
- **Disk encryption** (BitLocker) on render PCs so a stolen PC doesn't expose builds or keys.
- **Hardware binding:** the license is tied to device identity (TPM where available), so copying the disk to another machine doesn't work.

### 4.6 Control plane security (protects everything)
- **Admin dashboard:** SSO + MFA, role-based access (e.g. only senior staff can push to all sites).
- **Audit log** of every deployment, command and license change.
- **Secrets management:** keys and credentials kept in a secrets manager, never in code or repos.
- **Least privilege** for cloud accounts and services; separate staging and production.
- **Backups** of the database and builds, with restores tested regularly.
- **Dependency and OS patching** on servers; monitor for unusual activity.
- **Rate limiting and input validation** on all device-facing APIs.

### 4.7 Endpoint hardening (the render PC)
- Kiosk mode: boots straight into the app, no desktop, no browser, no USB auto-run.
- **No admin rights for the client.** BIOS/UEFI password; Secure Boot on; boot from USB disabled.
- Physically locked cabinet for the PC; tamper events (case open, unexpected reboots, USB insertions) logged and reported.
- Windows updates managed by us (scheduled outside business hours), not left to auto-reboot during sessions.
- Antivirus / Defender kept on and reporting.

### 4.8 Privacy and data protection (protects the client's customers)
- Tracking cameras are used **only for real-time head position**. **No video is recorded, stored or sent** off the PC by default. Only numeric tracking data is used in memory.
- Telemetry sent to us contains system health and anonymous usage counts, **no images and no personal data**.
- If any personal data is ever collected (bookings, photos, analytics), handle it in line with **India's Digital Personal Data Protection Act, 2023** and its rules: consent, purpose limitation, retention limits, breach notification.
- Put a short privacy notice in the room explaining the cameras.

### 4.9 Contractual safeguards (protects us)
SLAs aren't the focus, but a few written terms are still worth having:
- **Ownership:** who owns which hardware (depends on the commercial model).
- **License terms:** software is licensed, not sold; we may disable it for non-payment or misuse.
- **Acceptable use:** no tampering, reverse engineering or relocation without notice.
- **Liability for damage** caused by misuse.
- **Data/privacy responsibilities** of each party.

---

## 5. The IoT parallel

This architecture is essentially **IoT fleet management**. The "device" is a powerful PC instead of a small sensor, but the problems are the same: many remote devices, intermittent connectivity, central monitoring, remote commands, over-the-air (OTA) updates and device identity.

### 5.1 Concepts we can borrow

| IoT concept | How it applies to Inhabit |
|---|---|
| **Device provisioning** | Each PC gets a unique identity and credentials during installation. |
| **Device shadow / digital twin** | The server stores each site's *desired* state (version, content, settings); the agent brings the PC in line with it. A clean way to handle updates and config. |
| **Telemetry** | Regular health reports (FPS, temperatures, camera status). |
| **Commands / direct methods** | Restart, switch content, collect logs. |
| **OTA updates with rollback** | The update pipeline in Section 3.5. |
| **Edge computing** | Real-time work (rendering, tracking) stays on the device; the cloud only manages. |
| **MQTT** | Lightweight publish/subscribe protocol for persistent, instant two-way messaging. |

### 5.2 On IoT's security reputation
IoT has a poor security record, but that comes mostly from **implementation**, not the protocols: cheap devices with default passwords, firmware that's never patched, open inbound ports and unencrypted MQTT. Because of Section 4 (TLS, per-device credentials, outbound-only, signed updates, managed patching), Inhabit's design avoids these.

### 5.3 Platform options

| Option | Pros | Cons |
|---|---|---|
| **Custom: HTTPS API + agent** (recommended to start) | Simple, team already knows it, no vendor lock-in, cheap | We build the dashboard and OTA logic ourselves |
| **Hosted MQTT broker** (EMQX Cloud, HiveMQ Cloud) + custom backend | Instant two-way messaging, managed security, free/cheap tiers for small fleets | One more service to integrate |
| **AWS IoT Core** (+ Greengrass) | Mature device shadows, OTA jobs, fleet indexing, certificate management | AWS lock-in, learning curve |
| **Azure IoT Hub** | Similar to AWS, strong Windows support | Azure lock-in, learning curve |
| **Self-hosted** (EMQX/Mosquitto + ThingsBoard) | Open source, no per-message fees, full control | We operate and secure it ourselves |

**Not a fit:** Linux-focused IoT update tools such as Balena or Mender, because our render PCs run Windows (needed for Unreal and GPU drivers).

### 5.4 Other comparable patterns to study
- **Digital signage platforms:** central management of many remote screens, scheduled content, offline playback.
- **Location-based VR operators:** local high-end rendering with central content and operations.
- **Media servers used in live events and installations:** multi-display sync, show control, redundancy.
- **Remote monitoring and management (RMM) tools** used by IT teams: patching, monitoring and remote access across many PCs.

---

## 6. Roadmap

| Phase | Deliverable | Value |
|---|---|---|
| **0. Harden the appliance** | Kiosk-mode OS, auto-start, watchdog, BitLocker, firewall | Room recovers from crashes on its own |
| **1. See the fleet** | Agent heartbeat + telemetry, basic dashboard, WhatsApp/Telegram alerts | We know about problems before the client calls |
| **2. Reach the fleet** | VPN + remote desktop with MFA and per-person access | Fix most issues without travelling |
| **3. Update the fleet** | Signed builds, storage, OTA with rollback, staged rollouts | Ship features and fixes to every site safely |
| **4. Control the fleet** | Device certificates, licensing with offline grace, remote disable | Protect revenue and IP |
| **5. Scale** | Optional MQTT/WebSocket for instant commands, client portal, usage-based billing, analytics | Supports growth and new pricing models |

Phases 0–1 are the highest value per unit of effort and can start right away.

---

## 7. Open questions

1. Which commercial model (A/B/C) do we lead with? It decides who owns the hardware and what we have to enforce.
2. Custom backend vs. a cloud IoT platform for the first 10–20 sites?
3. What offline grace period is acceptable to clients?
4. What minimum internet connection should clients be required to have? (Only needed for updates and monitoring, not for operation.)
5. How many spare PCs and camera sets should we keep in stock, and where?
6. Will any feature ever need to record or upload camera data? If so, privacy design has to come first.

---

## 8. Glossary

| Term | Meaning |
|---|---|
| **Edge** | Hardware and software running at the client site. |
| **Control plane** | Our central servers that manage all sites. |
| **Agent** | Our background service on each PC that supervises the app and talks to the control plane. |
| **OTA** | Over-the-air: updating software remotely. |
| **Heartbeat** | A periodic "I'm alive + status" message from the agent. |
| **Device shadow / twin** | Server-side record of a device's desired and reported state. |
| **MQTT** | Lightweight publish/subscribe messaging protocol widely used in IoT. |
| **Kiosk mode** | OS locked to run a single application. |
| **Motion-to-photon latency** | Time between a head movement and the screen showing the updated image. |
