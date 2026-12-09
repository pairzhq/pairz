# Converting a feature to its own folder

Temporary, for this branch: the recipe for moving Pairz's features out of their themes, one feature
(with its web and terminal sides) per agent. `identity`, `contacts` and `dev-sign-in` are done: read
`features/identity/`, `features/contacts/` and `features/dev-sign-in/` before you start, and copy
what they do.

## The rules

- **Nothing a feature declares changes:** its name, Actions, collections, queries, events, Views,
  schemas, indexes, flags, and who may call what. `scripts/same-features.ts` proves it; a difference
  it reports is a bug in your conversion, never something to explain away.
- **One folder per feature, named as the feature:** `features/<name>/` (`dev-sign-in`, not `dev`). A
  file that defines several features becomes one folder for each. A host feature (`<name>-web`,
  `<name>-terminal`) isn't a folder: it's the web or terminal side of `features/<name>/`.
- **Every public name stays:** whatever the old entry exported is still exported there, by the same
  name, and from the new entry `pairz/features/<name>` too.
- Code that isn't a declaration goes in `lib/`. What other features may import goes in
  `contract.ts`.
- Touch only your feature's folder, the lines of its theme and of `deno.json`/`package.json` that
  name it, and the imports of the files it moved. Don't regenerate or commit `docs/reference/` or
  `CHANGELOG.md`: the merge does that once.

## Steps

