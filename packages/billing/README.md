# @pairz/billing

What an org has to spend, and paying for it, for [Pairz](https://github.com/pairzhq/pairz): plans,
credits and budgets on what Pairz's events say was used, and Stripe as one way to pay.

```sh
npm install @pairz/billing pairz          # Node 24+, Bun
deno add jsr:@pairz/billing jsr:@pairz/pairz
```

It goes with Pairz at the same version (they're released together): `@pairz/billing@x.y.z` with
`pairz@x.y.z`.

```ts
import { usage } from "pairz/features/usage";
import { credits, stripe, stripeWebhook } from "@pairz/billing";

const runtime = await createRuntime({
  store,
  features: [models, chat, ...access, usage, credits, stripe, stripeWebhook, app],
});
```

```ts
// In the browser: Billing, in the org's Settings, and the note above where you type.
import { creditsWeb } from "@pairz/billing/web";
```

| Import                    | What it has                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `@pairz/billing`          | `credits`, `stripe`, `stripeWebhook`, `stripePayouts`                                |
| `@pairz/billing/web`      | `creditsWeb`                                                                         |
| `@pairz/billing/contract` | what a way of paying tells `billing.apply` (`PaymentFact`…), a plan's terms, `unfit` |

- **`credits`**: the org pays. Its plan (`billingPlan`), credits (`credit`) and payments (`payment`)
  are its own rows; a plan's terms are data, so a contract is a record, not code. Its balance is its
  credits less what was charged since its plan began, and the check (`billing.check`, named by the
  `spending` resource that whatever spends reads) stops it at its limit: it reads what's left from
  memory, where `billing.charged` takes off what each saved event charged, a plugin's prices
  included. At zero nothing that costs money starts, whatever its price, and what nobody is charged
  for can have a limit of its own (`uncharged`): see
  [usage and billing](https://github.com/pairzhq/pairz/blob/main/docs/guides/usage-and-billing.md#at-zero).
  Billing says what each plugin charged this month ("Reviews: 4 cards, $20.00"). Staff change plans,
  give credits, waive and record payments by hand; a provider's webhook calls `billing.apply`.
  Rating what's used is Pairz's own (`pairz/features/usage`).
- **`stripe`**: Checkout and the customer portal are Stripe's pages, so no card reaches the app;
  what was paid lands by a signed webhook (`stripeWebhook`, `POST /__stripe/<seller>`, in the
  runtime of the app's one address: the directory's, with many orgs).
- **`stripePayouts`**: how the directory (`@pairz/directory`) pays partners, with Stripe's Global
  Payouts, once staff approve it. Off until the app configures it, and not run against Stripe yet:
  see
  [Paying partners](https://github.com/pairzhq/pairz/blob/main/docs/guides/many-orgs.md#paying-partners).

**What a payment is.** What was paid: after its discounts, before tax, in its own currency, with the
`rate` that makes it dollars. A plan paid with a coupon is kept at what the coupon left. An org a
partner brought has the partner's `share` on it.

**Refunds.** Money refunded or disputed on a charge is a payment of its own, with a negative amount,
that says which payment it's `of` and what `part` of it went back. Each refund of a charge is one,
once. A dispute takes the money as it opens; won, it comes back; an inquiry, where the bank only
asks, takes nothing.

- Credits that were bought go back in proportion.
- A plan's credits stay: they lapse with the period, as when staff record a refund by hand. Take
  them away with `billing.grant` (a negative amount), and end the subscription in Stripe if that's
  meant.
- A refund made outside Stripe: staff record it in Billing, saying which payment it's of
  (`billing.pay` with `purpose: "refund"`, a negative `amount` and `of`).

**In Stripe,** send the webhook the events in `EVENTS`, and let the seller's restricted key read
charges, checkout sessions and invoices (invoice payments with them): a refund names only its
charge, so what it paid for is asked.

Through 1.0.0-rc.32 these were `credits`, `stripe` and `stripeWebhook` in `pairz/plugins/billing`,
and `creditsWeb` in `pairz/plugins/billing/web`. Their names (collections, Actions, events, Views,
routes, resources) are the same, so an app's data stays as it is: only its imports change. See
[design/features.md](https://github.com/pairzhq/pairz/blob/main/design/features.md).
