---
title: "Chapter 8: A chat on your site"
description: "Anyone who opens the salon's site can chat with the concierge: their first message makes them a customer, with a chat of their own, and the bookings beside it book into that chat. A page made of the toolkit's pieces, for visitors."
section: Getting Started
order: 80
status: stable
---

# Chapter 8: A chat on your site

> Chapter 8 · Code: `chapter-8` · Reference: [Visitors](../guides/visitors.md),
> [web-lines](../reference/features/web-lines.md), [the web toolkit](../guides/the-web-toolkit.md)

## The pain

The salon's own site should take bookings too, from anyone, without an account. A chat widget from a
vendor knows nothing of your bookings, and a form knows nothing of the chat. Wiring both to your
backend means a public API, with its own idea of who may do what.

## The problem

A visitor is a stranger. Their first message should make them a customer, with a chat of their own,
answered by the concierge. Beside the chat they should be able to book by hand. Both should reach
their own bookings and nothing else, and the desk should see them with everyone else's.

## The request

```text
Read node_modules/pairz/AGENTS.md and node_modules/pairz/docs/guides/visitors.md.
Open a site chat: anyone who opens / is a visitor, and their first message makes them a contact with
a chat of their own at the desk, answered by the concierge. Draw their page as a feature of its own,
from the toolkit's pieces: before the first message a field to write it, then their chat beside the
bookings (Salon, booking into that chat). Staff keep the desk everywhere else. Test it as a visitor.
```

## The solution

Pairz's site chats, and a page of the salon's own for visitors.

### The site's chat

`app.ts` adds `webLines`, the web interface's site chats, and declares one:

```ts
// The site's chat: a visitor is a contact, in a chat of its own at the desk.
web: { site: { in: DESK, agent: "concierge", title: "Site visitor" } },
```

