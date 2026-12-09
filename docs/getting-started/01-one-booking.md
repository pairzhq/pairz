---
title: "Chapter 1: One booking"
description: "The starter becomes a salon's bookings: a collection from its type, an Action that books a slot once even when two calls come together, a View, and the salon's week as a setting. Sam books, and the record says he did."
section: Getting Started
order: 10
status: stable
---

# Chapter 1: One booking

> Chapter 1 · Code: `chapter-1` · Reference: [The compiler](../guides/the-compiler.md),
> [Collections](../reference.md#collections), [Actions](../reference.md#actions)

## The pain

A booking system looks small: a list of times, and who took each. Then a second way in arrives. The
staff's page books one way, the chatbot another, an integration a third. Each checks a little
differently. One day two customers hold the same Tuesday, and nobody can say who booked it.

## The problem

You want one place that says what a booking is and how one is made. Every caller goes through it,
even two at the same moment, and every booking remembers who made it. And the salon's hours should
be settings, not code.

## The request

Start from the app `npx pairz@next init salon` made (see [Getting Started](../getting-started.md)),
and ask your agent:

```text
Read node_modules/pairz/AGENTS.md and node_modules/pairz/docs/guides/the-compiler.md.
Replace the starter's orders feature with a bookings feature for a hair salon. A booking takes one
slot of the salon's week, which app.ts sets as a `slots` resource. booking.make books a slot once,
even when two calls come at once, and refuses a slot the week doesn't have. Add a text View of the
bookings, have the starter's page list them, and a hello.ts that books as Sam and prints the record.
```

## The solution

The starter's `features/orders/` becomes `features/bookings/`, a file per declaration:

```text
features/bookings/
  feature.ts                  who may call its Actions and queries
  contract.ts                the type of the setting the app fills (SlotsSettings)
  collections/booking.ts     the booking's type, and its named query
  actions/booking.make.ts    the one way to book
  views/bookings.ts          the bookings, as text
  views/web/web.shell.tsx    the starter's page, now the salon's
  resources/slots.ts         the salon's week: empty, the app's to set
  lib/slots.ts               reading that setting
```

`pairz gen` names each declaration after its file (`actions/booking.make.ts` is the Action
`booking.make`), writes its schemas from the TypeScript types, and assembles the feature in
`.pairz/build/features/bookings/mod.ts`. `app.ts` imports it from there, as
`#pairz/features/bookings/mod.ts`. You never edit the generated files, and they aren't committed:
`npm run dev`, `npm run build` and `npm run check` write them.

### The booking, from its type

`collections/booking.ts` says what a booking is, and how it's read:

```ts
import { defineCollection } from "pairz";
import { slotsOf } from "../lib/slots.ts";

/** A booking: one slot of the salon's week, taken. */
export interface Booking {
  /** The slot's id, as the salon's week names it: `tue-10`. */
  slot: string;
  /** How the slot reads: `Tue 10:00`. */
  label: string;
}

export default defineCollection<Booking>({
  queries: {
    /** The bookings, in the order of the salon's week. */
    list: async (bookings, _params, ctx) => {
      const week = Object.keys(slotsOf(ctx));
      const found = await bookings.find({});
      return found.toSorted((a, b) => week.indexOf(a.slot) - week.indexOf(b.slot));
    },
  },
});
```

- **The type is the schema.** The compiler turns `Booking` into a closed JSON Schema (both fields
  required, nothing else allowed), and every write is checked against it, whoever makes it. The
  comments become the fields' descriptions.
- **A named query** lives with the collection it reads: `booking.list`. It runs on the server, as
  whoever asks. Chapter 2 makes that matter.

### The Action

Booking is more than saving a document: a slot is taken once. That's a rule the schema can't say, so
it's an Action, the one way every caller books (`actions/booking.make.ts`):

```ts
import { defineAction, failure } from "pairz";
import { slotsOf } from "../lib/slots.ts";

type Input = {
  /** A slot's id, as the salon's week names it: `tue-10`. */
  slot: string;
};

/** A slot is booked once: a rule the schema can't say, so an Action, the one way to book. */
export default defineAction({
  description: "Books a free slot",
  // The look and the write are one step: of two calls at once, one books the slot.
  transaction: true,
  run: async (ctx, input: Input) => {
    const label = slotsOf(ctx)[input.slot];
    if (!label) throw failure("not_found", `There's no slot "${input.slot}".`, { public: true });
    const bookings = ctx.db.collection("booking");
    if (await bookings.findOne({ slot: input.slot })) {
      throw failure("taken", `${label} is taken.`, { public: true });
    }
    const { insertedId } = await bookings.insertOne({ slot: input.slot, label });
    return { booking: insertedId, label };
  },
});
```

- **Its input is its type.** `run`'s typed second parameter becomes the Action's input schema: a
  call without `slot`, or with a field it doesn't name, is refused before `run` starts.
- **`transaction: true`** makes the look and the write one step. Without it, two calls at once can
  both find the slot free and both book it: that's the pain above, and the chapter's test makes it
  happen.
- **A refusal is a public `failure`:** a code callers act on, and words any caller may read, a model
  outside the app included (chapter 5). Any other error says only that something failed.
- **`ctx.db`** reads and writes collections with the MongoDB API. Every write records an event in
  the same commit: you don't log anything yourself.

`slotsOf(ctx)` reads the `slots` resource (`lib/slots.ts`). Code shared by a feature's declarations
lives in its `lib/`, which the compiler doesn't read as declarations.

### Who may call

`feature.ts` holds the feature's own fields. Who may call its Actions and queries is said once:

```ts
import { type Feature, people } from "pairz";

