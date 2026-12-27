# Rookery: system design

Draft 2, 28 December 2026. It replaces draft 1 after the source of nine harnesses was read. Nothing here is built. Section 12 is a review of this draft.

**In short.** Draft 1 designed a new kernel on cordis. Reading the source showed that DeepSeek Harness (MIT) already is that kernel, with a desktop app, a plugin manager, a market, and a mode in which the agent writes and installs interface plugins. Draft 2 therefore makes Rookery a distribution: the unchanged harness, plus bundles of our own that put Odin behind its seams, give it the iRaven look and a home screen, and keep a person's own plugins in git. This reaches a usable program in weeks and tests one part of Odin per bundle. The price is a dependency on a young project of another company.

## 1. Decisions the owner must take first

1. **Build on DeepSeek Harness, or write our own kernel on cordis?** This draft assumes the first. Section 11 says what changes with the second.
2. **Settled by the owner on 28 December: the app is Node, cordis and Electron; Odin stays Go and stays on the server.** Whatever Rookery needs from a service of Odin, built or only designed, is added to that product's design. Those services run on a server and are not part of this harness. So the desktop role that `docs/design/04-agent-harness.md` gave to Sleipnir's Go core passes to Rookery, and design 04 needs a line that says so.
3. **Settled with it: Rookery goes ahead** as a desktop app beside the four products of `docs/plan.md`, which needs the same kind of line there.
4. **Skein stays a tool outside Odin** (row 40 of design 04). Rookery calls it.
5. **Settled on 28 December: every addition to Odin is switched on by configuration.** It is off by default and changes nothing for an installation that leaves it off.
6. **Settled on 28 December: shared spaces and groups stay in the administrator's hands.** The administrator can delegate one group or one space to a person. People do not make groups themselves.

## 1a. What Rookery is

An app for an organization. Each person builds their own automations as apps by talking to an agent, uses them, and shares one with a group if they want. Everything is an app, and every app is a cordis plugin: nothing is outside that.

- **An app** is a page, a Skein flow, its own data, and its connections and permissions.
- **Skein runs locally.** The agent writes the flow, the person reads it, and Rookery runs it on the person's machine every time through the `skein` command. Rookery is meant to be the most important user of Skein. What Skein lacks for this is listed as issues in its workspace.
- **Members see each other** and the groups they are in, when the installation switches the directory on. They join a group by asking; the administrator, or the person the group was delegated to, accepts.

## 2. What was read

Source cloned on 28 December 2026. No program was run.

1. **DeepSeek Harness** `0.4.0-rc.1` (commit `a27af8b2`): the architecture document, the cordis primer, the safety and brand notes, the plugin manager, the extension packages, the note on creating plugins, part of the desktop note, and the opening of about twenty subsystem documents.
2. **cordis** (commit `5bca8c6`): the package list. Its use was read through DeepSeek Harness, which ships its own copy.
3. **Hermes Agent** (commit `7777b4ca`): the contributor rules, part of the architecture document, the curator and part of the board document.
4. **OpenClaw** (commit `15c311819`): the gateway architecture, the queue, the heartbeat migration.
5. **Codex, OpenCode, Pi, Goose, deepagents**: the layout of the repositories and their READMEs only.
6. **Claude Code** is closed. What is said of it comes from search results, as in the earlier study.
7. **Odin**: as listed in draft 1 (README, `state.md`, `plan.md`, designs 00, 04, 05, 08, `application-platform.md`, parts of specifications 40 and 50).

## 3. What the strong harnesses teach

