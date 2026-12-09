---
title: "Chapter 18: Many orgs, and who pays"
description: "Many orgs behind one address, production Compass's way: a directory that signs people in, in front of a runtime and a store per org. Every org pays for its models with credits and plans; usage lands in the org that used it; a turn with no credits is refused before any model is asked."
section: Build Compass
order: 180
status: stable
---

# Chapter 18: Many orgs, and who pays

> Part 5 · Code: `chapter-18` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [many orgs](../../guides/many-orgs.md), [directory](../../reference/features/directory.md),
> [usage](../../reference/features/usage.md), [credits](../../reference/features/credits.md)

## The pain

One Compass for one team is a demo. A product serves many teams, and each expects its data to be its
own. The usual way is an `org_id` column on every table, and a filter on every query that must never
be forgotten. And models cost money: an app that doesn't know which org used what can't charge for
it, or stop an org that has run out.

## The problem

You want many orgs behind one address, each with a runtime and a store of its own, so nothing of one
can reach another, whatever its code does. People should sign in once and move between their orgs.
Every model call should be priced and recorded in the org that made it. And an org with no credits
should be refused before any model is asked, in words its people can act on.

## The request

```text
Read node_modules/pairz/AGENTS.md, many-orgs.md, and the directory, directory-web, usage, credits
and credits-web feature pages. Serve many orgs behind one address, production Compass's way: a
directory runtime that signs people in, in front of a runtime per org (`runtimes`), in
`host/compass.ts`. Every org pays for its models: `usage` and `credits` with production's Free,
Personal and Team plans and margins, limits on with a setting. Move the brief to the org's page.
Test that two orgs keep their own, usage lands in its org, and a turn with no credits is refused.
```

The **directory** is a runtime of its own that knows people and their orgs, and signs people in.
Each **org** is a runtime of its own, behind it.

## The solution

Twelve files change: `git diff chapter-17 chapter-18`.

### The host

`package.json` adds `@pairz/directory` and `@pairz/billing`, at Pairz's range, and
`package-lock.json` with them. `host/compass.ts` is new: production Compass's host, trimmed. It's
the whole app's `fetch`, and it owns the runtimes. Each org's runtime:

```ts
/** Each org's runtime, opened on its first use, closed once nobody's used it a while. */
const orgs = runtimes(async (id) => {
  const org = await infoOf(id);
  if (!org) return undefined;
  return await createRuntime({
    store: storeOf(`org/${org.id}`),
    features: [
      ...features(config.settings),
      ...(config.extra ?? []),
      ...page,
      directory.member(dir, org),
    ],
  });
});
```

and the directory, in front of them:

```ts
const dir = await createRuntime({
  store: storeOf("directory"),
  features: [
    identity,
    directory,
    // How people sign in, at the directory: what the page shows, and /signin/<way> takes.
    ...signIns,
    defineFeature({
      name: "compass-directory",
      resources: {
        directory: { staff: config.staff ?? [], orgs, lobby },
        ...signInSettings(config.settings),
        // Where sign-in's links go, and what its codes are sealed with.
        ...(config.settings.links ? { links: config.settings.links } : {}),
      },
    }),
  ],
});
```

- **Every org runs the same list,** `features(settings)`, with the page and `directory.member`,
  which tells it which org it is, its address (`/o/<org>`) and its cookies.
- **Sign-in moves to the directory.** The directory lists chapter 17's `signIns`, with
  `signInSettings` and `links` in its own feature, and the org runtimes no longer list them:
  `features()` drops `...signIns`, and the settings feature drops `signInSettings`. An org's runtime
  has `links` too, for MCP, so if it kept its sign-ins, mail sign-in would turn on there, and each
  org would serve its own `/signin` around the directory. People sign in once, at the directory, and
  enter their orgs.
- **Someone signed in nowhere gets the lobby,** a runtime with the page alone, which shows how to
  sign in.
- **Stores are in memory, a map by org.** Chapter 19 keeps them.
- **One typed bridge.** The directory's names aren't the app's, so its `org.info` query is asked by
  a plain name, with the reason in a comment.

