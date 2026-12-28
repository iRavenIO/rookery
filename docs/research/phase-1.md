# Research before phase 1

28 December 2026. Phase 1 has four pieces that other harnesses have too: the session log, streaming an answer and stopping it, the registry of agents, and a desktop shell with the engine as a child process. For each, this page says what was read, at which commit, and what Rookery takes. Ideas were taken, no code. Nothing of these harnesses was run.

Commits: DeepSeek Harness `a27af8b2`, OpenClaw `15c311819`, Codex `966b4b1`, OpenCode `d538749b`, Goose `250d77d`, Pi `295ba95`.

## The session log

**Pi** (`packages/coding-agent/src/core/session-manager.ts`).

1. One file of JSON lines for each session, only ever added to. An entry has an id and the id of its parent, so a session is a tree and going back means moving a pointer.
2. A line that cannot be read is stepped over. When the last line has no end, a line break is added on load.
3. The file is made only when there is a message of the person or the model.
4. The header has a version. An older file is brought to the newest version when it is read, and then written again whole.

**Codex** (`codex-rs/rollout/src/recorder.rs`).

1. One task owns the file, and everyone else sends it lines. A write that fails is tried once more on a file opened anew, and what was not written stays in memory.
2. Before it adds to an old file it makes sure that the file ends with a line break.
3. `flush` calls `sync_data`, and also syncs the folders that were made.

**DeepSeek Harness** (`packages/session/session-persistence-jsonl/README.md`).

1. A folder for each session. Each batch is synced to the disk before the call returns. A write that fails is rolled back to the earlier length.
2. After a crash the unfinished turn stays in the log, and the reader that goes on adds the missing ends as new records.
3. A read never changes a file. The version of the format is in the name of the file.

**What we take**

1. A folder for each session, one JSON line for each record, synced before the call returns.
2. One writer at a time for a session: a queue in `session-log`.
3. Half a line stays as it is, gets a line break in front of the next record, and is stepped over by a reader. A file is never cut and never written again.
4. A turn that a dead Host left open gets its end as a new record at the next start (`turn.stopped`, by `host`).
5. The version of the format is in the first record (`session.started`, `format: 1`).

**What we leave:** the tree of Pi, compression, and a database beside the files. None is needed before a session can be split or grows large.

## Streaming an answer and stopping it

**Pi** (`packages/agent/src/agent-loop.ts`, `packages/ai/src/api/openai-completions.ts`).

1. One `AbortSignal` goes from the person to the request. The stream always ends with one last event, `done` or `error`, and an error says whether it was `aborted`.
2. A stream that ends without a `finish_reason` counts as an error, even when the connection closed well.
3. What arrived before a stop is kept as a message with the stop reason `aborted`.

**DeepSeek Harness** (`packages/llm/llm/README.md`, `packages/llm/llm-deepseek/README.md`, `packages/llm/llm-retry/README.md`).

1. Each stream ends with exactly one `finish`. A failure has a stable code (`AUTH`, `QUOTA`, `RATE_LIMIT`, `TRANSPORT`), and who reads it goes by the code and never by the text.
2. The part that calls a model never tries again by itself. Trying again is another plugin's work, and a `Retry-After` replaces its own wait.

**OpenCode** (`packages/core/src/session/runner/live-text.ts`, `runner/llm.ts`, `run-coordinator.ts`).

1. Pieces of text are events that nobody stores. The text so far is held in memory and laid over the message when a client reads the session, so a client that comes in the middle does not see an empty answer.
2. A step that never said its end gets one, so that no row stays open.
3. One coordinator lets one run at a time go on for a session and different sessions side by side.

**What we take**

1. One signal from Stop to the request at Odin. The end to end test checks that the request is really closed there.
2. An answer without a `finish_reason` is a broken one.
3. Failures have a code and words. The Client goes by the code.
4. No second try by itself. The library of the vendor is told `maxRetries: 0`, and the person has "Send again".
5. The text so far is in memory at the Host, and `chat.read` gives it with the records. Each piece says where in the answer it begins, so a piece that comes twice after a break changes nothing.
6. What arrived before a stop or a break is written to the log and shown.

## The registry of agents

**OpenClaw** (`src/agents/harness/registry.ts`, `docs/plugins/sdk-agent-harness/registration.md`).

1. A plugin registers a harness with an `id`, a `label`, `supports(ctx)` and `runAttempt(params)`. The registry knows which plugin owns an entry.
2. Its contract is at the third version, and the kernel has special cases for one harness by its name (`codex`).

**OpenCode** (`packages/core/src/agent.ts`).

1. An agent is data (a prompt, a model, permissions) in a map that plugins change through an editor. The loop is one and the same for all of them.
2. One agent is the default, and there is a rule for what happens when it is missing.

**DeepSeek Harness** (`packages/core/agent/README.md`, `packages/core/agent/src/index.ts`).

1. The registry of live agents and the loop are two plugins. The loop registers a factory, and there can be only one.
2. When a plugin is unloaded, the handle of an agent and its owner wait for the same end.

**What we take**

1. An agent is code with a small contract: `{ id, name, run(turn) }`. Data alone (OpenCode) fixes the loop, and the plan wants agents of any shape.
2. Many agents can be registered at once, unlike the one factory of DeepSeek Harness.
3. No agent is known to the kernel by its name. A duplicate id is refused.
4. When the plugin of an agent is unloaded, its running turns are ended and waited for.
5. An agent writes its own records. The kernel only makes sure that a turn has an end.

## A desktop shell with a child Host

**Goose** (`ui/desktop/src/gooseServe.ts`, `ui/desktop/src/main.ts`).

1. The main process looks for a free port, closes it, and gives its number to the child. Another program can take the port in between.
2. The secret goes to the child in its environment and to the window in the address of the socket. The code hides it in what it logs.
3. It asks `/status` every 100 ms for up to 30 seconds. An end of the child, or a line on stderr that looks fatal, ends the wait.
4. On closing it sends `SIGTERM` and after 5 seconds `SIGKILL`. On Windows it calls `taskkill`.

**DeepSeek Harness** (`apps/desktop/README.md`, `apps/desktop/src/host-process.ts`, `.agents/notes/archived/architecture/2026-09-11-desktop-electron-node-runtime.md`).

1. The Host runs on Electron's own program with `ELECTRON_RUN_AS_NODE=1`, so no second Node is shipped.
2. The secret goes to the child as a message over the channel of Node, after the child said `starting`. The child says `ready` once, with its address.
3. The child listens on a port that the system picks. While it waits for the secret, it ends when the parent is gone.
4. A shutdown is a message with an answer, so the same way works on Windows, where a signal kills at once.

**What we take**

1. The Host is a child on `ELECTRON_RUN_AS_NODE`, with the channel of Node. The same file then runs under any Node, and nothing in it knows of Electron.
2. The secret travels as a message. An environment can be read by other programs of the same person.
3. The Host picks the port and says it when every plugin is loaded. Nobody asks again and again.
4. Closing is a message `stop`, and `SIGKILL` after 5 seconds. The Host ends when the channel to the shell is gone.
5. After a crash the Host is started again on the same port with the same secret, so the window stays open and follows on. This is ours: no source for it was found in the files that were read. After five deaths in a minute the shell gives up and says so.
