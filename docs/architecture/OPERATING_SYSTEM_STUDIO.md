# NEXUS Operating System Studio

**Status:** Architecture proposal; no operating-system build pipeline is implemented or validated by this document.

## Mission

Provide a rights-aware studio for designing, assembling, building, testing, and maintaining operating systems and OS distributions. The studio must support both customization of existing open-source operating systems and original operating-system research.

## Supported product families

1. **Linux distributions:** desktop, workstation, server, appliance, recovery, kiosk, gaming, and embedded images.
2. **Original kernels:** educational kernels and research systems, progressing from bootable prototypes to documented hardware support.
3. **Microkernel systems:** capability-based and message-passing architectures, with explicit isolation and driver boundaries.
4. **Real-time operating systems:** embedded and safety-oriented RTOS targets, subject to their own assurance and certification requirements.
5. **Android-derived systems:** AOSP-based builds for supported devices, with bootloader unlock, device tree, vendor binary, signing, and device certification requirements tracked independently.
6. **Embedded and IoT systems:** custom board images, boot firmware, secure update systems, and constrained-device runtimes.
7. **Virtual and cloud appliances:** reproducible VM images, cloud-init/configuration profiles, and immutable appliance images.
8. **Console and handheld system software:** only documented, authorized homebrew or licensed developer environments; no firmware, key, boot-chain, or access-control circumvention.

## OS Studio pipeline

1. **Intent and requirements:** user story, device class, target architecture, performance, security, UX, power, connectivity, accessibility, language, update, and support requirements.
2. **Architecture selection:** Linux distribution, BSD-derived system, AOSP, RTOS, microkernel, or original kernel. Explain tradeoffs and select a baseline.
3. **Source acquisition:** resolve upstream repository, immutable commit/tag, source archive, submodules, dependencies, and provenance.
4. **Rights and policy review:** SPDX license expression, license text, copyright notices, attribution, copyleft obligations, patents where stated, trademarks, source-offer duties, and redistribution restrictions.
5. **Hardware compatibility:** CPU/SoC, architecture, board, firmware, boot mode, device tree/ACPI, drivers, GPU, storage, networking, audio, and peripherals.
6. **Configuration:** kernel options, packages, services, init, filesystem, security profile, desktop/shell, locale, accessibility, and default apps.
7. **Reproducible build:** pinned toolchains, hermetic build environment, signed build manifest, SBOM, hashes, and provenance attestations.
8. **Image generation:** ISO, USB image, disk image, initramfs, root filesystem, OTA payload, recovery image, or device-specific package.
9. **Test and validation:** static analysis, unit/integration tests, boot tests in QEMU or other authorized emulator, hardware-in-loop tests, upgrade/rollback, security checks, and performance/power measurements.
10. **Release controls:** signing, release notes, update channel, rollback, vulnerability response, support window, and explicit human release approval.

## Architecture domains

- Boot and firmware interfaces: UEFI, BIOS/legacy where appropriate, U-Boot, coreboot, EDK II, and platform-specific boot flows.
- Kernel: Linux, BSD family, seL4, Zephyr, or original research kernel.
- Core userland: libc, init/service manager, shell, utilities, package manager, networking, logging, and storage.
- Drivers and hardware enablement: upstream-first; out-of-tree drivers isolated and tracked as maintenance risk.
- Graphics and desktop: DRM/KMS, Mesa, Wayland, compositors, desktop shell, display manager, accessibility.
- Application runtime: native packages, containers, Flatpak-like sandboxing, compatibility layers, and web runtime.
- Security: Secure Boot where supported, measured boot where supported, signed updates, least privilege, MAC policy, sandboxing, secrets handling, vulnerability scanning, and recovery.
- Distribution engineering: package recipes, repositories, mirrors, build caches, installer, image composition, update channels, and lifecycle policy.

## Build profiles and target architectures

Initial profiles to evaluate:
- x86_64 UEFI virtual machine
- AArch64 virtual machine
- Raspberry Pi-class ARM boards
- RISC-V virtual machine/development boards
- Generic embedded Linux image
- Android/AOSP device profile only after exact device support is documented

Each profile must declare boot firmware, CPU features, memory/storage minimums, drivers, kernel config, package set, image format, emulator/hardware test method, and known limitations.

## Source and repository integration policy

NEXUS must maintain an upstream source registry rather than blindly importing repositories.

For every upstream component, record:
- canonical repository URL and hosting platform
- owner/maintainer and upstream project name
- immutable commit SHA or signed release tag
- default branch only as discovery metadata, never as a reproducible dependency
- SPDX license identifier and exact license-file hash; if unknown, mark `license_review_required`
- copyright and attribution notices
- direct/transitive dependencies and submodules
- security policy, advisories, maintenance activity, release cadence, and archived status
- build instructions and supported architectures
- local patches, patch owner, rationale, and upstream submission status
- SBOM relationship, source hash, artifact hash, and provenance

### Intake states

- `discovered`
- `metadata_pending`
- `license_review_required`
- `security_review_required`
- `approved_for_evaluation`
- `approved_for_build`
- `integrated_upstream`
- `locally_patched`
- `blocked`
- `deprecated`

