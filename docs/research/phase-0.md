# Research before phase 0

28 December 2026. Phase 0 proves two things: a Host and a Client that talk over one connection, and a workflow engine run as a child process and followed while it runs. This page is what seven harnesses do for the same two things, read in their source at the commits named. Where only a README was read, it says so. Claude Code is closed and was not read.

## How a client talks to the engine

**DeepSeek Harness** (`a27af8b2`; `packages/api/gateway/README.md`, `packages/client/connection/README.md`). The nearest to us: Host and Client are both cordis.

1. Calls are typed from generated descriptors. A single answer travels over HTTP at `/api`; a stream over a WebSocket.
2. Every call names the peer it speaks for. The gateway never supplies a default peer.
3. A browser is let in by a signed address at start, which is exchanged for a cookie. Before any credential is looked at, the `Host` header must be loopback or a trusted name, and an `Origin` must name the same authority.
4. A connection has generations. A generation counts only after the Host sent one `ready` item. A handshake that takes 3 seconds is logged and one that takes 15 is cut. Retries begin at 500 ms.
5. The WebSocket route is opened only after the Host has started, so a Host that is restarting cannot accept a stream half ready.
6. A method that can be cancelled takes a signal as its last parameter, which is not sent on the wire.

**OpenClaw** (`15c311819`; `docs/gateway/protocol/transport.md`, `handshake.md`, `versioning.md`).

1. One WebSocket, JSON text frames of three kinds: `req`, `res`, `event`. An event can carry `seq`.
2. The gateway speaks first with a challenge, and the client's first frame must be `connect`, with its role, its scopes and the protocol versions it accepts (`minProtocol`, `maxProtocol`). The protocol is at version 4.
3. The schemas are a package of their own, with a reference client for Node and one for browsers.

**Codex** (`966b4b1`; `codex-rs/app-server/README.md`, crate names under `codex-rs/`).

1. JSON-RPC, with a daemon, a transport crate and a remote client beside the stdio one.
2. A client says at `initialize` what it can do. Only a client that said it can show a human approval gets one.
3. The server asks the client: an approval is a request from server to client. A pending one is replayed when a capable client connects again, and with no capable client the command is refused.

**OpenCode** (`d538749b`; `packages/sdk/README.md`, `packages/protocol/openapi.json`, `packages/server/src/handlers/event.ts`).

1. An HTTP API described by an OpenAPI file, with a stream of events.
2. The SDK runs the server's router in the same process, "opening no listener and adding no network hop".

**Goose** (`250d77d`; `README.md`, `ui/desktop/README.md`). An Electron app in React that starts the `goose` binary and talks to it in the Agent Client Protocol, a standard JSON-RPC between a client and an agent.

**Pi** (`295ba95`; `packages/coding-agent/docs/rpc.md`). A child process driven by one JSON record per line on stdin and stdout: commands, responses, events. An SDK does the same in process.

**Hermes** (`7777b4ca`). Its gateway serves messaging platforms. It was not read for this question.

The Agent Client Protocol turns up in four of them: DeepSeek Harness has a server for it (`packages/acp/README.md`), Goose is built on it, OpenClaw has an extension (`extensions/acpx`), and OpenCode names it in its documents.

## What we take

1. **A hello with a version.** The first frame from each side names the protocol version and what that side can do. Our proof has none. (OpenClaw, Codex.)
2. **Check the `Host` header and the `Origin`** before the secret. A page on another site can otherwise reach a server on loopback by a name that points there. Our proof checks only the secret. (DeepSeek Harness.)
3. **A number on every event, and "ready" before a connection counts.** After a break the Client follows again from its last number. (OpenClaw, DeepSeek Harness.)
4. **The Host can ask the Client.** An approval and a question to the person are requests from Host to Client that wait, and are asked again when a Client comes back. The link of phase 1 has calls in one direction only; this is added to it now, before phase 2 needs it. (Codex.)
5. **The schemas are one package** that both sides import, and the same calls can run in one process without a socket, for tests. (OpenClaw, OpenCode.)
6. **A peer on every connection**, so a phone and a window can be told apart later. (DeepSeek Harness.)
7. **The link is not the Agent Client Protocol.** The link carries the calls of every plugin, not only a conversation with an agent. But an agent plugin can speak that protocol to an agent outside, which is how Claude Code, Codex or Goose could become agents of Rookery later.

## How an engine is run as a child process

Pi and Codex give a stream of records on stdout while they work. Skein gives one JSON object when the run ends, and writes its journal to a file as it goes. So the runner follows the journal, which the proof shows to work, and Skein is asked for a stream on stdout (issue 11 of its workspace) so that no file needs watching.

## Windows

The READMEs of all seven name Windows. How well each works there was not tried. Skein names macOS and Linux only.

## Where we stand

Better, and shown by the proofs: both sides are cordis from the first day, a plugin that is unloaded closes its calls by itself, and the page has no Node at all.

Worse today: no version in the protocol, no check of `Host` and `Origin`, no events, no request from Host to Client, no second transport. Each is a line of "What we take" and belongs to phase 1.
