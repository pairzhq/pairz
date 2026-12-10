---
title: "The compiler: features from folders"
description: "Start an app with pairz init. Generate feature entry points, Action inputs, collection and event schemas, and resource entries' inputs from TypeScript. Get checked names, watch for changes, check the build or take over a feature by hand. Review a change by its SURFACE.md diff first. A whole feature, end to end, and its tests without an API key."
section: Guides
order: 10
---

# The compiler: features from folders

An app keeps its declarations in files and chooses its features in `app.ts`. The compiler writes the
imports that assemble each feature. It runs during development and build. The runtime loads ordinary
TypeScript modules.

## Start an app

On Node 24 or newer:

```sh
npx pairz@1.0.0-rc.98 init orders
cd orders
npm run dev
```

`pairz init [dir]` uses an empty directory (the current one by default) and names the app after it:
`init orders` makes the `orders` package. The app depends on the Pairz that made it or a later
compatible one (`"pairz": "^1.0.0-rc.98"`). It installs the app's npm dependencies and runs the
compiler. Open the address the server prints and sign in by name on this machine. The example shows
how many orders await shipment. It uses an in-memory store.

`npm test` checks the example feature with `describe()`. `npm run check` runs, in order:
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

| Path inside `features/orders/`   | What the compiler registers                                                          |
| -------------------------------- | ------------------------------------------------------------------------------------ |
| `collections/order.ts`           | Collection `order`, including its schema, indexes and queries                        |
| `actions/order.ship.ts`          | Action `order.ship` (keep the dots in its filename)                                  |
| `events/order.shipped.ts`        | Event `order.shipped`, including its data's schema                                   |
| `processors/receipt.ts`          | Processor `receipt`                                                                  |
| `schedules/dispatch.ts`          | Schedule `dispatch`                                                                  |
| `resources/tools.ts`             | The object of entries under `resources.tools`                                        |
| `resources/steps/ship.ts`        | The entry `ship` of `resources.steps`: a kind's folder holds an entry a file         |
| `adapters/mail/local.ts`         | `adapters.mail.local`                                                                |
| `routes/orders.ts`               | The Route at `/orders`                                                               |
| `views/orders.ts`                | Text View `orders`                                                                   |
| `views/tool/ship_order.ts`       | Text View `tool:ship_order`                                                          |
| `views/web/screen/orders.tsx`    | Web View `screen:orders`                                                             |
| `views/terminal/orders.ts`       | Terminal View `orders`                                                               |
| `resources/web/spaceTabs.ts`     | `resources.spaceTabs` of `orders-web`, which only the browser reads                  |
| `resources/terminal/commands.ts` | `resources.commands` of `orders-terminal`                                            |
| `feature.ts`                     | The feature's own fields, including `requires`, `guard`, `who`, `check` and `labels` |
| `feature.web.ts`                 | `orders-web`'s own fields, such as `requires: ["web-shell"]`                         |

