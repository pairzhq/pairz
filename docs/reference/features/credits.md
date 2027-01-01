---
title: "credits"
description: "Credits: what an org has to spend, and the check that stops it at its limit."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# credits

Credits: what an org has to spend, and the check that stops it at its limit.

```ts
import { credits } from "@pairz/billing";
```

## How it works

Built on what events say was used (the usage feature), whose prices it counts.

- **The org pays.** Its plan (`billingPlan`), credits (`credit`) and payments (`payment`) are its
  own rows. A plan's terms are data, so a contract is a record, not code. Nothing asks a payment
  provider what an org has.
- **Balance:** credits less what was charged since its plan began, walked day by day, so usage from
  before never counts, and credits lapse on their day. Own keys and subscriptions are charged
  nothing.
- **The check** (`billing.check`, named by the `spending` resource, which whatever spends reads):
  what's left of the balance and the budget is kept in the owner's memory, so asking costs no
  database read, and what each saved event charged comes off it (`billing.charged`). Memory can only
  say yes: before anyone's stopped, it's worked out again from what's kept.
- **By hand now, by provider later:** staff change plans, give credits, waive and record payments
  (`billing.setPlan`, `billing.grant`, `billing.waive`, `billing.pay`); a provider's webhook calls
  `billing.apply` with its own event id, which lands in the same place.
- **At zero,** nothing that costs money starts, whatever its price: agents' models, images,
  searches, summaries, memory notes, transcription and embeddings. What was finished meanwhile is
  recorded and owed, and the next credits pay it first. An org's own key and a person's own plan go
  on.
- **What nobody is charged for** (a price of 0 on what costs something) can have a limit a month
  (`uncharged`), one for the org, at cost. When it's reached, only that stops.
- **`enforce`** off: nothing starts and nobody's stopped; staff can prepare.
- **Who a plan is for** (`for`: personal or team orgs): an org of the other kind isn't offered it
  and can't be moved to it, by anyone. A plan can name the model tier its agents use while the org
  hasn't chosen one (`models`, read through `billing.tier`, the `planTier` resource); what credits
  it gives, through `billing.credits` (`planCredits`), for pages that say how far they go.

```ts
features: [models, usage, credits, …]
resources: {
  billing: {
    plans: { team: { title: "Team", credits: { perSeat: 10 }, for: "team", models: "advanced" } },
  },
}
```

## What it keeps

It keeps 4 collections, 1 of them on the record.

| Collection    | Kept as                             | Fields                                                                                                                                                                       |
| ------------- | ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `billingPlan` | documents                           | `anchor`, `at`, `budget`, `channel`, `counting`, `customer`, `ended`, `name`, `sandbox`, `seats`, `seller`, `since`, `status`, `statusAt`, `subscription`, `terms`, `waived` |
| `billingRoom` | in memory, gone on restart          | `charged`, `left`, `uncharged`                                                                                                                                               |
| `credit`      | records, appended and never changed | `amount`, `at`, `by`, `expires`, `kind`, `note`, `reason`, `sandbox`, `takes`                                                                                                |
| `payment`     | records, appended and never changed | `amount`, `at`, `by`, `channel`, `credits`, `currency`, `fee`, `note`, `of`, `part`, `purpose`, `rate`, `ref`, `sandbox`, `seller`, `share`, `undoes`                        |

Its named queries read for callers, as the rules let them:

| Query            | Who outside runs it |
| ---------------- | ------------------- |
| `payment.shares` | the app's code      |

## What it lets callers do

Of its 16 Actions, people may call 8; agents may call 2; contacts and someone signed out may call
none.

| Action            | Person | Agent | Contact | Anyone | Key | Routine | What it does                                                                      |
| ----------------- | ------ | ----- | ------- | ------ | --- | ------- | --------------------------------------------------------------------------------- |
| `billing.budget`  | yes    | no    | no      | no     | no  | no      | Sets the org's limit for a month, or removes it.                                  |
| `billing.grant`   | yes    | no    | no      | no     | no  | no      | Gives the org credits, or takes some away.                                        |
| `billing.notice`  | yes    | yes   | no      | no     | yes | yes     | What to say above the composer about what the org can spend, if anything.         |
| `billing.pay`     | yes    | no    | no      | no     | no  | no      | Keeps money that came in by hand, and the credits it bought.                      |
| `billing.redeem`  | yes    | no    | no      | no     | no  | no      | Adds a gift code's credits to the org.                                            |
| `billing.setPlan` | yes    | no    | no      | no     | no  | no      | Puts the org on a plan, or a contract of its own terms.                           |
| `billing.state`   | yes    | yes   | no      | no     | yes | yes     | Where the org stands: whether it can spend; its plan and credits for who runs it. |
| `billing.waive`   | yes    | no    | no      | no     | no  | no      | Waives the org's usage or seats, or lifts that.                                   |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `billing.apply`, `billing.check`, `billing.credits`, `billing.may`,
`billing.plan`, `billing.priceList`, `billing.settle` and `billing.tier`: its features, its
schedules and the system.

