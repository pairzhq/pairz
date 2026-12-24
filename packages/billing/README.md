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
// In the browser: the org page's Billing, and the note above where you type.
import { creditsWeb } from "@pairz/billing/web";
```

| Import                    | What it has                                                                          |
| ------------------------- | ------------------------------------------------------------------------------------ |
| `@pairz/billing`          | `credits`, `stripe`, `stripeWebhook`                                                 |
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
  give credits, waive and record payments by hand; a provider's webhook calls `billing.apply`. Rating
  what's used is Pairz's own (`pairz/features/usage`).
- **`stripe`**: Checkout and the customer portal are Stripe's pages, so no card reaches the app;
  what was paid lands by a signed webhook (`stripeWebhook`, `POST /__stripe/<seller>`, in the
  runtime of the app's one address: the directory's, with many orgs).

Through 1.0.0-rc.32 these were `credits`, `stripe` and `stripeWebhook` in `pairz/plugins/billing`,
and `creditsWeb` in `pairz/plugins/billing/web`. Their names (collections, Actions, events, Views,
routes, resources) are the same, so an app's data stays as it is: only its imports change. See
[design/features.md](https://github.com/pairzhq/pairz/blob/main/design/features.md).
