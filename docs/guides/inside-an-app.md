---
title: "Pairz inside an app you already have"
description: "Take Pairz into an app that has its own server and data: call its units in the process (no HTTP), with the same rules, safe retries and one owner per store; serve its pages and socket from the app's own server (Hono, Express, Next.js route handlers) under a prefix; and sign people in through the app's own session, as its front."
section: Guides
order: 3
---

# Pairz inside an app you already have

An app that already has its own server, its own data and its own sign-in can take Pairz in for one
part, such as an assistant, a back office or an MCP server, and leave the rest as it is.

## In the process, with no HTTP

The app opens each unit's runtime ([many stores](many-stores.md)) and calls it directly:

```ts
import { createRuntime, runtimes } from "pairz";
import { sqliteStore } from "pairz/stores/sqlite";

const units = runtimes(async (id) =>
  await createRuntime({ store: await sqliteStore({ path: `.data/${id}.sqlite` }), features })
);

const project = (await units.get(projectId))!;
// The same id the person has through the front (below): one person, one id, one record.
const actor = { kind: "person", id: `front:${user.id}` } as const;

await project.call("task.add", { title }, { actor, id: request.id }); // an Action
const open = await project.query("task.open", {}, { actor }); // a named query
const panel = project.observe("panel:tasks", { _id: projectId }, {
  actor,
  viewer: { name: `front:${user.id}` },
});
await panel.ready; // panel.get() is the View, live
await project.emit("invoice.paid", { invoice }, { actor }); // a declared event
const stop = project.subscribe((heard) => {
  if (heard.kind === "event" && heard.event.type === "task.created") notifyTeam(heard.event.data);
});
```

- **The same rules hold.** `actor` says who's calling: here `front:<id>`, the id the same person has
  when the app signs them in through its front, so their calls, their grants and the record are one
  person's whichever way they come. Each Action's `allow`, the collections' rules and the guards
  apply as they would over HTTP, and the record says who did what. Without `actor`, the call runs as
  the system: that's trusted code, for the app's own jobs.
- **`id` makes a call safe to retry.** A call sent again with the same `id` answers from the record,
  so a retried request or job doesn't do the work twice.
