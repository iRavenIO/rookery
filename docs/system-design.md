# Rookery: system design

Draft 3, 28 December 2026. It replaces draft 2. Draft 2 made Rookery a distribution of DeepSeek Harness; the owner decided for a kernel of our own, so the centre of the design changed. Nothing here is built and nothing was run. Section 18 is a review of this draft.

## 1. What Rookery is

An app for an organization. Each person builds their own automations as apps by talking to an agent, uses them, and shares one with a group if they want. Everything is an app, and every app is a cordis plugin.

## 2. Decisions

All settled by the owner on 28 December 2026.

1. **A kernel of our own on cordis.** No dependence on another harness. What other harnesses do well is taken as a pattern (section 16).
2. **Host and Client are both cordis, and everything is a plugin.** Nothing in this repository holds logic outside a plugin. Anything that is not Node is seen only through a plugin.
3. **Node, cordis and Electron on the person's computer. Odin stays Go and stays on the server.** What Rookery needs from Odin is added to Odin's own designs.
4. **Mac, Windows and Linux, the same on each.** Nothing is built on a model or a service that one system alone has.
5. **Skein stays a tool of its own.** Rookery runs it locally through one core plugin, the way a person runs it in a terminal.
6. **Every addition to Odin is switched on by configuration** and changes nothing for an installation that leaves it off.
7. **Shared spaces and groups stay in the administrator's hands.** The administrator can delegate one group or one space to a person.
8. **The harness runs on the desktop now** and must be movable to a server for each person later. A phone is a second Client of the same Host.
9. **Security is not a concern of the first version.** Section 18 says where this comes back.

## 3. The shape

```mermaid
flowchart TB
  subgraph desk[The person's computer]
    shell[Shell: starts Electron and cordis]
    subgraph host[Host: cordis on Node]
      kern[Kernel plugins]
      apph[App plugins, host half]
      run[skein-runner]
    end
    subgraph client[Client: cordis in the window]
      ui[Interface plugins]
      appc[App plugins, page half]
    end
    skein[skein, a process for each run]
    dir[(Profile: one git repository)]
  end
  phone[Phone: the same Client as a web page]
  odin[Odin server of the organization]
  client <-->|gateway| host
  phone <-->|gateway| host
  run --> skein
  host --> dir
  host <-->|sign-in, models, traces, data| odin
  shell --> host
  shell --> client
  classDef main fill:#FF8A5C,stroke:#C4481A,color:#0C2029,stroke-width:2px
  class host main
```

- **Shell.** A few lines that open the window, start a cordis context for the Host and load the profile. It holds no feature.
- **Host.** The harness: the agent, the tools, the data, the runs. It never draws.
- **Client.** The interface. It never touches Node, a file or a process. It asks the Host.
- **Gateway.** The only way between the two.

## 4. The gateway

One contract, used by the window, by a phone and later by a Client far from a Host on a server.

1. **Calls.** A Client plugin calls a method of a Host service by name, with named arguments that are checked against a schema on arrival. A Host service says which of its methods a Client may call; everything else is closed.
2. **Streams.** A call can answer with a stream (the words of a model, the lines of a run). A stream can be cancelled from either side.
3. **Events.** The Host sends events a Client has asked for. After a break the Client asks again from the last number it saw.
4. **Peers.** Every connection is a peer with an owner. The window on the same computer is the owner's. A phone becomes the owner's by signing in to Odin and showing the token to the Host.
5. **Transport.** A WebSocket. On the same computer it is bound to loopback. For a phone the Host listens on an address the person chooses (the local network, or a private network such as Tailscale). When the Host moves to a server, only the address changes.

## 5. The plugins of the kernel

Each line is one plugin, or a small group. A plugin gives a service, and names the services it needs; cordis starts it when they are there and stops it when one goes.

**The rule.** Odin was made to give a harness everything it needs. A plugin of the kernel is the local face of one product of Odin: it calls the product where the product is built, and does the work on this computer behind the same service where the product is only designed. [Where Rookery uses Odin](odin-map.md) names the product behind each plugin. The formats of a session and of a run are shared with Sleipnir, so that a run can move to a server.

**Host**

