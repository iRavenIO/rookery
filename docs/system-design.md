# Rookery: system design

Draft 6, 28 December 2026. It brings draft 5 in line with the designs of Odin's eleven services, as they stand in the Odin workspace at `cf5c804`, and with phase 1, which is built ([report](phase-1-report.md)). Of Odin's services only their designs exist; nothing in sections 4, 7, 8, 13 and 15 that names one of them was run. Section 17 is a review of this draft.

## 1. What Rookery is

An app for an organization. Each person builds their own automations as apps by talking to an agent, uses them, and shares one with a group if they want. Everything is an app, and every app is a cordis plugin.

## 2. The rules

1. **Odin first.** Odin was made to give a harness everything it needs. What belongs to a product of Odin is asked of Odin, built there, and then used. Rookery builds no stand-in.
2. **A kernel of our own on cordis.** Host and Client are both cordis, and everything is a plugin. Nothing in this repository holds logic outside a plugin. Anything that is not Node is seen only through a plugin.
3. **One Host, the same program in each place.** The Host is one Node program without a window. It runs on the person's computer or as a server of its own. Odin's runner does not keep a program that lives for weeks (section 7); work goes to the runner as runs.
4. **Mac, Windows and Linux, the same on each.** Nothing is built on what one system alone has.
5. **Skein is a tool of its own**, outside Odin. Rookery runs it the way a person runs it in a terminal.
6. **What Rookery asks of Odin is switched on by configuration** and changes nothing for an installation that leaves it off.
7. **Shared spaces and groups stay in the administrator's hands.** The administrator can delegate one group or one space to a person.
8. **Security is not a concern of the first version.** Section 17 says where this comes back.
9. **A person's chats, memory and apps are that person's alone.** No other person sees them, also not on the same computer (section 12).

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
    tocome[Vör, Forseti, Gleipnir, Brokkr, Einherjar, Sleipnir, Bifröst, Dagr, Mímir, Norn, Kvasir]
  end
  win <-->|link| host
  phone <-->|link| host
  r --> skein
  host --- prof
  o --> built
  o -.->|when it works| tocome
  host -.->|work as runs| tocome
  classDef main fill:#FF8A5C,stroke:#C4481A,color:#0C2029,stroke-width:2px
  class host main