Left out, as production's comments say what each is for: Stripe's webhook, cloud computers, a bucket
for files, staff's operations on PostgreSQL, legal pages.

`server.ts` now makes the host and listens on its `fetch`. Its settings gain `staff`, platform staff
by email, who reach every org, and `enforce`, whether orgs' limits apply.

### Who owns an org

`COMPASS_OWNERS` is gone, from `server.ts` and `.env.example`. The directory gives everyone an org
of their own at first sign-in, and makes whoever creates an org its owner. The host passes no
`owners`: Pairz refuses `orgPeople` beside the directory. The setting stays in `app.ts`, documented
for an app of one org, such as the terminal's:

```ts
/**
 * Who runs the org, by the id or the email they sign in with: each joins it as an owner. For an
 * app of one org (the terminal's): behind the directory, whoever makes an org owns it.
 */
owners?: string[];
```

### Who pays

`app.ts` adds `usage` and `credits` after `models`, in production's order, and production's plans:

```ts
/**
 * Compass's plans, production's. Everyone starts on Free, paying as they go, with credits to try
 * it. A paid plan comes back whole as credits each month (a team's shared across the org), and its
 * models cost half the margin: Personal for one person, Team a seat each. Each plan says which
 * model tier its agents use until the org picks one. An org's budget for a month starts at $50 (a
 * team's, at that a seat), and is its own to change.
 */
export const BILLING = {
  plans: {
    free: { title: "Free", credits: { once: 5 }, models: "everyday" },
    personal: {
      title: "Personal",
      for: "personal",
      seat: { price: 10, currency: "usd" },
      credits: { perSeat: 10 },
      prices: "subscribed",
      models: "everyday",
    },
    team: {
      title: "Team",
      for: "team",
      seat: { price: 29, currency: "usd" },
      credits: { perSeat: 29 },
      budget: { perSeat: 50 },
      prices: "subscribed",
      models: "advanced",
    },
  },
  start: "free",
  budget: 50,
};

/** Models at a 20% margin (a quarter over their cost) paid as they go; 10% on a paid plan. */
const MARGIN = { payg: 0.2, subscribed: 0.1 };
```

The settings feature turns them into resources:

```ts
// Models at their margin; on a paid plan, at half of it.
price: { "*": { margin: MARGIN.payg } },
priceLists: { subscribed: { "*": { margin: MARGIN.subscribed } } },
billing: { ...BILLING, enforce: settings.enforce === true },
```

- **Plans are data.** Free gives a personal org 5 trial credits, once; a team org gets nothing until
  it's on a plan or given credits. Personal and Team come back as credits each month.
- **Each plan names a tier.** Chapter 16's tiers apply: Team's agents think with Advanced until the
  org picks another.
- **`enforce` is a setting,** off unless the server says so, so staff can prepare an org before its
  limits apply.

Chapter 14's Serper price is now read: a search is priced at the same margin as the models.

### The brief, on the org's page

The org now has a page of its own, `/org`, from `directoryWeb`. The brief moves there, as production
has it: an Instructions section, `features/compass/resources/web/orgSettings.ts`.

```ts
/** On the org's page (the directory's): what it tells its agents, as Instructions. */
export default {
  brief: {
    title: "Instructions",
    view: "panel:brief",
    icon: "note",
    order: 23,
    roles: ["owner", "admin", "member"],
  },
};
```

Everyone in the org reads it there, and its owners and admins change it; the Action still says who
may. Chapter 9's `/brief` page, `views/web/web.brief.tsx`, is deleted, with its entry in the user
menu.

`front.ts` adds `directoryWeb` (the org switcher, the org's page, staff's console) after
`chatChannels`, and `usageWeb` and `creditsWeb` after `accountsWeb`. An org's public roadmap now
answers at `/o/<org>/mcp/roadmap`.

### The tests

A test runtime is one runtime, as the terminal is, so `tests/kit.ts` now adds the ways to sign in
itself: `...signIns`, and a `test-sign-in` feature with `signInSettings(settings)`.
`tests/18-orgs.test.ts` runs against the real host, with limits on. It makes two orgs through the
directory, Ana's own and Bruno's team, Globex, and lets each owner in as the host would:

