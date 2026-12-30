# NEXUS 2D, Retro Console & Game Recreation Studio

**Status:** Product architecture extension. The specifications below define intended capabilities; they do not claim that any engine, console SDK, emulator, console hardware, or build farm is connected or validated.

## Product objective

Extend NEXUS Creative Studio to generate, edit, port, test, and package 2D and 3D games across a broad, capability-checked engine registry. Include original homebrew development for classic consoles, initially Super Nintendo Entertainment System (SNES) and Nintendo 64 (N64).

A user should be able to describe a game, select a target engine or console (or ask NEXUS to recommend one), and receive an editable design brief, technical plan, project, source code, assets, tests, build artifacts, and a clear validation report.

"Any engine" means an extensible adapter architecture with a growing catalog—not a guarantee that every proprietary engine, console SDK, or undocumented tool can be automated. Each adapter must declare tested versions, available operations, licensing requirements, and confidence.

## 2D Game Studio

### 2D project types
- Platformers, metroidvanias, action/adventure, RPGs, tactics, strategy, puzzle, arcade, roguelike/roguelite, visual novels, rhythm, simulation, card/board, sports, and educational games.
- Pixel art, hand-drawn, vector, skeletal 2D, tile-based, isometric, parallax, top-down, side-scrolling, and hybrid 2D/3D presentation.
- Single-player, local multiplayer, online multiplayer, and asynchronous multiplayer where the selected engine and platform support them.

### 2D production pipeline
1. Convert natural-language requests into a versioned design brief and playable-scope proposal.
2. Define game loop, mechanics, controls, levels, progression, difficulty curve, UI flows, accessibility, save behavior, audio, and acceptance tests.
3. Create sprites, sprite sheets, tile sets, tile maps, backgrounds, character sheets, animation frames, VFX, UI, icons, and sound assets.
4. Generate state machines, movement/physics, collision layers, hitboxes, enemy AI, dialogue, inventory, quests, combat, menus, save/load, and game-specific systems.
5. Assemble scenes/rooms/levels, camera behavior, transitions, checkpoints, spawning, and procedural generation.
6. Import and validate assets; detect missing frames, inconsistent pivots, incorrect collision bounds, tile seams, texture filtering problems, and invalid references.
7. Run headless builds, unit tests, gameplay tests, simulated keyboard/controller/touch input, screenshots, frame-time checks, and regression suites.
8. Package platform builds with reproducible source and build instructions.

### Engine adapter registry
Initial adapters to evaluate and implement in priority order:
- **Godot:** native 2D scene/node, tilemap, animation, physics, UI, GDScript/C#, headless editor, import, test, and export workflows.
- **Unity:** 2D Renderer, sprites, Tilemaps, Animator, 2D physics, UI, C#, CLI, EditMode/PlayMode tests, and build workflows.
- **Defold:** Lua, collections, game objects, tile sources/maps, sprite animation, GUI, input, automated bundling, and supported target builds.
- **GameMaker:** GML, rooms, objects, sprites, sequences, tile sets, input, and build automation subject to supported CLI/licensing.
- **Unreal Engine:** Paper 2D and UMG where supported, Blueprints/C++, animation, input, packaging, and version-specific feature checks.
- **Custom/framework adapters:** SDL2/SDL3, LÖVE, Phaser, MonoGame, Pygame, and other requested frameworks after capability and license review.

The registry must be plugin-based. Each adapter reports engine/framework version, host requirements, project templates, import/export formats, test interfaces, supported platforms, license constraints, connection state, and last successful health check. Do not state that a target is supported until a reproducible test project has built successfully.

## Retro Console Lab

### Initial targets

**Super Nintendo Entertainment System (SNES)**
- Evaluate PVSnesLib as the primary open-source C development path, with the relevant 65C816 toolchain and assembly support.
- Create console-specific templates for startup, display modes, backgrounds, tiles, palettes, sprites/objects, controller input, audio, memory mapping, save support, and ROM layout.
- Include asset conversion and validation for console-compatible tile/palette formats, color limits, sprite/background constraints, memory budgets, and cartridge/ROM configuration.
- Produce a buildable homebrew ROM and source project; validate in a supported emulator and, when available, on real hardware through an authorized development setup.

**Nintendo 64 (N64)**
- Evaluate libdragon as the primary open-source SDK and toolchain.
- Create templates for startup, RDP graphics, 2D sprites and backgrounds, 3D scene rendering, controller input, audio, memory management, save data, and ROM packaging.
- Include geometry, texture, memory, frame-time, display-list, and audio budgets appropriate to the target.
- Validate using a suitable N64 development emulator and optionally compatible development cartridge/hardware. Hardware validation must be separately recorded from emulator validation.

### Retro target profiles
Each console profile must include:
- Exact hardware target and region/video assumptions where relevant.
- CPU, graphics, audio, memory, storage, input, and display constraints.
- SDK/toolchain versions, license notices, build flags, asset converters, and reproducible environment.
- Supported ROM/container formats and safe output handling.
- Emulator compatibility matrix, test ROMs, debugger/log support, and known emulator limitations.
- Hardware test instructions and evidence fields, without implying that hardware tests have occurred.
- Performance budgets, static analysis, memory-map checks, asset validation, and regression tests.