An Action's filename has a dot in it (`order.ship.ts`). A View or a resource in a host's folder
(`web/`, `terminal/`) goes only to the feature the compiler builds for that host (`orders-web`,
`orders-terminal`). Put a resource that only the browser reads there: a space's tabs (`spaceTabs`),
the command palette (`palette`), a conversation's tool Views (`toolViews`), `suggestions` and
`welcome`. The server never loads it, and the app needs no feature of its own for it. A host's
feature takes its own fields from `feature.web.ts` or `feature.terminal.ts`, as the server's does
from `feature.ts`: a front end that draws in another feature's front end says so there
(`requires: ["web-shell"]`). A folder under a View's host supplies a colon in its name, including on
Windows, and a folder under `routes/` a segment of its path: `routes/orders/open.ts` is the Route at
`/orders/open`. A Route's file or folder named `[name]` is a parameter, `[...name]` the rest of the
path: `routes/hooks/[line].ts` is `/hooks/:line`, `routes/files/[...path].ts` is `/files/:path*`. A
pattern these can't say (a bare `*`, a host) goes in `feature.ts`, with the feature's other Routes.
Web and terminal Views can use `.ts` or `.tsx`. Put shared code and shared UI components in `lib/`.
Other features import only a feature's `contract.ts`. The compiler skips both, but for the `.css`
files in `lib/` (see [A feature package's CSS](#a-feature-packages-css)). A misplaced file in a
declaration folder, a missing default export or two files giving the same host View its name stops
generation.

Give the orders feature a shared caller rule in `features/orders/feature.ts`:

```ts
import { type Feature, people } from "pairz";

export default { defaults: { allow: people } } satisfies Partial<Feature>;
```

Then `features/orders/collections/order.ts` declares the document and the query the screen reads:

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

Give the second parameter of `run` a type. In `features/orders/actions/order.place.ts`, for example,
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
schema in the feature's generated `mod.ts`. Here `customerId` and `quantity` are required, `note` is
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
| `"ship"`, `"ship" \| "collect"`                                   | One of those strings: `type: "string"` and an `enum`                                           |
| `1 \| 2`, `true`                                                  | An enum, or a constant                                                                         |
| `field?: T`, `field: T \| undefined`                              | The field may be omitted                                                                       |
| `T \| null`                                                       | `type: [T, "null"]`, with `T`'s constraints: a `T` or an explicit `null`                       |
| `{ … } \| null`, `Infer<typeof schema> \| null`                   | An object or `null`: `anyOf: [T, { type: "null" }]`, in the order written                      |
| `string \| Record<string, unknown> \| Json[]`                     | One of those kinds: `type: ["string", "object", "array"]`, in the order written, `null` last   |
| `T[]`, `readonly T[]`, `[string, number?]`                        | Array items, or the length and each position of a tuple. A trailing rest has its own item type |
| `Date`                                                            | Generation fails. Use `string` with `/** @format date-time */` for a JSON timestamp            |
| Objects, intersections of object types, `Pick`, `Omit`, `Partial` | Named fields and which ones are required. Extra fields are refused                             |
| `Record<string, T>`                                               | Any string key, with its value checked against `T` (no `properties`)                           |
| `Record<string, never>`                                           | No field at all: the input of an Action that takes nothing                                     |
| `NoFields` (from `pairz`)                                         | No field at all, with `properties: {}`: what an Action without an input parameter gets         |
| `[key: string]: unknown`, `& Record<string, unknown>`             | An open object: its named fields checked, any other field taken (no `additionalProperties`)    |
| `Json`, `Json[]` (from `pairz`)                                   | Any JSON value (`{}`), or an array of them (`type: "array"`)                                   |
| A union of objects, any other union                               | The input must fit at least one complete variant (`anyOf`), in the order written               |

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

A comment counts on its field's line too, after the token before it
(`{ sku: string; /** @minimum 1 */ quantity?: number }`). Tags on a field apply to the whole field.
To constrain one member of a union, tag a named type for it: with
`/** @maxItems 100 */ type InOrder = string[]`, `params?: InOrder | Record<string, string>` gives
`anyOf` with `maxItems` in the array's branch only.

A `/** */` comment is a description, on a field or on a type alias a field uses: write notes that
aren't for callers as `//` comments, and tags alone in their own `/** */`. An enum kept in a
constant is its type, `(typeof KINDS)[number]` or `keyof typeof PANELS`, when the constant is
`as const`.

If a collection already exports `type Product = Infer<typeof schema>`, use `Product` or, for
example, `Pick<Product, "code">`. For a literal schema the generator can read the original
constraints, such as the code's pattern. `Pick`, `Omit` and `Partial` on a simple closed object keep
its selected fields' constraints. When a projection can't be read that way, the generator derives
the shape from TypeScript. To share every constraint exactly, use the schema itself as `input`.

A function, symbol, bigint, class instance, `any`, `unknown`, or a generic whose parameters are
still open gives a generation error. Recursive types and tuples with a rest before a fixed suffix
need a hand-written schema too. The error names the Action and the path, such as
`input.lines[].quantity`. Specify `input` by hand for such a type, for constraints the type and tags
cannot express, to share a schema, or in a feature with a hand-written `mod.ts`. An explicit `input`
always wins.

`unknown` is an error on purpose: a field that takes anything is easy to leave by accident. Say so
with `Json`, Pairz's type for any JSON value (`import type { Json } from "pairz"`): `data: Json`
takes any value, `items: Json[]` any array.

An open object is how a document with fields of its own making is written: give its type an
`unknown` index signature (`interface Contact { in: string; [field: string]: unknown }`). Its named
fields are checked as usual, and other fields are kept as they come.

A field or a list can embed a collection's type (`Infer<typeof schema>`), optional or not, and
through an alias, generic or not (`Nullable<Infer<typeof schema>>`, with
`type Nullable<T> = T | null`); the schema is written as it is, and its `$defs` and `$ref`s carry
over. In a union it stays a branch of its own: `Infer<typeof schema> | null` is
`anyOf: [schema, { type: "null" }]`. The schema must be a literal, `as const`, with literal values
only: `gen` fails on `Infer<typeof schema>` of one that isn't, or that holds a value TypeScript
doesn't read as a literal (`maximum: 60 * 60`, a string built at run time), naming that value, since
its widened type would lose what it says (whole numbers, bounds, formats). It fails too, naming the
field, on one inside a type it reads from TypeScript (an intersection, a mapped type such as
`Readonly<…>`, a generic interface), for the same reason. On Deno, `gen` resolves type imports
through the app's module graph, its import map included; an import it can't resolve is reported at
the import. A bare name the map sends to a `.ts` file (a workspace package's `pairz`) needs no
`allowImportingTsExtensions`, and an npm package's own dependencies come from Deno's cache, so
`Infer` reads its schema's type without `node_modules`.

## A collection from its type

In `features/orders/collections/order.ts`, give `defineCollection` the type of one document. An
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

The compiler writes the collection's `schema` into the generated feature. It uses the same type
rules, comments and tags as an Action input. Every insert, replace and update uses the usual
collection checks. Setting `quantity` to zero with `$set` fails with `detail.field` equal to
`quantity`. In a query or on `ctx.db.collection("order")`, a read returns an `Order` with a string
`_id`. Leave the top-level `_id` out of the document type. The runtime assigns it on insert and
checks the remaining fields against the schema. Where code needs a document without its `_id`,
export its fields' type (`OrderFields`, and `type Order = OrderFields & { _id: string }`) and use
it: `Omit<Order, "_id">` of an open type keeps only its index signature.

An explicit `schema` takes precedence. Use `defineCollection({ schema })` and `Infer<typeof schema>`
to share an existing schema, or to write a feature by hand. Starting a type-only collection without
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
and leaves the build alone. Ejecting writes the current schemas into the feature's own `mod.ts`.
After ejection, maintain those schemas there.

## An event from its type

A feature declares each event it emits, beyond its collections' changes and its Actions' lifecycle,
in a file of `events/` named as the event. Give `defineEvent` the type of its data. In
`features/orders/events/order.shipped.ts`:

```ts
import { defineEvent } from "pairz";

export interface Shipped {
  order: string;
  /** @integer @minimum 1 */
  boxes: number;
  carrier?: "post" | "courier";
}

export default defineEvent<Shipped>({ description: "An order left the warehouse" });
```

The compiler writes the event's `schema` into the generated feature, with the same type rules,
comments and tags as an Action's input: a closed object, unless an index signature opens it
(`[field: string]: unknown`). An `_id` is a field like any other. Here:

```json
{
  "type": "object",
  "properties": {
    "boxes": { "type": "integer", "minimum": 1 },
    "carrier": { "type": "string", "enum": ["courier", "post"] },
    "order": { "type": "string" }
  },
  "required": ["boxes", "order"],
  "additionalProperties": false
}
```

`ctx.emit("order.shipped", data)` is checked against it. The type doesn't type `emit` or a
Processor's `event.data`: export it, as here, and import it where you emit or hear the event. The
interface's own doc comment would be the schema's `description`, so comment it with `//`. An
explicit `schema` wins (`defineEvent({ schema })`). Starting a type-only event without its generated
schema reports the event's name and how to fix it.

## A resource's entries, a file each

A resource kind can be a folder: `resources/<kind>/<name>.ts` is the entry `<name>` of
`resources.<kind>`, and the compiler gathers the folder's files into that kind's object. A kind is a
file of entries or a folder of them, never both; a host's are in its folder
(`resources/web/<kind>/<name>.ts`).

**An entry's `input` from its `run`.** An entry whose default export has a `run` with a typed first
parameter, `run(input: I, …)`, and no `input` gets `input` written from `I`, with the same type
rules, comments and tags as an Action's input. The entry is the object as written, or the one a call
wraps (`helper({ … })`, the call's first argument). An entry with an `input` of its own, or whose
`run` leaves its first parameter untyped, is left as it is. The runtime gives resources no meaning:
the feature that reads a kind says what its entries' `run` and `input` are for. In
`features/orders/resources/steps/ship.ts`, for a `steps` kind another feature runs:

```ts
import type { Context } from "pairz";

export default {
  description: "Ships an order",
  run: async (input: {
    order: string;
    /** @minimum 1 */
    boxes?: number;
  }, ctx: Context) => await ctx.call("order.ship", input),
};
```

The generated feature has `resources.steps.ship` with `input`:

```json
{
  "type": "object",
  "properties": { "boxes": { "type": "number", "minimum": 1 }, "order": { "type": "string" } },
  "required": ["order"],
  "additionalProperties": false
}
```

## A named query's input from its type

Give a named query's params a type, as for an Action's `run`. In
`features/orders/collections/order.ts`:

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

## Load a feature

The compiler writes `mod.ts`, `web.ts` and `terminal.ts` into `.pairz/build/features/<name>/`. Keep
`.pairz/build/` in `.gitignore`. In an existing app, add the package import to `package.json`:

```json
{ "imports": { "#pairz/*": "./.pairz/build/*" } }
```

The app still sets the order in `app.ts`:

```ts
import orders from "#pairz/features/orders/mod.ts";

export function features() {
  return [orders];
}
```

The browser imports `#pairz/features/orders/web.ts`, the terminal
`#pairz/features/orders/terminal.ts`. Each loads only that host's declarations: its Views and
resources. The compiler itself loads the declaration modules and calls `features()` with no settings
([settings are resources](#settings-are-resources-not-code)). Put browser work in the View or its
handlers. Node loads the app's `tsx.ts` loader when present. Bun and Deno load TSX directly.

Run `npx pairz gen` in an npm app. On Deno the entry is
`deno run -A jsr:@pairz/pairz@1.0.0-rc.98/gen`. Pass `--check`, `--watch`, `--eject` or `init [dir]`
after the entry. A JSR app maps `pairz` to the same JSR version in `deno.json`; it uses the same
`package.json` imports for generated modules.

### Settings are resources, not code

`app.ts` reads no environment. The server, the terminal or a test reads it and passes settings to
`features(settings)`. Settings choose resources (a key, an adapter, a model), never which features
`app.ts` lists: the compiler calls `features()` with none, so a feature listed only with a setting
has no checked names.

List every feature, always. One missing a setting it needs starts with that part off, says so once
at start, and offers nothing until it's set: Google sign-in without its client id, email sign-in,
MCP's servers and web sites without `links`, memory extraction without its model, email without an
adapter it can send with, dev sign-in where `links` is public. Without a key, the app chooses what
runs offline: the model on `"fake/echo"`, mail on the `console` adapter. Agents name a model alias
(`model: "helper"`), and the app sets what it means.

### What the browser reads besides Views

`web.ts` holds a feature's `views/web/` Views and its `resources/web/` resources, and `terminal.ts`
its `views/terminal/` and `resources/terminal/` ones. Everything else goes to `mod.ts`, the
server's. A resource front ends read in the browser, such as spaces' `spaceTabs` and chat's
`suggestions` and `welcome`, goes in `resources/web/`. `features/orders/resources/web/spaceTabs.ts`:

```ts
// A tab on each space's page (with spaces' front end), showing the `orders.space` View of
// `views/web/orders.space.tsx`.
export default { orders: { title: "Orders", view: "orders.space", icon: "file", order: 30 } };
```

The browser gets it with the feature's `web.ts`: the app writes no feature of its own for it.

### A feature package's CSS

An app draws with the toolkit's pieces and writes no CSS. A feature package that builds a piece the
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
collections, queries and Views in the merged registry, including those of installed features: the
registry of `features()` with no settings. A feature listed only when a setting is given has no
names there, so list it always ([Load a feature](#load-a-feature)). Generated host Views also
complete in the editor. A TypeScript app includes the file in its project. For `deno check`, include
it in `compilerOptions.types` in `deno.json`.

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

Each list of names ends with `RunPairzGenIfNew`, a type no string is, so the error on a name the
file doesn't have says what to do:
`Argument of type '"item"' is not assignable to parameter of
type 'RunPairzGenIfNew | "order"'`. A
collection, Action, query or View added since the last `pairz gen` isn't there yet: run `pairz gen`
(or `npm run build`), and type-check again. A name that still fails is misspelt, or its feature
isn't in `app.ts`. A file written before rc.99 has no `RunPairzGenIfNew`, and `pairz gen --check`
still passes it; `pairz gen` adds it.

## Watch and check

`pairz gen --watch` generates once and watches feature declarations, local TypeScript files and
project settings. The starter's `npm run dev` runs it beside the server with Node's TSX loader and
`--watch`.

`pairz gen --check` writes the build directory, which you don't commit, so a fresh clone or another
checkout needs no `pairz gen` first. It fails when the committed `pairz-env.d.ts`, `SURFACE.md`
([the surface first](#reviewing-a-change-the-surface-first)) or a `.css` file's module is stale or
missing, and leaves them as it found them. It also fails when a declaration can't be generated, and
when an Action writes off the record without saying why
([writes off the record](#writes-off-the-record)). In CI, install dependencies, then run
`npm run check`.

In `pairz-env.d.ts`, the check compares the app's own names: those of its features in `features/`,
each named as its folder (generated or written by hand), and their Views. An installed package's
names, and those of a feature written elsewhere (in `app.ts`), are compared only as far as the file
has them, so a newer Pairz that adds an Action or a collection doesn't fail an app's check. Run
`pairz gen` after an update to type the new names. A name a package removes still fails the check
until you do.

## Reviewing a change: the surface first

`pairz gen` writes `SURFACE.md` at the app's root: what the app's own features let callers do, read
from their declarations (`describe`, from `pairz/describe`), a fact a line. Commit it. Then any
change to who may do what shows as that file's diff, in GitHub or any review tool, with nothing to
set up. `pairz gen --check` fails when it's stale or missing, and says to run `pairz gen`, so a
change can't pass `npm run check` without it.

Reviewing a change, an agent's or a person's, read `SURFACE.md`'s diff first: what the change did to
who may do what, in a few lines. Then open only the code behind its risky lines.

For each of the app's features, by name, its sections come riskiest first:

1. **Who may do what:** each Action and named query, with whom its `allow` lets in (person · agent ·
   contact · public · key: ✓, ✗ or "depends on input"), and the tool that gives it to agents; an
   Action that writes off the record, with why ([writes off the record](#writes-off-the-record)). An
   event outsiders may emit is there too.
2. **Goes past the caller:** the Actions and Processors that run as a named grant (`as`), and the
   `.as(…)` and `grant(…)` calls in the feature's own files. `.as()` is the system, which no rule
   restricts.
3. **Rules:** the collections its `guard` rules (`byCollection`'s keys), a `who` of its own, and its
   `shared` entries with their options (`part`, `write: "manage"`).
4. **Data:** each collection, whether its schema is closed, and its fields: their type, and whether
   each is required or private.
5. **What reacts:** each Processor, the events it hears and its grant; each schedule.
6. **Routes:** each path and the methods its code names.
7. **Tools for agents:** the Action each calls, and whom it's offered to.
8. **Settings it reads:** the resource kinds, and their keys, that the feature's code reads.

An empty section says `none`. Only the app's own features are there: those named as their folder in
`features/`, as the names check compares. Pairz's standard features and installed packages' have
their own reference pages, so a newer Pairz doesn't change the file. It holds no dates or versions,
and the same app always writes the same file. It's generated, so formatters leave it alone: the
starter's `.prettierignore` lists it, and an app on `deno fmt` adds it to `fmt.exclude` (`deno fmt`
would wrap its long lines).

### An example: a card moves

A boards feature before the change:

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

The change adds `actions/card.move.ts`, which the feature's `defaults: { allow: people }` opens to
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

### Writes off the record

Every business write is on the record: `record: false` is for reads and working state (a cart's
edits, suggestions as someone types), never for the business event itself, like a sale. To keep a
password or a large field out of the log, name it in `private` and keep the Action recorded.

So an Action of the app's own that says `record: false` and writes (its file calls a collection's
`insertOne`, `updateOne`, `replaceOne`, `deleteOne`, their `Many` forms, `findOneAnd…`, `bulkWrite`,
or opens a `transaction`) says why, in a comment just above `record: false`, or after it on its
line:

```ts
export default defineAction({
  description: "Keeps a cart's lines as they're edited",
  // Working state: the sale that ends it is on the record.
  record: false,
  run: (ctx, input: { cart: string; lines: Line[] }) =>
    ctx.db.collection("cart").updateOne({ _id: input.cart }, { $set: { lines: input.lines } }),
});
```

`SURFACE.md` shows it on the Action's line,
`· writes off the record: Working state: the sale that ends it is on the record.`, for the reviewer
to ask whether it is. With no reason, `pairz gen` lists the files and says what to do, and
`pairz gen --check` fails. A reason doesn't make it right: it makes it said, where review sees it.

The scan reads the Action's own file, as text: a write inside a helper it imports isn't seen, and an
Action that only reads needs no reason.

### What it doesn't show

- **What happens inside.** It shows declarations, not what `run` reads, writes or sends (beyond
  whether an unrecorded Action's own file writes). Edge cases stay the reviewer's job: the surface
  says where to look, not that the code is right.
- **`allow` beyond the made-up callers.** Each `allow` is asked about a person, an agent, a contact,
  someone signed out and a key, each with a minimal input. "Depends on input" means it reads the
  input to decide: read that `allow`. A routine and the maintenance key are on the feature's
  declaration (`describe`), not here.
- **What the scan of its files misses.** `.as(…)`, `grant(…)` and `resources.<kind>.<key>` are found
  in the feature's own folder, as text, tests left out: a grant whose name is a variable shows as
  written (`grant(name)`); code outside the folder (a package, a `lib/` at the app's root) isn't
  read; a resource read through a variable or destructured (`const { orders } = ctx.resources`)
  isn't found.
- **A guard's collections, unless `byCollection` made it.** Another guard is one function, listed as
  one; the collections it rules are in its code.
- **Nested fields.** A collection's top-level fields are listed, not what's inside them.

A command that compares two commits' surfaces (`pairz surface --diff <ref>`) may come later. For
now, the committed file's diff is the diff.

## Mix generated and hand-written features

A feature with its own `mod.ts` uses its own assembly. Import it as usual and list it beside
generated features in `app.ts`. Its declarations still contribute typed names if the app loads it.

To take over the orders feature, run `npx pairz gen --eject orders`. It writes the three entry
points in `features/orders/` with local imports and gives that feature a specific mapping in
`package.json`. Existing `#pairz` imports keep working. Commit these files and the regenerated
names. `--eject` with no feature takes over all generated features.

### Move a hand-written feature into folders

The other way round, a feature written as one `defineFeature({ … })` moves into `features/<name>/` a
declaration at a time, and declares the same (its name is its folder's). Keep its
`describe(feature)` from before, as JSON, to compare with the generated one's after:

| In `defineFeature({ … })`                                  | In `features/<name>/`                                             |
| ---------------------------------------------------------- | ----------------------------------------------------------------- |
| `requires`, `guard`, `who`, `check`, `labels`, `defaults`… | `feature.ts`: `export default { … } satisfies Partial<Feature>`   |
| The Action `"order.ship": { … }`                           | `actions/order.ship.ts`: `export default defineAction({ … })`     |
| The collection `order`, with its queries                   | `collections/order.ts`: `export default defineCollection<T>({…})` |
| An event, Processor or schedule `x`                        | `events/x.ts`, `processors/x.ts`, `schedules/x.ts`                |
| `resources.names` (its object of entries)                  | `resources/names.ts`, or an entry a file: `resources/names/x.ts`  |
| `adapters.mail.local`                                      | `adapters/mail/local.ts`                                          |
| The Route `/hooks/voice/:name/over`                        | `routes/hooks/voice/[name]/over.ts`                               |
| The View `context:notes`                                   | `views/context/notes.ts`                                          |
| Its web side's own fields, Views and resources (`x-web`)   | `feature.web.ts`, `views/web/…`, `resources/web/…`                |
| Code that isn't a declaration (helpers, types, components) | `lib/`                                                            |
| What other features use of it                              | `contract.ts`, `contract.web.ts`, `contract.server.ts`            |

1. `git mv` the file to `feature.ts`, so its history follows, then move each declaration out to its
   own file, with a default export.
2. Give Action inputs, documents and events' data types where the type says what the schema did, by
   the rules above. A resource entry with a `run` and an `input` moves to a file of its own
   (`resources/<kind>/<name>.ts`), its `run` typed and its `input` gone
   ([a resource's entries](#a-resources-entries-a-file-each)). Keep a schema by hand where the type
   can't say it (`input`, `schema`).
3. Run `pairz gen`, import the feature from `#pairz/features/<name>/mod.ts`, and compare its
   `describe()`: a difference is a change to what it declares.

A kind lives in folders or in `feature.ts`, never both: a feature with a Route no file name can say
(a bare `*`, a host) keeps all its Routes in `feature.ts`. A View outside a host's folder is a `.ts`
file: for a component, re-export it from `lib/`
(`export { shellView as default } from "../lib/shell.tsx";`). A function that makes a feature stays
one, in `lib/`, exported from `contract.ts`.

## A package of features

A package that ships features rather than an app, such as a product package, runs
`pairz gen --package` where its `features/` folder is. It writes each feature's entry points into
the feature's own folder, to commit with it: `features/orders/mod.ts`, and `web.ts` or `terminal.ts`
when the feature has Views, resources or fields for that host. Each exports the feature by name, its
name in camel case (`orders-web` is `ordersWeb`), and by default; each re-exports the feature's
`contract.ts`, and the doc comment `feature.ts` opens with goes above the export. What only the
browser loads (hooks, calls to the server) goes in `contract.web.ts`, which only `web.ts`
re-exports, so the server's entry loads none of it. What only the server loads (Node's built-ins, a
program) goes in `contract.server.ts`, which only `mod.ts` re-exports: a bundler follows even a lazy
`import()`, so it can't stay in `contract.ts` when the feature has a web side. A package exports
these files (`"./orders": "./features/orders/mod.ts"`), and needs no `app.ts`, names file or
`SURFACE.md`. The files import `pairz` by name, or by a path when the package is Pairz itself
(`--runtime runtime/mod.ts`). `pairz gen --package --check` writes nothing and fails while an entry
is stale, missing or left behind. A feature folder with a `mod.ts` the compiler didn't write is
assembled by hand and left alone; a feature's `tests/` folder is its tests, not declarations.

## A feature, end to end

A collection, a tool that adds to it, an Action for what's more than a save, a View for the model, a
rule and an agent: `features/tasks/`, a file each.

Each path below is relative to `features/tasks/` until `app.ts`. The compiler names each declaration
from its file ([the files and their names](#the-files-and-their-names)). The example adds tasks to
the starter's orders app.

`collections/task.ts` declares the document and its open-tasks query. The feature sets who may call
the query in `feature.ts`.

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
import { tool } from "pairz/features/chat";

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

`resources/shared.ts`, `resources/agents.ts` and `feature.ts`. An agent gets the tools it lists in
`tools`, and those that offer themselves (a tool's `offer`: every agent, some, or where it says).
Some tools of Pairz's standard features offer themselves where they apply (boards', documents',
memory's, routines', skills'), others are listed like an app's own (a computer's `terminal`, chat's
`read_conversation`, webTools'); each feature's reference page says which:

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
import { type Feature, people } from "pairz";

export default { requires: ["chat", "spaces"], defaults: { allow: people } } satisfies Partial<
  Feature
>;
```

`app.ts` lists the features and sets the model alias the agent names. Without a key it's
`"fake/echo"`, Pairz's offline model: it echoes what it's told, and calls a tool, with no input,
when the message names it ("add task" for `add_task`).

```ts
import { defineFeature, type Feature } from "pairz";
import { models } from "pairz/features/models";
import { chat } from "pairz/features/chat";
import { spaces } from "pairz/features/spaces";
import { identity } from "pairz/features/identity";
import { contacts } from "pairz/features/contacts";
import { devSignIn } from "pairz/features/dev-sign-in";
import orders from "#pairz/features/orders/mod.ts";
import tasks from "#pairz/features/tasks/mod.ts";

export function features(settings: { openai?: string } = {}): Feature[] {
  const provider = settings.openai ? { openai: { apiKey: settings.openai } } : {};
  const model = { helper: settings.openai ? "openai/gpt-5.4-mini" : "fake/echo" };
  const app = defineFeature({ name: "app-settings", resources: { provider, model } });
  // Settings change resources, never the list: `pairz gen` reads it with none.
  return [models, chat, spaces, identity, contacts, devSignIn, orders, tasks, app];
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
import { createRuntime, defineFeature } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import type { LlmAdapter, LlmRequest } from "pairz/features/models";
import { features } from "../app.ts";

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
  const script = defineFeature({
    name: "test-script",
    resources: { provider: { script: { adapter: "script" } }, model: { helper: "script/helper" } },
    adapters: { llm: { script: helper.adapter } },
  });
  const runtime = await createRuntime({ store, features: [...features(), script] });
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
reads each of the app's features as a tool does (`pairz/describe`), and fails on what it finds wrong
(a schema that names no fields, a route outside the feature's name), `tests/describe.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { describe } from "pairz/describe";
import tasks from "#pairz/features/tasks/mod.ts";

// Each of the app's own features, as a tool reads it: no schema that names no fields, no route
// outside its name, no setting outside its contract.
for (const feature of [tasks]) {
  test(`${feature.name} describes itself without problems`, async () => {
    assert.deepEqual((await describe(feature)).listing.problems, []);
  });
}
```

And one that holds the app's features to their boundaries (`pairz/testing`'s `boundaries`: one
imports another only through its `contract.ts`, and only one it `requires`),
`tests/boundaries.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { boundaries } from "pairz/testing";
import { features } from "../app.ts";

test("each feature imports another only through its contract, and requires it", () => {
  assert.deepEqual(
    boundaries({ root: new URL("../features/", import.meta.url), features: features() }),
    [],
  );
});
```

### End to end: the app as its page drives it

A test of the running app drives it as its page does. The page doesn't call a JSON API: it signs in
at a sign-in route, trades the session's cookie for a ticket at `POST /connect`, and talks to the
server over its socket, where its Views read and its handlers call. `testClient(url)`, from
`pairz/testing`, is the page's own code for all of that, without a browser: what a test sends is
what a person's browser sends, so a suite runs at the speed of the app, not of a browser. Drive the
app with it, not with a browser; keep a browser for what only one shows (layout, focus).

`tests/orders.e2e.test.ts`:

```ts
import assert from "node:assert/strict";
import { test } from "node:test";
import { createRuntime } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { listen } from "pairz/web/node";
import { testClient } from "pairz/testing";
import { features } from "../app.ts";
import { features as front } from "../front.ts";

test("Ana places an order, sees it waiting, and ships it", async () => {
  // The app as it ships, on a port of this machine, in test mode.
  const runtime = await createRuntime({
    store: memoryStore(),
    features: features(),
    testMode: true,
  });
  const server = await listen(runtime.fetch);
  const ana = testClient(server.url.href, { features: front });
  try {
    await ana.signIn({ name: "Ana" }); // as the sign-in page does (here, dev sign-in's form)
    const waiting = ana.observe<number>("orders.waiting"); // a View of the app's front end
    const { id } = await ana.call<{ id: string }>("order.place", { item: "tea" });
    assert.equal(await waiting.until((count) => count === 1), 1); // what the page shows, once it does
    assert.equal(await ana.query("order.pending"), 1);
    await ana.call("order.ship", { id });
    assert.equal(await waiting.until((count) => count === 0), 0);
    await ana.signOut();
  } finally {
    await ana.close();
    await server.shutdown();
    await runtime.close();
  }
});
```

| `testClient(url, { features?, fetch? })` | What it does                                                                                                                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `signIn(how)`                            | signs in as the sign-in page's form does, `{ identifier, password }`, `{ email, password }` or `{ name }` (dev sign-in), and connects; who it is |
| `call(action, input?, { id?, in? })`     | calls an Action as the person, as a page's handler does                                                                                          |
| `query(name, params?)`                   | runs a named query as the person (`"order.pending"`)                                                                                             |
| `observe(view, item?, { in? })`          | observes a View here, as the page does; `until(test, ms?)` resolves once what it shows passes `test` (5 s, then fails with what it showed)       |
| `db.collection(name)`                    | the collection as the page reads and writes it: a form's plain save, a watch                                                                     |
| `fetch(path, init?)`                     | a request to the app's routes with the client's cookies                                                                                          |
| `signOut()`, `close()`, `actor`          | signs out as the page does; leaves the app; who it's signed in as                                                                                |

`features` are the app's web front ends, as its page's code lists them (`front.ts`): the Views it
observes run in the test, their reads from the server under the person's rules, as in the browser.
Cookies are kept as a browser keeps them for one app, and a POST carries the app's `Origin`, as a
page's does. Sign in with a password the test made (`password.set`, as the system), or by name where
the app lists dev sign-in.

**Test mode.** A suite signs in far more often than a person, and Pairz counts what one person asks:
sign-in tries (10 an account and 30 a caller in 15 minutes), tickets (30 a person a minute) and
browsers (16 a person at once). `createRuntime({ testMode: true })` lifts all of them, for a test
server alone: it answers only this machine's requests (a loopback socket, to a loopback host, with
nothing saying a proxy forwarded it), and refuses anything else with a 403, sockets included;
`listen` refuses to serve it on an address other than loopback (`0.0.0.0`); and it doesn't start
where the app's `links` origin is public. Features see it as `ctx.testMode`, to lift limits of their
own. Leave it off where the app serves anyone: there it doesn't start, or answers this machine
alone.

Start the server once per file and give each test its own client, for speed; a test of what someone
else sees opens a client for them too. What the client doesn't do: a sign-in that leaves the page
(Google's), and cookies told apart by path or domain. Signing out ends that person's connections
everywhere, as the page's sign-out does; another client signed in as them connects again on its own.
