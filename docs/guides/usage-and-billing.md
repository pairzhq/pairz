---
title: "Usage and billing"
description: "What work uses is on the event of that work, with what it cost and what's charged: how code says it, how it's rated, read, corrected and kept, how an org's credits follow it, and what changes for an app from an earlier release."
section: Guides
order: 13
---

# Usage and billing

An agent's reply uses tokens. A search uses a query. A computer uses seconds. Pairz keeps what work
used on the event of that work, in the same commit: what kind, what of, how much, what it cost and
what's charged. Nothing else keeps a copy. Totals, budgets and credits are all worked out from it.

## Say what was used

Every model call, web search and computer says its use already. Code of yours says its own with
`use`, which rates it and puts it on the event:

```ts
import { defineAction } from "pairz";
import { use } from "pairz/features/usage/contract";

export default defineAction({
  input: { type: "object", properties: { address: { type: "string" } }, required: ["address"] },
  run: async (ctx, { address }) => {
    const found = await lookUp(address);
    await use(ctx, { type: "geocoding", subject: "maps/lookup", quantities: { calls: 1 } });
    return found;
  },
});
```

`ctx.use` is what `use` calls. Without the usage feature, or when you know the amounts yourself, say
it with a `cost` and a `price` (USD):

```ts
ctx.use({ type: "print", subject: "poster", quantities: { sheets: 2 }, cost: 3, price: 5 });
```

It's a line of the job's own memory, not a call to the owner. The entry travels with the event that
ends the work:

- **In a recorded Action:** its `action.completed`, or its `action.failed`. Failed work used what it
  used. That's the nearest recorded Action's event, so a use is counted once however deep the call.
- **In an unrecorded Action:** its caller's event.
- **In a transaction that rolls back:** the event of the failure. The writes go; the use stays.
- **Anywhere else** (a Processor's own work, a query): one `job.used` event for the job.
- **Stopped** (`ctx.cancel`, the Stop button): the work has a second to end, and what it said it
  used goes on record with that end.

Each entry is tagged with who acted and where: `agent`, `person`, `space` and `thread`, from the
actor. Your own `tags` go beside them, and win.

A model call that fails, or is stopped, before its provider says what it used leaves an entry marked
`failed`, with no quantities and no charge. Providers differ in what they say of a reply cut short:

| Provider                             | A reply cut short                                                           |
| ------------------------------------ | --------------------------------------------------------------------------- |
| Anthropic                            | the whole input, and the output counted when the reply began (a few tokens) |
| Gemini                               | what its last chunk said, input and output                                  |
| OpenAI (Responses)                   | nothing when the connection ends; its count when the reply itself fails     |
| OpenAI-compatible (Chat Completions) | nothing: it counts in its last chunk                                        |

## Rate it

`resources.cost` says what a use costs you, and `resources.price` what you charge for it. Models
have a cost without either, from the models.dev catalog, and a price equal to it.

```ts
resources: {
  cost: { "maps/lookup": { calls: 0.005, per: 1 } },
  // A fifth of each price is margin.
  price: { "*": { margin: 0.2 } },
},
```

An entry keeps the rates that applied when it was made. New rates apply to new uses.

## Read it

`usage` reads as a collection, one document an entry. Nothing writes it, and it takes no indexes.

- `runtime.query("usage.totals", { filter, by })`: sums by any field or tag, by `day` and by
  `category`. Whole days come from daily rollups (`usage.close`), the rest from the events, with the
  same result.
- `runtime.query("usage.list", { filter })`: the entries.
- `usage.quote`: what a use would be charged now, recorded nowhere.

A Processor hears events that used something with `where: { usage: { $exists: true } }`, and reads
`event.usage`.

What was used never goes outside. The events feed, REST, MCP and a browser's own reads leave it out.
People see prices through the usage feature's queries and Actions; costs, and so margins, are for
platform staff and the system.

## Correct it

An event never changes. `usage.correct` puts right what one use was charged:

```ts
// A refund: it should have been charged nothing.
await runtime.call("usage.correct", { entry: use._id, reason: "It failed" }, { actor: staff });
// Or what it should have been charged.
await runtime.call("usage.correct", { entry: use._id, price: 5 }, { actor: staff });
```

It records the difference on an event of its own (`usage.corrected`), with the first use's tags, on
the day of the correction. So the totals of the agent, the space and the person follow. Only
platform staff and the system call it, and one use is corrected once: asked again, it does nothing.

## Credits follow it

With [`@pairz/billing`](https://github.com/pairzhq/pairz/tree/main/packages/billing), an org has
credits and a monthly budget. What's left is its credits less what its events charged. It's kept in
the owner's memory, so the check before each model call reads no database.

- **It's a moment behind.** A Processor (`billing.charged`) takes each saved event's price off, a
  few milliseconds after the commit. A step that starts in that moment sees the balance before it,
  and so do steps that start together: each is let through on what was left when it began. The next
  one sees them all.
- **Memory only says yes.** Before anyone is stopped, and at least every hour, it's worked out again
  from the events.

## How long it stays

For good, as the event does. An Action's
[`retain`](../operations/stores.md#how-long-a-calls-input-and-result-stay) drops a call's input and
result and leaves what it used. Rollups are derived: rolling a day up again rewrites them.

## From an earlier release

Up to 1.0.0-rc.119, uses were documents of a collection apart. The first start moves them:

- **What moves:** each document becomes an event, `usage.moved`, with its own date. The documents,
  their rollups and the days closed then go, and `usage.close` rolls the days up again.
- **All or nothing.** It's one transaction. Each day's number of uses, cost and price is compared
  with what the store itself says of the documents before they go. If one differs, nothing moves,
  the runtime doesn't start, and the error names the day.
- **No Processor hears it,** a new one included.
- **It takes a moment** with a long history, and the app is closed meanwhile. A log line says how
  many moved and how long it took. Later starts find nothing to move.
- **Back up first.** An earlier release opened on the store afterwards finds no usage.

An app also changes a few things of its own: see "What breaks for apps" in the
[changelog](https://github.com/pairzhq/pairz/blob/main/CHANGELOG.md).
