# Rookery

Rookery is an app for an organization in which each person builds their own automations as apps by talking to an agent, uses them, and shares them with a group if they want.

Nothing is built yet. This repository holds the design.

- Everything is an app, and every app is a [cordis](https://github.com/cordiverse/cordis) plugin.
- An app is a page, a [Skein](https://github.com/iRavenIO/Skein) flow, its own data and its connections.
- It runs on the person's machine, on Node and Electron. Flows run locally through Skein.
- Sign-in, models, traces, each person's data and shared data come from an Odin server of the organization.
- A person's own apps move forward in git: one request is one commit, and every change can be undone.

## Read

- [The system design](docs/system-design.md), draft 2 of 28 December 2026. Its first section lists the decisions that are still open, and its last section is a review of the draft itself.
- [Meetings that listen](docs/meetings.md): how Rookery follows a meeting with a Skein flow.

## State

Design only. No code, no release.