1. **DeepSeek Harness: no privileged core.** The loop, the model adapter, the tools and the session log are plugins. A running program is a profile: ordered bundles of rows, then patches that replace a row by its id. `--dump-config` prints the tree. Boot fails if a row never starts.
2. **DeepSeek Harness: the log is the truth.** Whatever the model sees must be in the append-only session log. Chat, fork, resume, traces and the interface are projections of it. A stored session is never rewritten; a new format is written beside the old.
3. **DeepSeek Harness: a capability is a seam.** One service definition, one or more providers, one consumer. Swapping the provider moves the whole product: the same shell tools run locally, in a sandbox or over SSH. This is where Odin plugs in.
4. **DeepSeek Harness: the agent creates plugins, the manager installs them.** After an answer the agent may offer one card to create an interface plugin, in the right sidebar, as a page, or as a left-sidebar entry. A background agent builds it, the host checks the package and installs it into the profile. Undo removes it and keeps its files; Restore puts it back. An earlier design that defined plugins in memory was retired for this.
5. **DeepSeek Harness: installed code is trusted code.** Its own words: an installed plugin's host code runs in the process, outside the sandbox, and the project has had no security audit.
6. **Hermes: the core is a narrow waist.** A new ability is first an extension of existing code, then a command with a skill, then a plugin, and last a new core tool. A plugin that edits the core is refused.
7. **Hermes: the prompt cache is not to be broken.** Nothing changes the system prompt or the tools in the middle of a conversation except compaction. A change waits for the next session.
8. **Hermes: skills need a curator.** Skills the agent wrote go from active to stale after 14 days without use and to an archive after 30. Nothing is deleted. A skill can be pinned or locked. Merging skills with a model is off by default, and the first pass waits a full interval after installation.
9. **Hermes: a board instead of a swarm.** Named agents work together through a durable task board where every hand-over is a row, and each worker is its own process.
10. **OpenClaw: one gateway, one turn per session.** A message that arrives during a turn steers it, follows it, is collected, or interrupts it. Its heartbeat was removed and became an ordinary scheduled job, so draft 1's plan to copy the heartbeat is dropped.
11. **Codex: a rule that approval cannot pass.** A managed rule can demand a fresh human decision for a command even when automatic approval is on. Its source also has a module that verifies plugin archives against signing keys; it was not read further.
12. **Pi: commit before showing.** Its durable harness writes every turn and tool call to storage before anything is shown, so a crash loses nothing.

## 4. The corrected shape

```mermaid
flowchart TB
  subgraph Rookery desktop
    UI[Web client in Electron: slots, theme, pages]
    Host[Harness host: cordis, upstream bundles]
    subgraph Our bundles
      O[rookery-odin]
      L[rookery-look and rookery-home]
      G[rookery-git]
      S[rookery-skills-curator]
      F[rookery-flows]
    end
    Profile[(profile directory: a git repository)]
  end
  subgraph Odin
    Heimdall
    Huginn
    Saga
    Muninn
    Later[Brokkr, Forseti, Dagr, Gleipnir]
  end
  Skein[Skein service]
  UI <--> Host
  Host --- O
  Host --- L
  Host --- G
  Host --- S
  Host --- F
  G --- Profile
  O --> Heimdall
  O --> Huginn
  O --> Saga
  O --> Muninn
  O -.-> Later
  F --> Skein
```

Rookery is a profile of the harness with its own signed desktop build. The rule that keeps upgrades cheap: **no upstream package is changed.** Everything of ours is a bundle or a patch. An upgrade is a new upstream version and a run of our tests.

## 5. Our bundles

1. **`rookery-odin`.** One provider per seam:
   - sign-in through Heimdall, in place of the DeepSeek account;
   - a model adapter for Huginn;
   - a session store that keeps the log in the person's Muninn space;
   - a storage backend on Muninn for everything that is not a session;
   - traces to Saga through its OpenTelemetry route;
   - a skill provider and a plugin index read from Odin;
   - the memory verbs of Muninn as tools.
2. **`rookery-look`.** The iRaven theme registered through the theme service, our mark in place of the upstream artwork, and product analytics switched off (upstream reports interactions by default).
3. **`rookery-home`.** The home screen of the design canvas, as a left-sidebar entry with its page: date, what waits, the grid of places and apps, the ask bar.
4. **`rookery-git`.** Section 7.
5. **`rookery-skills-curator`.** Hermes's curator for skills the agent wrote, with a person's yes before a memory is kept.
6. **`rookery-flows`.** A place that writes, checks and runs Skein flows through Skein's API.
7. **Later:** policy from Forseti as permission presets; schedules from Dagr; a board on shared data.

## 6. Three kinds of plugin

1. **Core.** The upstream bundles and ours, shipped in the signed build. The plugin manager lists them and can switch a row off; it cannot edit them. Only a release of ours changes them.
2. **Mine.** Plugins the agent made for this person, and the person's patch (theme, layout, which rows are on). They live in the profile directory and nowhere else.
3. **Installed.** A bundle from the library at an exact version or commit.

Rules:

1. A person's patch is never shared. It holds only departures from the bundles, which is how upstream already writes it.
2. An app is shared as a bundle. Platform changes are not.
3. A change to the system prompt or the tools takes effect at the next session, so a conversation in progress keeps its cached prefix.
4. Under the ladder of Hermes: a request is met first with a setting, then with a skill, then with a new plugin. The agent does not write a plugin where a setting will do.

## 7. Git under the profile

The profile directory (`package.json`, `cordis.patch.yml`, `compatibility.json`, the lockfile and the plugins the agent wrote) is one git repository.

