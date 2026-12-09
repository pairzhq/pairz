---
title: "The compiler: plugins from folders"
description: "Start an app with pairz init. Generate plugin entry points, Action inputs and collection schemas from TypeScript. Get checked names, watch for changes, check the build or take over a plugin by hand. Review a change by its SURFACE.md diff first. A whole plugin, end to end, and its tests without an API key."
section: Guides
order: 10
---

# The compiler: plugins from folders

An app keeps its declarations in files and chooses its plugins in `app.ts`. The compiler writes the
imports that assemble each plugin. It runs during development and build. The runtime loads ordinary
TypeScript modules.

## Start an app

On Node 24 or newer:

```sh
npx pairz@1.0.0-rc.94 init orders
cd orders
npm run dev
```

`pairz init [dir]` uses an empty directory (the current one by default) and names the app after it:
`init orders` makes the `orders` package. The app depends on the Pairz that made it or a later
compatible one (`"pairz": "^1.0.0-rc.94"`). It installs the app's npm dependencies and runs the
compiler. Open the address the server prints and sign in by name on this machine. The example shows
how many orders await shipment. It uses an in-memory store.

`npm test` checks the example plugin with `describe()`. `npm run check` runs, in order:
`pairz gen --check` (the committed names and `SURFACE.md` are current), `tsc --noEmit` (with
`noUnusedLocals` and `noUnusedParameters` in `tsconfig.json`), `eslint .` (`typescript-eslint`'s
recommended rules, and `@typescript-eslint/no-unused-vars` as an error; a parameter starting with
`_` may go unused), `prettier --check .` and `npm test`. ESLint and Prettier belong to the app.
`npm run build` generates the modules and type-checks the app. `npm start` serves it. The server
loads `.env` when there is one, and the scripts pass Node `--disable-warning=ExperimentalWarning`,
so a SQLite store (`node:sqlite`, still experimental on Node 24) starts quietly.

## The files and their names

Each declaration has a default export. Its filename, without the extension, is the registry name.
Keep named queries with the collection they read.

| Path inside `plugins/orders/`    | What the compiler registers                                                         |
| -------------------------------- | ----------------------------------------------------------------------------------- |
| `collections/order.ts`           | Collection `order`, including its schema, indexes and queries                       |
| `actions/order.ship.ts`          | Action `order.ship` (keep the dots in its filename)                                 |
| `events/order.shipped.ts`        | Event `order.shipped`                                                               |
| `processors/receipt.ts`          | Processor `receipt`                                                                 |
| `schedules/dispatch.ts`          | Schedule `dispatch`                                                                 |
| `resources/tools.ts`             | The object of entries under `resources.tools`                                       |
| `adapters/mail/local.ts`         | `adapters.mail.local`                                                               |
| `routes/orders.ts`               | The Route at `/orders`                                                              |
| `views/orders.ts`                | Text View `orders`                                                                  |
| `views/tool/ship_order.ts`       | Text View `tool:ship_order`                                                         |
| `views/web/screen/orders.tsx`    | Web View `screen:orders`                                                            |
| `views/terminal/orders.ts`       | Terminal View `orders`                                                              |
| `resources/web/spaceTabs.ts`     | `resources.spaceTabs` of the web plugin, which only the browser reads               |
| `resources/terminal/commands.ts` | `resources.commands` of the terminal plugin                                         |
| `plugin.ts`                      | The plugin's own fields, including `requires`, `guard`, `who`, `check` and `labels` |
| `plugin.web.ts`                  | The web plugin's own fields, such as `requires: ["web-shell"]`                      |

