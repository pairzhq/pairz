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

People sign in once, at the directory. That sign-in renews as they use the app and ends after 30
days unused; their next page is then the sign-in page, whatever sessions the browser still holds in
orgs. An org's own session isn't renewed: 30 days after they went in, the directory lets them in
again, if they still may.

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
const orgs = runtimes(async (id, upgrading) => {
  const org = await dir.query<OrgInfo | null>("org.info", { org: id });
  if (!org) return undefined;
  return await createRuntime({
    store: await storeOf(org),
    features: [...features, ...page, directoryMember(dir, org)],
    upgrading, // So the page people wait at says why, when a new release moves what's stored.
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
- the directory's hooks for invitations, leaving, renaming, the hosts and names it claims, gift
  codes, the partner that brought it, and which plugin versions may set prices.

## Partners and their links

A partner is an org that brings people to the app by a link of its own, `/join/<name>`. Platform
staff make an org a partner in the console's Partners tab (`/console?tab=partners`), or trusted code
does with `partner.create`. A partner has:

- **its link's name**, which never changes: 2 to 40 letters, digits and hyphens;
- **a title**, which people see;
- **the plugins approved for it**, each at any version or at one exactly, and the one a new org
  starts with. The directory only keeps their names: with `@pairz/plugins` in the orgs' runtimes,
  [a new org starts with it](plugins.md#what-a-new-org-starts-with);
- **its share** of what its orgs pay: `{ percent, keep? }`, `keep` being dollars the app keeps of
  each payment first. Pairz has no number of its own: set the app's as
  `directory: { partners: { terms: { percent: 5 } } }`, or say each partner's.

**Following a link** goes to the app's front page, always, and remembers the partner in a cookie for
30 days (the last link followed counts). A name that's nobody's, or whose link ended, goes there too
and says nothing.

**Making an org** saves the partner on it, once, and nothing changes it after:

- a new person's personal org, made as they sign up, and the first team org they make in that
  browser are the partner's. The team org uses the link up, so orgs they make later for reasons of
  their own aren't;
- someone who already has a personal org keeps it as it is, and their next team org is the
  partner's;
- joining an org by invitation takes nothing from the link;
- one made by somebody who belongs to the partner's own org starts with the partner's plugin, but
  gives it no share (`terms: { percent: 0 }`) and isn't counted. That's settled as the org is made,
  and leaving the partner's org after changes nothing.

The cookie isn't signed: writing one by hand does no more than following the link. What it says is
checked when the org is made.

**In the org's runtime,** the app's code asks who brought it:

```ts
const directory = ctx.resources.directory as { partner?(): Promise<OrgPartner | null> } | undefined;
const partner = await directory?.partner?.(); // { name, title, plugin?, plugins, terms }, or null
```

It's asked of the directory each time, so changed terms count for the next payment, in orgs already
open too. Keep `terms` out of what an Action answers people: they're between the app and the
partner. `org.me` and `GET /orgs` say nothing of partners.

**Ending a link** (`partner.end`) stops it bringing anyone; the orgs it brought stay the partner's,
on its terms. Deleting the partner's own org ends its link too.

## Paying partners

With [`@pairz/billing`](https://github.com/pairzhq/pairz/tree/main/packages/billing) in the orgs,
each payment of an org a partner brought keeps the partner's share of it, worked out as it's saved:

```ts
share: { partner: "lee", percent: 25, keep: 4, amount: 4, at: "2026-10-01T09:00:00.000Z" }
```

- **Of what was paid:** after discounts and before tax, in dollars at the payment's own `rate`.
- **On the terms of that moment.** New terms change only the payments after them.
- **A refund takes back its part** of the share its payment had, on that payment's terms. So does a
  dispute, and one that's won gives it back.
- **Only money has one:** credits given by hand, by a gift code or for a referral are no payment.
- **The org's own people never see it:** `billing.state` leaves it out for everyone but staff.

The directory pays partners once the app says how:

```ts
import { sharesBy } from "@pairz/billing/contract";
import { aggregateTenants } from "pairz/stores/postgres";

directory: {
  // A share is due once its payment is 14 days old. A month pays a partner 10 dollars or more.
  payouts: { hold: 14, minimum: 10, adapter: "stripe", live: true },
  operations: {
    ...operations,
    // What a schema's orgs gave their partners, in one read, with none of them opened.
    shares: ({ schema, orgs }) =>
      sharesBy(async (pipeline) => {
        const found = await aggregateTenants({
          pool, schema, tenants: orgs, collection: "payment", pipeline,
        });
        return found.map(({ tenant, row }) => ({ org: tenant, row }));
      }),
  },
},
```

Without PostgreSQL, ask each org's runtime for `payment.shares` instead.
[`examples/partners`](https://github.com/pairzhq/pairz/blob/main/examples/partners/payouts.test.ts)
does both, whole, with a stand-in for Stripe.

**What's owed is never saved.** It's the shares over every org the partner brought, less what it was
paid, worked out each time. An org moved to another schema counts once, where the directory has it.
One that's deleted leaves only what its payments gave the partner (`closedOrg`: amounts, no name).

**A month's payout** is what was due as the month (UTC) began, and what was paid before comes off:

1. On the 1st, `payout.prepare` adds it up and emits `payout.ready` (`{ month, partners, amount }`),
   for a Processor of yours to tell staff. Nothing is paid.
2. A staff member reads the amounts in the console's Payouts tab (`/console?tab=payouts`) and
   approves them. If one changed since it was shown, none is approved, and they look again. No key,
   schedule or trusted code can approve.
3. Each is kept as a `partnerPayout`, once for a partner and a month, and sent. That id is also its
   idempotency key, so asking twice pays once.
4. Each day, `payout.check` sends again what got no clear answer, and asks after what was sent. One
   that failed or came back is owed again, and goes with the next month's.

A payout approved while `payouts.live` was off is a test's: once it's on, it's never sent nor
listed, and each partner says again where it's paid.

A refund that comes after its payment was paid out comes off the next payout. A partner that owes
more than it's due carries that over.

**With Stripe,** add `stripePayouts` (from `@pairz/billing`) to the directory's features, and
`payouts: { key, account }` to its `stripe` resource: a key of its own, made with Stripe's template
"Send payouts to recipients", and the financial account the dollars leave from, which needs money in
it first. Partners type their bank details on Stripe's own page, and only the account's id is kept.
**It hasn't been run against Stripe:** it's written from the public documentation and tested with a
stand-in, so try it whole in a sandbox first. Ask Stripe whether your use fits Global Payouts, and
an accountant about tax forms.

**Without an adapter,** staff approve the same way, pay from their bank, and say so in the console
(`payout.settle`). Another service is another `payouts` adapter: `PayoutAdapter`, in
`@pairz/directory/contract`.

**The Partner tab.** An org that's a partner has one in its settings (`/org?tab=partner`), for its
owners and admins: its link, the plugin its new orgs start with (they choose among those approved),
which versions may set prices, how many orgs signed up and have paid, what's due, held and paid, and
where it's paid. They see counts and amounts, never which orgs. With one customer, an amount is that
customer's.

## Approving a plugin's prices

A plugin's price rules decide what people pay, so platform staff approve each version that has any,
in the console's Plugins tab (`/console?tab=plugins`) or with `pluginVersion.approve`. An approval
is for `{ plugin, version, hash }`, `hash` being of everything the version holds, as the app
computes it: a price changed after the approval is other content, which nobody approved. While a
version is approved, other content under the same name and version is refused.

The org's runtime asks before it takes the prices:

```ts
const directory = ctx.resources.directory as {
  pluginApproved(version: ExactPlugin): Promise<boolean>;
};
if (!await directory.pluginApproved({ plugin, version, hash })) {
  throw forbidden(`${plugin} ${version} isn't approved to set prices.`);
}
```

`pluginVersion.withdraw` takes an approval back, and from then the answer is no. The directory
doesn't know which orgs installed what, so an org that has it finds out when it asks again: reaching
each at once is the app's, whose stores know.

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
org switcher and staff's console. Without it, the shell shows no orgs. The org's page, `/org`, is
spaces' (`spacesWeb`), in an app of one org too: a space's page, of the whole org. Its tabs are the
`tabs` resource's, and what's set for the org is in its Settings (`/org?tab=billing`).

## Examples

- `examples/web-node/orgs.ts` runs it in memory, on Node.
- `examples/terminal-agent/orgs.ts` runs it on Deno, with each org a tenant of one PostgreSQL
  schema, and staff's operations.

[Build Compass, Chapter 18](../build-compass/part-5-many-people-shipped/18-many-orgs-and-who-pays.md)
builds it step by step, with each org's usage priced in that org alone.
