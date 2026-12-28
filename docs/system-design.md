# Rookery: system design

Draft 5, 28 December 2026. Written again from the start on the rules the owner settled that day. It replaces draft 4. Nothing here is built and nothing was run. Section 17 is a review of this draft.

## 1. What Rookery is

An app for an organization. Each person builds their own automations as apps by talking to an agent, uses them, and shares one with a group if they want. Everything is an app, and every app is a cordis plugin.

## 2. The rules

1. **Odin first.** Odin was made to give a harness everything it needs. What belongs to a product of Odin is asked of Odin, built there, and then used. Rookery builds no stand-in.
2. **A kernel of our own on cordis.** Host and Client are both cordis, and everything is a plugin. Nothing in this repository holds logic outside a plugin. Anything that is not Node is seen only through a plugin.
3. **One Host, anywhere.** The Host is one Node program without a window. It runs on the person's computer, or as a server of its own, or inside Odin's runner. It is the same program in each place.
4. **Mac, Windows and Linux, the same on each.** Nothing is built on what one system alone has.
5. **Skein is a tool of its own**, outside Odin. Rookery runs it the way a person runs it in a terminal.
6. **What Rookery asks of Odin is switched on by configuration** and changes nothing for an installation that leaves it off.
7. **Shared spaces and groups stay in the administrator's hands.** The administrator can delegate one group or one space to a person.
8. **Security is not a concern of the first version.** Section 17 says where this comes back.

## 3. The shape

```mermaid
flowchart TB
  subgraph clients[Clients: cordis in a browser engine]
    win[The window on the desktop]
    phone[A phone, as a web page]
  end
  subgraph host[Host: cordis on Node, one for each person]
    k[The kernel of Rookery]
    o[Thin plugins that call Odin]
    a[The person's apps]
    r[skein-runner]
  end
  skein[skein: a process for each run]
  prof[(The profile: one git repository)]
  subgraph odin[Odin of the organization]
    built[Heimdall, Huginn, Muninn, Saga, Odin]
    tocome[Vör, Forseti, Gleipnir, Brokkr, Einherjar, Bifröst, Dagr, Mímir, Norn, Kvasir]
  end
  win <-->|link| host
  phone <-->|link| host
  r --> skein
  host --- prof
  o --> built
  o -.->|when it works| tocome
  classDef main fill:#FF8A5C,stroke:#C4481A,color:#0C2029,stroke-width:2px
  class host main
```

Three kinds of thing, and no fourth:

1. **Odin** does the work of a platform: who a person is, models, data, traces, and each product that follows.
2. **The Host** is the person's harness: the agent, the person's apps, the flows.
3. **A Client** shows it. It never touches Node, a file or a process. It asks the Host.

## 4. What Odin does

Design 04 of the Odin workspace lists 86 capabilities of a harness and the product that owns each. [Where Rookery uses Odin](odin-map.md) follows it row by row and names the routes. For each product Rookery holds one thin plugin that calls it. The plugin is absent until the product works, and the app shows a thing only when its plugin is there.

Built today:

1. `odin`: sign-in, the person's token, the organization's name and look, its documents. Heimdall and Odin.
2. `odin.models`: every model call. Huginn. Rookery knows no provider, no price and no routing.
3. `odin.space`: the person's files, tables, search, memory, and everything Rookery itself keeps. Muninn.
4. `odin.traces`: what agents and flows did, the person's thumbs, the prompts of the agents. Saga.

To come, in the order Odin builds them:

5. `odin.ledger`: the record nobody can quietly change. Vör.
6. `odin.policy`: the organization's rules for tools and approvals. Forseti.
7. `odin.runs`: a closed place for a shell, code and a browser; a flow or a whole Host on a server. Gleipnir.
8. `odin.library`: skills, and apps shared with a group. Brokkr.
9. `odin.agents`: agents as profiles in three layers. Einherjar.
10. `odin.connections`: the person's accounts at outside services. Bifröst.
11. `odin.schedule`: runs on time and on an event. Dagr.
12. `odin.knowledge`: what a group knows together. Mímir.
13. `odin.improve`: memory and skills tidied, better profiles. Norn.
14. `odin.device-models`: models and speech on the device. Kvasir.

