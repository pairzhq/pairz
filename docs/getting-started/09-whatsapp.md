---
title: "Chapter 9: WhatsApp"
description: "A WhatsApp number open to anyone: Meta's webhook comes in signed, the concierge answers through the Graph API, and each customer is a contact with a chat of their own. Offline, Meta is played on both ends."
section: Getting Started
order: 90
status: stable
---

# Chapter 9: WhatsApp

> Chapter 9 · Code: `chapter-9` · Reference: [whatsapp](../reference/features/whatsapp.md),
> [The runtime](../reference.md#the-runtime),
> [Test without an API key](https://github.com/pairzhq/pairz/blob/main/AGENTS.md#test-without-an-api-key-the-default-loop)

## The pain

In much of the world, customers book on WhatsApp. That usually means a separate bot: a webhook
server, a Graph API client, a session store, and the booking logic again, in whatever shape the
bot's framework likes. It's also the hardest one to test, because Meta is on both ends.

## The problem

Anyone who writes to the salon's number should be a customer, with a chat of their own, answered by
the concierge, under the same rules. Meta's deliveries must be checked as Meta's. And the tests must
run with no network: Meta's webhook in, Meta's API out, both played locally.

## The request

```text
Read node_modules/pairz/AGENTS.md ("Test without an API key") and
node_modules/pairz/docs/reference/features/whatsapp.md.
Open a WhatsApp number to anyone: a customer who writes is a contact with a chat of their own at
the desk, answered by the concierge. The number's settings come from four WHATSAPP_* variables; with
none, the app has no WhatsApp. Don't touch the bookings feature. In the tests, play Meta on both ends:
a signed delivery in, and the Graph API as a fake fetch out.
```

## The solution

Pairz's `whatsapp` feature, a few settings, and the runtime's `fetch` as the test's edge.

### The number

`app.ts` takes a new setting, the number's: Meta's id for it, the access token, the Meta app's
secret (deliveries are signed with it), and the token Meta's webhook check is answered with:

```ts
/**
 * A WhatsApp number, open to anyone: Meta's id for it, its access token, the Meta app's secret
 * (deliveries are signed with it), and the token Meta's webhook check is answered with. `quiet`:
 * seconds a burst of messages may go on before the concierge answers them together (4).
 */
whatsapp?: { phoneId: string; token: string; secret: string; verify: string; quiet?: number };
```

The `whatsapp` feature is in the app's list with or without it (with no number, its webhook knows
none): settings change resources, never the list. With it, the app declares the number, open to
anyone:

```ts
// Whoever writes to the number is a contact, in a chat of their own at the desk.
...(settings.whatsapp
  ? { whatsapp: { salon: { in: DESK, agent: "concierge", ...settings.whatsapp } } }
  : {}),
```

- **Its webhook** is `/hooks/whatsapp/salon`, for Meta's dashboard. Each delivery's signature is
  checked before anything else runs.
- **A stranger who writes** is a contact, named by their WhatsApp profile, in a chat of their own at
  the desk, answered by the concierge. They reach that chat and nothing else.
- **What the concierge says** goes back through Meta's Graph API, as WhatsApp formats it. What
  someone at the desk says to the customer goes the same way (`chat.send` with
  `to: ["contact:<id>"]`).
- **WhatsApp's 24 hours.** A business writes freely only in the 24 hours after the customer last
  wrote; after that, Meta takes only a template message it approved. The app declares its templates
  (`whatsappTemplates`) and sends one with `whatsapp.template`; anything else past the 24 hours goes
  as the number's `fallback` template, when it has one, or stays in the app, its failure on the
  record (`window_closed`).
- **`quiet`** is how many seconds a burst of messages may go on before the concierge answers them
  together, 4 unless said. The tests say 0.

`server.ts` passes the number when all four of Meta's settings are in the environment:

```ts
// A WhatsApp number, when all four of Meta's settings are there.
const meta = {
  phoneId: process.env.WHATSAPP_PHONE_ID ?? "",
  token: process.env.WHATSAPP_TOKEN ?? "",
  secret: process.env.WHATSAPP_SECRET ?? "",
  verify: process.env.WHATSAPP_VERIFY ?? "",
};
const number = Object.values(meta).every(Boolean) ? meta : undefined;
```

That's the whole change to the app. The bookings feature doesn't know WhatsApp exists.

### Meta, played locally

Meta is on both ends, so the tests play both. `tests/ways.ts` gets its third way in, `whatsapp()`,
which posts a customer's message as Meta delivers it, signed with the number's secret. And `graph()`
is Meta's Graph API: a `fetch` that keeps every message the app sends, and answers each with an id:

```ts
export function graph() {
  const sent: { to?: string; type?: string; text?: { body: string } }[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    if (!request.url.startsWith("https://graph.facebook.com/")) {
      throw new Error(`Offline: ${request.url}`);
    }
    if (request.method === "POST") sent.push(await request.json());
    return Response.json({ messages: [{ id: `wamid.out-${sent.length}` }], success: true });
  }) as typeof globalThis.fetch;
  return {
    fetch,
    /** The texts the app sent to a phone. */
    texts: (to: string) =>
      sent.filter((m) => m.to === to && m.type === "text").map((m) => m.text!.body),
  };
}
```

`createRuntime({ fetch })` hands it to the app (the kit's `start({ fetch })`), which calls outside
only through the runtime's `fetch`. Anything else it tried to reach would throw: the test proves the
app reached nothing but Meta. `tests/09-whatsapp.test.ts`:

```ts
const meta = graph();
const { runtime, store } = await start({
  fetch: meta.fetch,
  settings: { whatsapp: NUMBER },
  moves: [{ tool: "book", input: { slot: "thu-09" } }, "Booked: Thursday at 9:00."],
});
try {
  assert.equal(await whatsapp(runtime, dora, "Thursday 9 please"), 200);
  // What the concierge said went back through Meta's API, to Dora's phone.
  assert.deepEqual(meta.texts(dora.phone), ["Booked: Thursday at 9:00."]);
  assert.equal(await seen(runtime, "bookings", sam), "Thu 09:00 (thu-09), for Dora");
  assert.equal((await bookedBy(store))["Thu 09:00"], "agent concierge for contact Dora");
```

The same file posts a delivery with a forged signature, refused with nothing written, and has Dora's
concierge told to cancel Bia's booking: "Error: No booking of yours at tue-10."

The tour, `scripts/tour.ts`, gains a visitor on the site and Dora on WhatsApp, with Meta's API
played by the same fake and the model by whichever `.env` says.

## Review it

- **The bookings feature is untouched.** WhatsApp is a feature in `app.ts`'s list, always, and a
  setting; the diff in `features/` is empty.
- **Outside calls go through `ctx.fetch`,** which the runtime gives the app, so a test hands it a
  fake: no global `fetch` mocked, no network.
- **The fake is strict:** anything but Meta's API throws, so the test would catch a call nobody
  expected.
- **Meta's settings come from the environment,** all four or none, and are secrets: they live in
  `.env`, never in code or a commit.
- **Names match the reference and the `.d.ts`, not memory:** the `whatsapp` resource's fields (`in`,
  `agent`, `phoneId`, `token`, `secret`, `verify`, `quiet`) are in its reference page.

## Check it works

`npm run check` ends with `ℹ pass 26`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/09-whatsapp.test.ts
```

```text
✔ a customer books from WhatsApp, and the desk sees it with everyone else's (141.642958ms)
✔ a delivery Meta didn't sign is refused before anything runs (12.221916ms)
✔ Dora's concierge, told to cancel Bia's booking, reaches nothing of Bia's (79.281792ms)
```

And a run. With a number's settings (made-up values: nothing calls Meta here), the server answers
Meta's webhook check, and refuses what Meta didn't sign:

```sh
WHATSAPP_PHONE_ID=1000200030004 WHATSAPP_TOKEN=a-graph-token \
  WHATSAPP_SECRET=the-meta-app-secret WHATSAPP_VERIFY=a-verify-token npm run dev
curl -s -w ' [%{http_code}]\n' 'http://127.0.0.1:8080/hooks/whatsapp/salon?hub.mode=subscribe&hub.verify_token=a-verify-token&hub.challenge=1158201444'
curl -s -w ' [%{http_code}]\n' 'http://127.0.0.1:8080/hooks/whatsapp/salon?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=1158201444'
curl -s -w ' [%{http_code}]\n' -X POST http://127.0.0.1:8080/hooks/whatsapp/salon \
  -H 'content-type: application/json' -d '{}'
```

```text
1158201444 [200]
Forbidden [403]
Bad signature [401]
```

The whole tour, `npm run tour`, now ends with five ways in, one desk and one record. Without a key,
the offline model lists slots for those who ask and echoes Dora:

```text
desk      › booked Tue 10:00 for Rui
bia       › The tool says: Free: Tue 11:00 (tue-11), Wed 15:00 (wed-15), Thu 09:00 (thu-09), Fri 14:00 (fri-14), Sat 10:00 (sat-10).
assistant › Booked Wed 15:00.
site      › The tool says: Free: Tue 11:00 (tue-11), Thu 09:00 (thu-09), Fri 14:00 (fri-14), Sat 10:00 (sat-10).
whatsapp  › You said: Dora: Saturday at 10, please.
```

With `OPENAI_API_KEY` in `.env`, each of them books, and the record names five actors: Sam, the
concierge for Bia, a contact by MCP, the concierge for the site's visitor, and the concierge for
Dora.

## What this unlocks

- **WhatsApp, with no booking code of its own.** A setting and a feature. The concierge, its tools
  and the rules are the ones the site and the desk use.
- **The hardest way in, tested offline.** Meta's webhook and API are a few lines of fake, at the
  app's one edge, the runtime's `fetch`.
- **Every customer, one desk.** Five ways in, and the desk sees them as one list.

## Your challenge

Send Dora's message twice with the same message id, as Meta sometimes does. Does she get two
answers, or two bookings? Write the test that says.

Next, the salon goes online, and keeps what it's booked.
