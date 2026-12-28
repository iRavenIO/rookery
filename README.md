# Rookery

Rookery is an app for an organization in which each person builds their own automations as apps by talking to an agent, uses them, and shares them with a group if they want.

Phase 1 is built: a person signs in to their organization's Odin with a key of their own, talks to its models, and finds the chats again. It was tested against a stand-in for Odin on Linux only. There is no installer and no release.

What Rookery is meant to be:

- Everything is an app, and every app is a [cordis](https://github.com/cordiverse/cordis) plugin.
- An app is a page, a [Skein](https://github.com/iRavenIO/Skein) flow, its own data and its connections.
- It runs on the person's machine, on Node and Electron, the same on Mac, Windows and Linux. Flows run locally through Skein.
- Sign-in, models, traces, each person's data and shared data come from an Odin server of the organization.
- A person's own apps move forward in git: one request is one commit, and every change can be undone.

## Read

- [The system design](docs/system-design.md), draft 5 of 28 December 2026. Its last section is a review of the draft itself.
- [The plan](docs/plan.md): seven phases, and [phase 1](docs/phase-1.md) in detail.
- [The report of phase 1](docs/phase-1-report.md): what works, where it differs from the design, and what is not done.
- [Phase 0](docs/phase-0.md): the proofs that ran, and [the research](docs/research/phase-0.md) before them.
- [Meetings that listen](docs/meetings.md): how Rookery follows a meeting with a Skein flow.
- [Where Rookery uses Odin](docs/odin-map.md): each repository of Odin, the routes Rookery calls, and what is missing.

## Run it

Node 22.18 or later.

```sh
npm install
npm start        # the app, in Electron
npm run host     # the Host alone; open the address it names in a browser
npm test         # types and unit tests
npm run e2e      # end to end, in Chrome and in Electron
```

`npm run e2e` looks for Chrome at `/usr/bin/google-chrome`; `CHROME` names another place. On Linux without a screen it needs `xvfb-run`.

## Where things are

- `packages/host/`: the plugins of the Host, one folder each.
- `packages/client/`: the plugins of the page, one folder each.
- `packages/contract/`: the types and schemas that both sides share.
- `profiles/default/`: which plugins are loaded on each side.
- `apps/desktop/`: the shell, which starts the Host, opens the window and keeps secrets in the keychain.
- `tests/`: the tests of the link, the end to end tests, and the stand-in for Odin.
- `vendor/`: Odin's design package, which is on no registry yet.
- `proofs/`: the two proofs of phase 0.

## Licence

Copyright 2026 iRaven. This repository is published so that it can be read. It is under the [PolyForm Strict License 1.0.0](LICENSE.md): any noncommercial purpose is permitted, and commercial use, distribution and changed versions are not.