Sleipnir, Odin's own loop for an agent, is not in this list. Rookery has a loop of its own (section 5) and can later start a Sleipnir agent for work that needs no Host.

## 5. What Rookery is

Five groups of plugins. This is the whole kernel.

**1. Start and connect**

1. `shell`: the few lines that start cordis and load the profile. On a desktop it also opens the window. It holds no feature.
2. `profile`: reads the profile directory, loads its plugins, writes the person's changes back.
3. `link`: section 6.
4. `place`: says what this Host has where it runs (section 7).

**2. The loop**

1. `session-log`: an append-only log of every session. The messages a model sees are derived from it and never stored apart.
2. `agents`: an agent is a plugin. The kernel gives the parts as services and keeps a registry; an agent of any shape puts them together. One small agent ships with the core.
3. `context`: what goes into a turn, in one fixed order so the provider's cache holds, and how a long session is made short.
4. `tools`: a registry and one pipeline: before, run, after. A plugin adds a tool; `odin.policy` stands in the "before" when it is there.
5. `helpers`: a part of the work given to another agent with a context of its own.

**3. Making apps**

1. `creator`: how the agent writes an app or changes one, checks it and hands it to the manager.
2. `plugin-manager`: install, update, remove, switch on and off. It restores the profile when an install fails.
3. `git`: section 11.

**4. Flows**

1. `skein-runner`: section 9.

**5. The Client**

1. `layout`: the window, the top bar, the places where a plugin can put something.
2. `look`: Odin's design package (`@iraven/odin-ui`) with the ground of Rookery.
3. `home`: the tiles and the "Ask Rookery" bar.
4. `narrow`: the same pages in one column, for a phone.
5. The page half of each app.

The first apps (Chats, Flows, Files, Documents, Wiki, Memory, Plugins) are ordinary apps that ship with the core. They are made the way a person's app is made.

## 6. The link

The only way between a Client and a Host. It is a connection inside the app, between the window and the harness. It is not a service, it is not installed anywhere, and it has nothing to do with Odin's own gateway for models (Huginn): the Host calls Odin directly, with Odin's library.

1. **Calls.** A Client plugin calls a method of a Host service by name, with named arguments checked against a schema. A Host service says which methods a Client may call. Everything else is closed.
2. **Streams.** A call can answer with a stream: the words of a model, the lines of a run. Either side can cancel it.
3. **Events.** The Host sends the events a Client asked for. After a break the Client asks again from the last number it saw.
4. **Peers.** Every connection is a peer. A peer shows the person's token of Odin, and the Host checks that it is the same person. The window on the same computer is trusted without it.
5. **Transport.** A WebSocket. On the same computer it is bound to loopback. A phone reaches a desktop Host on an address the person chooses. A Host on a server is reached at the address the runner gives.

## 7. One Host, three places

```mermaid
flowchart LR
  prof[(Profile in the person's space, Muninn)]
  d[Host on the desktop]
  s[Host as a server of its own]
  g[Host in the runner of Odin]
  prof --- d
  prof --- s
  prof --- g
  lease{{One Host at a time holds the lease}}
  d -.- lease
  s -.- lease
  g -.- lease
```

1. **The same program.** Moving a person's harness to a server is starting the Host there. Nothing is translated and Odin does not need to understand it.
2. **The profile travels through Muninn.** The Host pushes the profile repository to the person's space and a Host that starts elsewhere fetches it.
3. **One Host at a time.** Two Hosts of one person would run the same flow twice. A Host takes a lease when it starts: a small file in the person's space, written with a commit that Muninn refuses when another was first. It renews the lease while it lives. A second Host starts only as a reader, or takes over when the lease has run out or the person says so.
4. **`place` says what is here.** On a desktop: the person's folders, local programs, a microphone, a window. On a server: none of these, but it stays on. A plugin names what it needs from the place, and waits where it is not there. An app that reads a local folder runs only on the desktop; an app that needs to stay on is better on the server.
5. **Sign-in.** On a desktop the shell opens the browser and gets the person's token. On a server the runner hands the Host a narrow token for that person.
6. **As a server of its own** the Host needs only Node, Python for Skein, and a folder. In the runner it needs what issue 15 of the Odin workspace lists: a long-lived run that sleeps when idle, a stable address, a folder that survives, and the person's limits.

