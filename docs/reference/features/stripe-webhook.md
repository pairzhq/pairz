---
title: "stripe-webhook"
description: "Stripe's webhook, `POST /__stripe/<seller>`, where the app's accounts send their events: in the runtime of the app's one address (the directory's, with many orgs), beside the `stripe` resource."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# stripe-webhook

Stripe's webhook, `POST /__stripe/<seller>`, where the app's accounts send their events: in the
runtime of the app's one address (the directory's, with many orgs), beside the `stripe` resource.

```ts
import { stripeWebhook } from "@pairz/billing";
```

## What it keeps

It keeps nothing of its own.

## What it lets callers do

Only the app's own code calls its 1 Action, `stripe.fact`: its features, its schedules and the
system. Nobody outside does.

| Action the app calls | What it does                                                               |
| -------------------- | -------------------------------------------------------------------------- |
| `stripe.fact`        | What a Stripe event comes to for an org: facts for billing.apply, or none. |

What each Action takes (`features.json` has each whole schema):

| Action        | Required          | Optional |
| ------------- | ----------------- | -------- |
| `stripe.fact` | `event`, `seller` |          |

It answers 1 route over HTTP:

| Method | Path                |
| ------ | ------------------- |
| POST   | `/__stripe/:seller` |

## Where it shows

It has no Views: it shows nowhere on its own.

## What it needs

Nothing to set. It reads `billing` and `org`, resource kinds the app and other features fill.

## What it requires

It builds on no other feature.

It ships in a package of its own, `@pairz/billing@1.0.0-rc.111`, for `pairz` `1.0.0-rc.111`: install
it beside `pairz`.

## Listing

It breaks 1 listing rule as it is:

- Route "/__stripe/:seller" isn't under /stripe-webhook.
