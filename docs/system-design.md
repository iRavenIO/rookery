# Rookery: system design

Draft 4, 28 December 2026. It replaces draft 3. The owner's rule changed the design from the ground: whatever belongs to a product of Odin is built in Odin first, finished there, and then used by Rookery. Rookery builds no stand-in of its own. So this draft starts from Odin and asks what is left for the app. Nothing here is built and nothing was run. Section 16 is a review of this draft.

## 1. What Rookery is

An app for an organization. Each person builds their own automations as apps by talking to an agent, uses them, and shares one with a group if they want. Everything is an app, and every app is a cordis plugin.

## 2. Decisions

All settled by the owner on 28 December 2026.

0. **Odin first.** Odin was made to give a harness everything it needs. What belongs to a product of Odin is asked of Odin, built there, and then used. Rookery waits for it and does not build a stand-in.
1. **A kernel of our own on cordis.** No dependence on another harness. What other harnesses do well is taken as a pattern (section 16).
2. **Host and Client are both cordis, and everything is a plugin.** Nothing in this repository holds logic outside a plugin. Anything that is not Node is seen only through a plugin.
3. **Node, cordis and Electron on the person's computer. Odin stays Go and stays on the server.** What Rookery needs from Odin is added to Odin's own designs.
4. **Mac, Windows and Linux, the same on each.** Nothing is built on a model or a service that one system alone has.
5. **Skein stays a tool of its own.** Rookery runs it locally through one core plugin, the way a person runs it in a terminal.
6. **Every addition to Odin is switched on by configuration** and changes nothing for an installation that leaves it off.
7. **Shared spaces and groups stay in the administrator's hands.** The administrator can delegate one group or one space to a person.
8. **The harness runs on the desktop now** and must be movable to a server for each person later. Moving means running the same Host, unchanged, on a server: as a server of its own, or inside Odin's runner (Gleipnir), which runs any program. A phone is a second Client of the same Host.
9. **Security is not a concern of the first version.** Section 16 says where this comes back.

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

## 5. What Odin does, and what is left for Rookery

Design 04 of the Odin workspace lists 86 capabilities of a harness and the product that owns each. [Where Rookery uses Odin](odin-map.md) follows that list row by row. In short:

**Done by Odin. Rookery holds only a thin plugin that calls it.**

1. Models, their choice, ceilings, caches, pictures and speech: Huginn. Plugin `odin.models`.
2. The person's files, tables, search, memory and the sessions themselves: Muninn. Plugin `odin.space`.
3. Traces, evaluations, prompts, the person's thumbs: Saga. Plugin `odin.traces`.
4. Sign-in, people, groups, a narrow token for an agent: Heimdall. Plugins `odin`, `odin.people`.
5. Settings of the organization and notices: Odin. Plugin `odin.notices`.
6. Policy, approvals as rules, guardrails: Forseti. Plugin `odin.policy`.
7. The unchangeable record of what was done: Vör. Plugin `odin.ledger`.
8. A closed place for a shell, code, a browser, and a flow that runs without the desktop: Gleipnir. Plugin `odin.runs`.
9. Skills, the library of apps, tools of the organization: Brokkr. Plugin `odin.library`.
10. Profiles of agents: Einherjar. Plugin `odin.agents`.
11. Connections to outside services: Bifröst. Plugin `odin.connections`.
12. Schedules and triggers: Dagr. Plugin `odin.schedule`.
13. Shared knowledge: Mímir. Plugin `odin.knowledge`.
14. Tidying memory, better profiles: Norn. Plugin `odin.improve`.
15. Models on the device: Kvasir. Plugin `odin.device-models`.

Each of these plugins is absent until its product works. The app shows the tile of a thing only when its plugin is there.

**Left for Rookery, because it is the desktop and nothing else can be.**