| Action the app calls | What it does                                                                   |
| -------------------- | ------------------------------------------------------------------------------ |
| `billing.apply`      | What a payment provider says: a payment, or a plan changed.                    |
| `billing.check`      | Whether the org can spend now, and why not.                                    |
| `billing.credits`    | What credits the org's plan gives.                                             |
| `billing.may`        | Whether the org can spend now, as far as a read can tell.                      |
| `billing.plan`       | The org's plan, started if it hasn't one.                                      |
| `billing.priceList`  | The price list the org's plan names.                                           |
| `billing.settle`     | Writes what's come due: the trial, this period's credits, a waiver that ended. |
| `billing.tier`       | The model tier the org's plan gives its agents.                                |

What each Action takes (`features.json` has each whole schema):

| Action              | Required                               | Optional                               |
| ------------------- | -------------------------------------- | -------------------------------------- |
| `billing.apply`     |                                        | `payment`, `period`, `plan`            |
| `billing.budget`    | `usd`                                  |                                        |
| `billing.check`     |                                        | `subject`, `tags`, `type`              |
| `billing.credits`   | nothing                                |                                        |
| `billing.grant`     | `amount`, `reason`                     | `expires`                              |
| `billing.may`       | nothing                                |                                        |
| `billing.notice`    | nothing                                |                                        |
| `billing.pay`       | `amount`, `currency`, `purpose`, `ref` | `credits`, `fee`, `note`, `of`, `rate` |
| `billing.plan`      | nothing                                |                                        |
| `billing.priceList` | nothing                                |                                        |
| `billing.redeem`    | `code`                                 |                                        |
| `billing.setPlan`   | `name`                                 | `channel`, `note`, `seats`, `terms`    |
| `billing.settle`    | nothing                                |                                        |
| `billing.state`     | nothing                                |                                        |
| `billing.tier`      | nothing                                |                                        |
| `billing.waive`     | `what`                                 | `lift`, `people`, `reason`, `until`    |

## Where it shows

It has no Views of its own: its front ends show it, [`credits-web`](credits-web.md).

- **What it adds to resources:** `planCredits` (`action`), `planTier` (`action`), `spending`
  (`check`, `may`), `usage` (`priceList`).

## What it needs

You set it in `resources.billing`.

| Setting             | Type                        | Required | What it is                                                                                                                                                                                                            |
| ------------------- | --------------------------- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `billing.enforce`   | `boolean`                   | no       | Whether limits apply (yes unless said). Off, nothing starts: no plans, no trials, no balances, and nobody's stopped, though staff can prepare orgs.                                                                   |
| `billing.plans`     | `Record<string, PlanTerms>` | no       | The plans there are (unless said, one: `free`, "Free", 5 credits once).                                                                                                                                               |
| `billing.start`     | `string`                    | no       | The plan an org starts on (`"free"` unless said).                                                                                                                                                                     |
| `billing.budget`    | `number`                    | no       | The month's limit an org starts with (USD); none: no limit.                                                                                                                                                           |
| `billing.warnAt`    | `number`                    | no       | The share of a budget or of its credits used when it's said to be running low (0.8 unless said).                                                                                                                      |
| `billing.uncharged` | `object`                    | no       | The most an org may use in a month that costs something and isn't charged for, as a price of 0 makes it (USD, at cost); none: no limit. When it's reached, only what wouldn't be charged for stops.                   |
| `billing.topUps`    | `number[]`                  | no       | Amounts offered for buying credits, in USD (`[10, 25, 50, 100]` unless said).                                                                                                                                         |
| `billing.topUpMin`  | `number`                    | no       | The least one can buy, in USD (5 unless said).                                                                                                                                                                        |
| `billing.topUpMax`  | `number`                    | no       | The most one can buy, in USD (2,000 unless said).                                                                                                                                                                     |
| `billing.pay`       | `object`                    | no       | How an org pays, when something lets it (the Actions `stripe` names): checking out, managing what it pays, and which plans can be sold to it now (`sellable`: `{}` → plan names; none: every plan with a seat price). |
| `billing.live`      | `boolean`                   | no       | Real money: what came from a test mode stops counting.                                                                                                                                                                |

It also reads `directory` and `org`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`usage`](usage.md): add it too.

It ships in a package of its own, `@pairz/billing@1.0.0-rc.132`, for `pairz` `1.0.0-rc.132`: install
it beside `pairz`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `billing.charged` runs on `*`.
- `billing.uncounted` runs on `processor.failed`.
- `billing.settle` calls `billing.settle`, cron 20 0 * * * (UTC). Writes what's come due: the trial,
  this period's credits, a waiver that ended.

## Listing

It keeps every listing rule.
