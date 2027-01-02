---
title: "Many stores behind one address"
description: "Units: what one store holds, the app's to choose (an org, a project, a shop). One router sends each request to its unit's runtime, by path, host or cookie, and a unit's store is a SQLite file, a PostgreSQL tenant or a Durable Object on Cloudflare Workers. The directory is the case where units are orgs."
section: Guides
order: 2
---

# Many stores behind one address

A store has one owner. An app that keeps many stores gives each one a runtime of its own, and one
address in front sends each request to the right runtime.

## Choosing the unit

A unit is what one store holds. The app picks it: an org, a project, a customer, a shop.

- **What must be written or checked together lives in one unit.** A transaction, a rule, a query and
  a Processor each see one store. Nothing commits across two.
- **Between units there are only calls.** One unit's code reaches another's runtime by calling it
  (`runtime.call`), as it would call any service outside.
- **A unit has an id** that a path, a cookie and a file name can all hold: letters, digits, `_`, `-`
  and `.`, starting with a letter or a digit, 128 at most (`UNIT_ID`). An id read from a request
  that doesn't fit is no unit.

If two things must change together, they're one unit. A unit grows until one writer can't keep up,
or until one machine can't hold it. Then it splits, along what's checked together.

## The router

`runtimes(open, { unitOf })` is a pool of units' runtimes. It opens a unit's runtime on first use
and closes it after 30 idle minutes, and it never runs 2 of one unit at once. Its `fetch` is the
app's fetch handler:

```ts
import { atPath, createRuntime, runtimes } from "pairz";

const units = runtimes(
  async (id, upgrading) => await createRuntime({ store: await storeOf(id), features, upgrading }),
  { unitOf: atPath("/s") },
);
Deno.serve(units.fetch); // Node and Bun: listen(units.fetch), from pairz/web/node
```

While a unit opens, calls and sockets wait for it. A page waits 2 seconds, then says it's opening
(in English or Portuguese, as the browser asks) and asks again by itself. Pass `upgrading` on to
`createRuntime`, and it says why when a new release is making what's stored its own.

`unitOf` says which unit a request is for: `{ id, base }`, or nothing. Give one way, or a list tried
in order, where the first that finds one wins.

| Way                     | The unit                                        | Its base                         |
| ----------------------- | ----------------------------------------------- | -------------------------------- |
| `atPath("/s")`          | the `<id>` of `/s/<id>` and `/s/<id>/…`         | `/s/<id>`                        |
| `byHost(find)`          | what `find(hostname)` says, sync or async       | `/` (the root)                   |
| `byCookie(name, at?)`   | what the cookie says (`name`, or `__Host-name`) | `<at>/<id>`, or `/` with no `at` |
| any `(request) => unit` | `{ id, base }`, or an id alone (at the root)    | as it says                       |

The base is where the unit is under the host. It travels with each request, because one unit may be
reached several ways. With `[atPath("/o"), byHost(claims), byCookie("org", "/o")]`, one org is
reached three ways: `/o/acme/x` under `/o/acme`, `acme.example/x` at the root, and `/x` with the
cookie under `/o/acme`. Give a cookie's way the base of the way that needs no cookie. Then the
addresses its page shows for use without a browser's session, such as an API, a webhook or a
computer's, work from anywhere.

- **The request goes to the unit's runtime untouched, sockets included.** Routes see the path within
  the base, so `/s/acme/x` is `/x`, and `ctx.base` says the base. The page tells its code the base,
  so its `/connect`, its socket and the addresses it shows follow it.
- **No unit is a 404**, and so is a unit that `open` says isn't there (`undefined`). A way that
  throws a `failure` is answered with that failure's code, so a suspended unit's 403 works this way.
- **A unit the caller found itself** goes in as `units.fetch(request, unit)`, after checks of the
  caller's own. That's how the directory forwards.
- **The router's work, apart:** `toUnit(request, unitOf, send)` finds the unit and answers with
  `send(unit)`. `units.fetch` is that, run over the pool. `unitWorker` is that, run over Durable
  Objects.

Units on one host share its cookies. Give each unit's cookies their own names with
``cookies: { suffix: `_${id}` }``, so one unit never reads another's session.