1. Check the [blocked list](#blocked-a-decision-first). If your feature is there, stop.
2. `git mv` each file to its place in `features/<name>/` (the mapping is below), so history follows.
3. Split files that declare several things into one file per declaration, each with a default
   export. Shared code (old `shared/`, helpers several files use) goes to `lib/`.
4. Turn hand-written Action inputs into types on `run`'s second parameter where the generated schema
   would be identical (see [Types](#types-that-match-the-old-schemas)); keep the rest explicit.
5. Write `feature.ts` (and `feature.web.ts`, `feature.terminal.ts`) with the feature's own fields
   and the old `defineFeature`'s doc comment on top.
6. Run `deno task gen:features`. It writes `mod.ts` (and `web.ts`, `terminal.ts`) into the folder.
   Commit them; never edit them.
7. Point the theme at the new folder: its `mod.ts`, `web.tsx`, `terminal.ts` and `contract.ts`
   re-export the new files (see `features/access/mod.ts`). Old entry keys in `deno.json` that
   pointed into the old folder now point at the new files.
8. Add the new entries to `deno.json` `exports`, and the same lines in the same order to
   `package.json`: `./features/<name>` → `./features/<name>/mod.ts`, plus `/web` and `/terminal`
   when generated. Put them after the theme's last key.
9. Move the tests (see [Tests](#tests)), fix every import of the old paths
   (`git grep -n "<theme>/<old-folder>/"`), and run [the checks](#checks).
10. Commit: one commit per feature, its message ending with the co-author line the branch uses.

## Where each file goes

| Old                                                       | New, in `features/<name>/`                                        |
| --------------------------------------------------------- | ----------------------------------------------------------------- |
| `defineFeature({ name, requires, guard, who, check, … })` | `feature.ts`: `export default { … } satisfies Partial<Feature>`   |
| An Action `"person.rename": { … }`                        | `actions/person.rename.ts`: `export default defineAction({ … })`  |
| A collection `person` with its queries                    | `collections/person.ts`: `export default defineCollection({ … })` |
| An event, Processor or schedule `x`                       | `events/x.ts`, `processors/x.ts`, `schedules/x.ts`                |
| A resource kind `names` (its object of entries)           | `resources/names.ts`                                              |
| An adapter `adapters.mail.local`                          | `adapters/mail/local.ts`                                          |
| A Route `/signin/dev`                                     | `routes/signin/dev.ts` (a folder is a path segment)               |
| A View `context:notes`                                    | `views/context/notes.ts` (a folder is a colon)                    |
| `<name>-web`'s own fields, Views, resources               | `feature.web.ts`, `views/web/…`, `resources/web/…`                |
| `<name>-terminal`'s                                       | `feature.terminal.ts`, `views/terminal/…`, `resources/terminal/…` |
| `shared/*.ts`, helpers                                    | `lib/*.ts`                                                        |
| `contract.ts`                                             | `contract.ts`                                                     |
| `features/<theme>/tests/<name>.test.ts`                   | `tests/<name>.test.ts`                                            |

A host feature with no fields of its own still gets a `feature.web.ts` (`export default {}`) when
its old declaration had a doc comment: the generated export carries it, and the reference pages read
it.

## Types that match the old schemas

The compiler's schema from a type must equal the old one, key for key (order aside). Compare the
generated `mod.ts` with the old `input` before you delete it. What the type reader does:

- `string`, `number`, `boolean`, literals (`"a" | "b"` is `enum`, sorted; `true` is `const`),
  arrays, tuples, `T | null` (`anyOf`), `Record<string, T>`.
- Every object is closed (`additionalProperties: false`), its properties and `required` sorted. `?`
  is optional; everything else is required.
- A `/** doc */` comment on a property is its `description`. Prose that wasn't a description in the
  old schema goes in a `//` comment, and tags alone in their own `/** */` (see
  `features/contacts/actions/contact.start.ts`).
- Tags, one per line: `@minLength`, `@maxLength`, `@pattern`, `@format`, `@minimum`, `@maximum`,
  `@exclusiveMinimum`, `@exclusiveMaximum`, `@minItems`, `@maxItems`, `@uniqueItems`, `@default`,
  `@examples`, `@type integer`.

Keep the explicit `input` (or `schema`) when the old one has any of these, since a type can't say
it:

- an open object (no `additionalProperties: false`), anywhere in it;
- `type: ["string", "null"]` (a type gives `anyOf`), `oneOf`, `allOf`, `not`, `$ref`, `title`,
  `multipleOf`, `minProperties`;
- `{ type: "boolean", enum: [true] }` (a type gives `const`), `additionalProperties: {…}` without
  `properties: {}` (a type adds it);
- an integer that may be null (`@type integer` on `number | null` gives `multipleOf: 1`);
- a `@pattern` containing `*/`, or with spaces at either end.

A collection's schema stays hand-written, with `Infer` for its document type (see
`features/identity/collections/person.ts`): Pairz's collections leave their documents open, and a
generated one is closed.

A named query keeps its params untyped, cast inside (`params as { secret: string }`): typed params
give the query an `input` it never had. Type them only when the old query had that `input`.

## `lib/`, contracts and public names

- `lib/` holds everything that isn't a declaration: helpers, shared types, React components. The
  compiler ignores it (but for its `.css`).
- `contract.ts` is what other features may import: document types, resource shapes, constants,
  declaration helpers. The generated `mod.ts` re-exports it whole.
- A value the old entry exported that isn't the feature (`hash`, `verify`, `hookRoute`) is exported
  from `contract.ts`, re-exported from `lib/` (`export { hash } from "./lib/secret.ts"`). This lets
  other features import it too, which is still to be decided: until then, do as `identity` does.
- The new entry exports the feature as its name in camel case (`devSignIn`, `contactsWeb`), and by
  default. If the old name differs, the feature is [blocked](#blocked-a-decision-first).
- A theme's `contract.ts` re-exports `../<name>/contract.ts`; `testing/boundaries.test.ts` allows
  that and nothing else.

## Tests

- A test of this feature moves to `features/<name>/tests/`. A test of several features stays in its
  theme. Shared helpers (`features/access/tests/join.ts`) stay put; import them by path.
- Imports: the feature from `../mod.ts`, the rest of its old theme from `../../<theme>/mod.ts`.
  Tests may import anything.
- The compiler skips `tests/`.

## Checks

All must pass before you commit:

```sh
deno task gen:features --check
deno run -A scripts/same-features.ts <name> [<name>-web] [<name>-terminal]   # those it has
deno fmt --check
deno lint <the files you touched>
deno task check
deno test -A --unstable-no-legacy-abort features/<name> features/<theme> <tests that import what moved>
deno test -A testing/boundaries.test.ts
deno run -A scripts/describe.ts --docs --check
```

`same-features` also fails when an old entry lost an export. If `describe.ts --docs --check` says a
reference page is stale, run it without `--check` and read the diff: properties in a new order are
expected (a generated schema is sorted); anything else is a difference to fix. Then restore
`docs/reference/` (`git checkout docs/reference`): the merge regenerates it.

## What stays hand-written

These have no file convention. Keep them in `feature.ts`, as they were:

- Routes with parameters or wildcards (`/accounts/callback/:provider`, `/files/*`, `*://*:*/*`). A
  feature with one keeps **all** its routes in `feature.ts`: a `routes/` folder would replace them.
  The same goes for any kind: it's in folders or in `feature.ts`, never both.
- `workers`, `labels`, `check`, `defaults`, `who`, `guard`, `requires`.
- A function that makes a feature (`computerDownloads(…)`): it stays a function, in `lib/`, exported
  from `contract.ts`.

## Blocked: a decision first

Don't convert these yet; each waits on a decision:

- **Exported under another name:** `chat-channels-pt-br` (`chatChannelsPtBR`), `spaces-terminal`
  (`accessTerminal`), `usage` (`usageFeature`), `terminal` (`terminalFeature`; `terminal` is also
  the terminal host's function, which a generated `terminal` would shadow).
- **More than a feature:** `directory` is `Feature & { member }`.
- **Packages:** `packages/work` already uses the convention through `pairz gen` (app mode). Moving
  it, and `packages/billing`, `team` and `directory`, to `pairz gen --package` is one task for
  later.

## Who does what

| Feature (and its sides)           | Now in                              | Size | Notes                                           |
| --------------------------------- | ----------------------------------- | ---- | ----------------------------------------------- |
| `chat` (`-web`, `-terminal`)      | `features/agents/chat/`             | L    | `/files/*` route, `check`                       |
| `chat-channels`                   | `features/agents/chat/channels.ts`  | S    | resources only                                  |
| `history`                         | `features/agents/history/`          | S    |                                                 |
| `memory` (`-web`, `-terminal`)    | `features/agents/memory/`           | M    |                                                 |
| `memory-extraction`               | `features/agents/memory/mod.ts`     | S    | its own folder                                  |
| `routines` (`-web`)               | `features/agents/routines/`         | M    |                                                 |
| `skills` (`-web`)                 | `features/agents/skills/`           | M    |                                                 |
| `mcpClient`                       | `features/agents/mcpclient/`        | M    | folder `features/mcpClient/`                    |
| `webTools`                        | `features/agents/webtools/`         | S    | folder `features/webTools/`                     |
| `models`                          | `features/models/`                  | M    | already its own folder; 7 inputs stay explicit  |
| `spaces` (`-web`)                 | `features/access/spaces/`           | L    | `labels`; `-terminal` blocked                   |
| `accounts` (`-web`)               | `features/access/accounts/`         | L    | `:provider` route                               |
| `email`                           | `features/access/email/mod.ts`      | S    | adapter                                         |
| `email-sign-in`                   | `features/access/email/`            | L    | 9 routes                                        |
| `password-sign-in`                | `features/access/email/password.ts` | M    |                                                 |
| `google-sign-in`                  | `features/access/google/`           | M    | `verify` is public                              |
| `usage` (`-web`, `-terminal`)     | `features/billing/usage/`           | M    | blocked (name)                                  |
| `computers` (`-web`, `-terminal`) | `features/compute/computers/`       | L    | wildcard routes, `workers`, `computerDownloads` |
| `api` (`-web`)                    | `features/interfaces/api/`          | S    |                                                 |
| `maintenance`                     | `features/interfaces/maintenance/`  | S    | `/maintenance/*` route                          |
| `mcp`                             | `features/interfaces/mcp/`          | M    | `/mcp/*` route                                  |
| `push` (`-web`)                   | `features/interfaces/push/`         | M    |                                                 |
| `terminal`, `terminal-shell`      | `features/interfaces/terminal/`     | M    | `terminal` blocked (name)                       |
| `voice`                           | `features/interfaces/voice/`        | L    | `:name` routes                                  |
| `web-shell`, `web-lines`          | `features/interfaces/web/`          | M    | `/web/:name` route                              |
| `whatsapp` (`-web`)               | `features/interfaces/whatsapp/`     | L    | `/hooks/whatsapp/*` route, 10 collections       |
