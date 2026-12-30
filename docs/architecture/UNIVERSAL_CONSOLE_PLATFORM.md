# NEXUS Universal Console Platform

**Status:** Universal console coverage architecture. This is a target-platform registry and implementation strategy, not a claim that every console SDK is available, every device can be built for, or every target has been tested.

## Mission

NEXUS should support game development for the broadest practical range of game consoles, handhelds, and living-room platforms across generations. The system uses a universal target registry and isolated platform adapters rather than pretending one engine or SDK can build for every device.

"Every console" is a product ambition. Actual support is earned independently per platform, model, region, toolchain, and release path through lawful access and repeatable build/test evidence.

## Platform coverage map

The following is the intended discovery and prioritization catalogue. A family entry does not mean all revisions, regional variants, or models share one binary or toolchain.

### Nintendo home systems
- Nintendo Entertainment System / Famicom
- Super Nintendo / Super Famicom
- Nintendo 64
- GameCube
- Wii
- Wii U
- Nintendo Switch
- Nintendo Switch 2

### Nintendo handheld and hybrid systems
- Game Boy
- Game Boy Color
- Game Boy Advance
- Nintendo DS
- Nintendo 3DS family
- Switch family (also listed as home/hybrid)

### Sony home systems
- PlayStation (PS1)
- PlayStation 2
- PlayStation 3
- PlayStation 4
- PlayStation 5

### Sony handheld systems
- PlayStation Portable (PSP)
- PlayStation Vita

### Microsoft home systems
- Original Xbox
- Xbox 360
- Xbox One family
- Xbox Series X|S

### Sega systems
- SG-1000
- Master System / Mark III
- Mega Drive / Genesis
- Mega-CD / Sega CD
- 32X
- Saturn
- Dreamcast
- Game Gear

### Atari systems
- Atari 2600
- Atari 5200
- Atari 7800
- Atari Lynx
- Atari Jaguar

### Other notable console families
- NEC PC Engine / TurboGrafx-16 and CD variants
- SNK Neo Geo AES / MVS and Neo Geo CD
- 3DO Interactive Multiplayer
- Philips CD-i
- Commodore Amiga CD32
- Vectrex
- Intellivision
- ColecoVision
- Modern PC handhelds and console-like devices (Steam Deck, ROG Ally / Xbox handheld ecosystem, and compatible Linux/Windows handhelds)

### Scope notes
- The catalogue is deliberately broad but not exhaustive of every regional clone, microconsole, arcade board, plug-and-play device, or unreleased platform.
- Some systems have no practical public homebrew SDK, require specialized hardware, or are legally and technically unsuitable for automated builds. Those remain research-only or unsupported until a lawful route is documented.
- Modern closed platforms (Nintendo Switch/Switch 2, PlayStation 4/5, Xbox One/Series) require their own platform-holder approval, authorized SDK access, and platform-specific publishing/certification processes. Generic desktop builds do not establish console support.
- Platform generations can contain materially different hardware, SDKs, certification requirements, and APIs. Each distinct target receives its own profile and test evidence.

## Universal target adapter contract

Each console target must implement a versioned adapter contract with these capabilities, where available:

1. **Discovery:** platform ID, generation, model/revision, region, architecture, supported display modes, input devices, storage, audio, networking, and peripherals.
2. **Toolchain:** compiler/linker, SDK, libraries, headers, asset converters, packaging tools, debugger, emulator, and exact versions.
3. **Access control:** public/open SDK status, platform-holder registration status, NDA status, licensed SDK availability, devkit status, and user authorization evidence. Secrets remain in the server-side vault.
4. **Project generation:** platform starter project, build scripts, source layout, configuration, manifests, and reproducible container/VM image.
5. **Asset pipeline:** texture/sprite/model/audio/video formats, color/palette constraints, compression, atlas/tile layout, animation, geometry, memory placement, and platform-specific metadata.
6. **Runtime services:** graphics, input, audio, file I/O, save data, networking, achievements, commerce, suspend/resume, and platform services where licensed and supported.
7. **Build/package:** deterministic build, signed or encrypted packaging only through authorized official tools, artifact hashes, symbol files, and release metadata.
8. **Test:** static validation, unit/integration tests, emulator/simulator, remote test hardware, devkit tests, and retail hardware tests as distinct evidence classes.
9. **Certification:** compliance checklist, accessibility, privacy, performance, crash behavior, ratings metadata, store assets, and platform-holder submission status.
10. **Lifecycle:** supported SDK versions, deprecation dates, known issues, compatibility matrix, and last successful health check.

Adapter states:
- `research_only`
- `toolchain_available`
- `adapter_implemented`
- `emulator_build_verified`
- `devkit_build_verified`
- `retail_hardware_verified`
- `certification_ready`
- `published`

No state may be inferred from documentation alone. Each promotion requires an attached reproducible test record and authorized reviewer.

## Cross-generation game architecture

NEXUS should separate game logic from platform implementation through a portable core:
- Game rules, entities, state machines, progression, dialogue, and save schema.
- Platform abstraction for rendering, input, audio, storage, timing, and networking.
- Capability profiles to select 2D, 2.5D, or 3D rendering and degrade optional features gracefully.
- Per-target asset variants, resolution, color depth, palette, texture, geometry, audio, memory, CPU, and frame budgets.
- Deterministic simulation options for gameplay parity and reproducible tests.
- Engine adapters for Godot, Unity, Unreal, Defold, GameMaker, and custom SDK projects where supported.
- Native target adapters for homebrew and official console toolchains.

A portable project can share source and design intent, but each target still needs platform-specific code, assets, packaging, and QA. NEXUS must never claim one-click universal export without target-by-target validation.

