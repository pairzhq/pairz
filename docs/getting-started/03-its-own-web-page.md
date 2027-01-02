---
title: "Chapter 3: Its own web page"
description: "The desk on the web: a Bookings tab in Pairz's web shell, a View that reads two named queries as its reader, live, drawn with the toolkit's pieces. Its buttons are the same Actions, and a browser can't write around them."
section: Getting Started
order: 30
status: stable
---

# Chapter 3: Its own web page

> Chapter 3 · Code: `chapter-3` · Reference:
> [A business app's screens](../guides/a-business-apps-screens.md),
> [the web toolkit](../guides/the-web-toolkit.md), [Views](../reference.md#views),
> [spaces-web](../reference/features/spaces-web.md)

## The pain

Staff need a screen. The usual way: an endpoint per screen, a frontend that repeats what the server
knows ("is this slot free?"), and a timer that polls for changes. Then the rules from chapter 2 have
a second home in the frontend, and they drift.

## The problem

The page should read what its reader may read, as that reader, and nothing else. It should follow
the data as it changes, wherever the change came from. Its buttons should be the same Actions as
everyone else's. And the browser can't read `slot_taken` at all, since no rule speaks for it.

## The request

```text
Read node_modules/pairz/AGENTS.md ("A business app's web front end") and
node_modules/pairz/docs/guides/a-business-apps-screens.md and the-web-toolkit.md.
Put the desk on the web in Pairz's own shell: a Bookings tab on a space's page listing the bookings
its reader reaches and the free slots, with Cancel and Book buttons that call the Actions. Read
through the named queries, draw it with the toolkit's pieces only, and keep it live. Test the tab as
Sam, and that a signed-in browser can't write a booking around the Actions.
```

## The solution

A View that reads the two named queries, a component that draws them, and Pairz's web shell to put
them in.

### The View, and what it reads

`views/web/panel/bookings.tsx` is the View `panel:bookings`: a folder under `views/web/` gives a
View its prefix, and `panel:` says it's a part of another View that reads its own data:

```tsx
/**
 * A space's Bookings tab: every booking its reader reaches there, and the free slots. The View
 * reads in its own body, so it runs again when a commit changes what it read. Booked here, a slot
 * is a walk-in, where the page is: the call is in the page's space.
 */
export default function bookings(_space: unknown, ctx: ViewContext) {
  return (
    <Salon
      title="Bookings"
      bookings={ctx.db.collection("booking").query<Listed[]>("list").value ?? []}
      free={ctx.db.collection("slot_taken").query<Free[]>("free").value ?? []}
      book={(slot) => ctx.call("booking.make", { slot })}
      cancel={(slot) => ctx.call("booking.cancel", { slot })}
    />
  );
}
```

- **It reads in its own body,** never in a component. What it reads there is what it's observed by:
  when a commit changes an answer, the runtime runs the View again and the page redraws. No polling,
  no refresh button, no `fetch` in an effect.
- **It reads named queries,** which run on the server as whoever asks. The browser can't read
  `slot_taken` (no rule speaks for it), but `slot_taken.free` reads it there, and answers only which
  slots are free.
- **Its buttons are the Actions.** `ctx.call` calls `booking.make` as the person at the page, under
  the same rules as anyone, and where the page is: Pairz's web host says each page's space, and on
  `/space/desk` every call is at the desk. So Book on this tab is a walk-in at the desk.

### The component

A View is a function the runtime runs again, not a component: no hooks, no state. It hands what it
read to `Salon`, a React component in the feature's `lib/web/salon.tsx`, made of the toolkit's
pieces and no CSS:

```tsx
return (
  <Stack gap="lg">
    <Card title={title} padding={booked.length ? "none" : "md"}>
      {booked.length ? <ListGroup flush items={booked} /> : <Text>No bookings yet.</Text>}
    </Card>
    <Card title="Free" padding={open.length ? "none" : "md"}>
      {open.length ? <ListGroup flush items={open} /> : <Text>Every slot is booked.</Text>}
    </Card>
  </Stack>
);
```

Each row of a `ListGroup` is a booking or a free slot, with its button at its `end`. A press that's
refused (someone booked that slot a moment ago) shows the refusal's words in a toast. The look is
the theme's: a `theme` resource changes it for every screen, with no stylesheet.

### The page

The tab itself is a resource of the bookings feature, `resources/web/tabs.ts`:

```ts
/** A Bookings tab on a space's page, beside its chats: spaces' front end reads it. */
export default {
  bookings: { title: "Bookings", view: "panel:bookings", icon: "note", order: 15, for: "space" },
};
```

`tabs` is a resource kind of Pairz's spaces front end: one entry puts a Bookings tab on every
space's page (`for: "space"`: not on the org's), and spaces never imports bookings. It's read in the
browser, so it's in `resources/web/`: the compiler puts what's there, with the Views of
`views/web/`, in the feature's `web.ts`, the browser's entry point, and the server never loads it.

`front.ts` lists the front ends the browser runs: Pairz's web shell (the sidebar, a page per
address, sign-in), chat's and spaces' front ends, the bookings feature's own (`web.ts`), and what
the sign-in page says, which is the app's:

