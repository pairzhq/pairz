# Contributing to Pairz

This page is for working on Pairz itself: the layout, the rules between its layers, the test suite
on 3 runtimes, the example app, and how a release goes out.

## Checking a change

From a clone of the repository:

```sh
deno task check                               # types, everywhere
deno task test                                # the suite (PAIRZ_TEST_POSTGRES_URL adds PostgreSQL)
npm install && npm test                       # the same on Node 24 (the TypeScript as it is, not .tsx)
bun test --timeout 60000                      # and on Bun
npm run build                                 # the npm package, in dist/npm/
node scripts/npm/smoke.ts                     # …packed, installed in a new project, and used
node scripts/npm/shims.ts --smoke             # the old names' packages, in an app made before
deno publish --dry-run                        # the JSR package
```

CI also checks the format with `deno fmt --check`.

## The suite on 3 runtimes

Tests use `testing/mod.ts` instead of a runtime's own APIs: tests, temp files, a local server, child
processes, and serving a Hypervisor. So one suite runs on Deno, Node and Bun.

Front ends are `.tsx` (Ink, React). Deno and Bun run them as they are. Node runs them from the npm
package's JavaScript.

The test workflow, `.github/workflows/test.yml`, runs the suite on Deno, Node and Bun against
PostgreSQL with pgvector, and on Node on Windows. macOS is off there for now: run the suite on a Mac
before tagging. On Deno it also checks the format, the types and the JSR package. On Node it also
builds the npm package and smoke-tests it.

The workflow runs on every push to main (a merged pull request), once for each commit. It doesn't
run on pull requests or other branches, so run what a change touches locally before merging it. By
hand (Actions → Test → Run workflow), it's only for seeing a CI-only failure again while fixing it.

`bench/memory/budget.test.ts` holds the docs app's shape (an MCP server on the memory store) to a
memory budget on Deno and Node: RSS and heap after a full GC, the heap 200 calls keep, and no model
catalog loaded. It runs the app in a process of its own, in a few seconds, as part of the suite. Its
bounds are about twice what it measured: a test that fails there found a leak or a module graph that
grew, not noise. [Memory](docs/operations/memory.md) has what was measured.

`bench/ops/budget.test.ts` (and `page.test.tsx`, on Deno and Bun) holds a full app's requests to
budgets of executor→owner calls and jobs: a plain turn, a turn of 20 tool steps, and showing a
20-message conversation. The counts don't depend on timing, and the ceilings are about 20% above
what was measured: one that fails found work a request didn't do before, such as a read for each
message or a job for each step.

The models feature has 2 suites of its own:

- `features/models/tests/providers.test.ts` checks each adapter against a local server speaking that
  provider's API.
- `features/models/tests/live.test.ts` runs against the real APIs when `PAIRZ_LIVE=1` and the
  provider's key are set.

## The layout

