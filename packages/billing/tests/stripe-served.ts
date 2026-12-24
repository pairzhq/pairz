/**
 * A stand-in for Stripe, for the tests: the invoices, checkouts and charges it's given, answered at
 * the addresses Stripe answers them, with the links it has between them (a charge's payment intent
 * to its invoice or its checkout). What signs the events it sends. And an org's app that sells
 * with it, on each store.
 */
import {
  type Actor,
  createRuntime,
  defineAction,
  defineFeature,
  type Feature,
  type Runtime,
  type Store,
} from "pairz";
import { postgresStore } from "pairz/stores/postgres";
import { sqliteStore } from "pairz/stores/sqlite";
import models from "pairz/features/models";
import { chat } from "pairz/features/chat";
import { contacts } from "pairz/features/contacts";
import { identity } from "pairz/features/identity";
import { spaces } from "pairz/features/spaces";
import { usage } from "pairz/features/usage";
import { env, tempFile, temporary } from "pairz/testing";
import type { StripeSettings } from "../features/stripe/lib/settings.ts";
import { credits, type Payment, stripe, stripeWebhook } from "../mod.ts";

// deno-lint-ignore no-explicit-any
type Any = Record<string, any>;

export const SETTINGS: StripeSettings = {
  url: "https://app.test",
  seller: "main",
  sellers: {
    main: {
      key: "rk_test_main",
      webhookSecret: "whsec_main",
      currency: "usd",
      credits: "prod_credits",
      prices: { team: "price_team" },
    },
    br: {
      key: "rk_test_br",
      webhookSecret: "whsec_br",
      currency: "brl",
      rate: 0.2,
      countries: ["BR"],
      credits: "prod_credits_br",
      prices: { team: "price_team_br" },
    },
    // Its rate was never set.
    jp: {
      key: "rk_test_jp",
      webhookSecret: "whsec_jp",
      currency: "jpy",
      countries: ["JP"],
      credits: "prod_credits_jp",
      prices: { team: "price_team_jp" },
    },
  },
};

/** What Stripe says of a text it sends (`Stripe-Signature`): when, and its signature. */
export async function sign(
  secret: string,
  payload: string,
  at = Math.floor(Date.now() / 1000),
): Promise<string> {
  const text = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    text.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign("HMAC", key, text.encode(`${at}.${payload}`)),
  );
  return `t=${at},v1=${[...signature].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** A request, signed as Stripe signs what it sends to a seller's webhook. */
export async function signed(event: unknown, seller = "main"): Promise<Request> {
  const body = JSON.stringify(event);
  return new Request(`https://app.test/__stripe/${seller}`, {
    method: "POST",
    body,
    headers: { "stripe-signature": await sign(SETTINGS.sellers[seller].webhookSecret, body) },
  });
}

/** An account: its things by id, and `fetch`, as Stripe would answer about them. */
export function stripeServed() {
  const things = new Map<string, Any>();
  const asked: string[] = [];
  const list = (data: Any[]) => ({ object: "list", data });
  const answers = (path: string, query: URLSearchParams): Any | undefined => {
    const all = [...things.values()];
    if (path === "/v1/invoice_payments") {
      const intent = query.get("payment[payment_intent]");
      return list(
        all.filter((t) => t.paidWith === intent && t.id.startsWith("in_"))
          .map((t) => ({ object: "invoice_payment", invoice: t.id })),
      );
    }
    if (path === "/v1/checkout/sessions") {
      return list(all.filter((t) =>
        t.payment_intent === query.get("payment_intent") &&
        t.id.startsWith("cs_")
      ));
    }
    return things.get(path.split("/").at(-1)!);
  };
  const stripe = {
    asked,
    fetch: ((url: string) => {
      const { pathname, searchParams } = new URL(url);
      asked.push(pathname);
      const found = answers(pathname, searchParams);
      return Promise.resolve(
        new Response(JSON.stringify(found ?? { error: { message: "No such thing" } }), {
          status: found ? 200 : 404,
        }),
      );
    }) as typeof fetch,
    /**
     * A plan's invoice, paid whole by one charge: `list` its price, less a `discount`, plus `tax`
     * (minor units). Its event, and its charge.
     */
    invoice(id: string, org: string, of: {
      list: number;
      discount?: number;
      tax?: number;
      currency?: string;
      seller?: string;
      balance?: number;
    }) {
      const { list, discount = 0, tax = 0, currency = "usd", balance = 0 } = of;
      const total = list - discount + tax;
      const day = Math.floor(Date.now() / 1000);
      const invoice = {
        id: `in_${id}`,
        currency,
        subtotal: list,
        total_excluding_tax: list - discount,
        total,
        amount_paid: total - balance,
        billing_reason: "subscription_create",
        lines: { data: [{ quantity: 1, period: { start: day, end: day + 30 * 86400 } }] },
        parent: {
          subscription_details: {
            subscription: `sub_${org}`,
            metadata: { org, plan: "team", ...(of.seller ? { seller: of.seller } : {}) },
          },
        },
        paidWith: `pi_${id}`,
      };
      const charge = {
        id: `ch_${id}`,
        amount: total - balance,
        currency,
        payment_intent: `pi_${id}`,
        metadata: {},
      };
      things.set(invoice.id, invoice);
      things.set(charge.id, charge);
      const { paidWith: _, ...sent } = invoice;
      return { paid: { id: `evt_in_${id}`, type: "invoice.paid", data: { object: sent } }, charge };
    },
    /** Credits bought in a checkout, by one charge. Its event, and its charge. */
    checkout(id: string, org: string, of: { credits: number; tax?: number }) {
      const total = of.credits * 100 + (of.tax ?? 0);
      const metadata = { org, purpose: "credits", credits: String(of.credits) };
      const session = {
        id: `cs_${id}`,
        mode: "payment",
        payment_status: "paid",
        currency: "usd",
        amount_subtotal: of.credits * 100,
        amount_total: total,
        total_details: { amount_tax: of.tax ?? 0, amount_discount: 0 },
        payment_intent: `pi_${id}`,
        metadata,
      };
      const charge = {
        id: `ch_${id}`,
        amount: total,
        currency: "usd",
        payment_intent: `pi_${id}`,
        metadata,
      };
      things.set(session.id, session);
      things.set(charge.id, charge);
      return {
        paid: { id: `evt_cs_${id}`, type: "checkout.session.completed", data: { object: session } },
        charge,
      };
    },
  };
  return stripe;
}

