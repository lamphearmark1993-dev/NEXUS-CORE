# NEXUS VPN Studio, Developer Lab, and AI Device Casting

## Product scope

Three independent modules share a device and network capability layer:

1. VPN Studio manages user-selected VPN profiles and native OS tunnel sessions.
2. Developer Lab provides experimental controls in isolated, disposable environments.
3. AI Screen & Device Casting presents NEXUS interfaces and user-approved media on compatible receivers.

The modules must not be coupled: disabling VPN must not disable casting; stopping a cast must not change VPN state; Developer Lab cannot change production security posture.

## VPN Studio

### Implementation strategy

Do not invent a new VPN cryptographic protocol. Build NEXUS-owned orchestration and user experience around the established WireGuard protocol and, where required, OpenVPN. The NEXUS self-hosted option provisions a controlled server endpoint; custom profiles import provider-generated configuration through an encrypted secret vault. Private keys, credentials, and complete config files must never be logged or returned by APIs.

Modes:
- **Use a provider:** supported provider's official app/API or an authorized WireGuard/OpenVPN configuration.
- **NEXUS self-hosted:** deploy and operate a WireGuard endpoint on infrastructure controlled by the user or NEXUS.
- **Custom from scratch:** create a WireGuard server/client deployment using the audited upstream implementation, with generated keys, peer management, endpoint provisioning, rotation, revocation, and recovery. This is original NEXUS orchestration, not new cryptography.
- **Bring your own endpoint:** user-supplied WireGuard or OpenVPN profile stored only in an encrypted secret store.

Controls:
- Global VPN on/off and per-profile enable/disable.
- Optional auto-connect, trusted-network rules, split tunneling, DNS policy, and kill switch.
- Show actual tunnel state, public egress IP only when explicitly requested, last handshake, endpoint, protocol, and connection errors.
- Never report connected based only on a requested toggle; require OS tunnel state and handshake evidence.
- Fail closed when kill switch is enabled and tunnel drops; provide an explicit user-authorized recovery path.
- Prevent simultaneous conflicting tunnel providers and explain routing conflicts.
- Do not route local casting discovery through the VPN by default; allow a user-controlled LAN exception with clear leak/privacy explanation.

### Provider adapters and free plans

Initial provider catalog: Proton VPN, Windscribe, PrivadoVPN, plus user-supplied WireGuard/OpenVPN endpoints. Free-tier limits, platform support, server locations, and account terms change; fetch current provider information before presenting availability. Do not scrape credentials or automate account creation. NEXUS does not claim to offer third-party free VPN capacity itself.

- Proton VPN: provider app supports WireGuard and other protocols on supported platforms; free-tier server selection and device limits apply. See provider documentation.
- Windscribe: free tier has a monthly data cap; current provider documentation describes 2 GB default or 10 GB after email confirmation.
- PrivadoVPN: free tier has a monthly allowance; verify current terms and platform support at connection time.
- NEXUS self-hosted WireGuard: software is open source, but hosting, bandwidth, IP addresses, and operations are not necessarily free.

Never describe a free VPN as anonymous or risk-free. Review provider ownership, logging policy, audits, jurisdiction, and business model. Do not promise anonymity or bypassing all blocks.

## Developer Lab

The user asked for unsafe options. NEXUS should expose an **Advanced / Unsafe-for-production** lab label for deliberate experiments, but never a global switch that disables essential protections.

Permitted lab controls:
- Experimental adapters and feature flags.
- Test certificates and mock identities.
- Fault injection, simulated network loss, latency, and test-data corruption.
- Fuzzing and security tests against local fixtures, owned systems, or explicitly authorized targets.
- Allowlisted test-network access from disposable VMs/containers.
- Reversible configuration overrides with snapshots and automatic expiry.

