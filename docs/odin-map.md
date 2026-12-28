# Where Rookery uses Odin

28 December 2026. Read for this page: the OpenAPI file, the README and parts of the source of each public repository of Odin, at the commits named below, and the designs in the Odin workspace. Nothing was run. A route is named exactly as its OpenAPI file writes it.

What a signed-in person's application may do today is narrow, and it decides most of this page. A client of an application can hold only these scopes (`heimdall/internal/domain/scopes.go`): `openid`, `email`, `profile`, `offline_access`, `huginn.call`, `muninn.user`. A person's own key can hold `huginn.call`, `muninn.user` and `saga.ingest`.

## The services

### heimdall (`ff9fd1c`): sign-in, members, groups, keys, clients

Used by the plugin `odin` (sign-in) and `odin.people`.

1. **Sign-in.** `GET /heimdall/authorize`, `POST /heimdall/token`, `POST /heimdall/revoke`, `GET /heimdall/logout`, and the discovery document `/heimdall/.well-known/openid-configuration`. Authorization code with PKCE; the refresh token renews the session.
2. **Who I am.** `GET /heimdall/userinfo` and `GET /heimdall/v1/me`. The token carries `own_app` when the client is marked as the installation's own (`heimdall/internal/sess/sess.go`).
3. **A key of the person's own.** `POST /heimdall/v1/me/keys` makes a key that acts as the caller and needs a recent sign-in. It is the only credential that can hold `saga.ingest` for a person today.
4. **Rookery as a client.** An administrator registers it with `POST /heimdall/v1/clients`, kind public, direct, `own_app: true`.

Not usable today:

1. `GET /heimdall/v1/users` and `GET /heimdall/v1/groups` need `heimdall.users.read`. `GET /heimdall/v1/members/{user}/card` is for a first-party page only, "no key and no application". So a person cannot see other people or groups from Rookery. Issue 4.
2. A redirect to a loopback address on any port is not accepted. Issue 3.
3. Groups are written only with `heimdall.groups.write`. Issues 5 and 6.

### huginn (`9e12291`): the model gateway

Used by `odin.models`, and through it by `agent`, `context` and `skein-runner`.

1. **Calls.** `POST /huginn/v1/chat/completions`, `POST /huginn/v1/messages`, `POST /huginn/v1/responses`, `POST /huginn/v1/embeddings`, with the person's token and the scope `huginn.call`.
2. **Which models.** `GET /huginn/v1/models`: the names this caller can use. The model picker reads it.
3. **What it cost me.** `GET /huginn/v1/usage/me`: the caller's own usage and ceilings. Shown in Settings.
4. **Long work.** `POST /huginn/v1/jobs`, `GET /huginn/v1/jobs/{id}`, and `POST /huginn/v1/files` with its `complete` and `content` routes. Whether an application's user token may use them was not checked.
5. **Joining a call to a trace.** The headers `odin-trace-id` and `odin-parent-id` on a call put it inside a trace of the program.
6. `POST /huginn/p/{driver}/{path}` passes a provider's own route through. Speech will come this way first (issue 18).

Not there: any route for audio. Issue 18.

### muninn (`9d94cf1`): each person's own data, and shared spaces

Used by `odin.space`, and through it by `git` (the profile), `session-log`, `memory`, the first apps and every app's data.

1. **Spaces.** `GET /muninn/v1/spaces` lists what the caller may reach; `GET /muninn/v1/spaces/{space}` gives its head.
2. **Files.** `GET`, `PUT`, `DELETE /muninn/v1/spaces/{space}/files/{file}`, with `versions`, `move`, `restore`, and `GET …/files` to list. Apps: Files, Documents, Wiki.
3. **Several changes at once.** `POST /muninn/v1/spaces/{space}/commits`. The profile repository and the closed parts of a session log go up this way.
4. **Staying in step.** `GET /muninn/v1/spaces/{space}/changes` with a number and `wait`: the commits after it, without bytes. A second device, and a phone's Host, follow this.
5. **Tables.** `POST …/sql/create`, `…/sql/exec`, `…/sql/query`, `GET …/sql/schema`. The data of an app such as Leads. A table file is stored whole on each `exec`: thousands of rows, not a stream of writes.
6. **Search and vectors.** `POST …/search`, and `…/collections` with `items` and `query`. Search in Wiki and Documents.
7. **Memory.** `GET` and `POST …/memory`, `POST …/memory/recall`, `GET`, `PATCH`, `DELETE …/memory/{id}`. The app Memory and the plugin `memory`.
8. **Links between files.** `…/refs/{file}/out`, `…/refs/{file}/in`, `…/refs/open`. The links of the Wiki.
9. **Taking everything out.** `GET …/export`.

Shared spaces: an administrator makes them (`POST /muninn/v1/admin/shared`) with groups that read and groups that write. An application marked `own_app` reads what its person may read and is refused when it writes. Issue 7.

Not there: rows many people write (issue 8), one stream of changes for several spaces and presence (issue 9), a way to keep old versions from filling a space (issue 10).