```ts
// Ana's turn runs, on her org's trial credits; its usage is her org's.
const asked = await ask(yours, ana, "Hi North.");
assert.equal(asked.replies[0]?.failed, undefined);
type Activity = { items: { uses: number; tags: { person: string } }[] };
const used = await yours.call<Activity>("usage.activity", {}, { actor: ana });
assert.equal(used.items[0]?.tags.person, "ana");

// Each org keeps its own: nothing of Ana's is in Bruno's org, not even her space.
const there = await team.call<Activity>("usage.activity", {}, { actor: bruno });
assert.deepEqual(there.items, []);
assert.deepEqual(await team.query("board.inSpace", { in: asked.space }, { actor: bruno }), []);

// Bruno's team has no credits: the turn is refused, in words, and costs nothing.
const refused = await ask(team, bruno, "Hi North.");
assert.equal(refused.replies[0]?.failed, true);
assert.match(refused.replies[0]?.text ?? "", /^This org is out of credits\./);
```

### What Pairz guarantees

- **Each org is its own runtime and store.** Nothing of one reaches another, whatever its code does.
  A person signs in once, at the directory, and moves between orgs.
- **Usage lands where it was used.** Each model call is priced, its catalog price plus the margin,
  in the org's own ledger, tagged with the conversation, the space and the person.
- **Who pays decides who runs.** With `enforce`, an org without credits or budget starts no work:
  the agent's turn fails in words, before any model is asked: "This org is out of credits. Its
  owners and admins can add more in [Billing](/org?tab=billing)."
- **Plans are data,** and come back as credits each month.

## Review it

1. **The host composes; the app declares** (AGENTS.md: "Settings are resources, not code"). The
   directory, runtimes and stores are `host/`'s; `app.ts` has the features and the plans.
2. **Every org's runtime from one list** (many-orgs.md: "What each org's runtime gets"):
   `features(settings)`, as production's.
3. **Sign-in where people sign in** (many-orgs.md: the directory signs people in). The directory
   lists `signIns`; no org runtime does, so none serves a `/signin` of its own.
4. **Money settings are data, in one place:** `BILLING` and `MARGIN`.
5. **Names match the reference and the `.d.ts`, not memory:** `runtimes`, `directory.member`,
   `org.create { name, kind, by }`, `usage.activity`, `orgSettings`.

## Check it works

```sh
npm run check
```

The new test, and the totals:

```text
✔ two orgs behind one address: each keeps its own, pays its own, and none runs on nothing (246.632875ms)
ℹ tests 34
ℹ pass 34
ℹ fail 0
```

In the browser (`BILLING_ENFORCE=1 npm run dev`), Ana signs in by name at the directory, and lands
in an org it made for her:

```text
after sign-in: http://127.0.0.1:8914/ | A | Personal | Just you | Search | SPACES | Personal | … | ana | Signed in
buttons: [… "APersonalYour own","New organization…", …]
/org?tab=brief: … | Personal | Personal org | Owner | Your own organization: just you, and what you make alone. | About | Members | Agents | Instructions | Billing | Usage | About your org | What you do, who for, how you like to work, the language to answer in. | Save
/org?tab=billing: … | Balance | $5.00 | $1 of credits pays for $1 of usage, at the listed prices. | Made up of | Trial credits
```

The org switcher shows her personal org and "New organization…". The org's page has the brief as
Instructions, beside About, Members, Agents, Billing and Usage, and Billing shows $5.00 of trial
credits. With the offline model, usage is recorded but unpriced: the model has no catalog price.
With a key, each call is priced at the catalog's rate plus the margin.

## What this unlocks

- **A product, not a demo.** Any number of orgs, each kept apart by its own runtime and store.
- **Billing you can trust.** Every model call is priced and recorded where it happened, and an org
  that can't pay doesn't run.
- **The org's page,** where its owners keep the brief, the tiers and the bills.

## Your challenge

Stripe, in test mode: add `stripe` and `stripeWebhook` from `@pairz/billing`, with the webhook in
the directory, one address for every org. Ask your agent for it with the stripe and stripe-webhook
pages, and review where the secret keys come from, and which runtime answers Stripe's webhook.

Next, shipping it.