## Modern closed-console workflow

For Switch/Switch 2, PlayStation 4/5, and Xbox console families:
1. Build and test the game on open desktop targets first.
2. Prepare platform-specific project metadata, performance budgets, input, save, network, accessibility, and compliance plans.
3. Guide the owner through the relevant platform-holder developer registration and NDA process.
4. Verify the owner's authorized developer status and licensed SDK/toolchain availability without collecting or exposing NDA material unnecessarily.
5. Connect only an approved local/remote dev environment, using least-privilege credentials.
6. Run console builds and devkit tests inside the authorized environment.
7. Prepare certification evidence and store submission materials.
8. Require explicit human approval for agreements, paid subscriptions, hardware purchases, publishing, and submission.

Official program entry points and current requirements must be rechecked before each project because eligibility and process can change:
- Nintendo Developer Portal: https://developer.nintendo.com/
- PlayStation Partners: https://partners.playstation.net/
- ID@Xbox / Xbox Developer: https://www.xbox.com/en-us/developers/id
- Microsoft GDK documentation: https://learn.microsoft.com/en-us/gaming/gdk/

NEXUS must not attempt to obtain restricted SDKs from unofficial mirrors or leaked archives. It must not bypass console security, DRM, signing, platform authentication, or certification.

## Retro and legacy console workflow

For systems with public homebrew toolchains, NEXUS can package reproducible build environments and create original homebrew games. Candidate starting points include:
- NES: cc65-based homebrew toolchains and established asset/build tools.
- SNES: PVSnesLib and documented 65C816 toolchains.
- Game Boy / Game Boy Color: GBDK and compatible open toolchains.
- Game Boy Advance: devkitARM/libgba-based workflows.
- Nintendo DS: devkitPro/libnds-based workflows.
- Nintendo 64: libdragon.
- Sega Mega Drive / Genesis: SGDK.
- PlayStation 1: PSn00bSDK.
- PSP: PSPDEV/PSPSDK.
- Dreamcast: KallistiOS.
- Other legacy targets: evaluate maintained, legally distributable toolchains one platform at a time.

These are candidates for evaluation, not all verified integrations. SDK availability, licenses, host requirements, toolchain maintenance, emulator compatibility, and real-hardware workflows must be confirmed before implementation.

## Emulation, compatibility, and game recreation

NEXUS distinguishes:
- **Emulator-assisted development:** run original homebrew or authorized builds in a lawful emulator, with emulator/version/configuration recorded.
- **Original homebrew:** create new games and assets for a target console.
- **Authorized port/remake:** adapt user-owned or properly licensed code and expressive content under documented permissions.
- **Clean-room compatibility work:** implement documented interfaces or file formats using lawful materials and original code.
- **Genre-inspired recreation:** reproduce broad mechanics or genre conventions with original expressive content.

A user-provided commercial ROM, disc image, cartridge dump, BIOS, SDK, or asset archive does not by itself prove rights to use, modify, distribute, or publish it. NEXUS must not include copyrighted commercial game assets, proprietary source, firmware, BIOS files, encryption keys, or restricted SDK material without the required rights and authorization. No DRM circumvention, unauthorized decryption, or bypass of console access controls.

## Execution infrastructure

- Maintain a separate immutable build image per target/toolchain version.
- Run build tools and generated scripts in isolated, disposable workers with no access to API-host secrets.
- Apply network egress allowlists, CPU/RAM/disk quotas, timeouts, process limits, and artifact scanning.
- Store source, build logs, ROM/package artifacts, symbols, hashes, screenshots, test reports, and toolchain manifests per project.
- Keep original source and user assets immutable; generated outputs are versioned.
- Require cost approval before paid services, devkits, commercial SDKs, cloud runners, or hardware purchases.
- Require owner approval before publishing, submitting to a store, signing agreements, or changing ownership/licensing terms.

## Acceptance ladder

For every target, acceptance must advance through separate evidence:
1. Adapter contract and capability declaration.
2. Toolchain installed from an authorized source.
3. Minimal hello-world project compiles reproducibly.
4. Original sample game builds.
5. Emulator/simulator boot and functional tests pass.
6. Devkit test passes, if a devkit route exists.
7. Retail hardware test passes, if legally and practically available.
8. Platform certification and publishing requirements are completed, if the target is a closed commercial platform.

Emulator success is never reported as physical-console success. A successful compile is never reported as a playable game. A playable homebrew ROM is never reported as store-certified.

## Delivery roadmap

1. Add the universal platform registry and adapter contracts to NEXUS creative schemas.
2. Add platform capability discovery and authorization/access status.
3. Establish common asset conversion and portable gameplay modules.
4. Deliver modern open targets first: Windows, Linux, macOS, web, Android, iOS where supported.
5. Deliver retro open-toolchain vertical slices: NES, Game Boy, GBA, SNES, Genesis, PS1, N64, DS, PSP, Dreamcast.
6. Add GameCube/Wii and remaining legacy systems only after toolchain and emulator feasibility review.
7. Add gated console integrations for Switch/Switch 2, PlayStation, and Xbox after the owner has appropriate developer approvals and SDK access.
8. Expand the matrix through measured demand and repeatable test automation.
9. Publish a live compatibility matrix that only lists verified states.

## Current status

This document defines architecture and target coverage. Existing NEXUS repository work includes early creative brief/job APIs, queue primitives, and a Meshy text-to-3D adapter. No universal console adapter, 2D engine integration, retro SDK container, official modern-console SDK connection, emulator farm, ROM pipeline, or physical console test has yet been implemented or verified.
