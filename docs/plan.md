# The plan

28 December 2026. Seven phases. Phases 0 and 1 are done. Phases 2 to 4 need nothing new from Odin. Phases 5 and 6 move at Odin's pace. Each phase ends with something a person can use and a proof that it works.

Rules that hold in every phase:

1. An Electron app, cordis on both sides, and nothing but plugins.
2. What Odin or Skein owns is taken from them and never built here.
3. An agent is a plugin. The kernel gives the parts (the session log, model calls, tools, context, memory, helpers) as services, and an agent of any shape puts them together.
4. Before a part of the loop is written, the same part is read in two or three strong harnesses, and what was learned is written down with file and version. Pi Roam is read each time: it is the nearest to Rookery ([what was learned so far](research/pi-roam.md)).

## Phase 0: proofs

**For:** finding out early whether the base holds. By the owner's word these are the first work of phase 1 and not a phase that waits for a decision; the installation of Rookery's own Odin (repository `iraven-rookery`) goes beside them.

1. A Host and a Client, each a cordis context, with one plugin on each side and one call across the link. The Client runs in Electron's window and in a plain browser.
2. `skein-runner` runs the quickstart flow of Skein from Node and shows each line as it ends.
3. The same on Windows, to see how far Skein gets there.

**Proof:** three small programs that run. **Needs:** nothing.

## Phase 1: a person and a model

**For:** a person signs in to their organization's Odin and talks to a model.

Designed in [phase-1.md](phase-1.md).

**Needs from Odin:** nothing to begin (a person's own key works today). Sign-in through the browser needs issues 3 and 13.

## Phase 2: agents as plugins

**For:** an agent that does work, and a way to write another one.

0. Before anything else: one profile directory for each person, so nobody sees another person's chats (system design, section 12).

1. `tools`: the registry and the pipeline (before, run, after), with the file tools and web search.
2. `context`: the fixed order of a turn, counting, and making a long session short.
3. `helpers`: a part of the work in a context of its own.
4. `memory`: remember, recall, forget, through Muninn.
5. `odin.traces`: the steps of an agent in Saga, and the person's thumbs.
6. The contract of an agent plugin, with two agents that differ in shape to prove it.
7. A fixed set of tasks on which our loop and the open harnesses are measured side by side.

**Proof:** the agent finishes the task set; the measurements are written down. **Needs:** nothing new.

## Phase 3: apps

**For:** a person makes an app by asking, and undoes it.

1. `plugin-manager`, `git`, `creator`. Code is written by `agent-claude-code` or `agent-codex` through Aviary where that is possible (see below).
2. The contract of an app: the page in Brokkr's proposed form (`app.json`), an optional host half, and how it describes itself (its data, its actions as tools, what the person sees now), so any agent can work in any app.
3. `skein-runner` and the app Flows.
4. The first apps: Files, Documents, Wiki, Memory, Plugins.

**Proof:** a person asks for a small app with a page, a flow and a table, uses it, changes it, and goes back. **Needs from Skein:** issues 11 to 13.

## Phase 4: anywhere

**For:** the same harness on a second computer, on a server and on a phone.

1. The profile in the person's space, and the lease.
2. `place`, and a Host started as a server of its own. Odin's runner keeps no Host ([system design](system-design.md), section 7).
3. `narrow`: the Client in one column.

**Proof:** a session begun on a desktop is continued from a phone against a Host on a server. **Needs:** nothing new.

## Phase 5: with a group

**For:** people who work together. Each line begins when its addition to Odin is done.

1. People, and asking to join a group (issues 4 to 6).
2. An app that writes for its group (issue 7).
3. Messages and a shared Board (issues 8 and 9).
4. Notices (issue 12). A person's own traces in the app (issue 38). Speech (issue 18).

## Phase 6: the products of Odin, one at a time

In Odin's order: Vör, Forseti, Gleipnir, Brokkr, Einherjar, Bifröst, Dagr, then Mímir and Norn if their trials are won, and a model on the device after a design of its own. Each arrives as one thin plugin. What each gives, what it leaves out and how many days its own design counts are in sections 4 and 15 of [the system design](system-design.md).

Two things need no new product and can come earlier: a group's Wiki on shared spaces of Muninn, and the report that tidies a person's memory (4 days in Muninn).

## Coding work goes to Claude Code or Codex, through Aviary

The owner, 28 December 2026. Rookery does not try to be the best coding agent. When an app needs code written (a new plugin, a step of a flow), a plugin hands that work to the person's own Claude Code or Codex.

1. Two agent plugins, `agent-claude-code` and `agent-codex`. They are agents like any other (rule 3), and `creator` can choose one of them.
2. The agent runs in a closed place: Aviary's virtual machine on a Mac today, and a run of Gleipnir when it works. Gleipnir starts a harness by its recipe, which is Aviary's agent definition, and Claude Code is the one recipe tried in a pod so far.
3. **The person's key never enters that place.** It gets a placeholder. Aviary's gateway holds the real key outside and puts it into a request on its way out, after the policy allowed the request. This is how Aviary already works (`gateway/README.md` of the repository `aviary`).
4. The key is the person's own. It is sealed for that person, and only that person's runs can use it. Nobody else in the organization, and no other plugin, can read it or spend it.
5. The person signs in to Claude Code or Codex themselves. Rookery offers no sign-in page of its own for them and never sees the key.
6. Someone without such an account uses an API key through Huginn, with the same plugins.

Limits known today:

1. Aviary needs a Mac with Apple silicon. On Windows and Linux coding work waits for the runner, or uses the API key way with an agent of our own.
2. Before this is built, the terms of each provider for work done without a person at the keyboard must be read in full. Only summaries were read.

This comes with phase 3, where apps are made, on a Mac. On the runner it comes with Gleipnir in phase 6.

## The order can change

Phase 4 can come before phase 3 if a phone and a server matter more than making apps. Phases 0 to 2 cannot move: everything stands on them.
