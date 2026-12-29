# Pi Roam: what it is and what Rookery learns from it

29 December 2026. The owner: Rookery cannot be built on Pi Roam; it is a source to learn design from, and our work is compared with it.

Read at `earendil-works/pi`, commit `d5c6ac0` (28 December 2026), MIT, Copyright Earendil Inc. Pi Roam is a public alpha since 21 December 2026. Paths below are in that repository.

**What was read:** the overview (`apps/roam/docs/pi-roam.md`), the first part of `plugins.md`, `base.md`, `apps.md`, `writing-plugins.md`, `things.md`, `harness.md`, `sessions.md`, `data.md`, `performance.md`; of the runtime's design (`packages/chord/docs/design.md`) sections 1, 2 and the first part of 3, 4, 21 and 22; the concepts of `packages/durable/README.md`. **Not read:** any source file, the tests, the Mac and Windows apps, Radius, `target-api.md` (11,000 lines). Nothing was run. Every finding here is what their documents say, not what their code was seen to do.

**Rule for using it:** ideas are learned, code is not copied. If a piece of code is ever taken, its MIT notice goes with it, and whether that fits Rookery's own licence is checked first.

## 1. What it is

Each person runs one server, "a Pi", on their own machine and reaches it from a browser on a desktop or a phone. Beyond a small base everything is a plugin: apps, kinds of things, the agents' tools and prompt, machines, model providers. People are invited into a Pi and get a role at a place. An agent in a session can write a plugin and load it without a restart.

Its size: about 110,000 lines of TypeScript in `apps/roam`, 87,000 in the runtime `packages/chord`, 38,000 in the agent loop `packages/durable`. Rookery's phase 1 is 3,500.

```mermaid
flowchart TB
  c[Pages and clients] -->|one WebSocket, a sign-in token| s[Server: one for each Pi]
  s -->|one IPC link for each| w1[Worker of session A]
  s --> w2[Worker of session B]
  w1 --- d1[(Its own store)]
  s --- ds[(The server's store)]
```

## 2. Where the two are alike, and where not

Alike: one server for each person; a Client that only shows; everything a plugin; a home with tiles; the agent writes plugins; a phone as a web page.

Not alike:

1. Pi Roam has no organization behind it. People, roles, data and model keys live in each Pi. Rookery puts these in Odin.
2. Pi Roam has no flows. Rookery runs Skein.
3. Its runtime is its own (`chord`). Rookery's is cordis, by the owner's rule.
4. Its desktop apps are native shells (Swift, .NET) around the web page. Rookery's is Electron.

## 3. Compared, challenge by challenge

Each part says what Pi Roam does, where Rookery stands, and what Rookery takes. "Takes" is a proposal for the design of the phase named; nothing here is built.

### 3.1 The connection between a page and the server

**Theirs** (`chord/docs/design.md` §3, §7, §22). A page never calls a method by name. It holds a **reference** to an object of a declared type; the reference carries the object's state, kept current by one `state` message for each commit, so a page never sees half a commit. One typed message schema; a protocol number in `hello`, and hosts of different numbers refuse each other, so a page reloads for a newer server. A failed call is handled like a dropped link, and references hold again by themselves. A binary codec, about 23 bytes for a streamed token.

**Ours** (phase 1). Calls by name with checked arguments, numbered events that a Client replays after a break, a protocol number in `hello`, an `ask` to the person.

**Takes.** (a) State that follows commits: a Client plugin should hold a piece of Host state and get every change of one commit together, in place of many events it must assemble. Phase 2, in the link. (b) "An error looks like a disconnect" as the one rule a Client plugin handles. (c) Not the object model itself: it is the heart of their runtime and would replace cordis.

### 3.2 Who is calling

**Theirs** (§4). The link stamps the principal; a caller's own data never sets it. A call that passes through the server to a worker arrives as the caller, so the worker gives what the caller is granted. The origin a page was admitted from is stamped the same way.

**Ours.** One secret for the window; any connected peer can answer any ask; events are not scoped to a peer (found in the review of phase 1).

**Takes.** Every call on the Host carries who made it, set by the link when the peer connected, and each service decides from that. Needed before a second person or a phone connects: phase 4, and rule 9 of the system design.

### 3.3 Places, things and roles

**Theirs** (`docs/things.md`, overview). Places form a tree: Global, workspaces, sessions. A thing (a document, instructions, a host, a sign-in to a provider) lives in a place and holds for everything below, where a place may override or disable it. Roles (Viewer, Participant, Editor, Admin) are given at a place or on a thing. What a role may do with a kind is that kind's "ticks". One store, one writer, and the permission check runs inside the commit, so a refused caller learns nothing about the target.

**Ours.** No such layer. Groups and roles are Heimdall's; shared data is Muninn's; rules are Forseti's.

**Takes.** The tree of places with "override here, disable here" as the model for settings inside a person's own Host: instructions, tools, the model, skills, set for everything and narrowed for one app or one session. Not the roles: who a person is and what a group may see stays in Odin.

### 3.4 What an agent has

**Theirs** (`docs/harness.md`, "The rule"). No plugin gives its tools to every session. Tools come in a **set** that sits at a place; a place switches single tools off, overrides the set or takes it out. What an agent has comes from where it sits; what it may do, from its role. A session's agents are Editor of their own session and at most Participant on what comes from above. Most tools sit behind "code mode": the agent calls `api("<namespace>")` to learn a namespace's tools instead of carrying every schema in its prompt.

