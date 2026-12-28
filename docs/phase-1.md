# Phase 1: a person and a model

Design, 28 December 2026. It is built: [the report](phase-1-report.md) says what works and where the code differs from this page. Checked for this page: cordis 4.0.0-rc.16 (`Context`, `Service`, `ctx.plugin`, `ctx.inject`, `ctx.provide`), `odin-js` 0.6.1 (`new Odin({ baseUrl, key })`, `odin.huginn.openai()`), and the routes of Heimdall, Huginn and Odin in their OpenAPI files. Not checked: Electron's current version and its child-process API, which are named from memory.

## What a person can do at the end

1. Open Rookery on Mac, Windows or Linux.
2. Give the address of the organization's Odin and sign in.
3. See the organization's name and colour, and their own name.
4. Start a chat, choose a model, get the answer as it is written, and stop it.
5. Close the app, open it again, and find the chats.
6. See what the models cost them.

No tools, no apps, no flows. Those are phases 2 and 3.

## The pieces

```mermaid
flowchart LR
  subgraph e[Electron]
    main[shell: the main process]
    win[The window]
  end
  host[Host: a child process, plain Node]
  odin[Odin]
  main -->|starts, hands over the keychain| host
  main -->|opens| win
  win <-->|link: WebSocket on 127.0.0.1| host
  host -->|odin-js| odin
  classDef main fill:#FF8A5C,stroke:#C4481A,color:#0C2029,stroke-width:2px
  class host main
```

1. **The shell** is Electron's main process. It starts the Host as a child process, opens one window on the Host's address, and answers the Host's requests for the system keychain. It holds no feature.
2. **The Host is a child process of plain Node**, not Electron's main process. That is what lets the same program run on a server later.
3. **The window** has no access to Node. It loads the Client from the Host and talks to it over the link.

## The repository

```text
rookery/
  package.json          workspaces
  apps/desktop/         the shell: main.ts, preload.ts
  packages/host/*       one folder for each Host plugin
  packages/client/*     one folder for each Client plugin
  packages/contract/    the types and schemas both sides share; no logic
  profiles/default/     which plugins are loaded on each side
  docs/
```

Packages are named `@iraven/rookery-<plugin>`. The app id is `io.iraven.rookery`.

## The Host plugins

Each is a cordis plugin. Most give one service.

### `profile`