Hard boundaries:
- No production access, real customer data, uncontrolled public target scanning, credential theft, persistence, destructive payloads, or stealth/evasion features.
- No disabling audit logs, tenant isolation, authentication, or secret redaction.
- Each lab session is scoped, time-limited, auditable, and isolated. Network is disabled by default; allowlisting requires an explicit target scope and approval.
- Production builds ignore lab flags and reject lab-only settings.

## AI Screen & Device Casting

Support distinct protocols because screen mirroring and app-based media casting are not interchangeable:

- **Google Cast:** Android/web senders and Web Receiver/Android TV receiver; best first implementation for Chromecast and Google TV devices.
- **Miracast:** Wi-Fi Direct screen mirroring where both sender and receiver hardware/OS support it; support varies by Android manufacturer and Windows adapter.
- **AirPlay:** Apple devices and compatible receivers; licensing and platform entitlements may apply.
- **DLNA/UPnP:** media discovery/playback on compatible TVs, not a universal full-screen mirroring solution.
- **NEXUS Web Receiver:** browser-based paired display for smart TVs, computers, tablets, and other devices with a modern browser.
- **HDMI/USB-C wired display:** rely on OS display output; NEXUS provides a TV-optimized interface rather than replacing hardware display drivers.

Casting modes:
- Full-screen AI mirror (where protocol supports it).
- AI chat / voice companion.
- NEXUS dashboards and project workspaces.
- Approved media and presentations.
- Multi-device remote control with one authenticated controller and optional co-controller.

Privacy and safety:
- Pair receivers using a short-lived code or QR and authenticate the session.
- Default to excluding notifications, private messages, credentials, secrets, and sensitive project content.
- Require explicit opt-in for sensitive content, plus an authenticated paired receiver.
- Show a persistent casting indicator and one-tap stop control.
- Revoke pairing, expire sessions, and audit administrative changes without logging screen contents.
- Do not silently mirror a device or capture another person's screen.

## Platform roadmap

1. Android app: VPN state UI, Android VpnService adapter, Google Cast sender, receiver discovery, session pairing.
2. Android TV / Google TV: NEXUS receiver app and TV-optimized AI interface.
3. Web: Cast sender and paired Web Receiver; browser compatibility checks.
4. Windows: WireGuard service integration and Miracast/Google Cast handoff.
5. Linux: WireGuard/OpenVPN system integration and browser receiver.
6. Apple platforms: AirPlay-aware sender/receiver support subject to platform APIs and licensing.
7. Router/gateway: optional self-hosted WireGuard gateway and policy routing.

## Current implementation status

The current code adds validation contracts and tests for VPN profiles/toggles, isolated Developer Lab configuration, casting targets, and protected cast sessions. This is a contract foundation only. There is not yet a VPN daemon/client integration, provider authentication, key provisioning, tunnel state service, device discovery, Cast SDK, AirPlay/Miracast implementation, or receiver application. No VPN or casting connection is currently active.

## VPN control-plane implementation

The first server-side control-plane foundation is now present:

- `GET /v1/projects/:projectId/vpn/profiles` lists project-owned profile metadata. Secret references are never returned.
- `POST /v1/projects/:projectId/vpn/profiles` creates a profile, always initially disconnected and disabled regardless of client-supplied enabled flags.
- `POST /v1/projects/:projectId/vpn/profiles/:profileId/connection-requests` queues an idempotent request to enable or disable a profile. It returns HTTP 202 and the last observed actual state; it does not claim the tunnel changed.
- `database/migrations/007_vpn_control_plane.sql` stores profiles and connection requests with project-scoped foreign keys and queue indexes.
- All writes use project membership locks and audit events. Custom configurations must point to a `vault://` secret reference; raw private keys/configuration are not accepted by these APIs.

A trusted device agent is still required to claim queued commands, retrieve authorized secrets from the vault, invoke Android VpnService or a platform tunnel manager, and report verified OS tunnel state. No such worker or secret vault integration exists yet. The queue is therefore an intent/control-plane record, not a live VPN controller.