## 8. An app

Two plugins and a Skein project in one directory.

```text
apps/<app-id>/
  app.yml        name, version, the version of its data, what it asks of the place and of Odin
  host/          the plugin for the Host: its data, its tools, its calls
  client/        the plugin for the Client: its page
  skein.toml     the Skein project of this app
  flows/         .skein files
  steps/         the steps of its flows, in Python
  config/        settings of drivers and services
  .runs/         what each run leaves; not in git
```

1. The page half talks only to its own host half, through the link. That is why the page opens on a phone and why the Host can be elsewhere.
2. An app without a flow has no `skein.toml`. An app without a page has no `client/`.
3. An app keeps its data in the person's space through `odin.space`: tables for rows, files for the rest. It names the version of its data.
4. The agent changes any part by request. Each request is one commit.
5. A step and a host half are code. They run with the person's rights.

## 9. The plugin `skein-runner`

One plugin. It does what a person does in a terminal, and nothing more.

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

1. **Location.** Every call names where the project is and where it runs. The directory is an app's own, or any directory the person points at, so a project that already exists runs unchanged. The place is `here`: the Host the plugin is in. Skein knows other places (`--on <instance>`); the runner of Odin becomes one when it works.
2. **A process for each command**: `skein … --json` in that directory. The plugin never imports the engine.
3. **Following a run.** Until Skein has a stream of events, the plugin follows `journal.jsonl` and `run.json` of the run.
4. **Waiting runs.** Skein has no server and resumes nothing by itself. The plugin starts a run with `--wait exit`, keeps the next check of each paused run, and calls `resume` when it is due and when the person answers. On a desktop this stops when the computer sleeps; on a server it does not.
5. **An environment for each project.** A managed Python and the packages of the project's lockfile, made once and reused. The person installs nothing.
6. **Secrets.** The person's token reaches the engine through its environment and is never written into the project.
7. **Windows.** Skein runs on macOS and Linux today. Rule 4 makes this the first thing to settle with Skein.

## 10. Three kinds of plugin

1. **Core.** The kernel, the thin plugins for Odin and the first apps, shipped in the signed build. A person can switch one off. Only a release of ours changes one.
2. **Mine.** What the agent made for this person, and the person's settings: look, layout, which plugins are on.
3. **Installed.** An app from the library at one exact version.

Rules:

1. A person's settings are never shared.
2. An app is shared. A change to the platform is not.
3. A change to the system prompt or the tools takes effect at the next session, so a conversation in progress keeps its cached prefix.
4. A request is met first with a setting, then with a skill, then with a flow, then with a new plugin. The agent does not write code where a setting will do.

## 11. Git under the profile

The profile directory is one git repository: the person's settings, the list of plugins with their versions, and `apps/`.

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

1. One request is one commit, with the person's words and the session in its message.
2. History only moves forward: undo is a revert commit.
3. Each state that started well gets a tag. **Last good** starts from the newest tag. **Safe mode** starts the core alone.
4. The repository is pushed to the person's space after each commit. That is what section 7 stands on.
5. Code goes back; data does not. Data changes only forward, and a revert across a version of the data is refused unless the older data is restored too.

## 12. What Rookery keeps in the person's space

One folder, `rookery/`, in the person's own space of Muninn.

1. `rookery/profile/`: the profile repository, as git bundles.
2. `rookery/sessions/<session>/`: the session log, in closed parts that never change.
3. `rookery/apps/<app-id>/`: the tables and files of each app.
4. `rookery/host.json`: the lease of section 7.

Nothing of a person is kept on a server of Rookery's own, because there is none.

## 13. Sharing

Sharing an app is Brokkr's work and begins when Brokkr works. Then:

1. An app is published as its directory at one full commit, for the groups the person is in.
2. Installing asks the person, because the host half and the steps run with the person's rights.
3. A person who changes an installed app gets a copy among their own. A newer original arrives as a merge they can refuse.

Until then a person's apps are their own.

## 14. A phone

The Client as a web page, connected to the person's Host. With a Host on the desktop it needs the desktop to be on and reachable. With a Host on a server it needs nothing else. It gets no notice while it is closed until Odin can send one.

## 15. The stages

Odin builds its services one after the other (`docs/plan-services.md` of its workspace). Rookery grows in the same order. A stage begins when its product passes its proof in Odin.

**Stage 0: Odin as it is built today.** It needs two additions: sign-in from a desktop program, and the same in `odin-js` (issues 3 and 13).

1. Sign in. See the organization's name and look.
2. Talk to an agent that uses the organization's models, with the file tools, web search and MCP servers that need no account.
3. Files, Documents, Wiki, Memory and tables in the person's own space.
4. Make an app by asking: a page, a flow, its data. Undo any change.
5. Run Skein flows on this computer.
6. Send traces with a key the person makes once. Keep the agents' prompts in Saga.
7. Open the app on a phone. Run the Host as a server of its own.

**With the additions to the built products**, each when it is done (issues 4 to 12, 18 and 38): People and asking to join a group; an app that writes for its group; rows many people write and the stream of changes, and with them Messages and a shared Board; notices; speech; a person's own traces in the app.

**Then one product at a time:**

1. Vör: the record of what agents did.
2. Forseti: the organization's rules for tools and approvals.
3. Gleipnir: a shell, code and a browser in a closed place; a flow that runs without the desktop; the person's Host in the runner.
4. Brokkr: skills, and sharing an app with a group.
5. Einherjar: agents as profiles of the organization, and an expert in a meeting.
6. Bifröst: the person's accounts at outside services, for the agent.
7. Dagr: runs on time and on an event.
8. Mímir: the shared knowledge of a group.
9. Norn: memory and skills tidied.
10. Kvasir: models and speech on the device.

One way to outside services exists before Bifröst and stays: a Skein flow reaches a service through its driver, with the settings of the Skein project.

## 16. What is asked of Odin and of Skein

1. Odin, the built products: issues 3 to 13, 18 and 38 of its workspace.
2. Odin, the products to come: issues 14 to 17 and 33 to 37, each tied to the research and design issue of its product (21 to 31).
3. Skein: issues 10 to 16 of its workspace.

## 17. Review of this draft

1. **Rookery is only as far as Odin.** Ten products are still to be built, one at a time. After stage 0 the app grows at Odin's pace. This is the cost of rule 1, and it buys one thing: nothing is built twice.
2. **Odin's order is not the order a team would wish.** Sharing an app comes with the fourth product and the agent reaching a tracker or a chat with the sixth. Whether Rookery's needs should move a product forward is the owner's to decide.
3. **Stage 0 has no rules from the organization and no closed place.** The agent writes files and an app's code with the person's rights. Rule 8 accepts this for now. It comes back with the first app shared outside a small team, and with the first Host on a server that is not the person's own.
4. **The lease is the only thing that keeps two Hosts apart.** It rests on Muninn refusing the second commit. A Host that loses its network keeps running flows it should have stopped; how long a lease lasts and what a Host does when it cannot renew is not designed.
5. **A Host on a server has no local folders.** An app that began on a desktop may not work there. `place` makes this visible; it does not solve it.
6. **cordis says its API is not stable**, and whether it runs unchanged in a browser was not tried.
7. **Skein does not run on Windows.** Rule 4 cannot be met until this is settled.
8. **An environment of Python for each app** costs disk and time.
9. **The loop is ours.** `agent`, `context`, `tools` and `session-log` are the largest piece of work in this repository, and no product of Odin shortens it.
10. **Nothing was run.** Every statement comes from reading source, OpenAPI files and documents.
11. **Open.** How an app's data is laid out in tables; whether a person's space is large enough for session logs; how a Client finds the address of a Host that moved.