/** Who may call bookings' Actions and queries, unless one says otherwise: people. */
export default { defaults: { allow: people } } satisfies Partial<Feature>;
```

`people` lets in people, and an agent working for one of them (chapter 4). An Action that says
nothing, with no default either, is internal: only the app's own code calls it.

### The View

A View reads, and returns what to show (`views/bookings.ts`):

```ts
import type { ViewContext } from "pairz";
import type { Booking } from "../collections/booking.ts";

/** The bookings, as text: what a script, a test or a model reads. */
export default function bookings(_: unknown, ctx: ViewContext) {
  const read = ctx.db.collection("booking").query<(Booking & { _id: string })[]>("list");
  const listed = read.value ?? [];
  return listed.length ? listed.map((b) => `${b.label} (${b.slot})`).join("\n") : "No bookings.";
}
```

It reads in its own body, and the runtime remembers what it read: when a commit changes that, the
View runs again. A View never writes while it renders. The starter's page,
`views/web/web.shell.tsx`, now reads the same query and lists the bookings; chapter 3 makes it the
desk's.

### The app

The salon's settings are a feature too, last in `app.ts`. A later feature's resources patch an
earlier one's, so the salon fills in the `slots` that bookings declared empty:

```ts
/** The salon's own settings, last: a later feature's resources patch an earlier one's. */
const salon = defineFeature({
  name: "salon",
  resources: {
    // The salon's week: each slot is booked once.
    slots: {
      "tue-10": "Tue 10:00",
      "tue-11": "Tue 11:00",
      "wed-15": "Wed 15:00",
      "thu-09": "Thu 09:00",
      "fri-14": "Fri 14:00",
      "sat-10": "Sat 10:00",
    },
  },
});

/** Every feature the salon runs, in order: the server, the scripts and the tests run this list. */
export function features(): Feature[] {
  return [identity, devSignIn, bookings, salon];
}
```

`identity` and `devSignIn` come from the starter: people, and signing in by name on this machine.
`server.ts`, from the starter too, runs this list with Pairz's web page; it now listens on
`127.0.0.1`, takes its port from `PORT` (8080 unless said), and prints `The salon on <address>`.

### Sam books

`hello.ts` starts the app in memory and books as Sam, who works at the salon:

```ts
// Every call is someone's. Sam works at the salon: a person.
const sam: Actor = { kind: "person", id: "sam" };
await runtime.call("booking.make", { slot: "tue-10" }, { actor: sam });
await runtime
  .call("booking.make", { slot: "tue-10" }, { actor: sam })
  .catch((error) => console.log(`Refused: ${error.message}`));