A unit's runtime that loses its store answers 503 and stays so, without stopping the process. The
pool opens it again `idleMs` after the loss
([When another process takes an org](many-orgs.md#when-another-process-takes-an-org)).

## A store per unit

The router is the same whatever keeps the stores. Here are three ways to keep them, each with its
test: `runtime/tests/units.test.ts` covers SQLite and PostgreSQL, and `examples/workers` covers
Durable Objects.

### A SQLite file each

```ts
import { sqliteStore } from "pairz/stores/sqlite";

const units = runtimes(
  async (id) =>
    await createRuntime({ store: await sqliteStore({ path: `.data/${id}.sqlite` }), features }),
  { unitOf: atPath("/s") },
);
```

The id is safe in a file name, so the path needs no escaping. One process holds every file it
serves: run one instance.

### A PostgreSQL tenant each, over one pool

```ts
import { postgresPool, postgresStore } from "pairz/stores/postgres";

const pool = await postgresPool({ url: process.env.DATABASE_URL! });
const units = runtimes(
  async (id) => await createRuntime({ store: await postgresStore({ pool, tenant: id }), features }),
  { unitOf: atPath("/s") },
);
```

- **Tenants share a schema** (`app`, unless `schema` says another) and the pool's connections. The
  store keeps each tenant apart.
- **Moving and removing:** `copyTenant` moves a tenant's rows elsewhere, and `dropTenant` removes
  them. A unit that outgrows the shared schema gets a schema of its own.
- **Your own totals:** `aggregateTenants` asks many tenants one grouped question (`$match`,
  `$group`) in one read, each answered apart, with none of them opened. It asks nobody's rules, so
  keep it to the app's code.

### A Durable Object each, on Cloudflare Workers

On Workers, each unit's owner is a Durable Object. Its store is the object's own SQLite. The Worker
in front sends each request to its unit's object, by the same `unitOf`:

```ts
// worker.ts
import { atPath, defineFeature } from "pairz";
import { r2Blobs } from "pairz/blobs/r2";
import { durableStore } from "pairz/stores/durable";
import { webPage } from "pairz/web/server";
import { unitObject, unitWorker } from "pairz/workers";
import code from "./dist/page.json" with { type: "json" };

export const Units = unitObject<Env>(async ({ id, storage, env, secret }) => ({
  store: await durableStore(storage),
  blobs: r2Blobs(env.BLOBS),
  features: [
    ...features({ links: { origin: env.ORIGIN, secret } }),
    webPage,
    defineFeature({
      name: "page",
      resources: { page: { code }, cookies: { suffix: `_${id}` } },
    }),
  ],
}));
export default unitWorker<Env>({ binding: "UNITS", unitOf: atPath("/s") });
```

```jsonc
// wrangler.jsonc
{
  "main": "worker.ts",
  "compatibility_date": "2026-11-01",
  "durable_objects": { "bindings": [{ "name": "UNITS", "class_name": "Units" }] },
  "migrations": [{ "tag": "v1", "new_sqlite_classes": ["Units"] }],
  "r2_buckets": [{ "binding": "BLOBS", "bucket_name": "my-app-blobs" }]
}
```

- **The Worker** (`unitWorker`) finds the unit and hands the request, sockets included, to the
  object named after it (`idFromName(id)`). Its own headers carry the unit, its base and the
  client's address (`cf-connecting-ip`), and it sets them on every request, whatever the client
  sent.
- **The object** (`unitObject`) makes its unit's runtime with `open` on its first request, or on its
  alarm:
  - It keeps in its storage which unit it is, and a secret of its own. `open` gets that `secret`, to
    use in `links`.
  - It takes the edge's forwarding headers off the request, as a listener would. The address they
    gave stays on the request, and dev sign-in works under `wrangler dev`.
  - Nothing else opens its storage, so it runs with `fenceCheck: false`.
  - It never holds requests in `blockConcurrencyWhile`, because the store's first transaction would
    wait for that to end. Requests wait for the runtime instead.
- **Time** is the object's alarm, through `alarmClock`. While the object is in memory, timers run on
  `setTimeout`. Its one alarm is set to the soonest timer, so an evicted object starts again in time
  and fires what's due. While work is pending, the alarm is also kept a few seconds ahead, so the
  object stays up until the work is done.
- **The page's code** is built ahead of time, because workerd can't bundle while it serves:
  `pairz bundle browser.tsx --out dist/page.json` writes what `page.code` takes. For a widget's
  code, add `--single`.
- **One unit for the whole app** is `unitOf: () => "app"`.

`wrangler dev` runs it all on this machine, with no Cloudflare account. `examples/workers` is such
an app. CI runs its smoke test (`npm run smoke`): it signs in, makes calls over REST and over the
socket, checks that two units stay apart, and checks that a restart keeps the data.

What's different on a Durable Object:

- **A row or a blob holds 2 MB at most** (Miniflare doesn't check this). Keep blobs in R2
  (`r2Blobs`), not in the store.
- **An object holds 10 GB.** A unit's record grows for good, so a big unit splits.
- **Sockets keep the object in memory** for as long as they're open. They don't hibernate, because a
  browser's session lives in the runtime.
- **Reads and writes share one database.** A read made while a transaction is open across a call out
  sees what that transaction wrote so far. A transaction that awaits only the store doesn't show
  this.
- **Maintenance reads are refused,** because the object refuses the read-only guard they need
  (`PRAGMA query_only`).
- **Not on Workers:** computers, SMTP and sendmail (send mail with Resend), and file blobs. A
  computer may still connect from elsewhere, to the unit's `/oxian`.

## The directory: units that are orgs

`@pairz/directory` is this router with sign-in in front, where the units are orgs. It reaches an org
three ways:

- by its address, `atPath("/o")`;
- by a host the org claimed, `byHost`, at the root;
- by the browser's `org` cookie, under the org's address.

Between finding the org and forwarding, it does its own checks: an org that's gone, a suspended one,
a session to enter. Then it forwards with `orgs.fetch(request, unit)`. See
[many orgs behind one address](many-orgs.md).

## Related

- [Pairz inside an app you already have](inside-an-app.md): units called in the process, served from
  the app's own server, and signed in through its front.
- [One instance per store](../architecture/topology.md#one-instance-per-store): what a second owner
  does.
- [Stores](../operations/stores.md): the stores and blobs each backend uses.
- [Serving on the web](serving-on-the-web.md): one runtime's `fetch`, and the hosts that serve it.
