# AGENTS.md

A map for coding agents (Claude Code, Codex, Cursor, Gemini) building an app with Pairz. Read it
whole, then [the API in brief](docs/digest.md): every export of every entry point, a line each. Then
look things up when you need them, rather than reading every guide:

```sh
npx pairz docs                        # the topics: each page and section, with sizes
npx pairz docs RecordDialog           # an export: its import, signature, doc, where it's explained
npx pairz docs a record in a dialog   # a section, by its heading (or <page>#<heading>, as linked)
```

It goes with `pairz@1.0.0-rc.134` and ships in the package (`node_modules/pairz/AGENTS.md`) with
every page it links (`node_modules/pairz/docs/`, listed with their sizes in [llms.txt](llms.txt)).
Unsure of a name or an option? `npx pairz docs <name>`. Don't guess. As an Agent Skill:
`npx skills add pairzhq/pairz`.

## What Pairz is

A runtime for apps that people and AI use alike. You write the app once: its data, what can be done,
who may do it, and how it shows. People use it on a web page or in a terminal, the app's own agents
through tools, and outside assistants (ChatGPT, Claude, any MCP client) over MCP. Every way in calls
the same Actions, under the same rules, and every write is on one record of who did what, for whom.
It runs on Node 24+, Deno 2.9+ and Bun.

## How Pairz works, in one minute

An app is a set of **features** that a **runtime** runs. A feature is an area of the app, its data,
rules, Actions and screens, made of six primitives:

| Primitive      | What it is                                                                               |
| -------------- | ---------------------------------------------------------------------------------------- |
| **Collection** | documents with a JSON Schema, read and written with the MongoDB collection API           |
| **Action**     | something that can be done, by name, with a JSON Schema `input` and an `allow` (who may) |
| **Processor**  | what happens when events happen: it hears the events it names, at least once, in order   |
| **View**       | how data shows in one place: text for a model or the terminal, Ink, React for the web    |
| **Resource**   | configuration as named plain objects, by kind (`agents`, `tools`, `provider`…)           |
| **Adapter**    | one implementation of a port, by name: a model provider's protocol, an email service     |

A feature is plain objects. Pairz ships standard features (`chat`, `spaces`, `mcp`…), `@pairz/*`
packages ship product features (workflows, documents…), and the app writes its own. `app.ts` lists
them in order, and they merge in that order: a later feature's resources patch an earlier one's
(`null` removes), and a later View, adapter or route replaces one of the same name. Features reach
each other only through the runtime, by name: one that builds on another says so
(`requires: ["chat"]`) and imports only its `contract.ts`, never its code. The runtime is the engine
every app runs on, and it keeps one contract for every caller:

- **Who, for whom, where.** Every call carries an actor, `{ kind, id, for?, in? }`: a person, a
  contact from outside, or an agent working `for` one of them, `in` a space.
- **The rules, at the data.** Reads come back filtered by what the actor reaches, and writes are
  checked, whichever way the call came in.
- **The record.** Every write records an event in the same commit, naming its actor: a collection's
  `<name>.created`, `.updated`, `.deleted`; an Action's `action.started`, then `action.completed` or
  `action.failed`. `runtime.subscribe` hears events; `runtime.observe` keeps a View live.

## Start a project

```sh
npx pairz@1.0.0-rc.134 init orders && cd orders     # Node 24 or newer
npm run check && npm run dev
```

