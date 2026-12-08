---
title: "The compiler: plugins from folders"
description: "Start an app with pairz init. Generate plugin entry points, Action inputs and collection schemas from TypeScript. Get checked names, watch for changes, check the build or take over a plugin by hand."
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
npx pairz@1.0.0-rc.93 init orders
cd orders
npm run dev
```

`pairz init [dir]` uses an empty directory (the current one by default) and names the app after it:
`init orders` makes the `orders` package. The app depends on the Pairz that made it or a later
compatible one (`"pairz": "^1.0.0-rc.93"`). It installs the app's npm dependencies and runs the
compiler. Open the address the server prints and sign in by name on this machine. The example shows
how many orders await shipment. It uses an in-memory store.

`npm test` checks the example plugin with `describe()`. `npm run check` runs, in order:
`pairz gen --check` (the committed names are current), `tsc --noEmit` (with `noUnusedLocals` and
`noUnusedParameters` in `tsconfig.json`), `eslint .` (`typescript-eslint`'s recommended rules, and
`@typescript-eslint/no-unused-vars` as an error; a parameter starting with `_` may go unused),
`prettier --check .` and `npm test`. ESLint and Prettier belong to the app. `npm run build`
generates the modules and type-checks the app. `npm start` serves it. The server loads `.env` when
there is one, and the scripts pass Node `--disable-warning=ExperimentalWarning`, so a SQLite store
(`node:sqlite`, still experimental on Node 24) starts quietly.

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
resources. The compiler itself loads the declaration modules and calls `plugins()` with no settings.
So settings change resources (a key, an adapter, a model), never the list. A plugin missing a
setting it needs starts with that part off and says so once at start (Google sign-in without its
client id, email sign-in, MCP's servers and web sites without `links`), rather than being left out;
without a key, the app chooses what runs offline (the model on `"fake/echo"`, mail on the `console`
adapter). Put browser work in the View or its handlers. Node loads the app's `tsx.ts` loader when
present. Bun and Deno load TSX directly.

Run `npx pairz gen` in an npm app. On Deno the entry is
`deno run -A jsr:@pairz/pairz@1.0.0-rc.93/gen`. Pass `--check`, `--watch`, `--eject` or `init [dir]`
after the entry. A JSR app maps `pairz` to the same JSR version in `deno.json`; it uses the same
`package.json` imports for generated modules.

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
checkout needs no `pairz gen` first. It fails when the committed `pairz-env.d.ts` or a `.css` file's
module is stale or missing, and leaves them as it found them. It also fails when a declaration can't
be generated. In CI, install dependencies, then run `npm run check`.

In `pairz-env.d.ts`, the check compares the app's own names: those of its plugins in `plugins/`,
each named as its folder (generated or written by hand), and their Views. An installed package's
names, and those of a plugin written elsewhere (in `app.ts`), are compared only as far as the file
has them, so a newer Pairz that adds an Action or a collection doesn't fail an app's check. Run
`pairz gen` after an update to type the new names. A name a package removes still fails the check
until you do.

## Mix generated and hand-written plugins

A plugin with its own `mod.ts` uses its own assembly. Import it as usual and list it beside
generated plugins in `app.ts`. Its declarations still contribute typed names if the app loads it.

To take over the orders plugin, run `npx pairz gen --eject orders`. It writes the three entry points
in `plugins/orders/` with local imports and gives that plugin a specific mapping in `package.json`.
Existing `#pairz` imports keep working. Commit these files and the regenerated names. `--eject` with
no plugin takes over all generated plugins.