An Action's filename has a dot in it (`order.ship.ts`). A View or a resource in a host's folder
(`web/`, `terminal/`) goes to that host's plugin only. Put a resource that only the browser reads
there: a space's tabs (`spaceTabs`), the command palette (`palette`), a conversation's tool Views
(`toolViews`), `suggestions` and `welcome`. The server never loads it, and the app needs no plugin
of its own for it. A host's plugin takes its own fields from `plugin.web.ts` or
`plugin.terminal.ts`, as the server's does from `plugin.ts`: a front end that draws in another
plugin's front end says so there (`requires: ["web-shell"]`). A folder under a View's host supplies
a colon in its name, including on Windows. Web and terminal Views can use `.ts` or `.tsx`. Put
shared code and shared UI components in `lib/`. Another plugin imports only the plugin's
`contract.ts`. The compiler skips both, but for the `.css` files in `lib/` (see
[A plugin package's CSS](#a-plugin-packages-css)). A misplaced file in a declaration folder, a
missing default export or two files giving the same host View its name stops generation.

Give the orders plugin a shared caller rule in `plugins/orders/plugin.ts`:

```ts
import { people, type Plugin } from "pairz";

export default { defaults: { allow: people } } satisfies Partial<Plugin>;
```

Then `plugins/orders/collections/order.ts` declares the document and the query the screen reads:

```ts
import { defineCollection } from "pairz";

type Order = { shipped: boolean };

export default defineCollection<Order>({
  queries: {
    pending: (orders) => orders.countDocuments({ shipped: false }),
  },
});
```

## An Action's input from its type

Give the second parameter of `run` a type. In `plugins/orders/actions/order.place.ts`, for example,
an order may only be placed for an existing customer:

```ts
import { defineAction, failure, people } from "pairz";

export default defineAction({
  description: "Place an order for a customer.",
  allow: people,
  run: async (ctx, input: {
    /** The customer placing the order. */
    customerId: string;
    /** @minimum 1 */
    quantity: number;
    note?: string;
  }) => {
    const customer = await ctx.db.collection("customer").findOne({ _id: input.customerId });
    if (!customer) throw failure("not_found", "No such customer.", { public: true });
    const { insertedId } = await ctx.db.collection("order").insertOne(input);
    return { order: insertedId };
  },
});
```

Install `typescript` as a devDependency (`npm install -D typescript` or
`deno add --dev npm:typescript`). Run `pairz gen` after changing the type. It writes a closed object
schema in the plugin's generated `mod.ts`. Here `customerId` and `quantity` are required, `note` is
optional, and a quantity below one is refused. A tool sees the words on `customerId` when it lists
the Action. The runtime uses this same schema for calls from code, REST and MCP.

If an inline `allow` reads the input, put it after `run` so TypeScript can infer its parameter. To
put `allow` first, supply the input type explicitly, for example `defineAction<PlaceOrder>(...)`,
and keep the `input: PlaceOrder` annotation on `run` for the compiler.

An inline type, an imported alias or an interface works. The generator reads TypeScript's view of
the files, including paths from the app's `tsconfig.json`. Give the TypeScript compiler paths for
import-map aliases it cannot resolve on its own.

| The type says                                                     | The schema checks                                                                              |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `string`, `number`, `boolean`, `null`                             | A value of that JSON type                                                                      |
| `"ship"`, `1 \| 2`, `true`                                        | A constant or an enum                                                                          |
| `field?: T`, `field: T \| undefined`                              | The field may be omitted. `T \| null` also accepts an explicit `null`                          |
| `T[]`, `readonly T[]`, `[string, number?]`                        | Array items, or the length and each position of a tuple. A trailing rest has its own item type |
| `Date`                                                            | Generation fails. Use `string` with `/** @format date-time */` for a JSON timestamp            |
| Objects, intersections of object types, `Pick`, `Omit`, `Partial` | Named fields and which ones are required. Extra fields are refused                             |
| `Record<string, T>`                                               | Any string key, with its value checked against `T`                                             |
| A union of objects                                                | The input must fit at least one complete variant (`anyOf`)                                     |

The description comes from the field or its type. A comment on the field takes precedence. Write
tags in that JSDoc comment, one per line:

- `@minimum`, `@maximum`, `@exclusiveMinimum`, `@exclusiveMaximum` take numbers. `@integer` or
  `@type integer` on a `number` requires a whole number.
- `@minLength`, `@maxLength` take character counts. `@pattern ^[A-Z]+$` gives the regular
  expression, and `@format email`, for example, gives a string format.
- `@minItems`, `@maxItems` take item counts. `@uniqueItems` requires distinct items.
- `@default` describes a default value. The runtime still passes the input as supplied. Use JSON for
  values such as `@default 1` or `@default false`. `@examples ["AB", "CD"]` gives a JSON array of
  examples.

If a collection already exports `type Product = Infer<typeof schema>`, use `Product` or, for
example, `Pick<Product, "code">`. For a literal schema the generator can read the original
constraints, such as the code's pattern. `Pick`, `Omit` and `Partial` on a simple closed object keep
its selected fields' constraints. When a schema's value or projection can't be read that way, the
generator derives the shape from TypeScript. To share every constraint exactly, use the schema
itself as `input`.

A function, symbol, bigint, class instance, `any`, `unknown`, or a generic whose parameters are
still open gives a generation error. Recursive types and tuples with a rest before a fixed suffix
need a hand-written schema too. The error names the Action and the path, such as
`input.lines[].quantity`. Specify `input` by hand for such a type, for constraints the type and tags
cannot express, to share a schema, or in a plugin with a hand-written `mod.ts`. An explicit `input`
always wins.

A field or a list can embed a collection's type (`Infer<typeof schema>`); its `$defs` and `$ref`s
carry over. On Deno, `gen` resolves type imports through the app's module graph, its import map
included; an import it can't resolve is reported at the import.

## A collection from its type

In `plugins/orders/collections/order.ts`, give `defineCollection` the type of one document. An
imported interface works too.

```ts
import { defineCollection } from "pairz";

interface Order {
  /** The customer placing the order. */
  customerId: string;
  /** @minimum 1 */
  quantity: number;
  note?: string;
  /** @format date-time */
  shippedAt?: string;
}

export default defineCollection<Order>({
  indexes: [["customerId"]],
  queries: {
    customers: async (orders) => (await orders.find({})).map((order) => order.customerId),
  },
});
```

The compiler writes the collection's `schema` into the generated plugin. It uses the same type
rules, comments and tags as an Action input. Every insert, replace and update uses the usual
collection checks. Setting `quantity` to zero with `$set` fails with `detail.field` equal to
`quantity`. In a query or on `ctx.db.collection("order")`, a read returns an `Order` with a string
`_id`. Leave the top-level `_id` out of the document type. The runtime assigns it on insert and
checks the remaining fields against the schema.

An explicit `schema` takes precedence. Use `defineCollection({ schema })` and `Infer<typeof schema>`
to share an existing schema, or to write a plugin by hand. Starting a type-only collection without
its generated schema reports the collection name and how to fix it.

Schema first, the same way: `schema` to `defineCollection`, `input` to `defineAction`. Use
`as const` on a schema kept in a variable, so `Infer` reads its literals. Name each field and its
type, say what's required, and close it (`additionalProperties: false`), as the compiler's schemas
are.

```ts
import { defineCollection, type Infer } from "pairz";

const schema = {
  type: "object",
  properties: { code: { type: "string", minLength: 1 } },
  required: ["code"],
  additionalProperties: false,
} as const;

export type Product = Infer<typeof schema>;
export default defineCollection({ schema });
```

`pairz gen` and `pairz gen --check` stop on a conversion failure. It names the source file and field
and leaves the build alone. Ejecting writes the current schemas into the plugin's own `mod.ts`.
After ejection, maintain those schemas there.

## A named query's input from its type

Give a named query's params a type, as for an Action's `run`. In
`plugins/orders/collections/order.ts`:

```ts
import { defineCollection } from "pairz";

interface Order {
  customerId: string;
  shipped: boolean;
}

export default defineCollection<Order>({
  queries: {
    byCustomer: (orders, params: Pick<Order, "customerId">) =>
      orders.find({ customerId: params.customerId }),
  },
});
```

`pairz gen` writes the query's `input` with the same type rules, comments and tags. The runtime
checks params from outside callers, such as a browser or REST, against it: here `customerId` is
required and other fields are refused. `describe()` lists it. A query written as `{ run, allow }`
gets one from `run` too. Params without a type get none, and a hand-written `input` wins.

## Load a plugin

The compiler writes `mod.ts`, `web.ts` and `terminal.ts` into `.pairz/build/plugins/<name>/`. Keep
`.pairz/build/` in `.gitignore`. In an existing app, add the package import to `package.json`:

```json
{ "imports": { "#pairz/*": "./.pairz/build/*" } }
```

The app still sets the order in `app.ts`:

```ts
import orders from "#pairz/plugins/orders/mod.ts";

export function plugins() {
  return [orders];
}
```

The browser imports `#pairz/plugins/orders/web.ts`, the terminal
`#pairz/plugins/orders/terminal.ts`. Each loads only that host's declarations: its Views and
resources. The compiler itself loads the declaration modules and calls `plugins()` with no settings
([settings are resources](#settings-are-resources-not-code)). Put browser work in the View or its
handlers. Node loads the app's `tsx.ts` loader when present. Bun and Deno load TSX directly.

Run `npx pairz gen` in an npm app. On Deno the entry is
`deno run -A jsr:@pairz/pairz@1.0.0-rc.94/gen`. Pass `--check`, `--watch`, `--eject` or `init [dir]`
after the entry. A JSR app maps `pairz` to the same JSR version in `deno.json`; it uses the same
`package.json` imports for generated modules.

### Settings are resources, not code

`app.ts` reads no environment. The server, the terminal or a test reads it and passes settings to
`plugins(settings)`. Settings choose resources (a key, an adapter, a model), never which plugins
`app.ts` lists: the compiler calls `plugins()` with none, so a plugin listed only with a setting has
no checked names.

List every plugin, always. One missing a setting it needs starts with that part off, says so once at
start, and offers nothing until it's set: Google sign-in without its client id, email sign-in, MCP's
servers and web sites without `links`, memory extraction without its model, email without an adapter
it can send with, dev sign-in where `links` is public. Without a key, the app chooses what runs
offline: the model on `"fake/echo"`, mail on the `console` adapter. Agents name a model alias
(`model: "helper"`), and the app sets what it means.

### What the browser reads besides Views

`web.ts` holds a plugin's `views/web/` Views and its `resources/web/` resources, and `terminal.ts`
its `views/terminal/` and `resources/terminal/` ones. Everything else goes to `mod.ts`, the
server's. A resource front ends read in the browser, such as spaces' `spaceTabs` and chat's
`suggestions` and `welcome`, goes in `resources/web/`. `plugins/orders/resources/web/spaceTabs.ts`:

```ts
// A tab on each space's page (with spaces' front end), showing the `orders.space` View of
// `views/web/orders.space.tsx`.
export default { orders: { title: "Orders", view: "orders.space", icon: "file", order: 30 } };
```

The browser gets it with the plugin's `web.ts`: the app writes no plugin of its own for it.

### A plugin package's CSS

An app draws with the toolkit's pieces and writes no CSS. A plugin package that builds a piece the
toolkit lacks keeps its layout in `.css` files in `lib/`, beside the components that use it, on the
theme's variables. For each, `pairz gen` writes a module beside it, `lib/web/board.css` →
`lib/web/board.css.ts`, whose default export is the file's text. The component imports it and
renders it, and React puts it in the page once:

```tsx
import STYLE from "./board.css.ts";

export const Board = () => (
  <>
    <style href="orders-board" precedence="pairz">{STYLE}</style>
    <div className="orders-board">…</div>
  </>
);
```

The module is plain TypeScript, so every runtime and bundler imports it as it is. The file's opening
`/** … */` comment is for whoever edits it and isn't part of the text; its other comments are. Edit
the `.css` and commit both: `pairz gen --check` fails when a module is stale, missing, or left
behind by a `.css` that's gone.

## Typed names

Commit `pairz-env.d.ts` at the root. It augments `AppNames` in `pairz` with the Actions,
collections, queries and Views in the merged registry, including those of installed plugins: the
registry of `plugins()` with no settings. A plugin listed only when a setting is given has no names
there, so list it always ([Load a plugin](#load-a-plugin)). Generated host Views also complete in
the editor. A TypeScript app includes the file in its project. For `deno check`, include it in
`compilerOptions.types` in `deno.json`.

```ts
import type { Runtime, ViewContext } from "pairz";

export function pending(runtime: Runtime, view: ViewContext) {
  view.db.collection("order").query("pending");
  view.show("screen:orders", {});
  return runtime.query<number>("order.pending");
}
```

With the starter app, `runtime.call("order.ship", { id })` compiles and a misspelling fails.
Collection and query names are checked too. Views accept any string because another host can supply
one at runtime. Apps without the declaration keep their string parameters.

## Watch and check

`pairz gen --watch` generates once and watches plugin declarations, local TypeScript files and
project settings. The starter's `npm run dev` runs it beside the server with Node's TSX loader and
`--watch`.

`pairz gen --check` writes the build directory, which you don't commit, so a fresh clone or another
checkout needs no `pairz gen` first. It fails when the committed `pairz-env.d.ts`, `SURFACE.md`
([the surface first](#reviewing-a-change-the-surface-first)) or a `.css` file's module is stale or
missing, and leaves them as it found them. It also fails when a declaration can't be generated. In
CI, install dependencies, then run `npm run check`.

In `pairz-env.d.ts`, the check compares the app's own names: those of its plugins in `plugins/`,
each named as its folder (generated or written by hand), and their Views. An installed package's
names, and those of a plugin written elsewhere (in `app.ts`), are compared only as far as the file
has them, so a newer Pairz that adds an Action or a collection doesn't fail an app's check. Run
`pairz gen` after an update to type the new names. A name a package removes still fails the check
until you do.

## Reviewing a change: the surface first

`pairz gen` writes `SURFACE.md` at the app's root: what the app's own plugins let callers do, read
from their declarations (`describe`, from `pairz/describe`), a fact a line. Commit it. Then any
change to who may do what shows as that file's diff, in GitHub or any review tool, with nothing to
set up. `pairz gen --check` fails when it's stale or missing, and says to run `pairz gen`, so a
change can't pass `npm run check` without it.

Reviewing a change, an agent's or a person's, read `SURFACE.md`'s diff first: what the change did to
who may do what, in a few lines. Then open only the code behind its risky lines.

For each of the app's plugins, by name, its sections come riskiest first:

1. **Who may do what:** each Action and named query, with whom its `allow` lets in (person · agent ·
   contact · public · key: ✓, ✗ or "depends on input"), and the tool that gives it to agents. An
   event outsiders may emit is there too.
2. **Goes past the caller:** the Actions and Processors that run as a named grant (`as`), and the
   `.as(…)` and `grant(…)` calls in the plugin's own files. `.as()` is the system, which no rule
   restricts.
3. **Rules:** the collections its `guard` rules (`byCollection`'s keys), a `who` of its own, and its
   `shared` entries with their options (`part`, `write: "manage"`).
4. **Data:** each collection, whether its schema is closed, and its fields: their type, and whether
   each is required or private.
5. **What reacts:** each Processor, the events it hears and its grant; each schedule.
6. **Routes:** each path and the methods its code names.
7. **Tools for agents:** the Action each calls, and whom it's offered to.
8. **Settings it reads:** the resource kinds, and their keys, that the plugin's code reads.

An empty section says `none`. Only the app's own plugins are there: those named as their folder in
`plugins/`, as the names check compares. Pairz's plugins and installed packages' have their own
reference pages, so a newer Pairz doesn't change the file. It holds no dates or versions, and the
same app always writes the same file. It's generated, so formatters leave it alone: the starter's
`.prettierignore` lists it, and an app on `deno fmt` adds it to `fmt.exclude` (`deno fmt` would wrap
its long lines).

### An example: a card moves

A boards plugin before the change:

```markdown
## `boards`

### Who may do what

- Action `card.create`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓ · tool `create_card`
- query `card.open`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓

### Goes past the caller

- none

### Rules

- guard on `card`
- shared `card`: in a space

### Data

- `card`: closed schema
- `card.board`: string, required
- `card.column`: string, required
- `card.in`: string, required
- `card.title`: string, required

### What reacts

- none

### Routes

- none

### Tools for agents

- `create_card`: calls Action `card.create` · only for agents that list it

### Settings it reads

- none
```

The change adds `actions/card.move.ts`, which the plugin's `defaults: { allow: people }` opens to
people and their agents, a `move_card` tool for it, and `processors/notify.ts`, which tells a card's
board when it moves:

```ts
import type { ProcessorDef } from "pairz";

export default {
  on: "card.updated",
  as: "boards.notify",
  run: async (ctx, event) => {
    // …
  },
} satisfies ProcessorDef;
```

`pairz gen` leaves this diff in `SURFACE.md`:

```diff
 - Action `card.create`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓ · tool `create_card`
+- Action `card.move`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓ · tool `move_card`
 - query `card.open`: person ✓ · agent ✓ · contact ✗ · public ✗ · key ✓
@@
 ### Goes past the caller

-- none
+- Processor `notify` runs as grant `boards.notify`
@@
 ### What reacts

-- none
+- Processor `notify`: hears `card.updated` · runs as grant `boards.notify`
@@
 - `create_card`: calls Action `card.create` · only for agents that list it
+- `move_card`: calls Action `card.move` · only for agents that list it
```

Read it as a reviewer: an agent may move a card for its person, through `move_card`; would you
approve that? The Processor runs as a grant, past the mover's reach, on every card change: open
`processors/notify.ts` and check that what it tells stays within what each reader may see. The rest
of the change is code the surface says nothing new about.

### What it doesn't show

- **What happens inside.** It shows declarations, not what `run` reads, writes or sends. Edge cases
  stay the reviewer's job: the surface says where to look, not that the code is right.
- **`allow` beyond the made-up callers.** Each `allow` is asked about a person, an agent, a contact,
  someone signed out and a key, each with a minimal input. "Depends on input" means it reads the
  input to decide: read that `allow`. A routine and the maintenance key are on the plugin's
  declaration (`describe`), not here.
- **What the scan of its files misses.** `.as(…)`, `grant(…)` and `resources.<kind>.<key>` are found
  in the plugin's own folder, as text, tests left out: a grant whose name is a variable shows as
  written (`grant(name)`); code outside the folder (a package, a `lib/` at the app's root) isn't
  read; a resource read through a variable or destructured (`const { orders } = ctx.resources`)
  isn't found.
- **A guard's collections, unless `byCollection` made it.** Another guard is one function, listed as
  one; the collections it rules are in its code.
- **Nested fields.** A collection's top-level fields are listed, not what's inside them.

A command that compares two commits' surfaces (`pairz surface --diff <ref>`) may come later. For
now, the committed file's diff is the diff.

## Mix generated and hand-written plugins

A plugin with its own `mod.ts` uses its own assembly. Import it as usual and list it beside
generated plugins in `app.ts`. Its declarations still contribute typed names if the app loads it.

To take over the orders plugin, run `npx pairz gen --eject orders`. It writes the three entry points
in `plugins/orders/` with local imports and gives that plugin a specific mapping in `package.json`.
Existing `#pairz` imports keep working. Commit these files and the regenerated names. `--eject` with
no plugin takes over all generated plugins.

## A plugin, end to end

A collection, a tool that adds to it, an Action for what's more than a save, a View for the model, a
rule and an agent: `plugins/tasks/`, a file each.

Each path below is relative to `plugins/tasks/` until `app.ts`. The compiler names each declaration
from its file ([the files and their names](#the-files-and-their-names)). The example adds tasks to
the starter's orders app.

`collections/task.ts` declares the document and its open-tasks query. The plugin sets who may call
the query in `plugin.ts`.

```ts
import { defineCollection } from "pairz";

export interface Task {
  /** @minLength 1 */
  title: string;
  done?: boolean;
  in: string;
}

export default defineCollection<Task>({
  queries: {
    open: (tasks) => tasks.find({ done: { $ne: true } }).toArray(),
  },
});
```

`resources/tools.ts`: a plain save, so the tool writes the collection itself (as its agent, for the
person it works for, under the rules):

```ts
import { failure } from "pairz";
import { tool } from "pairz/plugins/agents";

export default {
  // A plain save: the tool writes the collection, under the rules, as its agent's person.
  add_task: tool({
    description: "Adds a task to this chat's space",
    input: { type: "object", properties: { title: { type: "string" } }, required: ["title"] },
    run: async ({ title }, ctx) => {
      if (!ctx.in) throw failure("invalid", "Add tasks in a space.", { public: true });
      const { insertedId } = await ctx.db.collection("task").insertOne({ title, in: ctx.in });
      return { task: insertedId };
    },
  }),
  // An Action, as a tool: its description and input are the Action's.
  complete_task: { action: "task.complete" },
};
```

`actions/task.complete.ts`: completing a task holds a rule the schema can't say, so it's an Action,
the one way every caller completes one:

```ts
import { defineAction, failure } from "pairz";

/** Done once, by whoever reaches the task: a rule the schema can't say, so an Action. */
export default defineAction({
  description: "Marks a task done, once",
  run: async (ctx, { task }: { task: string }) => {
    const tasks = ctx.db.collection("task");
    // The filter holds the rule: of two at once, one completes it.
    const { matchedCount } = await tasks
      .updateOne({ _id: task, done: { $ne: true } }, { $set: { done: true } });
    if (matchedCount) return { done: task };
    // Not one they reach, or done already: say which.
    if (!await tasks.findOne({ _id: task })) {
      throw failure("not_found", `No task ${task} here.`, { public: true });
    }
    throw failure("invalid", "That task is done already.", { public: true });
  },
});
```

`views/tasks.ts` shows the records the viewer can reach, with the ids a model needs to complete
them.

```ts
import type { ViewContext } from "pairz";
import type { Task } from "../collections/task.ts";

export default function tasks(_: unknown, ctx: ViewContext) {
  const read = ctx.db.collection("task").query<(Task & { _id: string })[]>("open");
  const open = read.value ?? [];
  return open.length ? open.map((t) => `- ${t.title} (${t._id})`).join("\n") : "No tasks.";
}
```

`views/tool/add_task.ts` shows the list after a save. A failure passes its words to the model.

```ts
import type { ViewContext } from "pairz";

export default (call: { output: string }, ctx: ViewContext) =>
  call.output.startsWith("Error:") ? call.output : ctx.show("tasks", {});
```

`views/tool/complete_task.ts` shows the same list after completion.

```ts
export { default } from "./add_task.ts";
```

`resources/shared.ts`, `resources/agents.ts` and `plugin.ts`. An agent gets the tools it lists in
`tools`, and those that offer themselves (a tool's `offer`: every agent, some, or where it says).
Some of Pairz's plugins' tools offer themselves where they apply (boards', documents', memory's,
routines', skills'), others are listed like an app's own (a computer's `terminal`, chat's
`read_conversation`, webTools'); each plugin's reference page says which:

```ts
/** The rule, at the data: a task lives in a space (its `in`), and its members reach it. */
export default { task: {} };
```

```ts
export default {
  helper: {
    default: true,
    instructions: "Keep tasks.",
    model: "helper",
    tools: ["add_task", "complete_task"],
  },
};
```

```ts
import { people, type Plugin } from "pairz";

export default { requires: ["chat", "spaces"], defaults: { allow: people } } satisfies Partial<
  Plugin
>;
```

`app.ts` lists the plugins and sets the model alias the agent names. Without a key it's
`"fake/echo"`, Pairz's offline model: it echoes what it's told, and calls a tool, with no input,
when the message names it ("add task" for `add_task`).

```ts
import { definePlugin, type Plugin } from "pairz";
import { models } from "pairz/plugins/models";
import { chat } from "pairz/plugins/agents";
import { access, devSignIn } from "pairz/plugins/access";
import orders from "#pairz/plugins/orders/mod.ts";
import tasks from "#pairz/plugins/tasks/mod.ts";

export function plugins(settings: { openai?: string } = {}): Plugin[] {
  const provider = settings.openai ? { openai: { apiKey: settings.openai } } : {};
  const model = { helper: settings.openai ? "openai/gpt-5.4-mini" : "fake/echo" };
  const app = definePlugin({ name: "app-settings", resources: { provider, model } });
  // Settings change resources, never the list: `pairz gen` reads it with none.
  return [models, chat, ...access, devSignIn, orders, tasks, app];
}
```

[Its tests](#its-tests-offline) run it without a key.

## Its tests, offline

No test needs an API key or the network. Each runs the app as `app.ts` makes it, with fakes only
where it meets the world: here a scripted model, an `LlmAdapter` that plays its moves in order, one
per call, and keeps what each call sent it. The other fakes (a manual clock, a fake `fetch`, a mail
capture, HTTP without a port) are in [the reference's tests](../reference.md#tests). Run `npm test`
after each change, and `npm run check` before you stop.

`tests/kit.ts`:

```ts
import { createRuntime, definePlugin } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import type { LlmAdapter, LlmRequest } from "pairz/plugins/models";
import { plugins } from "../app.ts";

export type Move = string | { tool: string; input?: Record<string, unknown> };

/** A model that plays its moves in order, one per call, and keeps what each call sent it. */
export function scripted(moves: Move[]) {
  const sent: LlmRequest[] = [];
  const adapter: LlmAdapter = {
    async *generate(request) {
      sent.push(request);
      const move = moves.shift();
      if (move === undefined) throw new Error(`The script has no move for call ${sent.length}.`);
      if (typeof move === "string") yield { type: "text", text: move };
      else {
        const call = { id: `call-${sent.length}`, name: move.tool, input: move.input ?? {} };
        yield { type: "tool_call", call };
      }
    },
  };
  return { adapter, sent };
}

/** The app, in memory, with the `helper` alias on a script. */
export async function start(moves: Move[] = []) {
  const store = memoryStore();
  const helper = scripted(moves);
  const script = definePlugin({
    name: "test-script",
    resources: { provider: { script: { adapter: "script" } }, model: { helper: "script/helper" } },
    adapters: { llm: { script: helper.adapter } },
  });
  const runtime = await createRuntime({ store, plugins: [...plugins(), script] });
  return { runtime, store, helper };
}
```

`tests/tasks.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { type Actor, personOf } from "pairz";
import { start } from "./kit.ts";

test("the agent adds a task for Ana; she completes it, once", async () => {
  const { runtime, store, helper } = await start([
    { tool: "add_task", input: { title: "Bo" } },
    "Done.",
  ]);
  try {
    const ana: Actor = { kind: "person", id: "ana" };
    const { space } = await runtime.call<{ space: string }>("space.personal", {}, { actor: ana });
    const here: Actor = { ...ana, in: space };
    await runtime.call("chat.send", { in: space, text: "Add Bo." }, { actor: here });
    await runtime.idle();
    const made = (await store.events(0)).find((e) => e.type === "task.created");
    assert.equal(personOf(made?.actor), "ana"); // the record: written for Ana…
    assert.equal(made?.actor?.kind, "agent"); // …by the agent
    const task = made!.data._id as string;
    const listing = `- Bo (${task})`;
    assert.equal(helper.sent[1].messages.at(-1)?.text, listing); // what the model read
    const seen = await runtime.observe<string>("tasks", {}, { actor: here }).ready;
    assert.deepEqual(seen, { status: "ready", value: listing }); // what Ana sees
    // Completing it is business logic: once, and refused after.
    await runtime.call("task.complete", { task }, { actor: here });
    await assert.rejects(runtime.call("task.complete", { task }, { actor: here }), /done already/);
  } finally {
    await runtime.close();
  }
});
```

Test what callers may not do as well: call as someone else, and `assert.rejects`. And a test that
reads each of the app's plugins as a tool does (`pairz/describe`), and fails on what it finds wrong
(a schema that names no fields, a route outside the plugin's name), `tests/describe.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { describe } from "pairz/describe";
import tasks from "#pairz/plugins/tasks/mod.ts";

// Each of the app's own plugins, as a tool reads it: no schema that names no fields, no route
// outside its name, no setting outside its contract.
for (const plugin of [tasks]) {
  test(`${plugin.name} describes itself without problems`, async () => {
    assert.deepEqual((await describe(plugin)).listing.problems, []);
  });
}
```

And one that holds the app's plugins to their boundaries (`pairz/testing`'s `boundaries`: one
imports another only through its `contract.ts`, and only one it `requires`),
`tests/boundaries.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { boundaries } from "pairz/testing";
import { plugins } from "../app.ts";

test("each plugin imports another only through its contract, and requires it", () => {
  assert.deepEqual(
    boundaries({ root: new URL("../plugins/", import.meta.url), plugins: plugins() }),
    [],
  );
});
```