/** A charge's refund, as Stripe says it: what's refunded so far, and before this one. */
export const refunded = (charge: Any, soFar: number, before = 0, disputed = false) => ({
  id: `evt_re_${charge.id}_${soFar}`,
  type: "charge.refunded",
  data: {
    object: { ...charge, amount_refunded: soFar, ...(disputed ? { disputed } : {}) },
    previous_attributes: { amount_refunded: before },
  },
});

/** A dispute on a charge, as it goes: `created`, `funds_withdrawn`,
 * `funds_reinstated`, `closed` (won or lost). */
export const disputed = (
  charge: Any,
  what: "created" | "funds_withdrawn" | "funds_reinstated" | "closed",
  status = "needs_response",
  amount = charge.amount,
) => ({
  id: `evt_dp_${charge.id}_${what}_${status}`,
  type: `charge.dispute.${what}`,
  data: { object: { id: `dp_${charge.id}`, charge: charge.id, amount, status } },
});

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");

/** A new, empty store of each kind a test runs on. */
export const STORES: Record<string, () => Promise<Store>> = {
  sqlite: async () => await sqliteStore({ path: tempFile() }),
  ...(POSTGRES
    ? {
      postgres: () =>
        temporary(postgresStore({
          url: POSTGRES,
          schema: `billed_${crypto.randomUUID().slice(0, 8)}`,
        })),
    }
    : {}),
};

/** Ana runs org-1. */
export const ANA: Actor = { kind: "person", id: "ana" };

export type Kept = Payment;

/** An org's app (`org-1`) that sells with Stripe, the stand-in its account. */
export async function billed(options: { store: Store; features?: Feature[] }) {
  const account = stripeServed();
  const rt: Runtime = await createRuntime({
    store: options.store,
    fetch: account.fetch,
    features: [
      models,
      chat,
      spaces,
      identity,
      contacts,
      usage,
      credits,
      stripe,
      stripeWebhook,
      defineFeature({
        name: "app",
        actions: {
          "app.payments": defineAction({ run: (ctx) => ctx.db.collection("payment").find({}) }),
        },
        resources: {
          org: { id: "org-1", name: "Org", kind: "team" },
          stripe: SETTINGS,
          shared: { thread: {}, message: {} },
          billing: {
            plans: {
              free: { title: "Free" },
              team: {
                title: "Team",
                seat: { price: 20, currency: "usd" },
                credits: { monthly: 10 },
              },
            },
          },
        },
      }),
      ...options.features ?? [],
    ],
  });
  await rt.call("org.join", { person: "ana", role: "owner" });
  return {
    rt,
    account,
    /** Sends an event to the webhook, signed: how it answered. */
    send: async (event: unknown, seller?: string) => {
      const answer = await rt.fetch(await signed(event, seller));
      return { status: answer.status, said: await answer.json() as unknown };
    },
    /** Every payment, in the order they were kept. */
    kept: () => rt.call<Kept[]>("app.payments", {}),
    balance: async () =>
      (await rt.call<{ balance: number }>("billing.state", {}, { actor: ANA })).balance,
  };
}

export type Billed = Awaited<ReturnType<typeof billed>>;
