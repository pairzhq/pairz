---
title: "usage"
description: "The usage ledger: records, rating, totals, rollups and re-rating."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# usage

The usage ledger: records, rating, totals, rollups and re-rating.

```ts
import { usage } from "pairz/features/billing";
```

## How it works

Usage: what was used, what it cost, and what to charge for it, as a ledger.

- **Uses** reach the ledger, which appends one record each (`ctx.record`: no round trip of its own,
  kept even if the job fails). Every model call does on its own: the ledger plugs into the models
  feature's `modelUse`. An app records its own (a to-do app's API calls) with `usage.record`, which
  runs inline in its job.
- **Rating** happens as a use is recorded, so a record keeps what applied:
  - its **cost** comes from `resources.cost` (the app's rates: negotiated, a subscription at 0, a
    terminal's seconds), else from the models.dev catalog for models it knows;
  - its **price** (what the app charges) is its cost (a margin of 0) unless `resources.price` says:
    rates of its own, or a gross `margin` on the cost (`{ "*": { margin: 0.2 } }`; 0.9 is ten times
    the cost);
  - each is kept by part (input, cached, cacheWrite, output, reasoning, seconds…), with what caching
    saved;
  - a use nothing prices is recorded all the same, and flagged `unpriced`.
- **Who sees what:** people see prices (what they're charged); costs, and so margins, only platform
  staff and the system.
- **Totals** by any field or tag: `runtime.query("usage.totals", { filter, by })`, and by category
  (agents, computers, apps: what a use's meter is). Whole closed days come from rollups
  (`usage.close`, scheduled daily), the rest from the records, with the same result.
- **Quotes** (`usage.quote`): what a use would be charged now, rated the same way and recorded
  nowhere, for showing prices before use.
- **A use on an org's own key** (`paid: "own-key"`) costs the app nothing and is charged nothing;
  what it used is kept all the same.
- **Re-rating** (`usage.rerate`) never changes a record: it appends adjustments for what new rates
  would change, so totals follow.
- **Across an org** (where the app serves many): `usage.org` (totals, with names for what they're
  grouped by) and `usage.activity` (what was done, newest first: turns, computers' sessions, apps'
  days) give its owners, admins and finance everyone's, and anyone else their own, at their price
  (cost too for staff). Its web front end (`usageWeb`) is the org page's Usage section.
- **Names** for what tags point to (a space, a conversation, a computer) come from whoever owns it:
  the `usageNames` resource kind (a tag, the collection and the field naming it; see lib/names.ts),
  read as the caller. A tag nobody names shows as its id.

Rates are keyed by subject (`"openai/gpt-6.1-sol"`), then by provider (`"chatgpt/*"`), then the
catalog, then `"*"`. A rate prices units per `per` (1,000,000 by default, as models.dev prices
tokens; `per: 1` or `60` for seconds), and a list of rates with `since` dates applies each from its
date.

## What it keeps

It keeps 3 collections.

| Collection    | Kept as                             | Fields                                                                                                                                         |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage`       | records, appended and never changed | `adjusts`, `at`, `catalog`, `cost`, `costs`, `kind`, `meter`, `price`, `prices`, `quantities`, `rated`, `saved`, `subject`, `tags`, `unpriced` |
| `usageClosed` | documents                           | `at`, `groups`, `records`, `shape`                                                                                                             |
| `usageRollup` | documents                           | `catalog`, `cost`, `costs`, `day`, `kind`, `meter`, `n`, `price`, `prices`, `quantities`, `rated`, `saved`, `subject`, `tags`, `unpriced`      |

Its named queries read for callers, as the rules let them:

| Query          | Who outside runs it                            |
| -------------- | ---------------------------------------------- |
| `usage.list`   | the app's code                                 |
| `usage.totals` | people, agents for a person, keys and routines |

## What it lets callers do

Of its 7 Actions, people and agents may call 3; contacts and someone signed out may call none.

| Action           | Person | Agent | Contact | Anyone | Key | What it does                                                                                                                                                                        |
| ---------------- | ------ | ----- | ------- | ------ | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage.activity` | yes    | yes   | no      | no     | yes | What was done, newest first (agents' turns, computers' sessions, apps' days), with what each was charged: everyone's for the org's owners, admins and finance, your own for others. |
| `usage.org`      | yes    | yes   | no      | no     | yes | Usage totals across the whole org, for its owners, admins and finance; your own for others.                                                                                         |
| `usage.quote`    | yes    | yes   | no      | no     | yes | What a use would be charged now (its price), without recording it.                                                                                                                  |

An agent works for a person, and calls what both may. A key calls only what its scope names.

Only the app's own code calls `usage.close`, `usage.quotes`, `usage.record` and `usage.rerate`: its
features, its schedules and the system.

| Action the app calls | What it does                                                                      |
| -------------------- | --------------------------------------------------------------------------------- |
| `usage.close`        | Rolls up whole days of the ledger, so totals over them read each day's groups.    |
| `usage.quotes`       | What many uses would be charged now, without recording them.                      |
| `usage.record`       | Records a use in the ledger, rated.                                               |
| `usage.rerate`       | Appends adjustments for what today's rates would change, never changing a record. |

What each Action takes (`features.json` has each whole schema):

| Action           | Required                         | Optional                |
| ---------------- | -------------------------------- | ----------------------- |
| `usage.activity` |                                  | `filter`, `limit`       |
| `usage.close`    |                                  | `from`, `through`       |
| `usage.org`      |                                  | `by`, `filter`, `units` |
| `usage.quote`    | `meter`, `quantities`, `subject` | `catalog`               |
| `usage.quotes`   | `uses`                           |                         |
| `usage.record`   | `meter`, `quantities`, `subject` | `at`, `catalog`, `tags` |
| `usage.rerate`   |                                  | `filter`                |

## Where it shows

It has no Views of its own: its front ends show it, [`usage-terminal`](usage-terminal.md) and
[`usage-web`](usage-web.md).

- **What it adds to resources:** `modelUse` (`ledger`).

## What it needs

You set it in `resources.usage`.

| Setting            | Type         | Required | What it is                                                                                                                                                                                                                                                                                                                          |
| ------------------ | ------------ | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage.rollups`    | `Rollups`    | no       | How whole days are rolled up, so totals over many days read each day's groups rather than its records. Totals are the same either way. The `usage.close` schedule (00:10 UTC) closes each day; `schedules: { "usage.close": null }` turns rollups off. By `tags.agent`, `tags.purpose`, `tags.person` and `tags.space` unless said. |
| `usage.categories` | `Categories` | no       | What each category holds, by name: its meters (`CATEGORIES` unless said).                                                                                                                                                                                                                                                           |
| `usage.priceList`  | `string`     | no       | Whoever keeps an org's plan: the Action naming its price list among `resources.priceLists` (none: `resources.price`). Answers its name or null.                                                                                                                                                                                     |
| `usage.spent`      | `string`     | no       | The Action told what each use was charged (`{ price }`), before it's recorded, so what's left is known without reading the ledger.                                                                                                                                                                                                  |

It also reads `cost`, `price`, `priceLists` and `usageNames`, resource kinds the app and other
features fill.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.96`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `usage.close` calls `usage.close`, cron 10 0 * * * (UTC). Rolls up whole days of the ledger, so
  totals over them read each day's groups.

## Listing

It keeps every listing rule.