```ts
/** What the sign-in page says beside its form: the app's words, not a feature's. */
const words = defineFeature({
  name: "salon-words",
  resources: { signInPage: { about: { headline: "The salon,", quiet: "for its staff." } } },
});

/** The features the page runs: Pairz's shell, chats and spaces, then the salon's. */
export const front: Feature[] = [webShell, chatWeb, spacesWeb, bookings, words];
```

`browser.tsx` starts the page at the desk:

```tsx
// Staff work at the desk: the page's calls are there (`in`), unless its address says otherwise.
await web({
  root: document.getElementById("app")!,
  features: front,
  start: async () => ({ space: "desk" }),
});
```

`server.ts`, from the starter, serves the page (`webPage`, with `browser.tsx` bundled on the first
request) and opens the desk. `hello.ts` goes: the page and the tests do what it did.

### Tests that press the buttons

`tests/03-its-own-web-page.test.ts` observes the desk's tab as Sam, the way the page does, and
presses its buttons. A booking from elsewhere, a customer's in her chat, shows on the tab without
asking again:

```ts
// Sam presses Book on Tue 10:00: a walk-in, at the desk.
await desk.buttons().book("tue-10");
// A customer books from her chat, elsewhere: the tab follows, without asking again.
const bia = await customer(runtime, "Bia");
await runtime.call(
  "booking.make",
  { slot: "wed-15", thread: bia.thread },
  { actor: bia.actor },
);
await runtime.idle();
```

Its last test signs in as Sam the way a browser does (`/signin/dev`, with the cookie it sets),
connects as the page's host does, and tries to write a booking straight into the collection. The
guard from chapter 2 refuses it:

```ts
// A write from outside skips the Action, and slot_taken with it: the guard refuses it.
const around = { slot: "tue-11", label: "Tue 11:00", in: DESK };
await assert.rejects(
  browser.db.collection("booking").insertOne(around),
  /Bookings change through their Actions/,
);
```

## Review it

- **One View per file,** in `views/web/`, components in `lib/web/`, and what the browser reads
  besides Views in `resources/web/`. AGENTS.md names "one big `web.tsx`" as a mistake.
- **The View reads with `ctx.db`, in its body,** through named queries. No `fetch('/api/…')`, no
  `useEffect`, no polling.
- **Handlers call the Actions,** and nothing writes while the View renders.
- **The toolkit only:** `Stack`, `Card`, `ListGroup`, `Button`, `Text`. No stylesheet, no
  `style={{…}}`, no raw `<ul>` restyled, no rule on a `.pairz-*` class.
- **The guard is tested from where it matters:** a signed-in browser's direct write. Remove the
  guard and that test fails.
- **Names match the reference and the `.d.ts`, not memory:** the toolkit's pieces and their props
  are in `node_modules/pairz/hosts/web/toolkit/*.d.ts`.

## Check it works

`npm run check` ends with `ℹ pass 9`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/03-its-own-web-page.test.ts
```

```text
✔ the page is served, with the salon's code (110.3645ms)
✔ the desk's Bookings tab: every booking, live, and its buttons are the Actions (45.318125ms)
✔ a browser signed in as Sam reads the bookings, and can't write one around the Actions (16.6645ms)
```

And the page:

```sh
npm run dev
```

Open http://127.0.0.1:8080/space/desk. The sign-in page says "The salon, for its staff." Sign in as
`sam`, and open the desk's Bookings tab: every slot is free. Press Book beside Tue 10:00:

```text
Bookings
Tue 10:00
for a walk-in
Cancel
Free
Tue 11:00
Book
Wed 15:00
Book
Thu 09:00
Book
Fri 14:00
Book
Sat 10:00
Book
```

Open the same address in a second tab, and press Book beside Wed 15:00 there: the first tab shows it
at once. The dev server keeps everything in memory, and starts again when you change a file: sign in
again then.

## What this unlocks

- **A View per medium, one read for all.** Text for a model, React for the web, the same named
  queries under both.
- **Live by default.** Whatever changes a booking, the tab follows. Chapter 5 books from an
  assistant while this tab is open.
- **No second home for the rules.** The page asks the server, as its reader, and gets what the rules
  allow.

## Your challenge

Make each booking made in a chat link to it: Pairz's shell shows a chat at `/thread/<id>`. A
`ListGroup` row takes an `href`. Check the diff adds no CSS and no new read in a component.

Next, the salon gets an agent of its own.
