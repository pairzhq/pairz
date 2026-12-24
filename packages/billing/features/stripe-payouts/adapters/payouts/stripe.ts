/**
 * The directory's `payouts` port (its `PayoutAdapter`), by Stripe's Global Payouts API. See
 * feature.ts for what it needs, and for what hasn't been run against Stripe.
 */
import type { Resources } from "pairz";
import { settingsOf, stripeJson } from "../../../stripe/contract.ts";

type Use = { resources: Resources; fetch: typeof fetch };

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

/** How recipients are paid, by country, unless the app says: the bank method each has there. */
const CAPABILITIES: Record<string, Any> = {
  US: { bank_accounts: { ach: { requested: true } } },
  BR: { pix: { requested: true } },
};
const ELSEWHERE = { bank_accounts: { local: { requested: true } } };

/** The payouts' settings, and how to ask Stripe with their key. */
function reach({ resources, fetch }: Use) {
  const { payouts, url } = settingsOf({ resources });
  if (!payouts) throw new Error("stripe.payouts isn't set: the account and the key to pay with");
  const ask = (
    method: "GET" | "POST",
    path: string,
    body: Any = {},
    more: { idempotency?: string; context?: string } = {},
  ) => stripeJson<Any>({ key: payouts.key, fetch, ...more }, method, path, body);
  return { payouts, url, ask };
}

/** Where a recipient can be paid now: its default for dollars, else the last it added. */
async function methodOf(use: Use, account: string): Promise<string | undefined> {
  const { ask } = reach(use);
  const [{ data }, { defaults }] = await Promise.all([
    ask("GET", "/v2/money_management/payout_methods", {}, { context: account }),
    ask("GET", `/v2/core/accounts/${account}`, { include: ["defaults"] }),
  ]);
  const usable = ((data ?? []) as Any[])
    .filter((m) => !m.archived && m.usage_status?.payments === "eligible")
    .sort((a, b) => String(b.created).localeCompare(String(a.created)));
  const chosen = defaults?.payout_methods?.usd;
  return (usable.find((m) => m.id === chosen) ?? usable[0])?.id;
}

/**
 * Whether an answer means this recipient can't be paid this, and nothing was sent. Anything else
 * (no money in the account, Stripe down, a limit, an approval waiting in Stripe's own dashboard)
 * may pass, so it's tried again under the same key.
 */
const REFUSED =
  /^(account_not_configured_as_recipient|amount_too_large_for_payout_method|blocked_payout_method|default_payout_method_config_not_found|invalid_payout_method_\w+|outbound_flow_unsupported_\w+|outbound_payment_cannot_be_processed|payout_method_\w+|recipient_(capability|feature)_not_active\w*|to_recipient_not_found)$/;

/** An outbound payment, as the port says one. */
function said(payment: Any) {
  const states: Record<string, "sending" | "paid" | "failed" | "returned"> = {
    processing: "sending",
    posted: "paid",
    failed: "failed",
    canceled: "failed",
    returned: "returned",
  };
  const state = states[payment.status];
  if (!state) throw new Error(`Stripe says a payout is "${payment.status}"`);
  const details = payment.status_details?.[payment.status];
  const why = details?.reason ?? (payment.status === "canceled" ? "canceled" : undefined);
  return { id: String(payment.id), state, ...(why ? { why: String(why) } : {}) };
}

export default {
  async payee(
    { key, name, email, country, kind }: {
      key: string;
      name: string;
      email: string;
      country: string;
      kind: "individual" | "company";
    },
    use: Use,
  ): Promise<{ account: string }> {
    const { payouts, ask } = reach(use);
    const made = await ask("POST", "/v2/core/accounts", {
      contact_email: email,
      display_name: name,
      identity: { country, entity_type: kind },
      configuration: {
        recipient: {
          capabilities: payouts.capabilities?.[country] ?? CAPABILITIES[country] ?? ELSEWHERE,
        },
      },
    }, { idempotency: key });
    return { account: String(made.id) };
  },

  /** Stripe's page, good for one visit within minutes: made as the partner asks for it. */
  async form({ account, back }: { account: string; back: string }, use: Use) {
    const { url, ask } = reach(use);
    // Asked for the first time, or to change what's there.
    const type = await methodOf(use, account) ? "account_update" : "account_onboarding";
    const here = `${url}${back}`;
    const link = await ask("POST", "/v2/core/account_links", {
      account,
      use_case: { type, [type]: { return_url: here, refresh_url: here } },
    });
    return { url: String(link.url) };
  },

  async ready(account: string, use: Use): Promise<{ to: string } | null> {
    const to = await methodOf(use, account);
    return to ? { to } : null;
  },

  async send(
    { key, account, to, cents, note }: {
      key: string;
      account: string;
      to: string;
      cents: number;
      note: string;
    },
    use: Use,
  ) {
    const { payouts, ask } = reach(use);
    try {
      return said(
        await ask("POST", "/v2/money_management/outbound_payments", {
          from: { financial_account: payouts.account, currency: "usd" },
          to: { recipient: account, payout_method: to },
          amount: { value: cents, currency: "usd" },
          description: note,
        }, { idempotency: key }),
      );
    } catch (error) {
      if (REFUSED.test(String((error as { code?: string }).code))) {
        throw Object.assign(new Error((error as Error).message), { refused: true });
      }
      throw error;
    }
  },

  async check(id: string, use: Use) {
    return said(await reach(use).ask("GET", `/v2/money_management/outbound_payments/${id}`));
  },
};