No repository is automatically approved because it is public, popular, or hosted on GitHub. Public visibility does not grant blanket redistribution or relicensing rights.

## Candidate upstream ecosystem

These are candidates for technical evaluation, not approved dependencies or completed integrations. Check the exact repository, release, license, security posture, and compatibility before use.

### OS kernels and complete systems
- Linux kernel — https://github.com/torvalds/linux
- FreeBSD — https://github.com/freebsd/freebsd-src
- OpenBSD — https://github.com/openbsd/src
- NetBSD — https://github.com/NetBSD/src
- Redox OS build system — https://github.com/redox-os/redox
- Redox kernel — https://github.com/redox-os/kernel
- seL4 microkernel — https://github.com/seL4/seL4
- SerenityOS — https://github.com/SerenityOS/serenity
- ReactOS — https://github.com/reactos/reactos
- xv6 teaching OS — https://github.com/mit-pdos/xv6-public
- Tock embedded OS — https://github.com/tock/tock
- Zephyr RTOS — https://github.com/zephyrproject-rtos/zephyr
- RT-Thread — https://github.com/RT-Thread/rt-thread

### Distribution and embedded build systems
- Buildroot — https://github.com/buildroot/buildroot
- Yocto Project / Poky — https://github.com/yoctoproject/poky
- OpenWrt — https://github.com/openwrt/openwrt
- AOSP — https://android.googlesource.com/platform/manifest
- Linux From Scratch — https://www.linuxfromscratch.org/
- Nixpkgs — https://github.com/NixOS/nixpkgs
- Alpine aports — https://gitlab.alpinelinux.org/alpine/aports

### Boot, firmware, and low-level platform components
- U-Boot — https://github.com/u-boot/u-boot
- EDK II — https://github.com/tianocore/edk2
- coreboot — https://github.com/coreboot/coreboot
- Limine bootloader — https://github.com/limine-bootloader/limine
- GNU GRUB — https://git.savannah.gnu.org/git/grub.git

### Userland, graphics, and system services
- systemd — https://github.com/systemd/systemd
- BusyBox — https://git.busybox.net/busybox/
- musl libc — https://git.musl-libc.org/cgit/musl/
- Mesa — https://gitlab.freedesktop.org/mesa/mesa
- Wayland — https://gitlab.freedesktop.org/wayland/wayland
- wlroots — https://gitlab.freedesktop.org/wlroots/wlroots
- KDE Plasma — https://invent.kde.org/plasma
- GNOME — https://gitlab.gnome.org/GNOME

### Console and game-system ecosystem
- libretro API — https://github.com/libretro/RetroArch
- devkitPro toolchains and libraries — https://github.com/devkitPro
- cc65 toolchain — https://github.com/cc65/cc65
- N64 libdragon SDK — https://github.com/DragonMinded/libdragon (repository was archived in October 2026; evaluate successor/community maintenance before adoption)

## Security and legal boundaries

- Never import leaked, stolen, or NDA-restricted SDKs or source code.
- Never extract or redistribute proprietary firmware, signing keys, certificates, ROMs, BIOS images, or vendor blobs without authorization.
- Do not bypass Secure Boot, DRM, console access controls, device locks, or platform-holder restrictions.
- Treat downloaded source, build scripts, compiler plugins, package recipes, and generated binaries as untrusted.
- Run builds in isolated workers with no default network egress, resource limits, read-only source mounts, disposable workspaces, artifact scanning, and explicit allowlisted downloads.
- Secrets must come from a dedicated secret manager at runtime; never commit them or store them in build logs.
- License obligations must be fulfilled before redistribution. GPL-family and other reciprocal licenses require particular attention to corresponding-source and offer obligations.
- Human approval is required before publishing images, signing releases, distributing firmware/device images, incurring paid infrastructure costs, or making legal/commercial commitments.

## Initial vertical slice

Recommended first milestone: create a reproducible x86_64 UEFI Linux-based NEXUS developer image using Buildroot or Yocto, boot it in QEMU, run automated smoke tests, generate an SBOM and build provenance, and publish no image until a human approves the release.

Second milestone: an AArch64 profile in QEMU, followed by one explicitly selected development board after hardware, firmware, and driver compatibility are verified.

Third milestone: an original educational kernel prototype in a VM, kept separate from the practical Linux distribution until its boot, memory, interrupt, storage, networking, and process model are independently validated.

## Acceptance criteria

- A clean checkout can reproduce the same declared source revisions and build inputs.
- Every included component has reviewed license and provenance metadata.
- The image boots in the declared emulator/VM profile.
- Automated tests verify boot completion, storage, networking, package integrity, update/rollback, and security defaults as applicable.
- Hardware compatibility claims cite actual device test evidence.
- SBOM, vulnerability scan, image hash, build logs, and test report are retained.
- Release and distribution require explicit human approval.

## Explicit non-claims

This architecture does not mean NEXUS currently builds an operating system, supports every device, has access to vendor SDKs, has imported any candidate repository, or has passed boot/hardware/security testing.
