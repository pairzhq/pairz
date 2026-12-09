---
title: "Chapter 10: Shipping the salon"
description: "The salon, kept and online: SQLite on your machine, PostgreSQL with a lease for deploys, a secret that keeps conversations themselves, a public origin without dev sign-in, staff invited by email, and the desk made once."
section: Getting Started
order: 100
status: stable
---

# Chapter 10: Shipping the salon

> Chapter 10 · Code: `chapter-10` · Reference: [Stores](../operations/stores.md),
> [One instance per store](../architecture/topology.md#one-instance-per-store),
> [Serving on the web](../guides/serving-on-the-web.md),
> [email-sign-in](../reference/features/email-sign-in.md)

## The pain

Until now the salon has lived in memory. Stop the server and every booking is gone. Start it again
and each assistant's conversation is a stranger, because its id came from a secret made at start.
Put it online and dev sign-in can't come along. Deploy a new version and, for a moment, two
processes write the same database.

## The problem

Keep everything, with the same code on a laptop and a server. Keep conversations themselves across
restarts. Go public without opening the desk to anyone, and still let Sam in. And hand over from one
process to the next without two writers.

## The request

```text
Read node_modules/pairz/AGENTS.md and node_modules/pairz/docs/operations/stores.md.
Keep the salon: SQLite on this machine (.data/salon.sqlite), PostgreSQL with DATABASE_URL, one
process writing at a time on PostgreSQL. Serve it with Pairz's serve. Keep SALON_SECRET across
starts, and warn without it. At a public origin: no dev sign-in, Sam invited by email through Resend,
nobody signs up, callers counted by the proxy's x-forwarded-for. Make the desk once. Test a reopen.
```

## The solution

A store from the environment, a few changes to `server.ts`, and `openDesk` made safe to run twice.

### Kept

`store.ts` opens the store the environment says. On this machine, one SQLite file. With
`DATABASE_URL`, PostgreSQL: the same documents and events, and nothing else in the app changes.

```ts
if (env.DATABASE_URL) {
  // Loaded only when asked for: PostgreSQL's client is more to load than SQLite's.
  const { lease, postgresPool, postgresStore } = await import("pairz/stores/postgres");
  const pool = await postgresPool({ url: env.DATABASE_URL });
  return {
    store: await postgresStore({ pool }),
    // Each deploy's number (`SALON_REVISION`): a newer one asks the one before to hand over.
    hold: (on) => lease(pool, { revision: Number(env.SALON_REVISION ?? 0), ...on }),
    close: () => pool.close(),
  };
}
const path = env.SALON_DATA || ".data/salon.sqlite";
await mkdir(dirname(path), { recursive: true });
return { store: await sqliteStore({ path }), close: async () => {} };
```

On PostgreSQL there's also a **lease**: one process at a time writes the database. A new process
waits for it and asks for it. The one holding it stops listening, finishes what's running, and lets
go.

Run one instance of the salon: on Cloud Run, maximum instances 1. With more, each copy the platform
adds takes the store from the one before, which hands over and stops. And a process that loses the
store without handing over (another one opened it without the lease) finds out within seconds,
answers 503 to everything, and `serve` exits it with code 1, so nothing is taken that can't be kept
([One instance per store](../architecture/topology.md#one-instance-per-store)).

### Made once

A kept desk is there the next time, and making it again fails with `duplicate_key`. `openDesk` lets
that one through, and invites Sam when the app is online:

```ts
export async function openDesk(runtime: Runtime, staff?: { email: string }): Promise<void> {
  const sam: Actor = { kind: "person", id: "sam" };
  await runtime.call("person.set", { person: "sam", name: "Sam" });
  await runtime
    .call("space.create", { id: DESK, name: "Front desk" }, { actor: sam })
    .catch((error) => {
      if (error.code !== "duplicate_key") throw error;
    });
  if (staff) await runtime.call("email.invite", { email: staff.email, person: "sam", name: "Sam" });
}
```

### Served

`server.ts` opens the salon through Pairz's `serve` instead of `listen`. It listens first, so the
platform sees it's up, takes the lease if there is one, then opens the runtime:

```ts
// It listens first, takes the store's lease (PostgreSQL's), then opens the salon.
const { server } = await serve(
  async () => {
    const runtime = await createRuntime({
      store: storage.store,
      features: [
        ...features({
          links: { origin, secret },
          openai: env.OPENAI_API_KEY,
          widgets,
          ...(number ? { whatsapp: number } : {}),
          ...(staff ? { email: { apiKey: staff.apiKey, from: staff.from } } : {}),
          // Behind the platform's proxy, a caller is the address it appended last.
          ...(local
            ? {}
            : { caller: { header: "x-forwarded-for", hops: Number(env.SALON_HOPS ?? 1) } }),
        }),
        webPage,
        page,
      ],
    });
    await openDesk(runtime, staff);
    return runtime;
  },
  {
    hostname: local ? "127.0.0.1" : "0.0.0.0",
    port,
    signal: stopping.signal,
    ...(storage.hold ? { hold: storage.hold } : {}),
    stopped: (code) => void storage.close().finally(() => process.exit(code)),
  },
);
```

### A secret that stays

MCP's conversations and the site's visitors get their ids from the `links` secret. A new secret each
start makes every one of them someone new. `SALON_SECRET` keeps it, and the server says when it's
missing:

```ts
// What MCP's and the site's ids are sealed with (32 bytes or more). Kept, a conversation stays
// itself from one start to the next; new each start, every assistant's and visitor's starts over.
const secret = env.SALON_SECRET || randomBytes(32).toString("hex");
if (!env.SALON_SECRET) console.warn("No SALON_SECRET: assistants' and visitors' chats start over.");
```

`openssl rand -hex 32` makes one. Put it in `.env`.

### Public

ChatGPT, Claude and Meta need a public `https` address: `SALON_ORIGIN`. Then three things change:

- **Dev sign-in is off.** Listed as ever, it turns itself off at a public origin and says so at
  start (chapter 5).
- **Staff sign in by email.** With `SALON_STAFF` (Sam's address), `RESEND_API_KEY` and `SALON_FROM`,
  Pairz's `email` and `emailSignIn` send through Resend. Nobody signs up (`signUp: false`).
  `openDesk` invites Sam instead: a link where he chooses a password and arrives signed in as `sam`,
  manager of the desk.
- **Callers are counted by the proxy's word.** Behind the platform's proxy, every request comes from
  the proxy. The `caller` setting says where the caller's own address is: the last entry the proxy
  appended to `x-forwarded-for`. The site's and MCP's limits by address count with it.

In `app.ts`, `email` and `emailSignIn` join the list for good: settings change resources, never the
list. The email setting chooses how mail goes:

```ts
// Through Resend with its key; without it, to the server's log, on this machine.
email: settings.email ? { adapter: "resend", ...settings.email } : { adapter: "console" },
emailSignIn: { app: "The salon", signUp: false },
```

Online, the salon needs the email setting: like dev sign-in, the `console` adapter is for this
machine, and at a public origin mail is off without it, which the app says at start. On this machine
the sign-in page now offers an email and a password first, and "Sign in by name instead" below.

`.env.example` lists every variable, each with what happens without it, and `.gitignore` keeps
`.data/` out of the repository.

### Tested

`tests/10-shipping-the-salon.test.ts` opens the salon as the server does, on a SQLite file in a
temporary folder, three times: the bookings and the conversation outlive the process, the desk isn't
made twice, and with another secret the same conversation is someone new.

```ts
// Opened again: the same bookings, and the desk wasn't made twice.
const second = await open(env);
try {
  assert.equal(
    await seen(second, "bookings", sam),
    "Tue 10:00 (tue-10), for Rui\nWed 15:00 (wed-15), for Assistant",
  );
  const asked = await assistant(second, "conversation-1").call("my_bookings");
  assert.equal(asked.text, "Wed 15:00 (wed-15), for Assistant");
} finally {
  await second.close();
}
```

A second test opens it at a public origin with an email setting, Resend played by Pairz's capture
adapter (AGENTS.md, "Mail in tests"): Sam's invitation is in the inbox, `/signin/dev` answers 404,
and a sign-up is refused, "Accounts here are made by invitation."

## Review it

- **The store is chosen by the server, from the environment;** `app.ts` doesn't know which one it
  runs on.
- **On PostgreSQL, the lease** (`hold`) and **one instance:** two writers can't share a store.
- **The secret is kept across starts,** 32 bytes or more, from `.env` or the platform's secrets,
  never committed. `.data/` and `.env` are in `.gitignore`.
- **Online, no dev sign-in and no sign-up:** staff come in by invitation only, and the test checks
  both refusals.
- **Startup is safe to repeat:** `openDesk` lets `duplicate_key` through and nothing else.
- **Settings change resources, not the list.** Every feature is always listed, so `email.invite` is
  a checked name; what a public origin can't have (dev sign-in, mail to the console) turns itself
  off, and says so.
- **Names match the reference and the `.d.ts`, not memory:** `serve`, `lease`, `postgresPool`,
  `sqliteStore`, `captureEmail`.

## Check it works

`npm run check` ends with `ℹ pass 28`. The chapter's test:

```sh
node --import ./tsx.ts --test tests/10-shipping-the-salon.test.ts
```

```text
✔ kept: the bookings outlive the process, the desk is made once, a conversation stays itself (161.782208ms)
✔ online: no dev sign-in, Sam invited by email, and nobody signs up (28.226875ms)
```

And a run. With `SALON_SECRET` in `.env`, start the salon with `npm start`, book from an assistant,
stop it with Ctrl+C, and start it again. The same handle reads the same booking:

```text
$ tools/call book {"slot":"wed-15"}
Booked Wed 15:00.

Bookings:
Wed 15:00 (wed-15), for Assistant

chat: QvvLX6iXA5FrB-tgmto8Kg
(stopped, started again)
$ tools/call my_bookings {"chat":"QvvLX6iXA5FrB-tgmto8Kg"}
Wed 15:00 (wed-15), for Assistant
```

Now PostgreSQL, and a deploy. Start the salon with `DATABASE_URL` and `SALON_REVISION=1`, book from
an assistant, and then start a second one on another port with `SALON_REVISION=2`, as a new deploy
would. The first hands over and exits:

```text
The salon on http://127.0.0.1:8081/
MCP at http://127.0.0.1:8081/mcp/salon
A newer process asks for the store: handing over
```

```text
Waiting for the previous process to let go of the store…
The salon on http://127.0.0.1:8082/
MCP at http://127.0.0.1:8082/mcp/salon
```

The same handle reads the same booking through the second process.

## What this unlocks

- **The same salon, laptop to server.** SQLite or PostgreSQL by one variable, and no change in the
  app.
- **Deploys without two writers.** `serve` and the lease hand over from one process to the next, and
  a process that loses the store anyway stops at once instead of taking what it can't keep.
- **Online, honestly.** Customers come in from anywhere. Staff come in by invitation only.

## Your challenge

Deploy the salon to a host with PostgreSQL, behind the host's own `https` address. Add it to ChatGPT
in developer mode, and book from there while Sam watches the desk.

## What's next

You built one app, and opened it to its staff, its own agent, ChatGPT, Claude and Gemini, a site's
visitors and WhatsApp, with one set of Actions, rules and record, and a test for each promise.

- **Chapter 11, signed in from ChatGPT and Claude,** is coming with MCP sign-in. The assistant will
  book for Bia herself, not for "Assistant", and the record will say so.
- **[Build Compass](../build-compass.md)** is the deep track: a workspace where people and agents
  work together, built in five parts: one app, for people and for AI; a team of agents; work that
  lasts; agents in the world; and many people, shipped.
