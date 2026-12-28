# Phase 1: the report

28 December 2026, branch `phase-1`. The design is [phase-1.md](phase-1.md), the reading before it [research/phase-1.md](research/phase-1.md). Everything here ran on one Linux computer against a stand-in for Odin. No call reached a real Odin.

## The one thing to know first

**With a key, Rookery cannot show the person's name.** The design says that `GET /heimdall/v1/me` gives it. Heimdall refuses that route to a key of the person's own: it asks a key for the scope `act_for_user`, and such a key can hold only `huginn.call`, `muninn.user` and `saga.ingest` (`heimdall` at `ff9fd1c`, `internal/auth/routes.go`, `internal/domain/scopes.go`). The first stand-in answered 200 there and hid this. It now answers 403 as Heimdall does. Rookery proves such a key with `GET /huginn/v1/models` and says "Hello" and "Account" without a name. When Odin tells the name, the app shows it with no change; a test holds this.

## What was built

1. **The contract** (`packages/contract`): the frames of the link, the schemas of every method, the records of a session.
2. **The Host** (`packages/host`): `profile`, `place`, `link`, `odin`, `odin-models`, `session-log`, `agents`, `agent-basic`, `chat`. A plain Node program, one file after the build.
3. **The Client** (`packages/client`): `link`, `layout`, `look`, `welcome`, `home`, `chat`, `settings`.
4. **The shell** (`apps/desktop`): starts the Host and starts it again when it dies, opens the window, keeps secrets with `safeStorage`.
5. **The default profile** (`profiles/default`): which plugins are loaded on each side.
6. **The stand-in for Odin** (`tests/fake-odin`): the five routes in the shapes of the OpenAPI files. It is never part of the app.

The link has all that was asked: a hello from each side with a version, `Host` and `Origin` checked before the secret, calls, streams with cancel, numbered events, `ready`, following again, `ask` and `answer`, a peer on each connection, a schema for each method, and the same calls inside one process.

## Where it differs from the design

1. **The name of the person** is not shown with a key. See above.
2. **The words of an answer travel as numbered events**, not as a stream of `chat.send`. A stream belongs to one connection: a second window would see nothing, and a break in the middle would lose words. `send` answers with the session and the turn. Streams with cancel work and are tested, but no plugin of phase 1 uses one.
3. **The frames.** Added to the list of the design: `hello`, `ready`, `bye` (why a connection ends), `reset` (events are gone, read again) and `settled` (a question needs no answer any more). The secret is in the Client's hello, so that a wrong one is refused with a reason. `Host` and `Origin` are checked before, when the connection opens.
4. **After the Host was started again, its event numbers begin anew.** Each start has a name, `epoch`. A Client that sees another one reads its state again from the log. Within one start no event is lost.
5. **Package names** say the side: `@iraven/rookery-host-link` and `@iraven/rookery-client-link`. Both sides have a `link` and a `chat`, and a workspace cannot hold one name twice.
6. **`agents.send`** takes one object and gives `{ turn, events }`.
7. **The events of `odin`** are `ctx.odin.on('signed-in')` and not global events `odin/signed-in`. This release of cordis marks its global events as deprecated.
8. **No preload.** The window needs nothing from Electron.
9. **The Host started alone** writes its address, with the secret in it, into the file `address` of the profile, readable by its owner only. It prints where that file is, never the secret.
10. **`place`** has `keep` and `forget` beside `secret`.
11. **One lock for a profile.** A second Host on the same profile is refused, because both would write into the same logs.
12. **An address must be `https`**, except on this computer. Else the key could be read on its way.
13. **What a model sees.** A question that failed before any word came back is left out, because the person sends it again. Two questions without an answer between them become one message.
14. **One more request:** the logo that the brand names is fetched by the Host and given to the page as data. The page itself loads nothing from outside.
15. **The look.** The page is white, as in the design canvas, with bark for the bar and the cards. The colour of the organization takes the place of the accent. The bars in Settings have the darker orange that the design package uses on light ground.
16. **The profile on Linux** is in `~/.config/Rookery`, where Electron puts the data of a program.

## Decided on the way

