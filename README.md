# Rookery

Rookery is an app for an organization in which each person builds their own automations as apps by talking to an agent, uses them, and shares them with a group if they want.

The app is not built yet. This repository holds the design and the first proofs.

- Everything is an app, and every app is a [cordis](https://github.com/cordiverse/cordis) plugin.
- An app is a page, a [Skein](https://github.com/iRavenIO/Skein) flow, its own data and its connections.
- It runs on the person's machine, on Node and Electron, the same on Mac, Windows and Linux. Flows run locally through Skein.
- Sign-in, models, traces, each person's data and shared data come from an Odin server of the organization.
- A person's own apps move forward in git: one request is one commit, and every change can be undone.

## Read

- [The system design](docs/system-design.md), draft 5 of 28 December 2026. Its last section is a review of the draft itself.
- [The plan](docs/plan.md): seven phases, and [phase 1](docs/phase-1.md) in detail.
- [Phase 0](docs/phase-0.md): the proofs that ran, and [the research](docs/research/phase-0.md) before them.
- [Meetings that listen](docs/meetings.md): how Rookery follows a meeting with a Skein flow.
- [Where Rookery uses Odin](docs/odin-map.md): each repository of Odin, the routes Rookery calls, and what is missing.

## State

Design, and two proofs in `proofs/` that run. No release.

## Licence

Copyright 2026 iRaven. This repository is published so that it can be read. It is under the [PolyForm Strict License 1.0.0](LICENSE.md): any noncommercial purpose is permitted, and commercial use, distribution and changed versions are not.