- **One process owns each unit's store.** The pool that opened a unit is its only owner.
  - Other processes of the app reach that unit as clients (`connect(url, { key })`, over the socket
    or REST) or as executors.
  - They never open the same store: a second owner would fence the first
    ([one instance per store](../architecture/topology.md#one-instance-per-store)).
- **Pairz keeps its own data.** It never writes the app's tables, and the app writes Pairz's only
  through Actions. The app reacts to what Pairz does in one of two ways:
  - `subscribe`, which hears each event live, in this process, and keeps nothing;
  - a Processor that calls the app's code. A Processor is durable: it delivers each event at least
    once, from where it left off.

## Pairz's pages from the app's own server

A unit's `fetch` answers its pages, its REST API, MCP and webhooks. The socket its pages and
executors use (`/oxian`) needs the server's upgrade as well:

| The app's server                | Requests                                                                   | The socket                                      |
| ------------------------------- | -------------------------------------------------------------------------- | ----------------------------------------------- |
| Hono, any fetch-based router    | `app.all("/app/*", (c) => units.fetch(c.req.raw))`                         | the server under it: `toNode` or `toBun`, below |
| Express, Fastify, `http.Server` | `toNode(units.fetch).request(req, res)`                                    | `toNode(…).upgrade(req, socket, head)`          |
| `Bun.serve`                     | `toBun(units.fetch).fetch(request, server)`                                | `websocket: toBun(…).websocket`                 |
| Next.js route handlers          | `export const GET = (r: Request) => units.fetch(r)`, and the other methods | not there (see below)                           |

With Express:

```ts
import express from "express";
import { atPath, runtimes } from "pairz";
import { toNode } from "pairz/web/node";

const units = runtimes(open, { unitOf: atPath("/app/p") });
const pairz = toNode(units.fetch);
const app = express();
app.use("/app", (req, res) => void pairz.request(req, res)); // before any body parser
// …the app's own routes…
const server = app.listen(3000);
server.on(
  "upgrade",
  (req, socket, head) =>
    req.url?.startsWith("/app/") ? void pairz.upgrade(req, socket, head) : socket.destroy(),
);
```

- **The whole path goes in.** `toNode` takes Express's `originalUrl`, not what's left after the
  mount path. Pairz sees `/app/p/acme/x`, and the router finds the unit and its base.
- **Mount Pairz before a body parser.** The body is Pairz's to read.
- **A route's own socket** (`ctx.upgrade()`, used by a voice call's relay and a preview's socket)
  needs Pairz's own listener (`listen`). Through `toNode` and `toBun`, it answers 501.
- **Next.js route handlers** serve requests only: the REST API, MCP, webhooks and the pages' HTML
  and code. There are two things they can't do:
  - **Sockets.** A route handler can't upgrade, so pages that live on the socket, executors and
    computers need a server that can: a custom server with `toNode`, or Pairz's own listener beside
    Next.js.
  - **One owner per store.** Serverless and edge functions run many instances, and each would open
    the store. Route handlers fit only one long-running server (`next start`, one instance).

### The prefix and the unit

There are two ways to put Pairz under a prefix:

- **The router finds the unit in the path.** With `atPath("/app/p")`, the unit is `/app/p/<id>/…`
  and its base is `/app/p/<id>`. The client picks the path, so this is for units anyone may reach,
  or ones each unit's own sign-in guards.
- **The app picks the unit itself,** from its own session, and says where Pairz is:
  `units.fetch(request, { id: user.orgId, base: "/app" })`. Here the base is the prefix the request
  came under. Routes see the path within it, and the page says it to its code. When the app signs
  people in for Pairz (below), it picks the unit this way.

One runtime with no pool works too: `runtime.fetch(request)`, with `page: { base: "/app" }`.

Units on one host share its cookies, so give each unit's cookies their own names with
``cookies: { suffix: `_${id}` }``.

## Sign-in through the app's front

The app already knows who's signed in. As Pairz's front, it can say so. Pairz then takes the request
as that person, for one unit, with no sign-in of its own:

1. **The units let the app's server sign people in:**
   `caller: { header: "x-forwarded-for", hops: 1, front, signIn: true }`. `front` is a secret of 16
   characters at least (a long random one). It's off unless `signIn` says so.
2. **Every request the app hands Pairz is signed** for the person and the unit its own session says.
   With `toNode`, that's an option:

   ```ts
   const pairz = toNode(units.fetch, {
     front: {
       secret: process.env.PAIRZ_FRONT!,
       person: (req) => req.user?.id,
       unit: (req) => req.user?.orgId,
       address: (req) => req.ip, // behind nginx or a load balancer; else the socket's
     },
   });
   ```

   `toBun(units.fetch, { front })` does the same for the app's own `Bun.serve`. Elsewhere,
   `await vouch(request, { secret, person, unit, address })` from `pairz` makes the request. Then
   send it to that same unit: `units.fetch(signed, { id: unit, base: "/app" })`.

That covers REST, Views, `/connect` and so the socket its ticket opens: they're all that person's,
in that unit. The rules:

- **Only a signature counts.** `vouch` signs the person, the unit and an expiry (60 seconds unless
  `ttl` says, 10 minutes at most) with a key derived from the secret (`x-pairz-person`, an HMAC).
  The runtime checks the signature in constant time. An unsigned, forged, expired or other unit's
  header is ignored and taken off the request. So a front that adds its secret and passes clients'
  headers on still makes nobody anyone. Routes never see the front's headers: the secret, as it
  travels, stays out of feature code.
- **Where it came from is the front's to say.** `vouch` drops what a client said (`forwarded`,
  `x-forwarded-*`, `x-real-ip`…) and sets `x-forwarded-for` to the `address` it's given, which the
  units read with `caller: { header: "x-forwarded-for", hops: 1 }`. `toNode` and `toBun` give the
  socket's address, or `front.address(req)` behind a proxy (Express's `req.ip`, with its
  `trust proxy`), so callers aren't all counted as the proxy.
- **A person of the front's own.** The app assigns the id: letters, digits, `_`, `-` and `.`, 128 at
  most. In Pairz they're `front:<id>`, never a person Pairz itself signed in, a staff email or a
  key's holder. Grant them spaces under that id.
- **One unit.** A signature for one unit names nobody in another, whatever path or cookie the client
  used. In a pool, a unit's runtime reached with no unit (its own `fetch`, not the pool's) signs
  nobody in: say the unit (`units.fetch(request, unit)`). `""`, no unit, is only an app of one
  runtime's.
- **Nothing outlives the front's word.** No cookie or session is made, and each request is signed
  anew. A ticket is good once, for a minute, and a REST stream asks again every 20 seconds, ending
  once the signature has expired. The directory gives a front's person no session and no org. When
  someone signs out of the app, the app ends them in every unit open with
  ``units.disconnect({ kind: "person", id: `front:${user.id}` })``: their sockets, tickets and
  streams.
- **Dev sign-in is unchanged:** it refuses whatever a front forwards.
- **Keep the secret the server's.** Whoever holds it can be anyone, so reach the units only through
  the front.

## Related

- [Many stores behind one address](many-stores.md): units, the router, and a store per unit.
- [Serving on the web](serving-on-the-web.md): a runtime's `fetch`, routes and `who`.
- [The REST API and the client](rest-and-the-client.md): `connect`, for the app's other processes.