**Ours** (phase 2, designed). A registry of tools and one pipeline: before, run, after.

**Takes.** (a) Tools in sets that a place switches. This is also where the organization's policy enters: Forseti's documents switch a set or a tool off, and the schema of the kind `rookery` that Rookery owes Forseti is a list of these switches. (b) Tools found when needed, not listed in every prompt; Brokkr's index gives name and description the same way. (c) An agent holds less than its person by default.

### 3.5 The agent's loop

**Theirs** (`packages/durable/README.md`). Every conversation, model turn and tool call is committed to storage before anything is shown. A run is tasks that save a checkpoint at each step; a restarted process continues from the last one, and a model request it died in counts as a failed attempt. One process for each session, with its own store and its own lock (`docs/base.md`). A worker's memory is a budget that benches hold (`docs/performance.md`).

**Ours.** An append-only session log; a turn in flight is closed as stopped at the next start; all sessions in the one Host process.

**Takes.** (a) Commit before show: an entry is in the log before the Client sees it. (b) A tool call as a recorded step with a start and an end, so a restart knows what ran and never repeats a tool that is not safe to repeat. Both are phase 2, in `session-log` and `tools`. (c) One process for each session is not taken now: it is the right answer once an agent runs code, and it comes back with phase 3.

### 3.6 Plugins: shape, loading, failure

**Theirs** (`docs/plugins.md`, design §21). A plugin is a folder with `plugin.json` and one file for each host it runs on: `server.ts` once as trusted code, `worker.ts` for each session as its agent, `web.tsx` for each tab as the person, found by file name. Its contract is a file of data that other plugins import. A plugin that fails is left out and reported; only a required one stops the start. A reload is asked for, never done on save, and is per plugin: new code that fails keeps the old code running, and a plugin that needs a kept one is kept too. Any plugin that is not required can be switched off without a restart.

**Ours.** A host plugin and a client plugin, loaded by the profile; cordis disposes a plugin and its effects.

**Takes.** (a) A contract file of data only, which both halves and other plugins import: phase 1 already has `packages/contract`; make it the rule for every app. (b) "Left out and reported, never fatal" for a person's own plugin, with the old version kept running when the new one fails. This is what `plugin-manager` promised with git; their staging step, which runs the new code's declarations before switching, is the better way to know. Phase 3. (c) Reload only when asked.

### 3.7 An app

**Theirs** (`docs/apps.md`). An app is page data; the server never reads it. Code that runs is a plugin. A place says which app it opens with.

**Ours** (draft 6). The shared form of an app is a page in Brokkr's `app.json`; a host half is the person's own.

**Takes.** Confirmation of that split, and one idea: an app is chosen by the place it shows (a project opens with the board, a group with its wiki), not only from the tiles.

### 3.8 Stored data that changes shape

**Theirs** (`docs/data.md`). Every table, document and kind has a version from the first release. A change is a new version with a migration and a test that opens the old store. A store whose recorded version does not match the code is refused, unread. A store newer than the code is refused. They aim for changes that need no version: a new table, an optional column.

**Ours.** `data.version` in `app.json`, and "a revert across a version of the data is refused".

**Takes.** The whole rule, for the session log and for an app's tables, before phase 3 lets an agent change an app's data: a version on each stored shape, a migration with a test on old data, and refusal in place of a guess.

### 3.9 How the agent learns the system

**Theirs** (overview, `writing-plugins.md`). The product's own documents ship inside it and the agent reads them with a tool, by section. Every plugin documents itself in a README. A recipe is a whole small plugin to copy ("I want the smallest plugin: a counter"). A new plugin starts from a command that writes a working one with its tests.

**Ours.** `creator`, not designed in detail.

**Takes.** All four, for phase 3: documents shipped for the agent and read by section, a README required of every plugin, recipes that are whole working apps, and a starter that already passes its tests. This is the cheapest of everything here and decides how well an agent builds apps.

### 3.10 Measured cost

**Theirs** (`docs/performance.md`). A cost that can be counted is a test; a time or a size is a bench with a budget. Tests count the work one action causes.

**Ours.** The plan asks for one fixed set of tasks to measure the loop.

**Takes.** A budget for the Host's memory with all sessions idle and for the time to the first word, held by a test, from phase 2.

## 4. Where Pi Roam is weak, and what that means for us

1. **No wall around a plugin's server code.** Their documents call it trusted code, and people who read the launch asked for a sandbox first. Rookery's host half has the same weakness (system design, section 17). Our answer is in Odin: code that runs is named by Brokkr and asked of the person, and work that must be closed runs in Gleipnir.
2. **Each Pi is an island.** No shared rules, cost or traces across an organization. This is Rookery's reason to exist.
3. **Size.** 235,000 lines by a funded team. Rookery does not match it; it takes the decisions and builds the small part it needs.

## 5. What this changes in Rookery

Nothing is changed in the system design by this file. These are the points to carry into the design of each phase:

1. Phase 2: commit before show; a tool call as a recorded step; tools in sets that a place switches, found when needed; state that follows commits on the link; a memory and first-word budget.
2. Before phase 2: each person has a profile of their own, and every call carries who made it.
3. Phase 3: contracts as data; a failing plugin is left out and the old one kept; versions and migrations for stored data; documents, recipes and a starter for the agent; an app opened by its place.
4. Before each phase the same parts of Pi Roam are read in their source, not only in their documents, with file and line.
