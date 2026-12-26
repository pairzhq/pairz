---
title: "stripe-payouts"
description: "Paying partners with Stripe's Global Payouts: a `payouts` adapter, `stripe`, for the directory (`@pairz/directory`), which works out what each partner is owed and sends it once staff approve it."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# stripe-payouts

Paying partners with Stripe's Global Payouts: a `payouts` adapter, `stripe`, for the directory
(`@pairz/directory`), which works out what each partner is owed and sends it once staff approve it.

```ts
import { stripePayouts } from "@pairz/billing";
```

## How it works

In the directory's runtime, and off until the app gives it an account to pay from:

```ts
directory's features: [identity, directory, stripeWebhook, stripePayouts, …]
resources: {
  directory: { payouts: { hold: 14, adapter: "stripe", live: true }, operations: { shares, … } },
  stripe: { url, payouts: { key: "rk_live_…", account: "fa_…" }, … },
}
```

- **The money** is the dollars in one of the business's own Stripe financial accounts
  (`payouts.account`), added there first: what orgs pay isn't moved to it by itself.
- **The key** is one of its own, with the permissions of Stripe's template "Send payouts to
  recipients": a full key doesn't work for this in live mode, and this one sells nothing.
- **A partner** is a recipient (a v2 account), made when it first asks to be paid. It types its bank
  details on Stripe's page, so all the app keeps is that account's id.
- **A payout** is an outbound payment, under its own idempotency key. Its state is asked for each
  day, rather than heard: Stripe's v2 events need a webhook of another kind.

**Not run against Stripe.** It's written from Stripe's public documentation (API version
2026-10-28.endive, read in December 2026) and tested with a stand-in. Before the first payout, try
it whole in a sandbox: which bank details each country's page asks for, and which payouts Stripe
refuses, are the least certain parts.

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Nobody calls it: it has no Actions, tools or routes.

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

Nothing to set. It reads `directory` and `stripe`, resource kinds the app and other features fill.

## What it requires

It builds on no other feature.

It ships in a package of its own, `@pairz/billing@1.0.0-rc.121`, for `pairz` `1.0.0-rc.121`: install
it beside `pairz`.

## Listing

It keeps every listing rule.
