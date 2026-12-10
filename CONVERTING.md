# Converting features to their own folders

Temporary, for this branch. This is the recipe for moving Pairz's features, and the packages'
features, out of their themes. Each agent works in its own worktree, branched from
`refactor/features-convention`, and converts its group's features one at a time (see
[the groups](#the-groups)). `identity`, `contacts` and `dev-sign-in` are done: read
`features/identity/`, `features/contacts/` and `features/dev-sign-in/` before you start.

## The rules

- **Nothing a feature declares changes:** its name, Actions, collections, queries, events, Views,
  schemas, indexes, flags, and who may call what. `scripts/same-features.ts` proves it. A difference
  it reports is a bug in your conversion, not something to explain away. The only expected
  differences are `directory`'s (see [the exceptions](#the-two-expected-differences)).
- **One folder per feature, named after the feature:** `features/<name>/`, so `dev-sign-in`, not
  `dev`, and `mcpClient` as it is spelled. A package's features go in
  `packages/<pkg>/features/<name>/`. A file that defines several features becomes one folder for
  each. A host side (`<name>-web`, `<name>-terminal`) isn't a folder of its own: it is the web or
  terminal side of `features/<name>/`.
- **The new entry exports the feature by the camelCase of its name** (`usage`, `terminal`,
  `chatChannelsPtBr`, `spacesTerminal`), and by default. There is no other name and no alias there.
  The old entries keep their old names until the end of the refactor, through the files you leave at
  the old path.
- Code that isn't a declaration goes in `lib/`. A feature's public API, for apps and for other
  features alike, is its `contract.ts`.
- **A Route calls as its caller:** `ctx.runtime.call(action, input, { actor: ctx.actor })`. Who may
  call is the Action's `allow`, not a check in the Route. Only a sign-in (which proves who someone
  is) and a webhook (which checks a provider's signature) call as the system. Keep that as you move
  Routes; the one place that breaks it is fixed by group 7 (see
  [the exceptions](#the-two-expected-differences)).

## Working in parallel: what you touch

Other agents are converting other features at the same time. To keep merges clean:

- **You touch** your features' new folders, their old folders (which end up holding only forwarding
  files, see step 7), the tests you move, and the import lines that named files you moved (in tests,
  `examples/`, `bench/`, `scripts/`, `testing/`).
- **You don't touch** `deno.json` or `package.json` `exports`, `docs/reference/`, `CHANGELOG.md`, or
  a theme's shared files (`features/<theme>/mod.ts`, `web.tsx`, `terminal.ts`, `contract.ts`). The
  forwarding files keep all of those working. Your report lists what to add to them, and the
  coordinator merges it.
- The packages group owns `packages/`. It edits a package's own `mod.ts`, `web.tsx` and
  `contract.ts` directly, with no forwarding files. Each package keeps its entries (`.`, `./web`,
  `./contract`), and those files re-export the generated ones, as `packages/work/mod.ts` does.
- If you can't avoid a shared file, change only the lines that name your features, and say so in
  your report.

## Steps, for each feature

1. Measure the old code first (see [the report](#your-report)).
2. `git mv` each file to its place in `features/<name>/` (the mapping is below), so history follows.
3. Split files that declare several things into one file per declaration, each with a default
   export. Shared code (the old `shared/`, helpers several files use) goes to `lib/`.
4. Give the declarations types (see [types](#types-that-match-the-old-schemas)):
   - Action inputs become the type of `run`'s second parameter.
   - Collections use `defineCollection<T>`.
   - Keep a hand-written schema only where the type can't say it.
5. Write `feature.ts`, plus `feature.web.ts` or `feature.terminal.ts` if needed, with the feature's
   own fields. Put the old `defineFeature`'s doc comment on top.
6. Run `deno task gen:features`. In a package, see [packages](#packages). It writes `mod.ts`, and
   `web.ts` and `terminal.ts` when there is something for them, into the folder. Commit them and
   never edit them.
7. Forward from the old path. For each old file that other files import (`mod.ts`, `web.tsx`,
   `terminal.ts`, `contract.ts`, a file like `channels.ts` that a theme imports), leave a file at
   the same path that only re-exports the new folder's entries. For example,
   `features/access/spaces/mod.ts`:

   ```ts
   // Moved to features/spaces/: this file keeps the old entry points working until they go.
   export * from "../../spaces/mod.ts";
   // An old name:
   export { spacesTerminal as accessTerminal } from "../../spaces/terminal.ts";
   ```

   - Re-export `default` (`export { default } from …`) if the old file had one.
   - Keep each name the old file exported: `same-features` checks every entry's exports.
   - A forwarding file may contain only `export … from` lines, and only from a feature folder's
     `mod.ts`, `web.ts`, `terminal.ts` or `contract.ts`. `testing/boundaries.test.ts` allows exactly
     that. A comment goes on a line of its own: one after an `export` fails that test.
8. Move the tests (see [tests](#tests)) and fix every import of a moved file (`git grep` the old
   path).
9. Run [the checks](#checks), then commit. Use one commit per feature, with the branch's co-author
   line.

## Where each file goes

| Old                                                       | New, in `features/<name>/`                                         |
| --------------------------------------------------------- | ------------------------------------------------------------------ |
| `defineFeature({ name, requires, guard, who, check, … })` | `feature.ts`: `export default { … } satisfies Partial<Feature>`    |
| An Action `"person.rename": { … }`                        | `actions/person.rename.ts`: `export default defineAction({ … })`   |
| A collection `person` with its queries                    | `collections/person.ts`: `export default defineCollection<T>({…})` |
| An event, Processor or schedule `x`                       | `events/x.ts`, `processors/x.ts`, `schedules/x.ts`                 |
| A resource kind `names` (its object of entries)           | `resources/names.ts`                                               |
| An adapter `adapters.mail.local`                          | `adapters/mail/local.ts`                                           |
| A Route `/signin/dev`                                     | `routes/signin/dev.ts` (a folder is a path segment)                |
| A Route `/hooks/voice/:name/over`                         | `routes/hooks/voice/[name]/over.ts` (`[name]` is `:name`)          |
| A Route `/files/:path*`                                   | `routes/files/[...path].ts`                                        |
| A View `context:notes`                                    | `views/context/notes.ts` (a folder is a colon)                     |
| `<name>-web`'s own fields, Views, resources               | `feature.web.ts`, `views/web/…`, `resources/web/…`                 |
| `<name>-terminal`'s                                       | `feature.terminal.ts`, `views/terminal/…`, `resources/terminal/…`  |
| `shared/*.ts`, helpers                                    | `lib/*.ts`                                                         |
| `contract.ts`                                             | `contract.ts`                                                      |
| `features/<theme>/tests/<name>.test.ts`                   | `tests/<name>.test.ts`                                             |

Some special cases:

- A host side with no fields of its own still gets a `feature.web.ts` (`export default {}`) if its
  old declaration had a doc comment. The generated export carries the comment, and the reference
  pages read it.
- A feature that isn't a host side can't take `.tsx` View files; its Views must be `.ts`. This
  affects `web-shell` and `terminal-shell`. Give each View a `.ts` file that re-exports the
  component from `lib/` (`export { shellView as default } from "../lib/shell.tsx";`), as the old
  `mod.ts` did.
- A Route with a bare `*` or a host (`/files/*`, `/o/:org/*`, `*://*:*/*`) can't be a file name. A
  feature with one keeps **all** its Routes in `feature.ts`, because a `routes/` folder would
  replace them. The same holds for every kind: it lives in folders or in `feature.ts`, never both.

## Types that match the old schemas

The schema generated from a type must equal the old one key for key, though key order doesn't
matter. Compare the generated `mod.ts` with the old schema before you delete it. The type reader
does this:

- **Basic types:**
  - `string`, `number`, `boolean` and arrays map directly.
  - A string literal or a union of them gives `{ type: "string", enum: [...] }`; a single literal
    gives an enum of one. Where the old schema has a bare enum (`{ enum: ["a", "b"] }`, no `type`),
    type it as the union anyway: `same-features` takes the two as the same when the type takes every
    member (all strings with `string`, numbers with `number`, whole numbers with `integer`), and
    prints how many it took that way (`--verbose` lists them). An enum spread from a constant
    (`{ enum: [...ENGINES] }`) can be its type, `(typeof ENGINES)[number]` or `keyof typeof PANEL`,
    when the constant's type keeps the literals (`as const`, not `: Record<string, string>`).
  - `T | null` gives `type: [T, "null"]`, with T's constraints alongside. `@integer` on
    `number | null` gives `type: ["integer", "null"]`. An object or null (`Open | null`) gives
    `anyOf: [T, { type: "null" }]`, in the order written: `null | Template` puts null first.
  - Kinds alone are one `type` list, in the order written, null last:
    `string | Record<string, unknown> | Json[]` gives `{ type: ["string", "object", "array"] }`.
  - Any other union is an `anyOf`, in the order written. To constrain one member, tag a named type
    for it (`/** @maxItems 100 */ type InOrder = Param[]`): tags on the field apply to the field.
  - `Json` (from the runtime) gives `{}`, any JSON value, and `Json[]` gives `{ type: "array" }`.
    `unknown` is an error on purpose, so use `Json` where the old schema says `{}`.
- **Closed objects:** an object with no index signature is closed (`additionalProperties: false`).
  Its properties and `required` are sorted, and `?` makes a property optional. An Action that takes
  nothing (`{ type: "object", additionalProperties: false }`) types its input
  `Record<string, never>`. For the same with `properties: {}`, as 6 old schemas have it, type it
  `NoFields` (from the runtime). Don't write `{}`, which `deno lint` refuses (`ban-types`). Leaving
  `run`'s input parameter out gives the same schema too, but then a call may omit the input as well.
- **`Record<string, T>`** gives `{ type: "object", additionalProperties: T }`, with no `properties`.
- **Open objects:** an `unknown` index signature makes an object open (no `additionalProperties`),
  as every Pairz collection is. Write `[field: string]: unknown` in the type, or
  `& Record<string, unknown>`. `Record<string, unknown>` alone gives `{ type: "object" }`. For
  examples, see `features/identity/collections/` and `features/contacts/collections/contact.ts`.
- **A schema constant, embedded:** `field: Infer<typeof CONST>` or `field?: Infer<typeof CONST>`
  gives `CONST` exactly as it is written, a bare `{ enum: [...] }` included. In a union it stays a
  branch of its own: `Infer<typeof LATEST> | null` gives `anyOf: [LATEST, { type: "null" }]`, as
  `chat.archive`'s `latest` and boards' `orNull(…)` say it. The compiler must read `CONST` as a
  value: whatever it names must be `as const` too (boards' `LIMITS`, routines' `KINDS`). Otherwise
  it quietly writes the TypeScript type instead, its constraints lost: `same-features` shows it.
- **Comments:** a `/** doc */` comment on a property becomes its `description`. The old schemas have
  almost none, so put prose in `//` comments, and put tags alone in their own `/** */`. For example,
  see `features/contacts/actions/contact.start.ts`. The same holds for a type alias a collection's
  field uses: its `/** doc */` comment becomes that field's `description`, so comment it with `//`.
- **Tags**, one per line: `@minLength`, `@maxLength`, `@pattern`, `@format`, `@minimum`, `@maximum`,
  `@exclusiveMinimum`, `@exclusiveMaximum`, `@minItems`, `@maxItems`, `@uniqueItems`, `@default`,
  `@examples`, `@integer`.
- **The `_id` field:** leave the top-level `_id` out of a document type. Export
  `type X = XFields & { _id: string }` if the old type had it. Where code needs the document without
  its `_id`, export `XFields` and use it: `Omit<X, "_id">` of an open type keeps only the index
  signature and loses the named fields. For example, see `features/chat/collections/live.ts`.

A named query keeps its params untyped and casts them inside (`params as { secret: string }`). Typed
params would give the query an `input` it never had.

**Coverage:** each of the 292 Action inputs and 91 collection schemas across the features and
packages can be written as a type that gives the same schema, or one `same-features` takes as the
same (a bare enum, as a union of literals).

**Always hand-written**, each for that one declaration (counts are over all features and packages):

- an event's `schema` (`events/x.ts`) and a tool's `input` (`tool()` in a resource): the compiler
  reads neither from a type;
- bare-`*` and host Routes: 9, in `chat`, `maintenance`, `mcp`, `whatsapp`, `computers` and
  `directory`, which keep all their Routes in `feature.ts`;
- `workers`, `labels`, `check`, `who`, `guard`, `defaults`, `requires`: always in `feature.ts`;
- feature factories (`openapi(…)`, `computerDownloads(…)`, directory's `member`): functions in
  `lib/`, exported from the feature's `contract.ts`. `openapi` has no feature of its own, so leave
  it in `features/agents/openapi/`.

## Contracts and names

- `lib/` holds everything that isn't a declaration: helpers, shared types, React components. The
  compiler ignores it, apart from its `.css`.
- `contract.ts` is the feature's public API: document types, resource shapes, constants, helpers,
  and every value the old entry exported that isn't the feature (`hash`, `verify`, `hookRoute`,
  `startPool`), re-exported from `lib/`. The generated `mod.ts` re-exports it whole. What only the
  browser loads (React hooks, calls over HTTP) goes in `contract.web.ts`, which only the generated
  `web.ts` re-exports, so the server's entry stays free of it: see `directory`'s.
- The old names (`usageFeature`, `terminalFeature`, `accessTerminal`, `chatChannelsPtBR`) are
  aliases in the forwarding files only, never at the new entry.
- `terminal`: the new entry's `terminal` is the feature. The terminal host's `terminal` function
  stays exported from the old entry (`features/interfaces/terminal/mod.ts`); keep it out of the
  feature's contract.
- A theme's `contract.ts` may re-export `../<name>/contract.ts`.

## The two expected differences

Both are in `directory`, group 7's, and both change what it declares on purpose:

1. **`member` is no longer a field of the feature.** Put it in `lib/` and export it from directory's
   `contract.ts` as `directoryMember` (the camelCase of the `directory-member` feature it makes).
   `packages/directory/mod.ts` exports both, with no `Object.assign`. Expected: `member` gone from
   `directory: data`.
2. **The console Routes call as the staff member.** `packages/directory/routes/console.ts` checks
   staff in the Route (`staffOnly`) and then calls `org.list`, `org.suspend`, `org.rename`,
   `org.place`, `org.delete`, `code.list`, `code.create` and `code.revoke` as the system, so the
   record never names the staff member. Make them pass `{ actor }`, and put "staff only" in those
   Actions' `allow` rather than in the Route. Keep their inputs as they are (`code.create`'s `by`
   included). Expected: those Actions' `allow` under `directory: describe actions[…]`, and nothing
   else.

   The console Routes that only called those Actions are gone: staff's console calls the Actions
   over the directory's REST API, as the staff member. Expected, too: the Routes `/console/orgs`,
   `/console/orgs/:org`, `/console/orgs/:org/:what`, `/console/codes` and `/console/codes/revoke`
   gone from `directory: describe routes[…]` and `directory: data routes`, the download of an org's
   rows in their place as `/console/orgs/:org/export`, and `directory: describe listing.problems`,
   which names the routes not under `/directory`. The route checked the org's name staff typed
   before deleting it; `org.delete` checks it now, so its input takes it: expected,
   `directory: describe actions[org.delete].input.properties.confirm`.

List both in your report, as differences you expected and checked.

## Tests

- A test of one feature moves to `features/<name>/tests/`. A test of several features stays where it
  is. Shared helpers (`features/access/tests/join.ts`) stay put; import them by path.
- Imports: the feature from `../mod.ts`, everything else from where it now is. Tests may import
  anything.
- The compiler skips `tests/`.

## Packages

In `packages/<pkg>/`, features go in `features/<name>/` and import `pairz` by name. To generate
them, run `deno run -A ../../cli/mod.ts gen --package` there. Without `node_modules`, the compiler
can't find TypeScript in a package. Lend it the cached copy, then remove it:

```sh
mkdir -p node_modules && ln -s ~/Library/Caches/deno/npm/registry.npmjs.org/typescript/6.0.3 node_modules/typescript
deno run -A ../../cli/mod.ts gen --package        # then --check
rm -rf node_modules
```

A package needs no `tsconfig.json` for this: the compiler reads its bare `pairz`, which the
workspace sends to `runtime/mod.ts`, without `allowImportingTsExtensions`.

`packages/work` uses app mode (`pairz gen`, `.pairz/build/`, `app.ts`, `SURFACE.md`). Moving it to
package mode is part of the packages group: its generated features come out the same.

## Checks

All of these must pass before each commit. `BASE` is the commit your branch started from:

```sh
BASE=$(git merge-base HEAD refactor/features-convention)
deno task gen:features --check                      # and, in a package, gen --package --check
deno run -A scripts/same-features.ts --base "$BASE" <name> [<name>-web] [<name>-terminal]
deno run -A scripts/same-features.ts --base "$BASE" # all of them, before your last commit
deno fmt --check
deno lint <the files you touched>
deno task check
deno test -A --unstable-no-legacy-abort features/<name> <the tests you moved or touched>
deno test -A testing/boundaries.test.ts
```

`same-features` exits with 1 on a difference and 2 when a tree can't be read (it says what failed).
Fix both. Don't run `describe.ts --docs`: field order in the reference changes with sorted schemas,
and the merge regenerates it once.

## Your report

For each feature:

- **What was done:**
  - the new folder;
  - the forwarding files left behind;
  - what stayed hand-written and why;
  - anything unexpected.
- **Size before and after**, as `scripts/feature-size.ts` measures it. Run it on the old paths at
  `BASE`, then on the new folder plus the old paths (the forwarding files):

  ```sh
  deno run -A scripts/feature-size.ts --ref "$BASE" features/access/spaces
  deno run -A scripts/feature-size.ts features/spaces features/access/spaces
  ```

  It prints files, lines and hand-written schema nodes. The pilot went from 21 files, 1007 lines and
  53 nodes to 32 files, 950 lines and 15 nodes.
- **What to merge into the shared files:**
  - the `deno.json`/`package.json` exports to add
    (`"./features/<name>": "./features/<name>/mod.ts"`, plus `/web` and `/terminal`);
  - the CHANGELOG line;
  - any shared file you had to touch.

## The groups

| Group | Features, in order                                                                                                                                                                                 | Now in                                                                       |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| 1     | `computers` (and `-web`, `-terminal`); `computerDownloads` and the program pool go into its contract                                                                                               | `features/compute/`                                                          |
| 2     | `history`, `chat-channels`, `chat-channels-pt-br`, `chat` (and `-web`, `-terminal`)                                                                                                                | `features/agents/chat/`, `history/`                                          |
| 3     | `webTools`, `memory-extraction`, `memory` (and `-web`, `-terminal`), `skills` (`-web`), `routines` (`-web`), `mcpClient`                                                                           | `features/agents/`                                                           |
| 4     | `spaces` (and `-web`, `-terminal`), `accounts` (`-web`)                                                                                                                                            | `features/access/`                                                           |
| 5     | `google-sign-in`, `email`, `password-sign-in`, `email-sign-in`, `usage` (and `-web`, `-terminal`), `models`                                                                                        | `features/access/email/`, `google/`, `features/billing/`, `features/models/` |
| 6     | `maintenance`, `api` (`-web`), `push` (`-web`), `terminal`, `terminal-shell`, `web-shell`, `web-lines`, `mcp`, `voice`, `whatsapp` (`-web`)                                                        | `features/interfaces/`                                                       |
| 7     | `packages/work` to package mode, then `stripe`, `stripe-webhook`, `team` (`-web`), `tiers` (`-web`), `credits` (`-web`), `directory` (`-web`), with its console Routes calling as the staff member | `packages/`                                                                  |