A page that comes in by this site (`POST /web/site`) becomes a **visitor**, kept in a cookie.
Nothing else is made yet. Its first message, `chat.send` naming no chat, makes it a contact with a
chat of its own at the desk, titled "Site visitor", answered by the concierge. From then on it
reaches that chat and nothing else, like an assistant's conversation in chapter 5. Site chats come
with limits by address and by visitor ([Visitors](../guides/visitors.md#its-limits)).

### A page for visitors

Pairz's web shell is for people who work in spaces. A visitor's page is the app's own: a feature,
`features/site/`, whose `views/web/web.shell.tsx` is the View the web host draws for the page. It's
made of the toolkit's pieces. Before the first message, a field to write it:

```tsx
// Their chat, once their first message made it: the chat shared with them.
const mine = ctx.db.collection<Member>("member").find({ member: ctx.viewer?.name ?? "" });
const chat = mine.value?.find((m) => m.on === "thread")?.space.replace(/^thread:/, "");
if (!chat) {
  return (
    <Page title="The salon" width="md">
      <Card title="Book a time">
        <Stack gap="md">
          <Text>Ask for a time. The concierge answers, and you can book beside the chat.</Text>
          <Say send={(text) => ctx.call("chat.send", { text })} />
        </Stack>
      </Card>
      <Toasts />
    </Page>
  );
}
return (
  <Page title="The salon" width="lg">
    <Split aside={ctx.show("panel:my-bookings", { _id: chat })} label="Your bookings">
      {ctx.show("panel:chat", { _id: chat })}
    </Split>
    <Toasts />
  </Page>
);
```

- **A visitor finds their chat by their membership of it:** a chat shared with a contact alone is
  theirs, `on: "thread"`. The View reads it, so the page redraws the moment the first message makes
  the chat. That read names the visitor's own key, which is how a visitor's reads must be made.
- **`ctx.show`** shows a View as a part of this one, which reads and redraws on its own: the chat
  (`panel:chat`, the site's) and the bookings (`panel:my-bookings`, bookings').
- **`Say`** (the site's `lib/web/say.tsx`) is a toolkit `Form` with an `Input` and a Send button: a
  component, so it can hold the draft. A View can't.

`panel:chat` reads the chat's messages by `thread`, as the visitor. The rules keep the concierge's
private steps (its tool calls) out of what they read. `panel:my-bookings` is `Salon` once more:
booked there, a slot goes in the visitor's chat.

### One page, two front ends

`front.ts` gets a second list, the site's: bookings' front end, and the site's own `web.shell`.
`browser.tsx` picks by address. The site is the root, and comes in as a visitor; staff work
everywhere else:

```tsx
const root = document.getElementById("app")!;
// The site's visitors come in at its root, by its chat: a visitor is a contact from then on.
if (location.pathname === "/") await web({ root, features: visit, arrive: { name: "site" } });
// Staff work everywhere else, signed in, at the desk unless the address says otherwise.
else await web({ root, features: front, start: async () => ({ space: "desk" }) });
```

Someone signed in who opens `/` comes in as themselves: the site's page sends staff to the desk.

### Tests, as a browser

`tests/ways.ts` gets its second way in: `visitor(runtime, address, features)`. It comes in by the
site, keeps its cookie, and becomes a client with Pairz's `connect`, as the page's host does.
`tests/08-a-chat-on-your-site.test.ts` sends a first message, books beside it, and draws the page as
the visitor sees it:

```ts
// The page, as the visitor's browser draws it: their chat, beside their bookings.
const page = site.observe<ReactNode>("web.shell", { path: "/" }, { viewer: site.viewer });
const shown = await page.ready;
page.close();
assert.equal(shown.status, "ready");
const html = renderToStaticMarkup(shown.status === "ready" ? shown.value : null);
assert.match(html, /Hi, what&#x27;s free\?/);
assert.match(html, /Tuesday 11:00 and Thursday 9:00 are free\./);
assert.match(html, /Tue 11:00/);
assert.doesNotMatch(html, /for Bia/, "Bia's booking isn't the visitor's to see");
assert.doesNotMatch(html, /list_slots/, "the concierge's steps aren't the visitor's to see");
```

It also tries to change its own booking straight from the browser, and the guard from chapter 2
refuses it. A second test has the visitor's concierge told to cancel Bia's booking, and the visitor
call `booking.cancel` itself: both find nothing.

## Review it

- **The site's page is the toolkit's pieces** (`Page`, `Split`, `Card`, `Stack`, `Text`, `Form`,
  `Input`, `Button`): no stylesheet, no `<style>`, no chat bubbles drawn by hand.
- **A form is a `Form`,** not a `<form>` listening for the DOM's `submit`, and its draft lives in a
  component (`Say`), never in a View.
- **Every read the page makes is the visitor's own:** their memberships by their key, their chat's
  messages by `thread`, the bookings through the named query.
- **The site is a feature of its own,** listed in `tests/describe.test.ts`, and imports nothing from
  bookings: it shows bookings' View by name.
- **Names match the reference and the `.d.ts`, not memory:** `webLines`, `web({ arrive })`,
  `Split`'s `aside`.

## Check it works

`npm run check` ends with `ℹ pass 23`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/08-a-chat-on-your-site.test.ts
```

```text
✔ a visitor chats, books beside the chat, and sees only theirs (159.638792ms)
✔ a visitor can't reach Bia's booking, by the chat or by the Action (86.008458ms)
```

And a run. `npm run dev`, then open http://127.0.0.1:8080/ in a browser where nobody is signed in (a
private window). Send "Hi! Can you list slots for Friday?", press Book beside Fri 14:00, and send
"And my bookings?". Without a key:

```text
The salon
Your chat
You
Hi! Can you list slots for Friday?
The concierge
The tool says: Free: Tue 10:00 (tue-10), Tue 11:00 (tue-11), Wed 15:00 (wed-15), Thu 09:00 (thu-09), Fri 14:00 (fri-14), Sat 10:00 (sat-10).
You
And my bookings?
The concierge
The tool says: Fri 14:00 (fri-14), for Site visitor
Send
Your bookings
Fri 14:00
for Site visitor
Cancel
Free
Tue 10:00
Book
Tue 11:00
Book
Wed 15:00
Book
Thu 09:00
Book
Sat 10:00
Book
```

The concierge saw the booking made beside the chat: they share a chat. One browser is one visitor,
so open the desk in another browser, or another private window, and sign in there as `sam`: the
desk's tab shows "Fri 14:00, for Site visitor".

## What this unlocks

- **Your site, open to anyone.** No accounts, and still every visitor reaches only their own
  bookings.
- **Chat and buttons on the same booking.** The agent and the buttons act in the same chat, so each
  sees what the other did.
- **The same component, a third time.** The desk's tab, the assistant's widget and the site are one
  `Salon`.

## Your challenge

Give the site a way to start over: a "New chat" button that sends a message naming no chat. Which
bookings does the page show then, and why?

Next, WhatsApp.