1. `shell`, `gateway`, `profile`: sections 3 and 4.
2. The Client: `layout`, `look` (Odin's design package), `home`, `narrow`, and the pages of the apps.
3. `agent`, `context`, `tools`, `session-log`: the loop. It is Rookery's own, in Node, on the desktop and on a server alike. Odin does not run it and does not need to understand it.
4. `plugin-manager`, `creator`, `git`: how a person's own apps are made, installed and undone on this computer.
5. `skein-runner`: section 7. Skein is outside Odin by the owner's word.

That is the whole kernel of Rookery: five groups.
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
2. The library is Brokkr. Sharing an app begins when Brokkr works. Before that, a person's apps are their own.
3. Installing asks the person, because the host half and the steps run with the person's rights.
4. A person who changes an installed app gets a copy among their own. A newer original arrives as a merge they can refuse.

## 11. Models and speech

1. Every model call goes to Huginn. Rookery knows no provider.
2. Speech to text is Huginn's, when it has the door. A model on the device is Kvasir's. Rookery builds neither.
3. [Meetings that listen](meetings.md) waits for one of the two.

## 12. Connections

Connections are Bifröst's. Until it works, the agent of Rookery has no account of the person at an outside service.

One way in exists outside Odin and stays: a Skein flow reaches a service through its driver, with the settings of the Skein project. That is Skein's own, so a flow can already talk to a tracker, a chat or a code host.

## 13. A phone

The Client as a web page, opened from the Host on the desktop. It needs the desktop to be on and reachable. It cannot listen to a meeting in the background, and it gets no notice while it is closed until Odin can send one.

## 14. The stages, in Odin's order

Odin builds its services one after the other (`docs/plan-services.md` of its workspace: Vör, Forseti, Gleipnir, Brokkr, Einherjar, Sleipnir, Bifröst, Dagr, Mímir, Norn, Kvasir). Rookery grows in the same order. A stage begins when its product passes its proof in Odin.

**Stage 0: Odin as it is built today, with two small additions.** Needs sign-in from a desktop program (issue 3) and the library `odin-js` for it (issue 13).

1. Sign in. See the organization's name and look.
2. Talk to an agent that uses the models of the organization, with the file tools, web search and MCP servers without OAuth.
3. Files, Documents, Wiki, Memory and tables in the person's own space; a second device stays in step.
4. Make an app by asking: a page, a flow, its data. Undo any change.
5. Run Skein flows on this computer.
6. Send traces with a key the person makes once. Keep prompts in Saga.
7. Open the app on a phone while the desktop is on.

**With the additions to the built products** (issues 4 to 12, 18, 38), each when it is done: People and asking to join a group; an app that writes for its group; rows many people write and the stream of changes, and with them Messages and a shared Board; notices; speech; a person's own traces in the app.

**Then, one product at a time:**

1. Vör: the record of what agents did on this computer.
2. Forseti: the organization's rules for tools and approvals.
3. Gleipnir: a shell, code and a browser in a closed place; a flow that runs without the desktop; and the person's Host itself on a server.
4. Brokkr: skills, and sharing an app with a group.
5. Einherjar: agents as profiles of the organization, and an expert in a meeting.
6. Sleipnir: agents that Odin itself runs on a server, for work that needs no desktop. Rookery's own Host moves to a server through Gleipnir, at step 3.
7. Bifröst: the person's accounts at outside services, for the agent.
8. Dagr: runs on time and on an event.
9. Mímir: the shared knowledge of a group.
10. Norn: memory and skills tidied.
11. Kvasir: models and speech on the device.

## 15. What is asked of Odin and of Skein

1. Odin, the built products: issues 3 to 13, 18 and 38 of its workspace.
2. Odin, the products to come: issues 14 to 17 and 33 to 37, each tied to the research and design issue of its product (21 to 31).
3. Skein: issues 10 to 16 of its workspace.

## 16. Review of this draft

1. **Rookery is only as far as Odin.** Eleven products are still to be built, one at a time. After stage 0 the app grows at Odin's pace and no faster. This is the cost of decision 0, and it buys one thing: nothing is built twice.
2. **The order of Odin is not the order a person would wish.** What a team asks for first is sharing an app (Brokkr, fourth) and the agent reaching Jira, Slack and mail (Bifröst, seventh). The order was set for Aviary and for the runner. Whether Rookery's needs should move a product forward is the owner's to decide.
3. **Stage 0 has no approvals from the organization and no closed place.** The agent writes files and an app's code on the person's computer with the person's rights, and a shell is not offered at all until Gleipnir. Decision 9 accepts this for now.
4. **A Host on a server is the same program.** The Host never draws and is reached only through the gateway, so it can run without a window. What it needs there: the profile from the person's space, an address for the gateway, and Skein in the same box. What it loses there: the person's local folders and local programs.
5. **cordis says its API is not stable**, and whether it runs unchanged in a browser was not tried.
6. **Skein does not run on Windows.** Decision 4 cannot be met until this is settled.
7. **An environment of Python for each app** costs disk and time.
8. **Shared code runs with the person's rights** once Brokkr allows sharing.
9. **Nothing was run.** Every statement comes from reading source, OpenAPI files and documents.
10. **Open.** How two devices of one person avoid running the same flow twice; how an app's data is laid out in Muninn; whether a person's space is large enough for session logs.
