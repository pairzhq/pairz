---
title: "Chapter 2: Who sees what"
description: "Staff and customers: people and contacts, a space for the desk, and one rule at the data that filters every read and checks every write, whoever calls. A customer learns a slot is taken, never by whom."
section: Getting Started
order: 20
status: stable
---

# Chapter 2: Who sees what

> Chapter 2 · Code: `chapter-2` · Reference:
> [Who, for whom, where](../reference.md#who-for-whom-where),
> [Who may call](../reference.md#who-may-call-allow),
> [Rules: `guard` and `labels`](../reference.md#rules-guard-and-labels),
> [spaces](../reference/features/spaces.md), [contacts](../reference/features/contacts.md)

## The pain

Customers arrive, and now the bookings are private. Staff see all of them. A customer sees only
their own. The usual fix is a filter in each handler: `if staff … else where customer = …`. It works
until the fifth way in, written in a hurry, forgets it.

## The problem

You want the rule written once, where the data is, so that it holds for every caller and every way
in: the page, the salon's agent, an assistant outside. Reads should come back already filtered.
Writes should be checked. And a customer must learn that Tuesday is taken without learning by whom.

## The request

```text
Read node_modules/pairz/AGENTS.md ("Rules: do this, not that") and the reference's "Who, for whom,
where", "Who may call" and "Rules" (node_modules/pairz/docs/reference.md).
Staff are people at a space, the desk, which Sam manages. Customers are contacts, each with a chat of
their own at the desk. A booking lives at the desk and, when a customer made it, in their chat: staff
see every booking, a customer only theirs. Keep the rule at the data, with no filter in an Action. A
customer may learn a slot is taken, not whose. Add booking.cancel, by slot. Test it as each of them.
```

## The solution

Three parts: who is asking, where things live, and one rule.

### Who is asking

Pairz's `access` features know who is who: `spaces` keeps spaces and their members, `identity` keeps
people, and `contacts` keeps people from outside. `app.ts` adds them, with Pairz's `models` and
`chat`, because a customer's chat is chat's `thread`. Staff are **people**, and the desk is a
**space** Sam manages:

```ts
/** Every feature the salon runs, in order: the server, the scripts and the tests run this list. */
export function features(): Feature[] {
  return [models, chat, ...access, devSignIn, bookings, salon];
}

/** Sam, and the desk he manages: staff are its members. */
export async function openDesk(runtime: Runtime): Promise<void> {
  const sam: Actor = { kind: "person", id: "sam" };
  await runtime.call("person.set", { person: "sam", name: "Sam" });
  await runtime.call("space.create", { id: DESK, name: "Front desk" }, { actor: sam });
}
```

Customers are **contacts**. Each has a chat of their own at the desk, and nothing else. Chapters 5,
8 and 9 make one for each customer who comes in, by MCP, the site and WhatsApp. For now the tests
make them through contacts' Actions (`customer()` in `tests/kit.ts`). The server and the tests call
`openDesk` once the app is up.

### One rule

A booking now lives in a space (`in`), and is part of the chat it was booked in (`thread`). One file
says so, `resources/shared.ts`:

```ts
/**
 * The rule, at the data: a booking lives in a space (its `in`) and is part of the chat it was
 * booked in (its `thread`). Whoever reaches the chat reaches the booking: its customer, and the
 * space's members.
 */
export default { booking: { part: "thread" } };
```

That's the rule. You reach a booking if you reach where it lives. Sam is a member of the desk, so he
reaches every booking there. A contact reaches only their own chat, so only the bookings in it. The
runtime ANDs every read with the reader's reach, and checks that every write lands within the
writer's. Nothing in the Actions filters anything.

### A slot taken, and by whom

If Bia reads bookings, she sees only hers. So "is Tuesday free?" can't be asked of `booking`: it
goes to a second collection, `collections/slot_taken.ts`, which no rule speaks for. Nobody outside
the app reads it; only the feature's own code does:

```ts
/**
 * A slot taken (its `_id` is the slot's: `tue-10`), and the booking that took it. No rule speaks
 * for it, so only the feature's code reads it: a customer learns a slot is gone, never whose it is.
 */
export interface SlotTaken {
  /** The booking that took it. */
  booking: string;
}

/** A slot nobody has booked yet. */
export type Free = { slot: string; label: string };

export default defineCollection<SlotTaken>({
  queries: {
    /** The free slots, in the order of the salon's week. */
    free: async (taken, _params, ctx): Promise<Free[]> => {
      const gone = new Set((await taken.find({})).map((t) => t._id));
      const week = Object.entries(slotsOf(ctx));
      return week.filter(([slot]) => !gone.has(slot)).map(([slot, label]) => ({ slot, label }));
    },
  },
});
```

`slot_taken.free` is a named query: it runs on the server, so it reads `slot_taken` for anyone who
asks, and answers only which slots are free. A new View, `slots`, shows it as text.

### Booking, now

`booking.make` books into a chat (a customer's), or, with none, where the call is: a walk-in that
staff book at the desk:

```ts
run: async (ctx, input: Input) => {
  const label = slotsOf(ctx)[input.slot];
  if (!label) throw failure("not_found", `There's no slot "${input.slot}".`, { public: true });
  // A chat the caller doesn't reach reads as none: the rules filtered it out.
  const chats = ctx.db.collection<Thread>("thread");
  const chat = input.thread ? await chats.findOne({ _id: input.thread }) : null;
  if (input.thread && !chat) {
    throw failure("not_found", "That chat isn't one of yours.", { public: true });
  }
  // In a chat, where the chat is. Without one, where the call is (`ctx.in`): a walk-in.
  const where = chat?.in ?? ctx.in;
  if (!where) throw failure("invalid", "Book in a chat, or from a space.", { public: true });
  // Whether a slot is free is the salon's to know, not in anyone's bookings.
  const taken = ctx.db.collection("slot_taken");
  if (await taken.findOne({ _id: input.slot })) {
    throw failure("taken", `${label} is taken.`, { public: true });
  }
  const { insertedId } = await ctx.db.collection("booking").insertOne({
    slot: input.slot,
    label,
    in: where,
    ...(chat ? { thread: chat._id } : {}),
    ...(input.name ? { name: input.name } : {}),
  });
  await taken.insertOne({ _id: input.slot, booking: insertedId });
  return { booking: insertedId, label };
},
```

- **The Action runs as its caller.** When Caio names Bia's chat, the read finds nothing: the rules
  filtered it out. There's no `if` about who Caio is.
- **Where** is the chat's space or, without a chat, the call's. An actor says where it's working
  (`in`), as it says who it is, and code reads it as `ctx.in`. It's said, not proved: the rules
  still check that the booking lands within the caller's reach.
- **Both writes, one transaction** (`transaction: true`, from chapter 1): a write the rules refuse
  ends it, and nothing is kept, not even the `slot_taken`.
- `Thread` is chat's type for its documents, from `pairz/features/chat/contract`: a feature built on
  chat imports its contract, never its code.

`booking.cancel` deletes the booking and frees its slot, in one transaction too. It takes the slot,
since a slot is booked once, and someone else's booking isn't found, for the same reason.

### Who may call, and what never comes from outside

`feature.ts` now says what bookings builds on, who may call, and one rule `shared` can't say:

```ts
import { byCollection, failure, type Feature, peopleOrContacts } from "pairz";

export default {
  // A booking is part of a chat, in a space: chat's and spaces' features come first.
  requires: ["chat", "spaces"],
  // Who may call bookings' Actions and queries: people and contacts, and agents working for them.
  defaults: { allow: peopleOrContacts },
  // What `shared` can't say: bookings change only through their Actions, never from outside.
  guard: byCollection({
    booking: (_actor, { access, direct }) => {
      if (direct && access === "write") {
        throw failure("forbidden", "Bookings change through their Actions.", { public: true });
      }
      return undefined;
    },
  }),
} satisfies Partial<Feature>;
```

- **`allow`** says who may call, whichever way the call comes in. For an agent it's asked of the
  agent and of whom it works for, so an agent working for a customer can't call what only staff may
  (chapter 4 tests it).
- **The guard.** The rule lets a browser read bookings directly, within its reach, and would let it
  write one: a booking that skipped `slot_taken`. `direct` is a write from outside (REST, a page's
  socket), and the guard refuses it. `byCollection` speaks for `booking` alone, and returns nothing
  for it otherwise, so `shared` still decides who reaches what. Chapter 3 tests it from a browser.

### The tests

`tests/kit.ts` starts the app as `app.ts` makes it, in memory, and opens the desk. Sam's calls say
he's at the desk, as a page of the desk will:

```ts
/** Sam works at the salon: a person, at the desk (`in`), as a page of the desk says. */
export const sam: Actor = { kind: "person", id: "sam", in: DESK };
```

`tests/02-who-sees-what.test.ts` books for two customers and a walk-in, and reads as each. Then Caio
tries what he shouldn't. One of his tries says he's at the desk, and books there, outside his chat.
Nothing in the Action stops him; the rule does:

```ts
// At the desk, outside his chat: the booking would be out of his reach, so the rules refuse it.
await assert.rejects(
  runtime.call("booking.make", { slot: "tue-11" }, { actor: { ...caio.actor, in: DESK } }),
  /would be out of your reach/,
);
```

## Review it

- **The rule is data, in `resources/shared.ts`,** and no Action filters by who's asking: no
  `if (actor.kind === "contact")`, no `where: { thread }` added by hand. AGENTS.md: "Rules at the
  data, `shared` first".
- **Whether a slot is free comes from a collection no rule speaks for,** read only by the feature's
  own code. An Action that reads `booking` to check a slot would miss other customers' bookings,
  since it runs as its caller: Caio would double-book Bia's Tuesday.
- **A `guard` for what `shared` can't say, by collection.** `byCollection({ booking: … })`, never a
  guard that answers for every collection.
- **`requires` names what the feature builds on,** and it imports only their contracts (`Thread`,
  from `pairz/features/chat/contract`). `tests/boundaries.test.ts` fails otherwise.
- **The tests call as each actor,** a contact included, and assert refusals with `assert.rejects`,
  not only what works.
- **Names match the reference and the `.d.ts`, not memory:** `peopleOrContacts`, `byCollection`,
  `contact.start`, `contact.chat`, `space.create`.

## Check it works

`npm run check` ends with `ℹ pass 6`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/02-who-sees-what.test.ts
```

```text
✔ staff see every booking at the desk; a customer sees only their own (81.381833ms)
✔ a customer can't book into another's chat, outside their own, or cancel another's (45.105333ms)
```

Chapter 1's tests still pass unchanged: Sam's bookings are walk-ins at the desk now. And a run,
`npm run hello`, which now books for Bia, Caio and a walk-in, and prints what each sees:

```text
Caio cancels Tue 10:00. Refused: No booking of yours at tue-10.

Sam sees:
Tue 10:00 (tue-10), for Bia
Wed 15:00 (wed-15), for Caio
Thu 09:00 (thu-09), for Rui

Bia sees:
Tue 10:00 (tue-10), for Bia

Caio sees:
Wed 15:00 (wed-15), for Caio

Everyone sees:
Free: Tue 11:00 (tue-11), Fri 14:00 (fri-14), Sat 10:00 (sat-10).

The record of bookings:
#39 action.started    booking.make    contact Bia
#40 booking.created   Tue 10:00       contact Bia
#42 action.completed  booking.make    contact Bia
#43 action.started    booking.make    contact Caio
#44 booking.created   Wed 15:00       contact Caio
#46 action.completed  booking.make    contact Caio
#47 action.started    booking.make    person sam
#48 booking.created   Thu 09:00       person sam
#50 action.completed  booking.make    person sam
#51 action.started    booking.cancel  contact Caio
#52 action.failed     booking.cancel  contact Caio
```

The record's numbers skip: between them are the `slot_taken` writes, and before them the desk, Sam
and the customers being made.

## What this unlocks

- **Rules that come with the data.** Every way in you add later inherits them without a line of its
  own. Chapter 6 checks that at all of them at once.
- **No leaks through "taken".** A customer learns that a slot is gone, never whose it is.
- **All or nothing.** A refused booking leaves no `slot_taken` behind.

## Your challenge

Write `booking.move`: it changes a booking's slot, in one transaction, freeing the old one. Test
that Bia can move hers, and that Caio can't move Bia's. Before you read your agent's diff, decide
where the "only her own" check should be (nowhere in the Action), then check that it is.

Next, the desk gets a web page of its own.
