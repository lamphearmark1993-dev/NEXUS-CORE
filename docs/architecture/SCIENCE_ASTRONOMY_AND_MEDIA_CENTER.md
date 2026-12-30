# NEXUS Science & Astronomy Studio, Media Center, and Human-Guided Discovery

## Product goal

Create two integrated user-facing studios:

- **Science & Astronomy Studio:** an AI-assisted research, simulation, visualization, and software engineering environment spanning astronomy, astrophysics, orbital mechanics, Earth observation, heliophysics, radio astronomy, and space systems.
- **NEXUS Media Center:** a full-screen television, satellite receiver, internet radio, and lawful free-film experience. The AI helps users discover, organize, summarize public metadata, and control playback; the human remains in control of selection, account access, and rights-sensitive actions.

Both studios use NEXUS's shared capability registry, project workspaces, artifact provenance, permission system, sandbox workers, and approval gates.

## Science & Astronomy Studio

### Capability areas

1. Astronomy fundamentals: coordinate systems, time scales, units, ephemerides, catalogs, FITS, WCS, photometry, spectroscopy, statistics, and uncertainty propagation.
2. Solar and heliophysics: solar images, magnetograms, solar-wind data, flares, coronal mass ejections, and time-series analysis.
3. Planetary science: orbital mechanics, N-body dynamics, planetary surfaces, atmospheres, mission geometry, and small-body analysis.
4. Satellite and orbital analysis: TLE/OMM ingestion, orbit propagation, pass predictions, visibility, ground tracks, conjunction-screening research, and uncertainty display. No operational command uplink or satellite control in this initial scope.
5. Radio astronomy: signal-processing education, telescope data, spectral analysis, waterfall plots, calibration, and authorized SDR receiver integration.
6. Earth observation: geospatial rasters, remote-sensing data, image registration, terrain, and time-series change analysis.
7. Space visualization: interactive 2D/3D celestial maps, planetary systems, trajectories, spacecraft and mission visualizations.
8. Scientific software engineering: notebooks, reproducible pipelines, containerized toolchains, tests, documentation, benchmarks, and publication-ready reports.

### Candidate repositories and services for evaluation

These are candidate dependencies, not yet cloned, installed, approved, or integrated. Every source must pass the NEXUS capability-pack workflow: immutable revision, SPDX license verification, dependency/SBOM review, security review, sandbox evaluation, benchmark, attribution obligations, and human approval before integration.

| Capability | Candidate source | Intended use |
|---|---|---|
| Astronomy core | https://github.com/astropy/astropy | Units, coordinates, time, FITS, tables, modeling, statistics |
| Solar physics | https://github.com/sunpy/sunpy | Solar and heliophysics data access and analysis |
| Satellite/astronomy calculations | https://github.com/skyfielders/python-skyfield | Positions, timescales, stars, planets, Earth satellites |
| Planetary mission geometry | https://github.com/AndrewAnnex/SpiceyPy | Python wrapper for JPL NAIF SPICE toolkit |
| Orbital dynamics | https://github.com/hannorein/rebound | N-body dynamics and simulation |
| Planetarium | https://github.com/Stellarium/stellarium | Interactive sky visualization |
| 3D space visualization | https://github.com/OpenSpace/OpenSpace | Interactive space and Earth visualization |
| Image astrometry | https://github.com/dstndstn/astrometry.net | Astrometric plate solving |
| Scientific data analysis | https://github.com/Starlink/ast | Astronomy data formats and utilities |
| Scientific Python | https://github.com/scipy/scipy | Numerical methods, optimization, signal processing |
| Interactive notebooks | https://github.com/jupyter/notebook | Reproducible computational workspaces |
| Geospatial | https://github.com/rasterio/rasterio | Raster/geospatial data access |
| AI coding agent workflow | https://github.com/OpenHands/OpenHands | Human-approved software engineering agent workflows |
| AI agent observability | https://github.com/langfuse/langfuse | Tracing, evaluation, prompt/version management |
| Coding-agent quality | https://github.com/promptfoo/promptfoo | Prompt and agent evaluation/security testing |