```
runtime/        the engine and its ports (Store, Blobs, Exporter, Transport, Clock): define, owner,
                executor, ops, wire, collection, mongo, the in-memory store; use, prices and formula
                (what an event says was used, and price rules on it); kept (the reach cache);
                describe (a feature's declaration, as data); its HTTP (fetch, routes,
                cookies, site, tickets, api for the REST API, rest and client for scripts);
                runtimes (the pool); tests/
stores/         where the runtime keeps things: the Store port's implementations (memory, sql/
                sqlite and postgres with a shared translation, the latency wrapper) and Blobs'
                (blobs/files, blobs/http, blobs/gcs); tests/ (conformance)
exporters/      where measurements go: the Exporter port's implementations (OTLP, Prometheus)
features/       the features, one per folder (features/<name>/), each with its own front ends
                (web.ts, terminal.ts) and tests: models; chat, history, memory,
                memory-extraction, skills, routines, webTools, mcpClient, openapi (a function
                that makes one per API); spaces (members, reach, rules), identity, contacts,
                google-sign-in, email, email-sign-in, password-sign-in, dev-sign-in, accounts;
                usage (what's used, rated); computers (desks per space, agents' tools, approvals;
                lib/program/, the computer program); web-shell, web-lines, chat-channels and
                chat-channels-pt-br, terminal, terminal-shell, the developer API (api), mcp,
                whatsapp, voice, push and maintenance
google/         Google's tokens and who a Compute Engine VM is, without Google's SDKs
hosts/          the places the app is used in: terminal (the Ink host and its toolkit); web (the
                React host in the browser: theme/, the tokens and their defaults, Pairz's look
                and logo, and its fonts and icon, as data the server serves; toolkit/, the
                components; the sign-in page; its server half, the page as a feature and the app's
                assets; and node/, listening and bundling on Node)
testing/        one test API for Deno, Node and Bun; the layers' import rules (boundaries.test.ts);
                features' CSS keeps to the theme (styles.test.ts)
bench/          memory/: the docs app's shape held to a memory budget (budget.test.ts); ops/: a
                full app's turns and conversation page held to budgets of calls to the owner
design/         agreed designs
docs/           Getting Started, Build Compass, the guides, operations, the reference (its
                features' pages generated) and the architecture; manifest.json, which the website
                reads
scripts/        catalog.ts (refreshes the models.dev snapshot); npm/ (builds the npm package, and
                smoke-tests it installed); computer/ (builds the computer program); describe.ts
                (features' declarations and their reference pages); docs-index.py
                (docs/manifest.json); engines-check.ts (the plans' CLIs, live, before a release)
examples/       terminal-agent (an app: its features and resources, run in the terminal host, or
                in a browser: web.ts serves it on Deno, harbor.tsx and brands.ts the same app as
                another brand, gallery.tsx the logo, type and toolkit, orgs.ts many orgs on
                Postgres);
                web-node (a web app on Node, routes.ts an app of routes alone, and orgs.ts, many
                orgs behind one address); plugins (a plugin's folder, an app that offers it, and
                the tests of @pairz/plugins with the packages it installs from: a package's own
                tests can't import another package); partners (paying partners, tested whole:
                billing in each org, the directory, a stand-in for Stripe)
```

## The layers' import rules

Each layer imports only what it may. `testing/boundaries.test.ts` fails otherwise.

- The runtime imports nothing outside it.
- Stores, exporters, `google/` and hosts import the runtime.
- A feature imports the runtime, the hosts' toolkits, its own files and other features'
  `contract.ts`. The web host's toolkit comes through `hosts/web/mod.ts` only, plus
  `hosts/web/words.ts`.
- Tests, examples and a package's own `mod.ts`, `web.tsx` and `terminal.ts` compose the layers, so
  they may import anything.

A host runs the app in a place, such as the web or the terminal, and uses the runtime's public API
only. A shell is that place's root View (`web.shell`, `terminal.shell`), and it's a feature. A
feature's front end there is its own Views and commands.

## How a feature is laid out

Each feature is a folder of its own, `features/<name>/`, laid out as an app's (see
[the compiler](docs/guides/the-compiler.md#a-package-of-features)): one file per declaration in its
primitive folders (`collections/`, `actions/`, `events/`, `processors/`, `views/`, `resources/`,
`adapters/`, `routes/`), its own fields in `feature.ts` (and `feature.web.ts`,
`feature.terminal.ts`), the rest in `lib/`, and its public API, for apps and other features alike,
in `contract.ts` (what only the browser loads in `contract.web.ts`). Its tests are in
`features/<name>/tests/`; a test of several features is with the one it's mostly about (the access
rules' with `spaces`, agents' with `chat`).

