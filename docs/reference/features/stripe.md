---
title: "stripe"
description: "Stripe: one way an org pays for `credits`, through Stripe's Checkout and customer portal."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# stripe

Stripe: one way an org pays for `credits`, through Stripe's Checkout and customer portal.

```ts
import { stripe } from "@pairz/billing";
```

## How it works

Checkout and the customer portal are Stripe's pages, so no card reaches the app; what was paid lands
by a signed webhook (`stripeWebhook`, its route `POST /__stripe/<seller>`), as `billing.apply`. One
or more accounts sell (`sellers`): an org stays with whichever first took its money, chosen by its
billing country. A plan is offered to an org only once its seller has a price for it
(`billing.sellable`).

```ts
features: [usage, credits, stripe, stripeWebhook, …]
resources: { stripe: { url, seller: "main", sellers: { main: { key, … } } } }
```

With many orgs, the webhook is the directory's (one address per account), and finds each org's
runtime in the app's orgs:

```ts
directory's features: [identity, directory, stripeWebhook, …]
resources: { stripe: { ...stripeSettings, orgs } }
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Of its 4 Actions, people may call 2; agents, contacts and someone signed out may call none.

| Action             | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                           |
| ------------------ | ------ | ----- | ------- | ------ | --- | ------- | ---------------------------------------------------------------------- |
| `billing.checkout` | yes    | no    | no      | no     | no  | no      | A page where the org buys credits, or subscribes to a plan.            |
| `billing.portal`   | yes    | no    | no      | no     | no  | no      | A page where the org manages what it pays: card, invoices, cancelling. |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `billing.sellable` and `stripe.seats`: its features, its schedules and
the system.

| Action the app calls | What it does                                                 |
| -------------------- | ------------------------------------------------------------ |
| `billing.sellable`   | The plans the org's seller can sell it.                      |
| `stripe.seats`       | Brings a subscription's seats to the org's people, each day. |

What each Action takes (`features.json` has each whole schema):

| Action             | Required | Optional                             |
| ------------------ | -------- | ------------------------------------ |
| `billing.checkout` |          | `back`, `country`, `credits`, `plan` |
| `billing.portal`   | nothing  |                                      |
| `billing.sellable` | nothing  |                                      |
| `stripe.seats`     | nothing  |                                      |

## Where it shows

It has no Views: it shows nowhere on its own.

- **What it adds to resources:** `billing` (`pay`).

## What it needs

You set it in `resources.stripe`: 3 settings are required.

| Setting          | Type                     | Required | What it is                                                                                                                            |
| ---------------- | ------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `stripe.sellers` | `Record<string, Seller>` | yes      | The accounts that sell, by name: each with its key and webhook secret (secrets), currency, countries and prices (see `Seller`).       |
| `stripe.seller`  | `string`                 | yes      | The account that sells unless a country says otherwise.                                                                               |
| `stripe.url`     | `string`                 | yes      | The app's address, for coming back from checkout.                                                                                     |
| `stripe.live`    | `boolean`                | no       | Real money: a test mode's customers and subscriptions don't carry over.                                                               |
| `stripe.payouts` | `StripePayouts`          | no       | What partners are paid from; none: Stripe pays nobody.                                                                                |
| `stripe.orgs`    | `object`                 | no       | Where the webhook finds an org's runtime, in an app of many (the directory's: its `runtimes`); without it, the webhook's own runtime. |

It also reads `billing` and `org`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`credits`](credits.md): add it too.

It ships in a package of its own, `@pairz/billing@1.0.0-rc.120`, for `pairz` `1.0.0-rc.120`: install
it beside `pairz`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `stripe.seats` calls `stripe.seats`, cron 40 0 * * * (UTC). Brings a subscription's seats to the
  org's people, each day.

## Listing

It keeps every listing rule.
