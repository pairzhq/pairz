---
title: "usage"
description: "What was used, what it cost, and what to charge for it: rating, totals, rollups and corrections."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# usage

What was used, what it cost, and what to charge for it: rating, totals, rollups and corrections.

```ts
import { usage } from "pairz/features/usage";
```

## How it works

Uses live on the events of the work that made them (`Event.usage`), and nowhere else.

- **Uses** are said by the code that makes them, in its own job (`ctx.use`: no round trip of its
  own, kept even if the work fails). Every model call is on its own: usage plugs into the models
  feature's `modelUse`. An app says its own (a to-do app's API calls) with
  `use(ctx, { type, subject,
  quantities })`, which rates it first.
- **Reading them:** the `usage` collection, a document each, which nothing writes.
- **Rating** happens as a use is said, so an entry keeps what applied:
  - its **cost** comes from `resources.cost` (the app's rates: negotiated, a subscription at 0, a
    terminal's seconds), else from the models.dev catalog for models it knows;
  - its **price** (what the app charges) is its cost (a margin of 0) unless `resources.price` says:
    rates of its own, or a gross `margin` on the cost (`{ "*": { margin: 0.2 } }`; 0.9 is ten times
    the cost);
  - each is kept by part (input, cached, cacheWrite, output, reasoning, seconds…), with what caching
    saved;
  - a use nothing prices is kept all the same, and flagged `unpriced`;
  - a call that failed or was stopped before its provider said what it used is kept as `failed`,
    with no quantities and no charge.
- **Who sees what:** people see prices (what they're charged); costs, and so margins, only platform
  staff and the system.
- **Totals** by any field or tag: `runtime.query("usage.totals", { filter, by })`, and by category
  (agents, computers, apps: what a use's type is). Whole closed days come from rollups
  (`usage.close`, scheduled daily), the rest from the events, with the same result.
- **Quotes** (`usage.quote`): what a use would be charged now, rated the same way and recorded
  nowhere, for showing prices before use.
- **A use on an org's own key** (`paid: "own-key"`) costs the app nothing and is charged nothing;
  what it used is kept all the same.
- **What's recorded never changes.** New rates apply to new uses. A refund, or a cost put right
  (`usage.correct`, for platform staff), is an entry of its own on a `usage.corrected` event, once
  per use, and totals follow.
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

It keeps 4 collections, 1 of them on the record.

| Collection    | Kept as                                  | Fields                                                                                                                                                                       |
| ------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `priceRule`   | documents                                | `cost`, `install`, `installedAt`, `max`, `on`, `once`, `order`, `plugin`, `price`, `space`, `type`, `use`, `where`                                                           |
| `usage`       | what events used, read and never written | `at`, `catalog`, `clashes`, `corrects`, `cost`, `costs`, `event`, `failed`, `price`, `prices`, `quantities`, `rated`, `rule`, `saved`, `subject`, `tags`, `type`, `unpriced` |
| `usageClosed` | documents                                | `at`, `groups`, `records`, `shape`, `uncharged`                                                                                                                              |
| `usageRollup` | documents                                | `catalog`, `corrects`, `cost`, `costs`, `day`, `failed`, `n`, `price`, `prices`, `quantities`, `saved`, `subject`, `tags`, `type`, `unpriced`                                |

Its named queries read for callers, as the rules let them:

| Query             | Who outside runs it                            |
| ----------------- | ---------------------------------------------- |
| `usage.list`      | the app's code                                 |
| `usage.totals`    | people, agents for a person, keys and routines |
| `usage.uncharged` | the app's code                                 |

## What it lets callers do

Of its 8 Actions, people may call 5; agents may call 4; contacts and someone signed out may call
none.

| Action           | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                                                                                                                        |
| ---------------- | ------ | ----- | ------- | ------ | --- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage.activity` | yes    | yes   | no      | no     | yes | yes     | What was done, newest first (agents' turns, computers' sessions, apps' days), with what each was charged: everyone's for the org's owners, admins and finance, your own for others. |
| `usage.correct`  | yes    | no    | no      | no     | no  | no      | Puts right what one use was charged or cost (a refund: charged nothing), once.                                                                                                      |
| `usage.org`      | yes    | yes   | no      | no     | yes | yes     | Usage totals across the whole org, for its owners, admins and finance; your own for others.                                                                                         |
| `usage.prices`   | yes    | yes   | no      | no     | yes | yes     | Plugins' prices that couldn't be worked out, or that two plugins set, for staff.                                                                                                    |
| `usage.quote`    | yes    | yes   | no      | no     | yes | yes     | What a use would be charged now (its price), without recording it.                                                                                                                  |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `usage.charged`, `usage.close` and `usage.quotes`: its features, its
schedules and the system.

| Action the app calls | What it does                                                            |
| -------------------- | ----------------------------------------------------------------------- |
| `usage.charged`      | Whether a use like this one would be charged for.                       |
| `usage.close`        | Rolls up whole days of use, so totals over them read each day's groups. |
| `usage.quotes`       | What many uses would be charged now, without recording them.            |

What each Action takes (`features.json` has each whole schema):

| Action           | Required                        | Optional                  |
| ---------------- | ------------------------------- | ------------------------- |
| `usage.activity` |                                 | `filter`, `limit`         |
| `usage.charged`  | `subject`, `type`               | `tags`                    |
| `usage.close`    |                                 | `from`, `through`         |
| `usage.correct`  | `entry`                         | `cost`, `price`, `reason` |
| `usage.org`      |                                 | `by`, `filter`, `units`   |
| `usage.prices`   |                                 | `since`                   |
| `usage.quote`    | `quantities`, `subject`, `type` | `catalog`                 |
| `usage.quotes`   | `uses`                          |                           |

## Where it shows

It has no Views of its own: its front ends show it, [`usage-terminal`](usage-terminal.md) and
[`usage-web`](usage-web.md).

- **What it adds to resources:** `modelUse` (`usage`).

## What it needs

You set it in `resources.usage`.

| Setting            | Type         | Required | What it is                                                                                                                                                                                                                                                                                                                                         |
| ------------------ | ------------ | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `usage.rollups`    | `Rollups`    | no       | How whole days are rolled up, so totals over many days read each day's groups rather than its records. Totals are the same either way. The `usage.close` schedule (00:10 UTC) closes each day; `schedules: { "usage.close": null }` turns rollups off. By `tags.agent`, `tags.purpose`, `tags.person`, `tags.space` and `tags.plugin` unless said. |
| `usage.categories` | `Categories` | no       | What each category holds, by name: its types (`CATEGORIES` unless said).                                                                                                                                                                                                                                                                           |
| `usage.priceList`  | `string`     | no       | Whoever keeps an org's plan: the Action naming its price list among `resources.priceLists` (none: `resources.price`). Answers its name or null.                                                                                                                                                                                                    |

It also reads `cost`, `price`, `priceLists` and `usageNames`, resource kinds the app and other
features fill.

## What it requires

It builds on no other feature.

It ships with `pairz@1.0.0-rc.120`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `usage.close` calls `usage.close`, cron 10 0 * * * (UTC). Rolls up whole days of use, so totals
  over them read each day's groups.
- It emits `usage.corrected`. What a use cost or was charged, put right: its own entry holds the
  difference.

## Listing

It keeps every listing rule.