console.log(await runtime.render("bookings", {}));
```

Every call carries an **actor**: who is asking. Here it's a person, `sam`. Later chapters add
customers, the salon's agent and assistants outside, and each call still says who. Then it prints
the store's events: the record.

## Review it

- **The booking is a type, not a schema written by hand.** Open
  `.pairz/build/features/bookings/mod.ts`: the schema the runtime checks is there, closed
  (`additionalProperties: false`). AGENTS.md: "A collection's schema from its type".
- **An Action for the rule, not for the save.** `booking.make` exists because "once" is business
  logic. An Action that only saves what it's given is a mistake AGENTS.md names: a plain save writes
  the collection.
- **The look and the write are one transaction.** A `findOne` then `insertOne` without
  `transaction: true` passes a quick test and double-books on a server. The chapter's second test
  runs three calls at once, as a server would: delete the line and it fails.
- **Refusals are thrown public failures,** never returned (`{ ok: false }`), where REST would answer
  200 and a script would believe it worked.
- **Who may call is said once,** in `feature.ts`'s `defaults`, not on each Action.
- **Names match the reference and the `.d.ts`, not memory.** `pairz-env.d.ts` lists the app's
  Actions, collections and queries: `runtime.call("booking.mak", …)` fails `npm run check`.

## Check it works

```sh
npm run check
```

It generates the features' entry points and checks that the committed names (`pairz-env.d.ts`) are
current (`pairz gen --check`), then type-checks, lints, checks the formatting and runs every test:
it ends with `ℹ pass 4` and `ℹ fail 0`. The chapter's own test:

```sh
node --import ./tsx.ts --test tests/01-one-booking.test.ts
```

```text
✔ Sam books a slot once, and the record says he did (39.94275ms)
✔ of three calls for one slot at once, one books it (50.635167ms)
```

The second runs the app as a server does: four executors, and a store 3 ms away
(`start({ executors: 4, latency: 3 })` in `tests/kit.ts`). The other two tests,
`tests/describe.test.ts` and `tests/boundaries.test.ts`, read each of the app's features as a tool
would (a schema that names no fields, a route outside its name) and check that a feature imports
another only through its contract.

And a run:

```sh
npm run hello
```

```text
Refused: Tue 10:00 is taken.
Tue 10:00 (tue-10)

The record:
#1 action.started    booking.make  person sam
#2 booking.created   Tue 10:00     person sam
#3 action.completed  booking.make  person sam
#4 action.started    booking.make  person sam
#5 action.failed     booking.make  person sam
```

Two kinds of event, both with their actor:

- **An Action's lifecycle:** `action.started`, then `action.completed` or `action.failed`. The
  refused call is on the record too.
- **A collection write:** `booking.created`, in the same commit as the booking itself. The record
  can't miss one.

`npm run dev` serves the starter's page, now the salon's: sign in as `sam` and it lists the bookings
(none yet: nothing books on the server until chapter 3).

## What this unlocks

- **One way to make a booking.** The page, the salon's agent, ChatGPT and WhatsApp will all call
  `booking.make`. None of them gets a second, looser way.
- **Who did it, on every write.** The actor rides along with each event, so "who booked Tuesday?"
  has an answer.
- **Settings, not code.** Another salon sets other slots, and uses the same feature.

## Your challenge

Add Saturday at 11:00 to the salon's week, and book it in `hello.ts`. Then book `sun-10`, a slot the
week doesn't have: what does the record say? Ask your agent for it, and check its diff touches
`app.ts` and nothing in `features/`.

Next, customers come in, and each one may see only their own bookings.
