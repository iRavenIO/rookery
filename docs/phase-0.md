# Phase 0: proofs

28 December 2026. Three small programs that answer whether the base holds. Two ran and passed in a Linux workspace. The third, Windows, was not run. [The research](research/phase-0.md) says what seven other harnesses do for the same things.

## What had to be proved

1. cordis runs on Node and, unchanged, in a browser, and a Host and a Client built on it can talk over one connection.
2. The same works inside Electron, with the Host outside the main process and a window that has no Node.
3. Skein can be started from Node and followed line by line while it runs, without importing it.
4. All of this on Windows.

## Proof 1: the link (`proofs/01-link`)

A Host with two plugins: `link` (a cordis service) and `hello`, which opens two methods through it. A Client with two plugins: `link` and `page`.

What ran, with cordis 4.0.0-rc.16 on Node 22.24 and headless Chrome:

```text
Hello, Ada, from the Host on Node 22.24.0
stream: 1,2,3
closed call: not_open
done
after the plugin is unloaded: not_open
a wrong secret: refused
PASS
```

What each line shows:

1. A call from a Client plugin reached a Host plugin and came back.
2. A stream of three items arrived in order.
3. A call to a method nobody opened was refused.
4. After `hello` was unloaded on the Host, its methods were closed by themselves. Nothing was written to close them: cordis reverted the effect.
5. A connection without the secret was refused.

cordis was bundled for the browser with esbuild, unchanged, at 82 kB with the two plugins.

## Proof 1 in Electron (`proofs/01-link/shell.cjs`)

The shell starts the Host as a child process, takes its address from the first line it prints, and opens a window on it. Electron 45.8.2, under a virtual display:

```text
Hello, Ada, from the Host on Node 24.24.0
stream: 1,2,3
closed call: not_open
done
node in the window: undefined,undefined
```

The Host ran in a process of its own (not the main process), on the Node that Electron carries. The window was sandboxed and had neither `process` nor `require`.

## Proof 2: the Skein runner (`proofs/02-skein-runner`)

A project with one flow of three lines, the middle one waiting 1.5 seconds. Node starts `skein run … --json` (Skein 0.11.2) and follows `journal.jsonl` of the new run.

```text
0.3s  run.started
0.3s  line.started  line 3
0.5s  line.started  line 4
2.1s  line.started  line 5
2.4s  run.finished
final: passed, exit 0, run 20261228-033605-cc5c
PASS
```

The lines were seen while the run was going, and the final object came from stdout. The journal's records are `run.started`, `line.started`, `attempt.started`, `attempt.finished`, `commit` (with the outputs of the line) and `run.finished`.

## What the proofs did not show

1. **Windows.** Nothing ran there. Skein says it runs on macOS and Linux.
2. **A real Odin.** No call left the machine.
3. **A waiting flow.** `--wait exit`, `resume` and an answer from a person were not tried.
4. **Whether the journal's records are a promise.** The runner depends on their names. Skein must either say so or give a stream (issue 11 of its workspace).
5. **Electron on a real screen**, and a built app. It ran from source under a virtual display.

## What changes in phase 1 because of this

1. The base holds: phase 1 is built as designed, on cordis 4.0.0-rc.16, pinned exactly.
2. The link gets the six things the research names: a hello with a version, a check of `Host` and `Origin`, numbered events with "ready", requests from Host to Client, one package of schemas, a peer on every connection.
3. On a desktop the Host runs on Electron's own Node, and on a server on the system's. The Host must not depend on which.

## Run them

```sh
cd proofs/01-link && npm install && npm test
xvfb-run -a node_modules/.bin/electron --no-sandbox shell.cjs    # on Linux without a screen
cd ../02-skein-runner && python3 -m venv .venv && .venv/bin/pip install skein-core && node --experimental-strip-types test.ts
```