`pairz gen --package` writes each feature's entry points (`mod.ts`, `web.ts`, `terminal.ts`) into
its folder: after changing one, run `deno task gen:features`, and commit what it writes
(`deno task gen:features --check` fails while it's stale). deno.json and package.json export them,
the same in both: `./features/<name>`, and `/web`, `/terminal` and `/contract` where it has them.
`deno run -A scripts/same-features.ts` checks that every feature is what it was on `origin/main`.

The product packages' features (`packages/<name>/features/<feature>/`) are laid out the same way,
and `pairz gen --package` writes their entry points into their folders: after changing one, run
`deno run -A ../../cli/mod.ts gen --package` in its package, and commit what it writes (CI runs it
with `--check` in each package). Each package's own entries (`mod.ts`, `web.tsx`, `contract.ts`)
re-export them.

A feature reaches another only through the runtime, by name. A feature that builds on another says
so (`requires: ["chat"]`), and imports only its `contract.ts`: the shapes of its documents and
resource kinds, its Actions' inputs and outputs, and declaration helpers such as chat's `tool()`.
Never its code. Features that would share code are one feature, as `models` is.

Features' CSS is only layout, on the theme's variables. `testing/styles.test.ts` fails otherwise. It
lives in `.css` files beside the components, each with its generated module, `x.css.ts` (the text
the components import): edit the `.css`, then run `deno run -A scripts/describe.ts --docs`, which
writes them (`pairz gen --package` does, in a package), and commit both. `deno fmt` leaves `.css`
files as they're written.

The style is factories and plain data, with no classes.

## The example app

`examples/terminal-agent` is an app on all of it: an assistant and a researcher, notes in spaces,
and computers, in the terminal or in a browser.

```sh
deno task chat                                # fake model, in-memory store
deno task chat --screen                       # the whole screen; same Views
OPENAI_API_KEY=… deno task chat               # real model (MODEL=… to pick one)
deno task chat --rtt=1.74                     # simulate production DB round trips (ms)
deno task chat --sqlite                       # persist to .data/pairz.sqlite (or --sqlite=path)
deno task chat --postgres=postgres://…        # persist to PostgreSQL (schema "app")
deno task chat --executors=4                  # more executors in this process

deno task chat --listen=8787 --executors=0    # owner only; executors connect remotely…
deno task executor --port=8787                # …from other terminals (as many as you like)

deno task bench [--rtt=1.74] [--remote] [--sqlite | --pglite | --postgres=URL]   # overhead per turn
deno task bench --out=now.json --compare=docs/plans/perf/rc105-memory.json   # counts per exchange, held

deno task web [--sqlite]                      # the same app in a browser: http://localhost:8790
BRAND=harbor deno task web                    # …rebranded by one theme resource (/gallery: the toolkit)
EMAIL=1 deno task web                         # …with email sign-in, its messages in the terminal
node examples/web-node/server.ts              # a web app on Node: http://localhost:8080
node examples/web-node/orgs.ts                # many orgs behind one address, on Node
```

### In the terminal

You are a person to the runtime: `--as=ana`, and `/as bob` hands the terminal to someone else. Your
conversations live in your Personal space.

- `/space <name>` makes a shared space, and new conversations go there.
- `/invite <email> [role]` invites someone. `/invite agent:researcher viewer` lets an agent in at
  once.
- `/spaces` and `/work <n>` move between spaces.
- `/agents` lists who works in a space, with ● on the one that answers new chats.
- `/agent Maya: writes launch copy` makes an agent there, `@maya`. `/default maya` has it answer new
  chats, and `/remove agent:maya` takes it out.
- People join by accepting an invitation: `/invitations`, then `/accept <n>`. `--as=bob@example.com`
  is a person with that email.
- `/file <path> [message]` sends a file.
- `/computer connect` in a space gives the command that connects a computer to it.
- `/approve once|thread|always|no` answers what agents wait on.

Inside the chat: `/new`, `/threads [archived]`, `/open <n>`, `/archive [n]`, `/restore [n]`,
`/history`, `/memories`, `/usage [all]`, `/metrics [name]`, `/prompt [agent]`, `/fork`, `/retry`,
`/events [n]`, `/stats`, `/sql <query>` (a SQL store) and `/quit`. With
`OTEL_EXPORTER_OTLP_ENDPOINT` set, metrics also go to that collector.

Every turn prints its time, its database round trips, the jobs sent to executors and the calls they
made back to the owner.

### In the browser

You sign in by name or email, on this machine only. With `GOOGLE_CLIENT_ID` set you can sign in with
Google. With `EMAIL=1` you sign in with an email and a password, and its codes and links are written
to the terminal. `EMAIL_INVITE=<address>` invites someone as it starts.

Where you are is the address (`/thread/<id>`, `?in=<space>`), so links, back and forward, and 2 tabs
work.

⌘K (Ctrl+K) opens the command palette. From it you go to any space, chat or agent, make a space, a
chat or an agent, and invite someone. You also move this chat (or a memory, a note, a computer) to
another space, and rename, archive or leave a space. Each comes from the feature it belongs to.

The composer also records voice messages.

## Releasing

Releases are tags. A `v1.*` tag publishes that version to JSR and npm, once the suite has passed on
every runtime for that commit on main.

**The suite runs once, on main.** Nothing else runs it: not a branch, not a pull request, not a
local pre-check before merging. So a release is one pull request, carrying its fixes and its release
commit together, and one squash merge: main's test run on that merge commit is the release's only
one. Fixes merged one by one would each start a run of their own. When that run fails, the fix goes
in the next such pull request, and the same version is tagged on its merge commit.

1. **The release commit.** On a branch, one commit named "Release X.Y.Z" sets the version everywhere
   it's named (`node scripts/version.ts X.Y.Z` moves it in all of these):
   - `deno.json` and `package.json`;
   - `package-lock.json`, in its 2 places;
   - the computer program's version files: `features/computers/lib/program/version.ts`, the example
     in `features/computers/lib/downloads.ts`, and
     `features/computers/tests/program-platform.test.ts`;
   - the README's Deno install line, the versions in [AGENTS.md](AGENTS.md), and the reference's
     install line and product packages' example ([docs/reference.md](docs/reference.md));
   - the docs' commands that install or run a release (the compiler's guide, the business screens'
     guide, Build Compass) and the features' reference pages (`docs/reference/features/`);
   - the `computerDownloads({ dir })` line in
     [docs/guides/installing-a-computer.md](docs/guides/installing-a-computer.md).

   In [CHANGELOG.md](CHANGELOG.md), the commit turns "## Unreleased" into the version's heading,
   `## X.Y.Z — YYYY-MM-DD`. The release notes are what's under it.