`app.ts` lists the features in order. Each declaration is a file, with a default export, in its
feature's primitive folder (`features/<name>/actions/`…), and `pairz gen` assembles them. React
components go in `lib/web/`, what only the browser reads in `resources/web/`. Start from
[A feature, end to end](docs/guides/the-compiler.md#a-feature-end-to-end), with its tests;
[the compiler](docs/guides/the-compiler.md) has the layout.

**Give the project its own guide.** Write `AGENTS.md` at its root, and `CLAUDE.md` holding the one
line `@AGENTS.md` (Claude Code reads `CLAUDE.md`, and follows the import). Keep it short and true:

```markdown
# AGENTS.md

This app runs on Pairz (pairz@1.0.0-rc.134). Read node_modules/pairz/AGENTS.md first, then
node_modules/pairz/docs/digest.md; `npx pairz docs <topic or name>` looks up the rest.

- `npm test` runs offline. Run `npm run build` after editing declarations. `npm run check` checks
  generated files, types, unused code, lint, formatting and the feature's declaration.
- `app.ts` lists the features in order. Each file in a feature's primitive folders default-exports
  its declaration. Put React components in `lib/web/`.
- Plain saves write the collection. Actions hold business logic. Keep access rules at the data
  (`shared` first, then a `guard`). Give each tool a `tool:<name>` View.
```

## Test without an API key: the default loop

Run `npm run build` after editing declarations, `npm test` after each change, and `npm run check`
before you stop. Reviewing a change, yours or another's, read the diff of `SURFACE.md` (which
`pairz gen` writes) first: what it did to who may do what
([the surface first](docs/guides/the-compiler.md#reviewing-a-change-the-surface-first)). No test
needs a key or the network: run the app as `app.ts` makes it, with fakes only where it meets the
world. Check what the model read, the record, what a person sees, and what callers may not do.

- **The model:** a scripted `LlmAdapter` on the agents' alias, over `memoryStore()`. To run the app
  without a key, the alias is `"fake/echo"`.
- **Time in tests:** `createRuntime({ clock: manualClock(Date.now()) })` and `clock.advance(ms)`
  move timers alone; to pin today, mock `Date` too.
- **Outside calls:** `createRuntime({ fetch })`; a model provider is a local server (`serve`, from
  `pairz/testing`). HTTP: `runtime.fetch(new Request(…))`. `await runtime.idle()` waits until
  nothing is left to run.
- **Mail in tests:** `captureEmail()`. Open development mail as files with
  `resources.email.capture.directory`.
- **[End to end, drive the app with `testClient`, not a browser](docs/guides/the-compiler.md#end-to-end-the-app-as-its-page-drives-it),**
  served with `createRuntime({ testMode: true })`.

The kit and its tests: [its tests, offline](docs/guides/the-compiler.md#its-tests-offline). Every
fake: [tests](docs/reference.md#tests).

## Rules: do this, not that

A line each. Each name links the detail and the code.

- **[Plain saves are collection writes.](docs/reference.md#plain-saves-and-actions)** A handler, a
  tool, a script and REST write as their caller, under the rules and the schema. Don't write an
  Action that only saves what it's given.
- **[An Action is for business logic](docs/reference.md#plain-saves-and-actions),** and every way in
  calls it. Never a second, looser path: once a collection changes only by its Actions, refuse
  `direct` writes to it, not every write: an Action still writes as its caller, under the rules.
- **[A schema says what a document is, and every write keeps to it.](docs/reference.md#collections)**
- **[A collection's schema from its type](docs/guides/the-compiler.md#a-collection-from-its-type),**
  an event's too (`defineEvent<T>`), and an Action's or a tool's input from `run`'s.
- **[Rules at the data, `shared` first](docs/reference.md#rules-guard-and-labels),** then a `guard`
  (`byCollection`; larger rules in `lib/guards/<collection>.ts`). Don't filter by who's asking
  inside an Action.
- **[Say who may call a feature's Actions and queries once.](docs/reference.md#one-permission-check-for-actions-and-queries)**
  Set `defaults: { allow: people }`. Each Action or query may override it, with `inPerson` when only
  the person decides.
- **[Give an Action the declarations it needs](docs/reference.md#actions):** no `input` for none, a
  typed `run` for the rest, `as` for a grant.
- **[Writes that must agree use `transaction: true`](docs/reference.md#a-grant-and-a-transaction-for-the-whole-action)**
  for a whole Action, or one `ctx.transaction` for part of it.
- **[Import existing users in one Action with `transaction: true`](docs/guides/serving-on-the-web.md#importing-existing-users):**
  identity's Actions join it (`person.set`, `password.import`, `org.join`), legacy hashes included.
- **[Every business write is on the record.](docs/reference.md#actions)** `record: false` is for
  reads and working state (suggestions, a cart's edits); never for the event itself, like a sale. To
  keep a password or a large field off the record, name it in `private`. An Action that writes with
  `record: false` says why in a comment above it, or
  [`pairz gen --check` fails](docs/guides/the-compiler.md#writes-off-the-record).
- **[A Processor, for what follows a commit](docs/reference.md#processors):** a count, a message, a
  call outside.
- **[Errors for callers are `failure(code, message, { public: true })`](docs/guides/rest-and-the-client.md#errors),**
  thrown, never returned.
- **[Who acts](docs/reference.md#who-for-whom-where):** `personOf(ctx.actor)`, not `ctx.actor.id`.
  Where: `ctx.in`. A tool works where its chat is.
- **[Going past the actor's reach is a named grant](docs/reference.md#who-may-call-allow).** Keys
  stay in code: never in Action inputs, never with a model. Never a bare `ctx.as()` around an
  Action's writes to get past the app's own guard: the rules then never see the person.
- **[A route calls as its caller](docs/reference.md#routes-and-who):**
  `ctx.runtime.call(action, input, { actor: ctx.actor })`, so the rules and the record name who it
  was. Who may is the Action's `allow`, not a check in the route. Only a sign-in (it proves who
  someone is) and a webhook (it checks a provider's signature) call as the system.
- **[Settings are resources, not code.](docs/guides/the-compiler.md#settings-are-resources-not-code)**
  `app.ts` reads no environment; settings choose resources, never which features it lists. Agents
  name a model alias that the app sets.
- **[Nested calls on a retry](docs/reference.md#nested-calls-and-retries)** answer from the record:
  keep their inputs the same, and don't retry a failed call in a loop of your own.
- **[Outside effects](docs/reference.md#events):** write the intent, call out with its id as the
  idempotency key (a tool's `callId`), then write the result.
- **[The record and bytes](docs/operations/stores.md#the-record):** what's written stays on the
  record, but `private` fields, and calls' input and result past their Action's `retain`; a string
  over 16 KiB is a blob, never deleted; a list reads names, not pictures.
- **[Online: `devSignIn` is for this machine only.](docs/guides/serving-on-the-web.md#signing-in)**
  Keep the `links` secret (32 bytes or more) across restarts.
- **[A tool can be an Action, by name](docs/guides/agents.md#its-tools)** (`{ action }`), not a
  second schema. A tool's input takes only the fields it names.
- **[A View for whatever anyone reads, a model included](docs/guides/agents.md#what-a-model-reads-of-a-call):**
  each tool's `tool:<name>` View. An MCP server that offers a tool without its View doesn't start.
- **[An agent tells a conversation only what everyone in it could see.](docs/guides/agents.md#who-sees-an-agents-work)**
  A write past that is `needs_approval`: don't catch it, let it through to the turn.
- **[A tool that goes past its caller, offered to a contact or the public, is a declassifier](docs/guides/agents.md#who-sees-an-agents-work):**
  scope it to them.

## A business app's web front end

Before the first screen, read
[the rules every screen keeps](docs/guides/a-business-apps-screens.md#the-rules-every-screen-keeps)
and the [`pairz/web` line of the digest](docs/digest.md#pairzweb). Look each piece up as you use it
(`npx pairz docs DataTable`); [the screens guide](docs/guides/a-business-apps-screens.md) has the
recipes, and [the web toolkit](docs/guides/the-web-toolkit.md) every piece's options.

- **[Files and names](docs/guides/a-business-apps-screens.md#files-and-names):** one View per file
  in `views/web/`, never one big `web.tsx`; components in `lib/web/`.
- **[Views read; handlers save, or call Actions.](docs/guides/a-business-apps-screens.md#the-rules-every-screen-keeps)**
  A View reads in its own body. A View is a function the runtime runs again, not a component: hooks
  live in one it returns.
- **[Validation errors come from where the write is checked](docs/guides/a-business-apps-screens.md#a-form-in-a-dialog);**
  fields the server sets keep an Action.
- **[A record's add or edit dialog is a `RecordDialog`](docs/guides/the-web-toolkit.md#a-record-in-a-dialog),**
  not a `Dialog` and `Form` of the app's own: its `onSave` saves the change, or calls the Action
  that does.
- **[Toolkit first](docs/guides/a-business-apps-screens.md#when-the-toolkit-lacks-something):** no
  CSS of the app's own; a missing piece is a gap to report. Words, time zone and date formats are
  the app's settings, never the browser's locale.
- **[A delete that asks first](docs/guides/the-web-toolkit.md#confirming-an-action),** never
  `window.confirm`. **[A sign-in page](docs/guides/a-business-apps-screens.md#sign-in)** is Pairz's
  own: don't write a sign-in route or a session cookie.
- **[Common mistakes](docs/guides/a-business-apps-screens.md#common-mistakes),** a line each.

## Find it: what an app needs, and where it's documented

- **Every export, a line each:** [the API in brief](docs/digest.md); one whole:
  `npx pairz docs <name>`. **A job, and the API that does it:**
  [find it, by job](docs/reference.md#find-it-by-job).
- **Every declaration and option, and how they fit:** [the reference](docs/reference.md). Each of
  Pairz's features: [features](docs/reference/features.md). Every page, with what it's for and its
  size: [llms.txt](llms.txt).
- **Features from folders:** [the compiler](docs/guides/the-compiler.md). **Agents:**
  [agents](docs/guides/agents.md), [chats](docs/guides/chats.md),
  [people's own plans](docs/guides/agents-on-peoples-plans.md).
- **Ways in:** [the web](docs/guides/serving-on-the-web.md),
  [REST and the client](docs/guides/rest-and-the-client.md), [MCP](docs/reference/features/mcp.md),
  [a site's chat](docs/guides/visitors.md). **Running it:** [stores](docs/operations/stores.md),
  [many orgs](docs/guides/many-orgs.md), [memory](docs/operations/memory.md).
- **How it runs:** [the architecture](docs/architecture.md). **By building:**
  [Getting Started](docs/getting-started.md), [Build Compass](docs/build-compass.md).

## Entry points

The same names on npm (`pairz/…`) and JSR (`@pairz/pairz/…`): `pairz`, the stores, each feature by
its name (`pairz/features/chat`, `pairz/features/dev-sign-in`), its front ends
(`pairz/features/chat/web`, `/terminal`) and its contract (`pairz/features/chat/contract`),
`pairz/web`, `pairz/web/server`, `pairz/web/node`, `pairz/terminal`, `pairz/testing`. Product
packages ship at the same version: `@pairz/work`, `@pairz/team`, `@pairz/plugins`,
`@pairz/directory` and `@pairz/billing`. [Every entry point](docs/reference.md#entry-points).

## Working on Pairz itself

[CONTRIBUTING.md](CONTRIBUTING.md) has the rest. The checks:

```sh
deno task check && deno task test     # types, the suite (PAIRZ_TEST_POSTGRES_URL: PostgreSQL)
npm install && npm test               # the suite on Node 24 (bun test --timeout 60000 on Bun)
deno fmt --check                      # the format CI checks
npm run build && node scripts/npm/smoke.ts && deno publish --dry-run    # the packages
node scripts/npm/shims.ts --smoke     # the packages under their old names, in an app made before
```

- After changing a feature, `deno run -A scripts/describe.ts --docs`; after changing an export,
  `deno run -A scripts/digest.ts`; after changing docs,
  `python3 scripts/docs-index.py && deno fmt docs`.
- This file is a map: a rule's detail goes in the page its line links. `testing/agents-md.test.ts`
  checks its imports, links and version. Releases are tags the maintainers push: don't tag or
  publish.