1. `profile`: reads the profile directory, loads its rows, writes the person's changes back.
2. `gateway`: section 4.
3. `odin`: sign-in from the desktop, the person's token, and one small service for each product of Odin: `odin.models` (Huginn), `odin.space` (Muninn), `odin.traces` (Saga), `odin.people` (Heimdall), `odin.notices`.
4. `session-log`: an append-only log of every session; the messages a model sees are derived from it and never stored apart.
5. `agent`: the loop of one turn: build the context, call the model, run the tools, go on.
6. `context`: what goes into a turn, and how a long session is made short.
7. `tools`: a registry and one pipeline: before, run, after. `approvals` stands in the "before".
8. `skills`, `memory`, `helpers` (a part of the work given to another agent), `schedule`, `agents` (profiles), `knowledge`, `curator`, `local-models`.
9. `plugin-manager`: install, update, remove, switch on and off; restores the profile when an install fails.
10. `creator`: the way the agent writes a plugin or an app, checks it and installs it.
11. `git`: section 9.
12. `skein-runner`: section 7.
13. `connections`: the person's accounts at outside services, used by tools (through MCP) and by flows (through Skein's drivers).
14. `library`: what can be installed, section 10.
15. `browser`: a page the agent can drive and the person can take over.

**Client**

1. `layout`: the window, the top bar, the places a plugin can put something.
2. `look`: the iRaven design system and the ground of Rookery.
3. `home`: the tiles and the "Ask Rookery" bar.
4. `chat`, `flows`, `plugins`, `library`, `people`, and the other first apps. Each is an ordinary app (section 6) that ships with the core.
5. `narrow`: the same pages in one column, for a phone.

## 6. An app

An app is two plugins and a Skein project in one directory.

```text
apps/<app-id>/
  app.yml        name, version, version of its data, the services and connections it asks for
  host/          the plugin for the Host: its data, its tools, its calls
  client/        the plugin for the Client: its page
  skein.toml     the Skein project of this app
  flows/         .skein files
  steps/         the steps of its flows, in Python
  config/        settings of drivers and services
  .runs/         what each run leaves; not in git
```

1. The page half talks only to its own host half, through the gateway. That is what lets the page open on a phone.
2. An app without a flow has no `skein.toml`. An app without a page has no `client/`. A background app is one with neither page nor tile.
3. The agent changes any of these by request. Each request is one commit (section 9).
4. A step is Python code. It runs with the person's rights.

## 7. The plugin `skein-runner`

One core plugin. It does what a person does in a terminal, and nothing more.

```ts
interface SkeinRunner {
  check(project: Location): Promise<Problems>
  run(project: Location, flow: string, inputs: Record<string, string>, opts?: RunOptions): Run
  resume(project: Location, run: string): Run
  answer(project: Location, run: string, line: string, value: string): Promise<void>
  show(project: Location, run: string): Promise<RunView>
  runs(project: Location, filter?: { status?: string }): Promise<RunRow[]>
  steps(project: Location): Promise<StepRow[]>
}
```

1. **Location.** Every call names where the project is and where it runs. The directory can be an app's own or any directory the person points at, so a project that already exists on the computer runs unchanged. The place is `here` today. Skein already knows other places (`--on <instance>`), so a server is a second value later and not a new design.
2. **A process for each command.** `skein … --json` in that directory. The plugin reads the answer and never imports the engine.
3. **Following a run.** Until Skein has a stream of events (issue 11 in its workspace) the plugin follows `journal.jsonl` and `run.json` of the run.
4. **Waiting runs.** Skein has no server, so nothing resumes by itself. The plugin starts a run with `--wait exit`, keeps the next check of each paused run, and calls `resume` when it is due and when the person answers.
5. **An environment for each project.** A managed Python and the packages of the project's lockfile, made once and reused. The person installs nothing.
6. **Secrets.** The person's token for Odin reaches the engine through its environment and is never written to a file of the project.
7. **Windows.** Skein runs on macOS and Linux today. Decision 4 makes this the first thing to settle with Skein (issue 13 in its workspace).

## 8. Three kinds of plugin

1. **Core.** The kernel and the first apps, shipped in the signed build. A person can switch one off. Only a release of ours changes one.
2. **Mine.** What the agent made for this person, and the person's own settings: look, layout, which plugins are on.
3. **Installed.** An app from the library at one exact version.

Rules:

1. A person's settings are never shared.
2. An app is shared. A change to the platform is not.
3. A change to the system prompt or the tools takes effect at the next session, so a conversation in progress keeps its cached prefix.
4. A request is met first with a setting, then with a skill, then with a flow, then with a new plugin. The agent does not write code where a setting will do.

## 9. Git under the profile

The profile directory is one git repository: the person's settings, the list of plugins with their versions, and `apps/` with everything the agent wrote.

```mermaid
sequenceDiagram
  participant P as Person
  participant A as Agent
  participant M as plugin-manager
  participant G as git
  P->>A: "add a page that lists my leads"
  A->>M: write, check and install
  alt installed
    M->>G: profile changed
    G->>G: commit with the person's words, tag as good
  else failed
    M->>M: restore the profile
  end
  P->>A: "undo that"
  A->>G: revert the commit
  G->>M: bring the running plugins in line with the files
```

