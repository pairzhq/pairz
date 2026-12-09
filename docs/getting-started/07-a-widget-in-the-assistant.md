---
title: "Chapter 7: A widget in the assistant"
description: "The desk's bookings, drawn inside ChatGPT and Claude under the tool's answer, with what it reads answered ahead as the conversation's contact. Its buttons are the same Actions, and only the widget may press them."
section: Getting Started
order: 70
status: stable
---

# Chapter 7: A widget in the assistant

> Chapter 7 · Code: `chapter-7` · Reference: [mcp](../reference/features/mcp.md),
> [Views](../reference.md#views), [the web toolkit](../guides/the-web-toolkit.md)

## The pain

A list of slots as prose is a poor way to book. ChatGPT and Claude can draw a small app under a
tool's answer, but building one usually means a second frontend: its own calls, its own idea of who
the user is, and its own copy of the booking screen.

## The problem

You already have a booking screen: the desk's `Salon`. The assistant should draw it, as the
conversation's customer sees it, with its buttons calling the same Actions. And the model must not
be able to press those buttons itself: they're the person's.

## The request

```text
Read node_modules/pairz/AGENTS.md and node_modules/pairz/docs/reference/features/mcp.md (widgets).
Draw the bookings inside ChatGPT and Claude, under book's and my_bookings' answers: a web View that
shows Salon as the conversation's contact sees it, booking into the conversation's chat. Its Book and
Cancel buttons are booking.make and booking.cancel, which only the widget may call. Bundle its page
as one file, for the server and the tests. Test what an answer carries, and the buttons' grant.
```

## The solution

A View, a page to draw it in, and a few words in the MCP server's settings.

### The View, a third time

`views/web/widget/bookings.tsx` is the View `widget:bookings`. Its item is the tool's call, and its
chat is the conversation's (`ctx.hints.thread`):

```tsx
export default function bookings(_call: unknown, ctx: ViewContext) {
  const thread = ctx.hints.thread as string;
  return (
    <Salon
      title="Your bookings"
      bookings={ctx.db.collection("booking").query<Listed[]>("list").value ?? []}
      free={ctx.db.collection("slot_taken").query<Free[]>("free").value ?? []}
      book={(slot) => ctx.call("booking.make", { slot, thread })}
      cancel={(slot) => ctx.call("booking.cancel", { slot })}
    />
  );
}
```

It's the same `Salon` as the desk's, and the same two named queries. A booking made from it goes in
the conversation's chat.

### The page it's drawn in

`widget.tsx` is the widget's page, for the assistant's sandbox. It loads the bookings feature's
front end, the same `web.ts` the desk's page loads:

```tsx
// The widget's page, in an assistant's sandbox: it draws the View a tool's answer names.
await widget({ features: [bookings], root: document.getElementById("app")! });
```

`widgets.ts` bundles it into one file, for the server and the tests alike, and the app takes it as a
new setting, `widgets`:

```ts
/** What an assistant draws under a tool's answer: widget.tsx, as one file, and the Views it draws. */
export const widgets = widgetsOf({
  code: () => bundle(new URL("./widget.tsx", import.meta.url), { split: false }),
  features: [bookings],
});
```

### Which tools draw it

The MCP server's settings say which tools come with the widget, and which Actions its buttons call:

```ts
tools: {
  list_slots: {},
  my_bookings: { widget: "widget:bookings" },
  cancel_booking: {},
  book: { widget: "widget:bookings", invoking: "Booking…", invoked: "Booked." },
  // What the widget's buttons do: the same Actions, never the model's to call.
  book_slot: { action: "booking.make", title: "Book a slot" },
  cancel_slot: { action: "booking.cancel", title: "Cancel a booking" },
},
```

- **`widget`** draws the View under that tool's answer. `invoking` and `invoked` are what ChatGPT
  shows while it runs and after.
- **`{ action }` entries** are tools only the widget may call. Each answer comes with a grant for
  its conversation: without it, or with another conversation's, the call is refused.

### Answered ahead

A widget can't wait for a round trip before it draws. So the tool's answer carries, beside the text
the model reads, what the widget needs: the View, the call, and **what the View reads, already
answered, as the conversation's contact**. That's why a View reads in its own body, through named
queries: a read inside a component would never reach the answer.

Nothing is pushed to a widget afterwards. It shows what came with the answer, and after a button it
reads again, through the server's `pairz_read`, as the same contact. The server draws the View ahead
on Node, so it loads `.tsx`: the starter's `tsx.ts` loader is what lets it.

### Tests

`tests/07-a-widget-in-the-assistant.test.ts` books from one conversation and checks what came with
the answer:

```ts
// What the View reads, answered already: only this conversation's booking.
const value = (query: string) => widget.reads.find(([key]) => key.includes(query))![1].value;
assert.deepEqual(
  (value("list") as { label: string }[]).map((b) => b.label),
  ["Wed 15:00"],
);
```

Then it presses Book, with and without the grant:

```ts
// Its Book button: booking.make, as the conversation's contact, in its chat, with the grant.
const pressed = await one.call(widget.tools["booking.make"], {
  slot: "thu-09",
  thread: widget.hints.thread,
  _grant: widget.grant,
});
assert.equal(pressed.text, "Done in the widget.");
assert.equal((await one.call("my_bookings")).text, "Thu 09:00 (thu-09), for Assistant");
// Without the grant, the model can't press it.
const forged = await one.call(widget.tools["booking.make"], {
  slot: "tue-11",
  thread: widget.hints.thread,
});
assert.ok(forged.failed);
assert.match(forged.text!, /only the widget calls it/);
```

Another conversation's grant is refused the same way, and the desk sees the widget's booking with
every other: `contact by mcp` in the record.

## Review it

- **The widget is the same component,** `Salon`, read through the same named queries. No second
  booking screen, no `fetch` in the widget.
- **The buttons are `{ action }` tools,** visible to the widget alone, and the model's text carries
  no grant (the test checks it).
- **The View reads in its body.** A read moved into a component would leave the widget blank: the
  answer carries only what the View read.
- **One bundle, made once,** in `widgets.ts`, used by the server and the tests.
- **Names match the reference and the `.d.ts`, not memory:** `widgetsOf`, `widget`, the `widget`,
  `invoking` and `invoked` settings, the `pairz/widget` key of an answer's `_meta`.

## Check it works

`npm run check` ends with `ℹ pass 20`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/07-a-widget-in-the-assistant.test.ts
```

```text
✔ the widget comes with what it reads, answered as the conversation's contact (166.261416ms)
✔ its buttons are the same Actions, pressed with the widget's grant, never by the model (65.697625ms)
```

And a run. With `npm run dev`, `tools/list` now says which tools draw a widget, and which only the
widget may call (each tool's `_meta`, without its `securitySchemes`):

```text
list_slots {"ui": {"visibility": ["model", "app"]}, "openai/widgetAccessible": true}
my_bookings {"ui": {"visibility": ["model", "app"], "resourceUri": "ui://salon/widget-3943347d4daf.html"}, "openai/outputTemplate": "ui://salon/widget-3943347d4daf.html", "openai/widgetAccessible": true}
cancel_booking {"ui": {"visibility": ["model", "app"]}, "openai/widgetAccessible": true}
book {"openai/toolInvocation/invoking": "Booking…", "openai/toolInvocation/invoked": "Booked.", "ui": {"visibility": ["model", "app"], "resourceUri": "ui://salon/widget-3943347d4daf.html"}, "openai/outputTemplate": "ui://salon/widget-3943347d4daf.html", "openai/widgetAccessible": true}
book_slot {"ui": {"visibility": ["app"]}, "openai/widgetAccessible": true, "openai/visibility": "private"}
cancel_slot {"ui": {"visibility": ["app"]}, "openai/widgetAccessible": true, "openai/visibility": "private"}
pairz_read {"ui": {"visibility": ["app"]}, "openai/widgetAccessible": true, "openai/visibility": "private"}
```

And `book` answers with the text the model reads and, apart from it, the widget's part of `_meta`
(`pairz/widget`, here without `item` and `reads`):

```text
{
 "view": "widget:bookings",
 "hints": {
  "thread": "mcp-33f2efadb31855d8c6bf40089d93e98c"
 },
 "viewer": {
  "kind": "contact",
  "name": "contact:c-1b3d3b0af39591475c23f939"
 },
 "grant": "g2.c-1b3d3b0af39591475c23f939.tpm4fo.ce3c7e744ec8a3f5b36797368257d9df",
 "tools": {
  "booking.make": "book_slot",
  "booking.cancel": "cancel_slot"
 },
 "read": "pairz_read"
}
```

The widget is checked here through the protocol, offline. Draw it in ChatGPT or Claude through a
tunnel (chapter 5) to see it.

## What this unlocks

- **Your screen, inside the assistant.** The desk's component, drawn for the customer, under the
  answer that booked it.
- **Buttons that are still Actions.** Same rules, same record, and a grant keeps the model's hands
  off them.
- **Nothing new to keep in sync.** One component, three places: the desk, the site (chapter 8), the
  assistant.

## Your challenge

Give `cancel_booking` the widget too, then test, in a file of your own, that the answer after a
cancel no longer reads the cancelled booking.

Next, the salon's own site gets a chat.