1. **The loader** (open question 1 of the design): `profile` loads the list itself. `@cordisjs/include` 2.0.0-rc.3 reads a list from a file and brings its own file system and YAML packages. Phase 1 has a fixed list, so this waits for the phase in which a person changes it. The settings of a plugin, and switching one off, can stand in `profile.json`.
2. **Who serves the Client** (open question 2): the Host, from the first day.
3. **The design package** `@iraven/odin-ui` is used. It is on no registry and has no release, and npm cannot install a folder of a repository. So it was packed with `npm pack` from yggdrasil at `8b649ab` and lies in `vendor/` with its licence. To renew it: pack it again, change the name in the packages of the Client, and run `npm install`.
4. **Tools:** TypeScript, Vite for the page, esbuild for the Host and the shell, Vitest for all tests, `playwright-core` to drive Chrome and Electron.
5. **The spell checker of Electron has no language**, so it is off on Windows and Linux. With one it fetches a word list from a server of Google at the first start. With the change, a start of the app under a proxy that records made no request to the outside.

## What is not done

1. Signing in through the browser. `odin.way(…)` takes a second way; a test adds one without a change elsewhere.
2. Markdown in an answer. It is shown as plain text.
3. Renaming, searching or deleting a chat.
4. A choice of agent. There is one.
5. A list of models without those that cannot chat. `GET /huginn/v1/models` does not say what a name is for, so a name for embeddings is listed too.
6. An installer, signing, updates, an icon.
7. A second part of a session log. Everything goes into `000001.jsonl`.
8. A sign for a question that waits because another window asked first.

## What could not be proved here

1. **A real Odin.** The shapes come from the OpenAPI files and the rules from the source. The route `/me` shows that a stand-in can be wrong.
2. **Windows and macOS.** Nothing ran there.
3. **A real keychain.** This computer has none. Where there is none, the key is held in memory, Settings says so, and the key is asked for at the next start; this ran. The way through `safeStorage` ran with Electron's plain text setting (`ROOKERY_PLAINTEXT_SECRETS=1`, for tests only), and the sealing itself was tested with a replacement.
4. **A built installer**, a real screen, and the two error dialogs of the shell.
5. **Long use:** many chats, very long answers, a computer that sleeps. At each start the Host reads every log once.

## For the owner to decide

1. **The name.** Odin could let a person's own key call `GET /heimdall/v1/me`. This is a small change in Heimdall and not one of the issues named in the plan. Without it the name comes with the sign-in through the browser.
2. **Whose chats are these?** They belong to the profile on the computer. A second person who signs in on the same account of the system sees the chats of the first.
3. **A release of the design package**, so that `vendor/` can go.

## Run and test

```sh
npm install
npm start            # the app; as root on Linux: xvfb-run -a npm start -- --no-sandbox
npm run host         # the Host alone, for a browser
npm test
npm run e2e
ROOKERY_SCREENS=1 npm run e2e    # also takes the pictures in docs/screens/phase-1
```

On a server: `ROOKERY_ODIN_ADDRESS` and `ROOKERY_ODIN_KEY` sign in without a person, `ROOKERY_PORT` fixes the port, `ROOKERY_PROFILE` names the folder.

## The last output

Node 22.24.0, Chrome without a window, Electron 45.8.2 under `xvfb`.

```text
$ npm test
 Test Files  19 passed (19)
      Tests  95 passed (95)

$ npm run e2e
 Test Files  1 passed (1)
      Tests  31 passed | 2 skipped (33)
```

The two that are skipped: the pictures, which run with `ROOKERY_SCREENS=1`, and "two windows see the same answer", which runs in the browser and not in Electron, where the app has one window. Of the 31, 16 ran in Chrome against the Host alone and 15 in Electron. 21 of the 95 are the tests of the link. A fresh clone with `npm ci` gave the same numbers just before the last change, which was the spell checker.

What the end to end tests walk through, in both places: a wrong address and a wrong key, signing in, a question from Home answered in pieces, choosing a model, stopping halfway (and the request closed at Odin), closing and starting again, both chats read, the cost, 429, a limit reached, a broken stream, a killed Host, no network, 401, every page at 390 pixels with no text under 12, and the key in no file and no output. In Electron the shell starts the killed Host again and the window follows on. In the browser the test starts it.

By hand: `npm start` opened the app; without a keychain the key was not kept and was asked for again; the Host ended when the shell was killed.