The first supported deliverables are original homebrew projects and authorized ports. NEXUS must not bundle commercial ROMs, BIOS files, copyrighted game assets, leaked SDKs, proprietary source code, or console keys. Do not bypass console security or copy protection.

## Game recreation, remakes, ports, and compatibility projects

NEXUS should distinguish four separate workflows:

1. **Inspired-by / genre recreation:** Build a new game using broad mechanics, genre conventions, or high-level design ideas while creating original code, characters, levels, art, music, names, dialogue, and story.
2. **Authorized remake:** Rebuild a game when the user has documented rights or permission for the relevant code, assets, music, trademarks, and distribution.
3. **Authorized port:** Adapt a user's own game or a properly licensed source project to another engine or console, preserving behavior while replacing platform-specific systems.
4. **Clean-room compatibility implementation:** Reimplement documented or lawfully observed behavior without copying proprietary source code or protected expressive content. Track the source of each requirement and keep implementation provenance.

Before a recreation job begins, NEXUS records the title/reference, target console, user's rights basis, permitted source materials, allowed assets, distribution intent, and excluded materials. If rights are unclear, NEXUS defaults to an original game with similar broad gameplay characteristics—not a copy of protected content. User-supplied ROMs or files do not by themselves establish permission to reproduce or distribute them.

For compatibility projects, NEXUS may implement original file parsers, data structures, and behavior based on lawful documentation and user-authorized materials. It must not extract or redistribute protected assets, source code, ROM contents, keys, or proprietary SDK materials without permission.

## Shared 2D/3D production architecture

- Keep a common project brief, dependency graph, asset catalog, provenance ledger, source-control history, task queue, approval system, and QA evidence model.
- Use engine-neutral gameplay specifications where practical, with engine-specific code generation and validation.
- Provide 2D asset pipelines (sprite slicing, atlas packing, palette reduction, tile deduplication, animation validation) alongside the existing 3D mesh/material/rig pipeline.
- Maintain separate build profiles for desktop, web, mobile, modern consoles, and retro consoles; never assume assets or code are portable without conversion and tests.
- Add reference-game analysis as a requirements aid only. References do not authorize copying protected expression.
- Provide project templates and reusable original systems; generated assets must have rights/provenance metadata.

## Security, cost, and approval gates

- Run generated scripts and builds only in isolated workers, never on the API host.
- Enforce project isolation, sandboxing, resource quotas, network egress allowlists, artifact scanning, timeouts, and reproducible build environments.
- Require policy checks and any required human approval before paid API calls, cloud/GPU provisioning, commercial SDK purchases, external publication, store submission, destructive overwrites, or legal/licensing commitments.
- Keep user-owned source projects immutable by default; work on versioned copies or branches.
- Log provider/model, SDK/toolchain, versions, prompts/brief revision, source hashes, costs, approvals, build results, and test evidence.
- Never claim a game is finished, console-compatible, or hardware-tested without the corresponding build and test evidence.

## New acceptance milestones

### 2D vertical slice
Generate a small original 2D game from a natural-language brief, import original assets, build for one selected modern platform, pass a defined gameplay test suite, and provide a playable artifact plus source.

### SNES vertical slice
Generate a small original homebrew game using the selected SNES toolchain, produce a ROM, run it in a documented compatible emulator, validate key hardware constraints, and provide source plus reproducible build instructions.

### N64 vertical slice
Generate a small original homebrew game using the selected N64 SDK, produce a ROM, run it in a documented compatible emulator, validate key performance/memory constraints, and provide source plus reproducible build instructions.

### Port/remake vertical slice
Port a small user-owned or properly licensed game to a second engine or target. Demonstrate behavior parity against a written test specification while documenting replaced systems and asset-rights provenance.

All milestones require successful CI, recorded toolchain versions, test logs, and human acceptance. Emulator success is not equivalent to real-console hardware validation.

## Implementation sequence
1. Extend contracts for game dimensions, genre, engine adapter, target console, rights basis, source-material permissions, asset types, input devices, and build profiles.
2. Add 2D asset metadata and import/validation services.
3. Implement Godot 2D as the first full 2D vertical-slice adapter; add Unity 2D next, then Defold/GameMaker/Unreal/custom frameworks by demand and testability.
4. Add the SNES PVSnesLib toolchain container and sample homebrew project; implement ROM build and emulator test automation.
5. Add the N64 libdragon toolchain container and sample homebrew project; implement ROM build and emulator test automation.
6. Add porting/recreation rights gates, clean-room provenance, and parity-test harness.
7. Integrate all targets into the common worker scheduler, asset store, approval ledger, and QA dashboard.
8. Publish a compatibility matrix based only on successful, repeatable build/test evidence.

## Current implementation status

This document is a scope extension only. The existing branch has early creative brief/job APIs, internal queue primitives, and a Meshy text-to-3D client. A continuously running worker, provider dispatch, asset storage, Blender processing, engine adapters, 2D pipelines, SNES/N64 toolchains, emulators, and end-to-end game builds remain outstanding. No retro-console or 2D build is claimed.