Not for Rookery: `GET /muninn/v1/views` and the access requests under `/muninn/v1/spaces/me/access` are for the person's own sign-in on a first-party page, "no key and no other application".

### saga (`8f6e7df`): traces, prompts, evaluations

Used by `odin.traces`.

1. **Sending.** `POST /saga/v1/otlp/v1/traces` (OpenTelemetry) and `POST /saga/v1/spans`, `POST /saga/v1/scores`. The routes take "a key with `saga.ingest`, or a signed-in user for their own traces". An application's client cannot get `saga.ingest` (decision F.29), but a person's own key can.
2. **So, until issue 11 is done:** Rookery can ask the person once to make a key of their own with `saga.ingest` and send the steps of agents and flows with it. This needs no change to Odin.
3. **Prompts.** `GET /saga/v1/prompts/{name}`: a version of a prompt, for "any signed-in user". The organization can keep the system prompts of Rookery's agents here and change them without a release.
4. **Model calls** are traced by Huginn itself, whatever Rookery does.

Not usable today: `GET /saga/v1/traces`, `GET /saga/v1/traces/{id}` and `GET /saga/v1/live` need `saga.traces.read`, a right of the panel. A person cannot read their own traces from Rookery. The app Traces therefore shows what Rookery keeps in its own session log, and links to the console for the rest. This gap is not yet an issue.

### odin (`76b8732`): settings, events, documents

Used by `odin` (the plugin) at start.

1. `GET /odin/v1/brand`: the installation's name, logos and colour, public. The Welcome screen and the top bar show it.
2. `GET /odin/v1/documents/{name}`: "every signed-in person may read it, also from an application that the owner marked". The organization's defaults for Rookery (which tools need a yes, which apps are allowed) live in one document until Forseti exists (issue 17).

Not usable today: `GET /odin/v1/events` needs a right of the panel, and webhooks go to a server. There is no feed for a person. Issue 12.

## The libraries

### odin-js (`1f13a80`, `@iraven/odin` 0.6.1)

The plugin `odin` is built on it. Runs on Node 20.16 or later and in browsers, with no other package.

1. `odin.huginn.openai()` and `odin.huginn.anthropic()`: options for the vendor's own client library, whose `fetch` adds the person's token. The `agent` uses these.
2. `odin.trace(…)`, `odin.span(…)`, `t.score(…)`: traces joined to the model calls inside them.
3. `odin.space(…)` with `Files`, `Table`, `Collection`, `Memory`.
4. `Prompts.get` and `render`.
5. `raw`: every route as a typed function.

Missing for Rookery: `src/auth/auth.ts` signs in through a page (`page.location`), so a desktop program needs a new way in (issue 13). Its README says traces from a signed-in person are "not yet", for the reason given under saga.

### odin-python (`b22623e`)

Not used by Rookery itself. A step of a Skein flow can use it to reach the person's space or send a span, with the token `skein-runner` hands over.

### odin-swift (`3fe4cd7`)

Not used. Rookery has no native part.

## The front ends

### yggdrasil (`8b649ab`): the console, and the design package `@iraven/odin-ui`

1. The package is React 19, with components such as `app-shell`, `data-table`, `dialog`, `drawer`, `command-menu`, `conversation`, `code-editor`, `chart`. Draupnir reads it from `../yggdrasil/packages/ui`.
2. Rookery's Client can take the same package for its pages, so the three front ends look alike. This fixes the Client on React; whether a cordis plugin of the Client mounts React components cleanly must be tried.
3. The console itself is where an administrator registers Rookery as a client, makes groups and shared spaces, and reads traces.

### draupnir (`af78b82`): the portal of a person

Not embedded. Rookery links to it for what a first-party page alone may do: the account, "My usage", "Who saw my data", and making the person's own key.

## Installing

### asgard (`56d6c93`): the Helm charts

Not used by the app. The organization installs Odin with it. Every addition Rookery asks for arrives as a value of the chart that is off by default.

## Only designed

These repositories hold a README and a licence. They were not opened again for this page; their roles are those of design 04 in the workspace.

1. **brokkr**: the library of apps and skills. Until then, an index file in a shared space. Issue 14.
2. **dagr** and **gleipnir**: schedules, and runs on a server. Until then, `skein-runner` on the desktop. Issue 15.
3. **bifrost**: connections to outside services. Until then, tokens on the desktop. Issue 16.
4. **forseti**: policy. Until then, one document of Odin. Issue 17.
5. **sleipnir**: the agent loop as a Go core. Rookery takes its place on the desktop; it keeps the server.
6. **mimir**, **einherjar**, **norn**, **vor**, **kvasir**: no use is planned in the first version.

## What this changes in the design

1. Traces from Rookery are possible today with a person's own key. Issue 11 is still wanted, so that nobody has to make a key.
2. A person cannot read their own traces through the API. The app Traces is built on the session log first.
3. Prompts can live in Saga from the first day.
4. The design package of Odin can be the look of the Client.