Repository names and candidate status are discovery leads. Exact current default branches, maintainers, releases, licenses, supported Python/runtime versions, and transitive dependencies must be checked before use. A repository's public availability does not itself grant permission to redistribute or integrate every component.

### Scientific data sources

- NASA Open APIs and data catalog: https://api.nasa.gov/ and https://data.nasa.gov/
- JPL Solar System Dynamics / CNEOS APIs: https://ssd-api.jpl.nasa.gov/
- JPL Horizons: https://ssd.jpl.nasa.gov/horizons/
- NASA/JPL NAIF SPICE public software and mission kernels: https://naif.jpl.nasa.gov/naif/public.html
- NASA code catalog: https://code.nasa.gov/

Respect source rate limits, data-use terms, mission-specific attribution, version fields, and best-effort availability. Cache responsibly. Scientific outputs must show data source, epoch, coordinate frame, units, model assumptions, uncertainty, and software/data versions. AI-generated hypotheses are not established scientific findings; distinguish measured, computed, inferred, and speculative results.

### AI development workflow

The AI may:
- translate a human research goal into a project brief, requirements, experiment plan, and task graph;
- propose code, notebooks, visualizations, tests, and documentation;
- run approved code in disposable sandboxes with pinned dependencies and bounded CPU/GPU/memory/time;
- inspect test failures and propose fixes;
- compare simulation output against reference datasets and known benchmarks;
- create reproducible reports with citations, source hashes, environment lockfiles, and provenance.

Human gates:
- user approves project scope, external data access where needed, expensive compute, hardware access, publication, and release;
- no automatic claims of scientific discovery or mission readiness;
- no satellite command uplink, transmitter operation, spectrum interference, unauthorized interception, or control of spacecraft;
- radio reception/transmission features must comply with applicable spectrum, privacy, licensing, and equipment rules.

## NEXUS Media Center

### Full-screen experience

A 10-foot UI for Android TV/Google TV, Fire TV, compatible smart TVs, desktop, tablets, and phones:

- Live TV guide with channel categories, favorites, search, and now/next metadata.
- Full-screen video playback with subtitles, audio-track selection, aspect ratio, and accessibility controls.
- Satellite receiver input and authorized network tuner support.
- Internet radio directory, favorites, recently played, station metadata, and audio visualizer.
- Free-film discovery, collections, watchlists, year/genre/era filters, and rights/source labels.
- NEXUS AI voice/text control: “Find a free silent comedy from the 1920s,” “show public-domain science films,” “play jazz radio,” or “find a channel carrying a public live space feed.”
- Optional second-screen companion controls from phone/tablet.
- Human confirmation before opening external provider apps, account sign-in, subscriptions, rentals, purchases, downloads, or sharing.

### Television and satellite inputs

Support lawful, user-authorized sources:
- DVB-S/S2/S2X USB/PCIe/network tuners and vendor-supported receiver APIs where compatible.
- User-owned free-to-air receiver output or authorized network tuner.
- User-provided M3U/M3U8 and XMLTV/EPG sources where the user has rights to access and use the streams.
- Official broadcaster streams, public-service channels, and licensed FAST services.
- HDMI capture only where the source device and capture path permit it.

Do not bypass conditional access, encryption, DRM, subscription controls, geo-restrictions, or pay-TV entitlements. Do not scrape credentials, redistribute streams, or provide unauthorized IPTV playlists. NEXUS is a player/guide and does not itself grant a TV subscription or satellite reception rights. Satellite reception requires suitable antenna/LNB, tuner/receiver, cabling, line of sight, and lawful service/source access.

### Internet radio

Use Radio Browser as a candidate station metadata directory; its documentation describes a public-domain station metadata dataset and open API. Verify each stream's availability and station terms before playback or redistribution. Also support direct user-added station URLs and official broadcaster streams. The directory's metadata license does not automatically license the audio content.