2. **A pull request** for the branch, merged with a squash merge. The push to main runs the test
   workflow on the merge commit.
3. **The plans' CLIs, live, before tagging.** The suite checks how the computer program answers each
   CLI's permission requests against recorded ones
   (`features/computers/tests/engine-permissions.test.ts`), with no CLI or plan. This checks the
   CLIs themselves, on a machine where Your AI signed them in, by hand:

   ```sh
   node scripts/engines-check.ts --from ~/Computer/<app>   # --only claude,codex; --model codex=<model>
   ```

   For each CLI installed and signed in there, it starts it as the program does, in a scratch copy
   of its home (its sign-in, none of its sessions, in the system's temp, removed after), and has it
   call the agent's `terminal` tool with `echo ok` end to end, with nothing asked and nothing
   refused. It says pass, fail or skip for each (skip: not installed, or a sign-in that doesn't
   copy), and runs nothing on the machine: the check answers the call itself. A fail is fixed before
   the tag.
4. **A lightweight tag** `vX.Y.Z` on the merge commit, pushed (right away, or once its tests pass):

   ```sh
   git tag vX.Y.Z <merge-commit> && git push origin vX.Y.Z
   ```

The tag runs `.github/workflows/publish.yml`. It checks that the tag names the version `deno.json`,
`package.json` and the computer program say. It checks that the commit is on main and that its test
run there passed, waiting while it runs; it runs no tests of its own. It makes the tag's GitHub
release with the computer program: the last release's binaries, taken on Linux, when the program
hasn't changed (a Linux job compares its `source` with that release's manifest first), or built and
signed on a Mac when it has. So only a changed program waits for a Mac runner. Then it publishes to
JSR (`@pairz/pairz`) and to npm (`pairz`), both through GitHub's OIDC, with no token. Last, on each
registry, the names the packages had before the rename: re-exports of the new ones at the same
version, built by `scripts/npm/shims.ts` (its `--smoke` installs them in an app that only says the
old names, and runs it).

A version with a pre-release part, such as `-rc.32`, goes to npm's `next` tag, so
`npm install pairz` keeps the last stable one.

A release whose commit failed its tests on main publishes nothing. It's fixed on main, and the fixed
commit is tagged (the tag moved, while no registry has the version yet).

## The docs

After changing docs, run `python3 scripts/docs-index.py && deno fmt docs`: it remakes
`docs/manifest.json`, which the website, `llms.txt` and `pairz docs` read, and the tracks' chapter
lists. `node scripts/llms.ts` remakes `llms.txt`, each page with its size.