1. One request is one commit, with the person's words, the session and the trace in its message.
2. History only moves forward: undo is a revert commit.
3. Each state that started well gets a tag. **Last good** starts from the newest tag. **Safe mode** starts the core alone.
4. The repository is pushed to the person's space in Odin, so a second device has it.
5. Code goes back; data does not. An app names the version of its data, data changes only forward, and a revert across a data version is refused unless the older data is restored too.

## 10. Sharing an app

1. An app is published as its directory at one full commit.
2. The library is an index the Host reads: which apps exist, for which groups, at which version, checked or not. Until Odin has a product for it, the index is a file in a shared space that the administrator writes.
3. Installing asks the person, because the host half and the steps run with the person's rights.
4. A person who changes an installed app gets a copy among their own. A newer original arrives as a merge they can refuse.

## 11. Models and speech

1. Models come from Odin (Huginn), under the person's limits. A flow can also use a small model that Skein serves beside the run.
2. Speech to text is a seam with providers as plugins: Odin when it has the door (issue 18 in Odin's workspace), or a local model that runs on all three systems. Nothing is built on a model of one system.
3. [Meetings that listen](meetings.md) uses this seam.

## 12. Connections

One list of the person's accounts at outside services. The agent reaches a service through an MCP server; a flow reaches it through a Skein driver; both take the token from `connections`. Tokens are kept on the person's computer in the first version and move to Odin when it has a product for them.

First by need: the tracker, the chat and the code host of a development team, and the mail and calendar of the organization. A personal WhatsApp account has no official way in; only the business platform does.

## 13. A phone

The Client as a web page, opened from the Host on the desktop. It needs the desktop to be on and reachable. It cannot listen to a meeting in the background, and it gets no notice while it is closed until Odin can send one.

## 14. What Odin lacks

The list is kept as issues 2 to 18 in the Odin workspace, each off by default.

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

11. **No gap for a first chat.** It answers on `/chat/completions`, `/messages` and `/responses`. Open rows of design 04 that this system will want later: choice of model by task, the provider's prompt cache, batch calls.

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

## 15. What Skein lacks

Issues 10 to 16 in the Skein workspace: a stream of events for a run, an answer from a person to a waiting line, a fixed way for a host to install and pin Skein (with Windows), bindings to Odin, and following a stream with a long loop.

## 16. What is taken from the harnesses that were read

As patterns. No package of another harness is a dependency. Where code under the MIT licence is copied, its notice goes with it.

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

From DeepSeek Harness in particular, which is built on cordis: the split of Host and Client with a typed gateway between them, the plugin manager that restores the profile after a failed install, and the way its agent offers to make an interface plugin.

## 17. Order of building

1. The shell, a Host and a Client, the gateway, and one page that calls one Host method.
2. `odin` with sign-in from the desktop and models; `agent`, `session-log`, `chat`. A person talks to a model.
3. `tools`, `approvals`, `context`.
4. `skein-runner` with the quickstart flow of Skein, seen line by line in `flows`.
5. `plugin-manager`, `git`, `creator`. The agent makes a small app and it can be undone.
6. `odin.space`: the profile and an app's data in Odin; a second device.
7. `library` and sharing with a group.
8. The narrow Client on a phone.
9. `connections`, then meetings.

Each step ends with something a person can use.

## 18. Review of this draft

1. **The kernel is a large piece of work.** Sections 4 and 5 name about twenty plugins before the first app. Another harness would have given most of them. This is the cost of decision 1, and the order of building is there to keep it visible.
2. **cordis says its API is not stable.** With a kernel of our own this reaches us directly. Its version must be pinned, and whether it runs unchanged in a browser must be tried first: DeepSeek Harness does it with a copy of cordis it keeps itself.
3. **Skein does not run on Windows.** It is the heart of an app, so decision 4 cannot be met until this is settled.
4. **An environment of Python for each app** costs disk and time. Ten apps are ten environments unless they are shared by lockfile.
5. **Shared code runs with the person's rights.** A step and a host half are code. Decision 9 puts this off; the first app shared outside a small team brings it back.
6. **The gateway on a local network** lets a phone in. Who may connect is settled only by the Odin token; this was not designed further.
7. **A phone depends on the desktop** until the Host can run on a server.
8. **Speech has no provider today.** Odin's door is not built and no local model was chosen or tried.
9. **Nothing was run.** Every statement about Skein, cordis and the other harnesses comes from reading their source and documents.
10. **Open.** How two devices of one person avoid running the same flow twice; how an app's data is laid out in Odin; the limits of a person's space for session logs.