Candidate:
- https://www.radio-browser.info/
- https://api.radio-browser.info/

### Free movies and older films

Build a rights-aware discovery catalog rather than a piracy search engine.

Preferred sources:
- Library of Congress National Screening Room: https://www.loc.gov/collections/national-screening-room/
- Internet Archive moving-image collections: https://archive.org/details/movies
- Official public-domain and open-license collections from museums, universities, archives, and rights holders.
- Licensed free/ad-supported services such as official Pluto TV, Tubi, and Plex apps/catalogs where supported in the user's region.

Rights handling:
- A film being old, available online, or labeled “free” does not automatically make it public domain.
- Check the exact film, version/restoration, soundtrack, territory, and stated rights/terms.
- Library of Congress notes that most of its National Screening Room films are free to use and reuse, but some are restricted or available only for educational purposes; assess the item-level rights statement.
- Internet Archive availability is not a blanket rights guarantee; use item metadata and rights evidence.
- Keep playback on the rights holder/archive/provider's official player or authorized stream. Do not remove DRM, circumvent access restrictions, or download/redistribute when not authorized.

AI discovery should present:
- title, year, creator/studio when known, runtime, language, genre, era;
- source/provider and exact official viewing link;
- rights confidence: public domain verified, openly licensed, provider-licensed stream, rights unclear;
- territory and availability limitations where known;
- reason for recommendation and a “why this is free” explanation.

When rights are unclear, label the item “rights not verified” and do not offer it as a downloadable free film. User selects the film and confirms playback.

## Architecture

Services:
- `media-catalog`: metadata normalization, provider/source connectors, provenance and rights records.
- `tv-guide`: channel metadata, EPG parsing, time-zone correctness, favorites.
- `playback-orchestrator`: device capability detection, stream selection, subtitles, audio, playback state; no DRM bypass.
- `radio-directory`: Radio Browser and official station connectors.
- `satellite-input`: hardware discovery and authorized tuner adapters.
- `science-workbench`: project notebooks, data connectors, environment manifests, job submissions.
- `science-adapters`: pinned astronomy/physics/geospatial packages behind capability manifests.
- `visualization-service`: 2D/3D rendering and export.
- `ai-human-loop`: recommendations and task proposals with explicit user approval and reversible actions.
- `provenance-ledger`: source URLs, timestamps, hashes, license/rights evidence, software versions, approvals, and artifact lineage.

All connectors are least-privilege and project-scoped. Treat channel metadata, film descriptions, code repositories, notebooks, data files, and model outputs as untrusted inputs. No arbitrary code from media sources is executed. Scientific jobs run in isolated workers; media playback is isolated from the coding environment.

## Implementation stages

1. Capability registry entries for astronomy, science data, media, TV, radio, and film sources; verify licenses and terms.
2. Science Workbench MVP: Astropy + Skyfield candidate adapters, JPL Horizons read-only connector, notebook sandbox, source/provenance records.
3. Media Center MVP: web/Android TV full-screen shell, authorized M3U/XMLTV support, radio directory, playback controls, favorites.
4. Film discovery MVP: Library of Congress and Internet Archive metadata connectors with item-level rights review and official playback links.
5. Satellite hardware: supported tuner inventory, driver/device discovery, user-owned receiver integration and authorized FTA workflows.
6. Add SunPy, SPICE, REBOUND, Stellarium/OpenSpace, astrometry and geospatial adapters after independent review.
7. Add AI-assisted project creation, test generation, visualizations, recommendations, and human approval workflows.
8. Cross-device casting and companion controls.

## What is not implemented yet

This document defines the target architecture and candidate sources only. It does not mean any repository has been cloned, licensed, installed, security-reviewed, benchmarked, or integrated. No astronomy workbench, NASA/JPL connector, TV tuner adapter, IPTV/EPG player, radio player, movie catalog, or full-screen media application is operational yet.