```

Three kinds of thing, and no fourth:

1. **Odin** does the work of a platform: who a person is, models, data, traces, and each product that follows.
2. **The Host** is the person's harness: the agent, the person's apps, the flows.
3. **A Client** shows it. It never touches Node, a file or a process. It asks the Host.

## 4. What Odin does

Design 04 of the Odin workspace lists 86 capabilities of a harness and the product that owns each. [Where Rookery uses Odin](odin-map.md) names the routes of the built products. For each product Rookery holds one thin plugin. The plugin is absent until the product works, and the app shows a thing only when its plugin is there.

### Built today

1. `odin`: sign-in, the organization's name and look, its documents. Heimdall and Odin. Built in phase 1, with a person's own key.
2. `odin.models`: every model call. Huginn. Built in phase 1.
3. `odin.space`: the person's files, tables, search, memory, and everything Rookery itself keeps. Muninn.
4. `odin.traces`: what agents and flows did, the person's thumbs, the prompts of the agents. Saga.

### Designed, not built

Each line says what the design gives, how Rookery uses it, and what is not there. The file is `docs/design/services/<name>.md` of the Odin workspace.

5. **Forseti**, `odin.policy`. Forseti hands a signed-in person the policy documents that hold for them, merged and signed, with an expiry. The place of the work decides by itself with a library and without a call; Forseti is never asked at the moment of an action. So the "before" of the tool pipeline reads the held documents, and a question to the person is Rookery's own to ask and record (the link's `ask`). A kind of document for Rookery is not in Forseti's first release: it waits for a schema from us (request R1 of that design: for each key its type, its list rule and which of two values is stricter). Until then Rookery reads one document of the installation, which works today (`GET /odin/v1/documents/{name}`). After an answer expires a device goes on under the last rules, marked.
6. **Gleipnir**, `odin.runs`. A folder and one piece of work go in, the changes and a record come out. The work is a program, an agent named by a recipe (Claude Code, Codex, any harness), or a workflow of Skein. Rookery calls its API with the person's token. The box reaches only its gateway, and no key enters it. A run that waits for a person ends as paused and one new run resumes it. Whoever starts a run brings the bundles of Brokkr in the folder. What it does not give: a box that stays up for a person (section 7).
7. **Brokkr**, `odin.library`. Skills, plugins and apps as versions that never change, named by the digest of their files, checked by a second person, visible to groups. A client on the device syncs a signed index, keeps a store with one folder for each digest, checks a folder at each placing, and asks the person before anything that runs is placed. A lock file names what a project uses. Section 13 says how an app of Rookery fits its form.
8. **Einherjar**, `odin.agents`. Not a service. A profile is a folder of two plain files, carried by Brokkr like a skill: what the agent is told, the model and the limits it asks for, and its skills, plugins and apps by digest. A library in `odin-js` checks a profile and merges three layers (company, profile, person). The person's layer stays with the person, so this works offline. A profile never decides a right. In Rookery an agent is a plugin (its shape, in code) that runs a profile (its definition, as data).
9. **Bifröst**, `odin.connections`. The person's accounts at outside services. Bifröst keeps the tokens sealed and makes the outside calls itself, so a token never reaches Rookery, a model or a log. Granting a connection and saying yes to a write happen in the portal, in a browser: Rookery sends the person there and afterwards calls inside the grants that name it. Release 1 reads at MCP servers with OAuth and at GitHub.
10. **Dagr**, `odin.schedule`. Starts a run when a time comes or an event arrives, with a ceiling in money for each run. It hands the start to Sleipnir or Gleipnir and never to a person's Host. So a flow that must run while the desktop is off is a run of Gleipnir that Dagr starts. Release 1 holds the organization's schedules; a person's own schedules wait for a credential of Heimdall.
11. **Mímir**, `odin.knowledge`. The service is built only if a trial is won. Its design answers Rookery's need without it: a group's Wiki stands on shared spaces of Muninn with search by words and meaning, which exists. One call searches one space. An app never writes a shared space (issue 7 stays open).
12. **Norn**, `odin.improve`. The service is built only if a trial is won. For memory a small step in Muninn stands alone (4 days, not published as issues): a report of items that say the same, are expired or were not recalled for long. Rookery shows it and applies what the person accepts, with calls that exist. Only the person approves a change of their own memory. Where a skill lives that a person's agent wrote is not decided.
13. **Vör**, `odin.ledger`. Takes sealed records of devices and runs. Its first client is Aviary; other senders come in its fourth release. The records of a desktop harness (issue 36) are not answered in its design.
14. **A model on the person's computer**, `odin.device-models`. Not Kvasir. The design names it a small program from Huginn's repository, a door on the loopback address that speaks Huginn's routes and holds a signed list of the models this person may use on this device, with a model server behind it (llama.cpp's was read). A name can be `device_only` and then never leaves the device. Rookery starts, updates and stops the two programs, and `odin.models` calls the door when it is there. It needs a design of its own in Odin before any issue.

**Sleipnir** is Odin's loop for an agent: a Go library, a command and a service. Its design says that Rookery's Host is Rookery's own and that Sleipnir builds no desktop. Rookery does not call it.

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
5. **Transport.** A WebSocket. On the same computer it is bound to loopback. A phone reaches a desktop Host on an address the person chooses, and a Host on a server at that server's address.

## 7. Where a Host runs, and where work runs

```mermaid
flowchart LR
  prof[(Profile in the person's space, Muninn)]
  d[Host on the desktop]
  s[Host as a server of its own]
  g[Runs in Odin's runner: a flow, a coding agent, a program]
  prof --- d
  prof --- s
  d -->|a folder in, the changes out| g
  s -->|a folder in, the changes out| g
  lease{{One Host at a time holds the lease}}
  d -.- lease
  s -.- lease
```

1. **Two places for a Host.** The person's computer, or a server of its own: a machine with Node, Python for Skein, and a folder. It is the same program.
2. **The runner is for work, not for the Host.** Draft 5 put a person's Host into Odin's runner, and issue 15 of the Odin workspace asked for it. Gleipnir's design leaves out a box that people live in: no forwarded port, and a box that lives for weeks collects keys and state. So the Host stays where it is and sends work: a flow of Skein, a coding agent by its recipe, a program. The owner decided on 28 December 2026 that this is enough: the request of issue 15 is withdrawn.
3. **The profile travels through Muninn.** The Host pushes the profile repository to the person's space and a Host that starts elsewhere fetches it.
4. **One Host at a time.** Two Hosts of one person would run the same flow twice. A Host takes a lease when it starts: a small file in the person's space, written with a commit that Muninn refuses when another was first. It renews the lease while it lives. A second Host starts only as a reader, or takes over when the lease has run out or the person says so.
5. **`place` says what is here.** On a desktop: the person's folders, local programs, a microphone, a window. On a server: none of these, but it stays on. A plugin names what it needs from the place, and waits where it is not there.
6. **Sign-in.** Today a person's own key, typed once and kept in the system's keychain. With issue 3, the shell opens the browser and gets the person's token.
7. **What stays on while the desktop is off.** Without a server of one's own: only what Dagr starts in Gleipnir.

## 8. An app

One directory. The page is in the form that Brokkr proposes for an app; the rest is the person's own.

```text
apps/<app-id>/
  app.json       Brokkr's manifest: v, name, entry, services, hosts, data.version
  index.html     the page, with its own scripts and styles only
  host/          optional: a plugin for the Host, with data, tools and calls
  skein.toml     optional: the Skein project of this app
  flows/         .skein files
  steps/         the steps of its flows, in Python
  config/        settings of drivers and services
  brokkr.lock    the skills and plugins this app uses, by digest
  .runs/         what each run leaves; not in git
```

1. **The page** is shown in a view of its own. The view allows it its own files, the hosts that `app.json` names, and the services of Odin with the scopes that `app.json` names, and nothing else. It never gets the person's token: it asks the Host, and the Host makes the call inside those scopes.
2. **The host half and the flows** are code that runs with the person's rights. An app that has them is the person's own (section 13).
3. An app keeps its data in the person's space through `odin.space`: tables for rows, files for the rest. `data.version` names the version of its data.
4. The agent changes any part by request. Each request is one commit.
5. Draft 5 had a manifest of its own, `app.yml`. It is gone: one form, Brokkr's.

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

1. **Location.** Every call names where the project is and where it runs. The directory is an app's own, or any directory the person points at, so a project that already exists runs unchanged. The place is `here`: the Host the plugin is in. The second place is Odin's runner: Gleipnir takes a folder and a workflow of Skein, runs each line of its plan in a box, and gives back the changes. A flow that waits for a person ends there as paused and is resumed by one new run.
2. **A process for each command**: `skein … --json` in that directory. The plugin never imports the engine.
3. **Following a run.** Until Skein has a stream of events, the plugin follows `journal.jsonl` and `run.json` of the run.
4. **Waiting runs.** Skein has no server and resumes nothing by itself. The plugin starts a run with `--wait exit`, keeps the next check of each paused run, and calls `resume` when it is due and when the person answers. On a desktop this stops when the computer sleeps; on a server it does not.
5. **An environment for each project.** A managed Python and the packages of the project's lockfile, made once and reused. The person installs nothing.
6. **Secrets.** The person's token reaches the engine through its environment and is never written into the project.
7. **Windows.** Skein runs on macOS and Linux today. Rule 4 makes this the first thing to settle with Skein.

## 10. Three kinds of plugin

1. **Core.** The kernel, the thin plugins for Odin and the first apps, shipped in the signed build. A person can switch one off. Only a release of ours changes one.
2. **Mine.** What the agent made for this person, and the person's settings: look, layout, which plugins are on.
3. **Installed.** An app, a skill or a profile from Brokkr, at one digest, kept in the store of Brokkr's client and never changed in place.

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

**On the computer.** A profile belongs to one person of one installation of Odin. The Host keeps one directory for each, `profiles/<installation>/<person>/`, and opens only the one of the person who signed in. Phase 1 has a single directory; this is changed before phase 2 (section 17, points 5 and 6).

**In Odin.** One folder, `rookery/`, in the person's own space of Muninn. A space is sealed for its owner.

1. `rookery/profile/`: the profile repository, as git bundles.
2. `rookery/sessions/<session>/`: the session log, in closed parts that never change.
3. `rookery/apps/<app-id>/`: the tables and files of each app.
4. `rookery/host.json`: the lease of section 7.

Nothing of a person is kept on a server of Rookery's own, because there is none.

## 13. Sharing

Sharing is Brokkr's work and begins when Brokkr works. Brokkr carries three kinds, and each has one meaning in Rookery.

1. **An app** is `app.json` and the files of a page. Brokkr refuses a file that loads a script, a style or a frame from another host, and shows a checker the services and hosts the app asks for. This is what a person shares with a group: an app with a page and no code on the Host. Rookery asks Brokkr's client for the folder of a digest, shows the app from there, and closes its view when the client says the digest is blocked.
2. **A skill** is a folder in the Agent Skills form (`SKILL.md`). Rookery's agents read skills in that form and no other, so a skill made for Claude Code or Codex works here and the other way round.
3. **A plugin** is a plugin folder as Claude Code and Codex read it. Rookery places one only for the coding agent it starts (plan, "Coding work").
4. **A profile** of an agent travels the same way (Einherjar).
5. **Not shareable in Brokkr's first release:** the host half of an app and its flows. No kind of Brokkr holds code that runs inside Rookery's Host. Such an app stays the person's own until a kind for it is asked of Brokkr and designed (section 16, answer 1).
6. A person who changes an installed app gets a copy among their own. The installed one stays at its digest.
7. Before anything that runs is placed for the first time, the person is asked, in Brokkr's words: "Runs with your rights on your device".

Until Brokkr works a person's apps are their own.

## 14. A phone

The Client as a web page, connected to the person's Host. With a Host on the desktop it needs the desktop to be on and reachable. With a Host on a server of the person's own it needs nothing else. It gets no notice while it is closed until Odin can send one.

## 15. The stages

Odin builds its services one after the other (`docs/plan-services.md` of its workspace). The days are the estimates of Odin's own designs, as written on 28 December 2026.

**Stage 0: Odin as it is built today.** Phase 1 is done on it. Phases 2 to 4 of [the plan](plan.md) need nothing more: an agent with tools, memory and traces; apps made by asking; flows of Skein on this computer; a second computer, a server of one's own, a phone.

**With the additions to the built products**, each when it is done (issues 3 to 13, 18, 38 and 59 to 61 of the Odin workspace): sign-in from the desktop; the person's name; People and asking to join a group; an app that writes for its group; rows many people write and the stream of changes, and with them Messages and a shared Board; notices; speech; a person's own traces.

**Without waiting, on what exists:** a group's Wiki on shared spaces of Muninn with search. With 4 days in Muninn: the report that tidies a person's memory.

**Then one product at a time, in Odin's order:**

1. Vör: nothing for Rookery before its fourth release.
2. Forseti: the organization's rules in the tool pipeline, once the kind `rookery` exists. Until then one document.
3. Gleipnir: a flow, a coding agent or a program in a closed box, started from Rookery.
4. Brokkr (89 days by its plan): skills after 49 days, plugins after 86, apps after 89.
5. Einherjar (19 days, after Brokkr's index): agents as profiles of the organization.
6. Bifröst (release 1: 67.5 days, and it waits for six issues of Sleipnir): the agent reads at GitHub and at MCP servers for the person. Writes with a yes come with release 2.
7. Dagr (release 1: 41 days): the organization's schedules. A person's own come later.
8. Mímir and Norn as services: only after a won trial each.
9. A model on the device: after a design of its own.

One way to outside services exists before Bifröst and stays: a Skein flow reaches a service through its driver, with the settings of the Skein project.

## 16. What is asked of Odin and of Skein, and what Odin asks of us

Asked of others:

1. Odin, the built products: issues 3 to 13, 18, 38 and 59 to 61 of its workspace.
2. Odin, the products to come: issues 14 to 17 and 33 to 37. The designs answered 14, 17, 33, 34, 35 and 37; 15 in part; 36 not.
3. Skein: issues 10 to 16 of its workspace.

Asked of Rookery by the designs. The owner decided each on 28 December 2026, and the answers stand as comments on issues 14 to 17, 33 to 35 and 37 of the Odin workspace.

1. **Brokkr R1: take or change the proposed `app.json`.** Taken as it is, for the page of an app (section 8). The view rule it asks for is rule 1 of section 8. Asked back: a fourth kind, an app that also brings a host half and flows, with the facts of a plugin ("every part that runs is named"). It comes after the three kinds of Brokkr's first release.
2. **Einherjar R1: merge profiles with the library and Brokkr's index, in place of the two routes of issue 33.** Yes.
3. **Forseti R1: the schema of the kind `rookery`.** Owed. It can be written when the tool pipeline of phase 2 exists, because its keys are the tools and the questions of that pipeline.
4. **Bifröst Q9: granting and confirming only in the portal, in a browser.** Accepted for its first release. Asked for later, with low priority: the same acts inside Rookery, for its client id.
5. **Mímir R1: one search over all shared spaces of a person?** Yes, wanted: a person in five groups should not wait for five calls.
6. **Norn N13: build the 4 days in Muninn now?** Yes, in Odin's own order and with low priority. Rookery uses it once phase 2 has a memory to tidy.
7. **A model on the device:** a design of its own in Odin, with low priority; what Rookery wants from it is written on issue 37. Rookery starts, updates and stops the two programs and packages them signed for three systems.
8. **Forseti Q3: a device goes on under the last rules after they expire, marked.** Accepted.
9. **The Host in the runner (issue 15): withdrawn.** Rookery is a desktop app, and it does not work while the person's computer is off. That is accepted for now.

## 17. Review of this draft

1. **Almost nothing of Odin's services exists.** Eleven designs were written and read in one night. One ledger is merged; three services have branches. The days in section 15 add up to months. Rule 1 means Rookery has no skills from a library, no connections, no schedule and no rules of the organization for that long.
2. **The designs were read in parts.** For each service: its summary, what it says of Rookery, and the sections named in this draft. No design was read from end to end, and none of them read Rookery's code.
3. **The runner does not keep a Host.** A person without a server of their own has nothing that stays on except what Dagr starts, and Dagr's first release has no schedules for a person. The owner accepts this for now. It is the largest change from draft 5.
4. **A shared app cannot bring code for the Host.** What a person shares is a page that calls Odin. An automation with a flow stays with its maker until Brokkr has a kind for it.
5. **Rule 9 is not met by phase 1.** One profile directory serves one account of the computer, so a second person who signs in to Rookery there sees the first one's chats. Section 12 gives each person a directory; that hides and does not protect, since both can read the files. Real separation is the system's own accounts, or sessions kept only in Muninn.
6. **A person's own key does not say whose it is** (issue 59). Until then the directory is named by the key, and a new key for the same person starts empty.
7. **The lease is the only thing that keeps two Hosts apart.** How long it lasts and what a Host does when it cannot renew is not designed.
8. **cordis says its API is not stable.** Phase 0 and 1 run on 4.0.0-rc.16, pinned.
9. **Skein does not run on Windows.** Rule 4 cannot be met until this is settled. Phase 1 itself was run on Linux only.
10. **The loop is ours.** No product of Odin shortens it: Sleipnir is Go and is not for a desktop.
11. **Open.** How an app's data is laid out in tables; whether a person's space is large enough for session logs; whether the page of an app reaches the Host only through declared services or also through a host half of its own.