Every export is in 2 pages made from the code, which nobody edits by hand: `docs/digest.md`, the API
in brief (every export of every entry point, a line each with its doc's first words, within 48 kB),
and `docs/reference/exports.md`, each export whole, which `pairz docs <name>` prints one at a time.
After changing an export, run `deno run -A scripts/digest.ts` and commit what it writes (CI runs it
with `--check`, which fails while they're stale). `deno fmt` leaves them as they're written.

[AGENTS.md](AGENTS.md) is a short map for coding agents: how Pairz works, the loop, the rules in a
line each, and where each is documented. A rule's detail, a recipe or an example goes in the docs
page its line links to, not in AGENTS.md. `testing/agents-md.test.ts` checks its imports, its links
(each to a docs page in `docs/manifest.json`, or a heading there), its version, and the checks its
last section gives.

## Designs

The decisions behind the pieces are in [design/](design/): Views and the web, access, work (who, for
whom, where), memory, and tenancy. Read the one a change touches before changing it.

## A feature's declaration

A feature says what it is by what it declares. `describe(feature)`, in `runtime/describe.ts`, reads
that data and says it plainly: what the feature keeps, who may call what, where it shows, what it
needs and what it requires. The hub lists features from it, and every page in
`docs/reference/features/` is made from it.

```sh
deno run -A scripts/describe.ts packages/work/mod.ts boards             # the declaration, as JSON
deno run -A scripts/describe.ts packages/work/mod.ts boards --markdown  # its reference page
deno run -A scripts/describe.ts --docs                                  # every page, features.json
deno run -A scripts/describe.ts --docs --check                          # fails when one is stale
```

From code, `describe` is `pairz/describe`'s, and its result is plain JSON. Run `--docs` after
changing a feature. A new feature needs a layer first, in `scripts/describe/catalog.ts`: `standard`,
`package`, or `private` for what's moving to Compass, which no page shows.

### How it's derived

Most of a declaration is the feature's own data:

- **What it keeps:** its collections, their schemas and named queries, and the collections its
  `shared` resource puts under the access rules.
- **Who may call what:** its Actions. `allow` is a function, so it's asked about made-up callers,
  each working in a space (`in`): a person, an agent working for one, a contact, someone anonymous,
  a key, a routine (a person's work done for them) and the maintenance key. Each gets a minimal
  input from the Action's schema, and an agent is let in only where whom it works for is too, as the
  runtime asks it (`allows`). An `allow` that reads the input, or throws, lets that caller in only
  `some` of the time: it depends on input. `run` never runs. An `allow` that is one of the runtime's
  helpers is named: `people`, `inPerson`, `contacts`, `peopleOrContacts`.
- **Where it shows:** its Views, by their names. `web.*` is the web, `terminal.*` the terminal, and
  `llm.*`, `context:*`, `tool:*` and `mcp:*` the model's prompt. A front end's other Views show
  where its shell is (`requires: ["web-shell"]`).
- **The rest:** its routes and the methods their code names, `who`, `guard`, `labels`, workers,
  events, Processors, schedules, resources, adapters, and the tools it gives agents.
- **Its startup check:** run on the feature's own resources, with every call it makes refused. What
  it reads, and what it says with nothing set, is what an operator must add.

The CLI adds what only the code shows:

- **The resource kinds it reads:** `resources.<kind>` in what its declaration uses, followed
  declaration by declaration through its imports, inside its folder.
- **Its settings:** each `<Name>Settings` type its files export, tied to a resource kind by how its
  code reads it (`resources.google … as GoogleSettings`) or by its doc ("the `google` resource").
  Its fields come with their docs. One named like a key, token, secret or password is a secret.
- **What it is:** the first sentence of its doc.

### What makes a feature listable

The hub lists a feature whose declaration keeps 4 rules:

1. Every collection has a schema that names its fields.
2. Every Action declares `allow`, or has none and is internal: the app's code, its schedules and the
   system call it, and nobody outside does.
3. Its routes live under its name, `/<name>/…`, and none takes a whole host.
4. Every setting it reads is a type its contract exports.

A declaration's `listing` says which rules a feature breaks. Its warnings say what a person should
know before adding it: an Action open to someone signed out, or one without a description or an
input schema.

### Saying what it reads

Nothing in `Feature` says which resource kinds a feature reads, so the CLI finds them in its code. A
feature from anywhere should say it itself, so a hub needn't scan it. The proposal is one optional
field, which `describe` already reads when a feature has it (see `Readable`):

```ts
/** The resource kinds it reads: its settings, and the kinds other features fill for it. */
reads?: string[];
```

A feature reading `google` and `tools` says `reads: ["google", "tools"]`.