```mermaid
sequenceDiagram
  participant P as Person
  participant A as Agent
  participant M as Plugin manager
  participant G as rookery-git
  P->>A: "add a page that lists my leads"
  A->>M: build, check and install the bundle
  alt installed
    M->>G: profile changed
    G->>G: commit with the person's words, tag as good
  else failed
    M->>M: restore manifest and lockfile (upstream does this)
    G->>G: nothing to commit
  end
  P->>A: "undo that"
  A->>G: revert the commit
  G->>M: reconcile the profile with the files
```

1. `rookery-git` listens for a finished manager operation and commits. One request is one commit, with the person's words, the session and the trace in the message.
2. History only moves forward: undo is a revert commit.
3. Each state that booted gets a tag. **Last good** starts from the newest tag; **safe mode** starts the core bundles alone, without the person's patch and plugins. No such mode was found upstream, so it is ours to build.
4. The repository is pushed to the person's Muninn space so a second device has it.
5. Code goes back; data does not. An app names its data version, data changes are forward-only, and a revert across a data version is refused unless the older version of the data file is restored too.

## 8. Sharing an app

1. An app is published as a git repository at a full commit. Upstream already installs from a git address pinned to a 40-character commit and updates only to another exact commit.
2. The library is an index in the upstream market format, served from Odin. Brokkr becomes its home when it exists; until then it is a file in a shared Muninn space that members of the panel write.
3. Installing asks the person, as upstream does, because installed host code runs with the person's rights.
4. A person who changes an installed app gets a copy among their own plugins; a newer original arrives as a merge they can refuse.

## 9. What Odin lacks for this system

Each line below is an issue in the Odin workspace, written so that it is off by default (decision 5). The line "groups people make themselves" is replaced by delegated management of one group and one space (decision 6).

Checked on 28 December 2026 against specifications 10, 20, 30, 40 and 50, `questions.md`, `product-tasks.md`, designs 04 to 08 and the decisions of 23 and 24 December. Code was not read. Each line says what is there, what is missing, and what to add. The order is the order in which Rookery meets them.

**Heimdall**

1. **Sign-in from a desktop program.** Missing. A first-party client with a loopback redirect on any port was approved (question 29, 23 December, as RFC 8252 section 7.3) and is not built. `odin-js` signs in through web pages only.
2. **A person sees the other members.** Missing. `GET /heimdall/v1/users` and `GET /heimdall/v1/groups` need `heimdall.users.read`, a right of the panel. To add: a route that gives a signed-in person the display names of the members and groups they may see, and a setting that switches it off.
3. **Joining a group.** Designed, not built: a person applies and an administrator accepts (design 08, for `0.6.0`). 
4. **Delegated management of one group.** Missing. Only `heimdall.groups.write` changes who is in a group. To add: a right for one named group, given by the administrator, that adds and removes its members and nothing else.
5. **An agent with its own narrow token.** Missing (row 55 of design 04). A key that acts for a user exists for a server only. On the desktop the agent uses the person's token, so this can wait until agents run on a server.

**Muninn**

6. **An app writes shared data.** Missing, and the first thing a shared app needs. Users write a shared space by their groups, but an application marked `own_app` gets `403`. To add: a mark on a shared space that lets an `own_app` write where its user's group may write.
7. **Rows that many people write at once.** Designed and put off: `muninn rows` on rqlite (`application-platform.md` section 3; `plan.md` says not now). A table file is stored whole on every change and is meant for thousands of rows, not a stream of writes, so a chat or a busy board cannot live in one.
8. **Live changes.** There for spaces: `GET .../changes?after=` with `?wait=30`. Enough to keep devices in step. Not enough for a chat that should feel instant, and there is nowhere to say "this person is here now". To add later, with the rows: a stream, and presence that is never stored.
9. **The session log and a person's plugins.** No gap in the routes. The limits matter: 1 GB for a person's space by default, 256 MB a file, 100,000 files, 100 changes a commit. The log goes up as closed segments, and the default size will be too small for a heavy user.

**Saga**

10. **Steps of an agent and of a flow as traces.** Missing by decision F.29: no application gets `saga.ingest` until a score names the application that wrote it (F.30). Both are carded under "only for SUSU, not now". Until then Saga shows the model calls Huginn reports and nothing else.

**Huginn**

11. **No gap for a first chat.** It answers on `/chat/completions`, `/messages` and `/responses`, which the upstream adapters speak. Open rows of design 04 that this system will want later: choice of model by task, the provider's prompt cache, batch calls.

