---
title: "Many orgs behind one address"
description: "One app, many orgs: a directory runtime signs people in and knows their orgs, and each org is a runtime of its own, opened when used and closed when idle."
section: Guides
order: 3
---

# Many orgs behind one address

An app that serves many orgs runs a directory in front of them. Each org is a runtime of its own,
with its own store. An org is a unit, as in [many stores behind one address](many-stores.md), and
the directory is that router with sign-in in front.

## The directory and its orgs

The directory (`directory`) is a runtime of its own. It signs people in and knows their orgs. The
decisions behind it are in [the tenancy design](../../design/tenancy.md).

Each org is a runtime too. A pool of runtimes (`runtimes`, from `pairz`) opens one when it's first
used. It closes one after 30 minutes with no browsers connected and nothing pending, and opens it
again on its next use. Two runtimes of one org never run at once, so its store has one writer.

The directory's `fetch` is the whole app. Its routes answer its own paths: `/orgs`, signing in and
out, and staff's console. Everything else goes, untouched and sockets included, to the org's runtime
(`orgs.fetch(request, unit)`), with the base the request came under. The directory finds the org 3
ways, the units' ways:

- by address, `/o/<org>/…` (`atPath("/o")`), under `/o/<org>`;
- by the browser's `org` cookie, under `/o/<org>` too, so the page shows addresses that need no
  cookie;
- by a host the org claimed (`byHost`), at the root.

Between finding the org and forwarding, the directory checks that the org is still there and isn't
suspended, and that the browser's session there is good (else it enters the org first).

URLs and cookie names are the same as with one runtime. `directoryMember` keeps them apart per org.

## The code

The directory is its own package, `@pairz/directory`, at Pairz's version
(`npm install @pairz/directory`, `deno add jsr:@pairz/directory`).

```ts
import { createRuntime, defineFeature, type Runtime, runtimes } from "pairz";
import { memoryStore } from "pairz/stores/memory";
import { devSignIn } from "pairz/features/dev-sign-in";
import { identity } from "pairz/features/identity";
import { directory, directoryMember, type OrgInfo } from "@pairz/directory";
import { webPage } from "pairz/web/server";
import { themeOf } from "pairz/web/theme";
import { bundle, listen } from "pairz/web/node";
import { features, storeOf } from "./app.ts"; // the app's features, and where an org's rows live

// The page, the same for the lobby and every org (each at its own address).
const code = await bundle(new URL("./browser.tsx", import.meta.url));
const page = [
  webPage,
  defineFeature({ name: "page", resources: { page: { code }, theme: themeOf([]) } }),
];

// Each org's runtime, opened on its first use, closed after 30 minutes nobody used it.
const orgs = runtimes(async (id) => {
  const org = await dir.query<OrgInfo | null>("org.info", { org: id });
  if (!org) return undefined;
  return await createRuntime({
    store: await storeOf(org),
    features: [...features, ...page, directoryMember(dir, org)],
  });
});

// What someone signed in nowhere gets: the sign-in page.
const lobby = await createRuntime({ store: memoryStore(), features: page });

const dir: Runtime = await createRuntime({
  store: memoryStore(),
  features: [
    identity,
    directory,
    devSignIn,
    defineFeature({
      name: "directory-settings",
      resources: { directory: { orgs, lobby, staff: ["you@example.com"] } },
    }),
  ],
});
const server = await listen(dir.fetch, { port: 8080 }); // or Deno.serve(dir.fetch)
```

The directory is a runtime of its own, with names of its own (`org.info`, `org.create`). An app's
checked names (`pairz-env.d.ts`) are those of its `app.ts`, the org's features, so where the app has
them, `dir.query("org.info", …)` doesn't type-check: ask the directory by a plain name, once,
`const ask = dir.query as <T>(name: string, params?: unknown) => Promise<T>;`.

## What each org's runtime gets

`directoryMember(dir, org)` gives each org's runtime 4 things:

- which org it is, as `resources.org`, with its address, `/o/<org>` (where a computer reaches it);
- its cookies' names: `s_<org>` for its session, and `<name>_<org>` for the rest;
- the app's own hosts, as `resources.hosts`;
- the directory's hooks for invitations, leaving, renaming, the hosts and names it claims, and gift
  codes.

## When another process takes an org

Each org's store has one writer. When another process opens an org this one has open (a second
instance, a newer deploy without the lease), this process's runtime for that org stops serving: it
answers 503 with `retry-after`, its browsers are moved off, and its timers and Processors stop (see
[One instance per store](../architecture/topology.md#one-instance-per-store)). The process goes on
serving its other orgs, and the directory's runtime: only `listen`'s own runtime losing its store
exits the process.

The pool keeps the lost runtime: `get` hands it as it is, so the org's requests here get its 503,
and asking doesn't count as use. The pool forgets it `idleMs` after it was lost, and opens it again
on its next use. It doesn't take the org straight back, because the process that took it is most
likely the one that should have it, and taking it back would have that one take it back in turn,
each cutting the other's work on every request. Staff's console moving the org, or `close(id)`,
opens it again sooner.

An app that runs one process for every org knows a lost org means a second process is up, and may
stop this one instead, in `open`:

```ts
const runtime = await createRuntime({ store: await storeOf(org), features });
runtime.lost.then(() => process.exit(1)); // the platform starts it again
return runtime;
```

## Hosts

Name the app's own hosts with the `hosts` resource, such as `{ "app.example.com": true }`. Any other
host is then an org's claimed one, answered by that org's host routes alone.

## What stays in the directory

Whatever has one address for every org lives in the directory's runtime. Stripe's webhook is one
(`stripeWebhook` from `@pairz/billing`, with the `stripe` resource's `orgs`). So is the socket an
app's own pool of hosted computers connects to (the computer program's pool mode).

In the browser, `directoryWeb` (from `@pairz/directory/web`) fills the web shell's `orgs` slot: the
org switcher, the org's page and staff's console. Without it, the shell shows no orgs.

## Examples

- `examples/web-node/orgs.ts` runs it in memory, on Node.
- `examples/terminal-agent/orgs.ts` runs it on Deno, with each org a tenant of one PostgreSQL
  schema, and staff's operations.

[Build Compass, Chapter 18](../build-compass/part-5-many-people-shipped/18-many-orgs-and-who-pays.md)
builds it step by step, with each org's usage priced in that org alone.