Finds the profile directory (the system's folder for app data, under `Rookery/`), reads the list of plugins for the Host and their settings, and loads them. A plugin that is switched off is not loaded. In phase 1 the list is fixed; the person cannot change it yet.

### `place`

Says where this Host runs and what it has. In phase 1: `{ kind: "desktop", system, folders: true, window: true }`. It also gives `place.secret(name)`: on a desktop the value is kept in the system keychain by the shell; on a server it comes from the environment.

### `link`

The Host side of the link.

1. Listens on `127.0.0.1` on a free port. Serves the files of the Client at `/` and the WebSocket at `/link`.
2. A connection must show a secret the shell made at start and gave to the window. Later a phone shows the person's token instead.
3. A Host service opens methods to Clients by name: `ctx.link.expose("chat", { send, stop, list, read })`, each with a schema for its arguments. A call to anything else is refused.
4. The frames, as JSON:

```text
call    { t: "call", id, service, method, args }
answer  { t: "ok", id, value }      or  { t: "err", id, code, message }
stream  { t: "item", id, value } …  then { t: "end", id }
cancel  { t: "cancel", id }
follow  { t: "sub", id, event, after }
event   { t: "event", n, name, body }
```

5. Every event has a number. After a break the Client follows again from the last number it saw.
6. From [the research before phase 0](research/phase-0.md): the first frame of each side is a hello with the protocol version and what that side can do; the `Host` header and the `Origin` are checked before the secret; a connection counts only after the Host said `ready`; and the Host can ask the Client, with `{ t: "ask", id, kind, body }` answered by `{ t: "answer", id, value }`. An ask waits, and is asked again when a Client comes back.

### `odin`

Holds the address of the installation and the person's credential, and gives the client of `odin-js` to the other plugins.

1. `odin.connect(address)`: reads `GET /odin/v1/brand` to check the address and get the name, logos and colour.
2. **Signing in with a key of the person's own.** This works with Odin as it is. The person makes a key in the portal with `huginn.call` and `muninn.user`, and gives it to Rookery once. It is kept through `place.secret`. `odin-js` takes it as `new Odin({ baseUrl, key })`.
3. **Signing in through the browser.** When issues 3 and 13 are done: the shell opens the system browser on `GET /heimdall/authorize` with PKCE, listens on a loopback port for the answer, and the Host exchanges the code at `POST /heimdall/token` and renews it. The key way stays for a server.
4. `odin.me()`: `GET /heimdall/v1/me`.
5. Events: `odin/signed-in`, `odin/signed-out`, `odin/unreachable`.
6. When Odin answers `401`, the plugin signs the person out and says why.

### `odin.models`

1. `models.list()`: `GET /huginn/v1/models`, the names this person can use.
2. `models.stream(model, messages, signal)`: a streamed call to `POST /huginn/v1/chat/completions` through the vendor's library with the options `odin.huginn.openai()` gives. It yields pieces of text and ends with the usage.
3. `models.usage()`: `GET /huginn/v1/usage/me`.
4. `429` with `Retry-After` is shown as "wait n seconds". A ceiling that is reached is shown as such, with no retry.

The other two doors of Huginn, and tools, come in phase 2.

### `session-log`

1. One folder for each session in the profile directory: `sessions/<id>/000001.jsonl`. A record is one line: `{ n, at, kind, body }`. A line is added and never changed.
2. Kinds in phase 1: `session.started`, `person.message`, `model.message` (the whole answer, with model and usage), `model.failed`, `turn.stopped`.
3. `log.messages(session)`: the messages a model sees, derived from the records each time.
4. `log.list()` and `log.read(session)` for the Client.
5. Pieces of a streamed answer are not written. Only the whole answer is, or what there was of it when it stopped.

In phase 4 the closed parts of a log go to the person's space.

### `agents`

The registry that makes an agent a plugin.

1. An agent plugin registers `{ id, name, run(turn) }`. `run` gets the session, the person's message and a signal, and yields events: `text`, `done`, `failed`.
2. `agents.send(session, agent, text)` starts a turn and gives its events as a stream. One turn at a time for a session; a second waits.
3. `agents.stop(session)` ends the turn.
4. The kernel knows nothing of how an agent thinks.

### `agent-basic`

The first agent, as an ordinary plugin: write the person's message to the log, derive the messages, call `models.stream`, pass the text on, write the answer to the log. It is small on purpose. Phase 2 adds agents with tools beside it.

### `chat`

The host half of the first app. It opens `send`, `stop`, `list`, `read` and `models` to the Client and passes them to `agents`, `session-log` and `odin.models`.

## The Client plugins

React, with Odin's design package `@iraven/odin-ui`.

1. `link`: connects, calls, follows events, connects again after a break.
2. `layout`: the top bar, the page, and named places where a plugin puts something: `top.right`, `home.tiles`, `page`.
3. `look`: the design package with the ground of Rookery.
4. `welcome`: the address, then the key or the sign-in.
5. `home`: the date, the tiles, and the "Ask Rookery" bar, which starts a chat.
6. `chat`: the list of chats, the conversation as it is written, Stop, and the choice of model.
7. `settings`: who is signed in, what was used, sign out.

## A turn

```mermaid
sequenceDiagram
  participant P as Person
  participant C as Client: chat
  participant A as Host: agents
  participant B as agent-basic
  participant L as session-log
  participant M as odin.models
  participant H as Huginn
  P->>C: types a message
  C->>A: send(session, agent, text)
  A->>B: run(turn)
  B->>L: person.message
  B->>L: messages(session)
  B->>M: stream(model, messages)
  M->>H: POST /huginn/v1/chat/completions
  H-->>M: pieces
  M-->>B: pieces
  B-->>C: text, text, text
  B->>L: model.message
  B-->>C: done
```

## What can go wrong

1. **No network.** The chats are still readable. Sending says that Odin cannot be reached.
2. **The key was revoked.** `401`: signed out, with the reason.
3. **The stream breaks.** What arrived is kept as `model.failed` with the text so far, and shown.
4. **The Host dies.** The shell starts it again; the Client connects again and follows from its last number. A turn that was running is marked stopped.
5. **Two windows.** Both are Clients of one Host and see the same events.

## The installation

Rookery has an Odin of its own, at rookery.iraven.io, like the other products of iRaven. Its page, its values and the steps to install it are in the private repository `iraven-rookery`. The app is developed against it, and the proofs run against the development stack.

The models behind the names the app asks for (`chat`, `chat.fast`, `chat.strong`, `chat.strongest`, `small`) are set in the console of that installation, from MiniMax and Anthropic. The app never names a provider's model.

## The proof

1. Each plugin has tests in a cordis context of its own, with the services it needs replaced.
2. The link has tests for every frame, for a refused call and for following again after a break.
3. One test from end to end against the development stack of Odin (`odin/dev`): connect, sign in with a key, list models, send, stop, start again, read.
4. The app is built and started on Mac, Windows and Linux.

## Left out on purpose

Tools, memory, traces of our own, apps, flows, the profile in Odin, a phone, more than one agent at a time. Model calls are traced by Huginn already.

## Open

1. Which loader of cordis reads the list of plugins (`@cordisjs/include` was seen, not read).
2. Whether the Client is served by the Host from the first day (as written here) or loaded from a file in phase 1.