**Odin, the core**

12. **A notice for a person.** Missing. Events go to the installation's server by webhook, and reading them needs `odin.events.read`. An app cannot tell a person "this was shared with you" or "your flow finished". To add: a feed of notices for each person, written by products and by `own_app`s.
13. **Rules for everybody.** There: the documents of design 06 (on `main` since 27 December, with `0.6.0`), readable by every signed-in person. Rookery can take the organization's defaults from one until Forseti exists.

**Products with no code yet**

14. **Brokkr**, the library: versions of apps and skills, who may install which, a check before one runs. Needed to share with a group. Until then an index file in a shared space.
15. **Dagr and Gleipnir**, schedules and runs on a server. Without them an automation runs only while its owner's desktop is on. This is the largest hole in "people build their automations", and `plan.md` puts runs off.
16. **Bifröst**, connections to outside services with sealed tokens. Until then tokens stay on the desktop with MCP servers.
17. **Forseti**, policy by layer. Its first part is designed (design 05).

**Clients**

18. **`odin-js`.** It has modules for sign-in, spaces, models, traces and events. Only the sign-in was read: web pages only. The desktop sign-in of line 1 must land here.

## 10. Order of building

1. **Spike, two days.** Build the upstream desktop from source with a profile of ours. Point a model adapter at Huginn. Measure what a rebrand touches. This answers decision 1 with facts.
2. **`rookery-odin`, first half:** sign-in, models, traces. Tests Heimdall, Huginn, Saga.
3. **`rookery-look` and `rookery-home`.** The program looks like the design canvas.
4. **`rookery-git`.** Undo, last good, safe mode.
5. **`rookery-odin`, second half:** session store and storage on Muninn. A second device shows the same sessions.
6. **Skills, curator, memory.**
7. **The library and sharing.** Starts Brokkr.
8. **Flows with Skein. Then policy, schedules, shared data,** as Odin gets them.

## 11. If the answer to decision 1 is "our own kernel"

Sections 3, 6, 7, 8 and 9 stay. Section 5 becomes a list of everything upstream already has: the loop, prompt assembly, compaction, the tool pipeline, approvals, the sandbox, subagents, skills, the session store with its format migrations, the web client with slots and themes, the plugin manager, the market, the creator, the desktop shell with updates. Upstream is hundreds of packages. Reaching the first usable chat would take months, and Odin would be tested only after that.

## 12. Review of this draft

1. **Blocking: dependence on DeepSeek.** The harness is `0.4.0-rc.1`, calls itself experimental, and its session format is at its fourth version. A change upstream can break our bundles, and upstream can stop. The rule of section 4 limits the damage and does not remove it. The owner has said before that he prefers to write a thing himself over depending on one that must be kept up to date.
2. **No longer blocking: design 04 and `plan.md`.** The owner settled both (decisions 2 and 3). The two documents in the Odin workspace still say the opposite until they are changed.
3. **Major: the name and the look.** "DeepSeek Harness" is a registered trademark and may not be in a product name; "built on DeepSeek Harness" is allowed. How much of the interface carries the upstream brand, and what a clean rebrand costs, is not known until the spike.
4. **Major: security.** Upstream says it has had no audit, and an installed plugin runs as the person. For iRaven the honest position is that Rookery runs inside Aviary, and that is not designed here.
5. **Major: shared writes and trace scope** are unchanged from draft 1 (lines 3 and 5 of section 9).
6. **Major: the seams were read, not tried.** That Huginn, Muninn and Saga fit behind the upstream interfaces rests on their documents. The spike must prove the model adapter; the session store is the risky one, because Muninn replaces whole files and the log appends.
7. **Medium: the home screen against the upstream interface.** Upstream is a workspace with a sidebar and a chat. A launcher like the design canvas is one page in it, not the frame around it. Making it the frame may need more than a plugin.
8. **Medium: safe mode is not upstream.** A search of the boot, command-line and desktop documents found none. It must start a profile without the person's patch and plugins, and how the desktop shell offers it after a failed start is not designed.
9. **Medium: git beside the manager.** Upstream restores the manifest and lockfile itself after a failed install. A revert that changes those files behind the manager's back must go through the manager, or the two disagree. The exact call was not found.
10. **Medium: phones.** Upstream serves its interface to a browser, so a phone could reach a host over the network. That was not read and is not in this design.
11. **Thin reading.** Codex, OpenCode, Pi, Goose and deepagents were read at the level of their layout. Claude Code could not be read. A claim about them here is weaker than one about DeepSeek Harness or Hermes.
