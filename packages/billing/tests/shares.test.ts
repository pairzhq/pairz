/**
 * A partner's share of what an org it brought pays: worked out as each payment is kept, in
 * dollars, before tax and after discounts, on the terms of that moment, and kept on it. New terms
 * change only later payments. Money back takes back the same part of its payment's share.
 * Nothing given, rather than paid, has one. And nobody in the org is ever shown it.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import { type Actor, defineFeature } from "pairz";
import { api } from "pairz/features/api";
import { test } from "pairz/testing";
import {
  ANA,
  type Billed,
  billed,
  disputed,
  type Kept,
  refunded,
  signed,
  STORES,
} from "./stripe-served.ts";

const sam: Actor = { kind: "person", id: "sam", staff: true };

for (const [name, open] of Object.entries(STORES)) {
  /** An org Lee brought, on `terms.now`; nobody's when it's null. */
  const withLee = async (
    fn: (
      app: Billed & { terms: { now: { percent: number; keep?: number } | null } },
    ) => Promise<void>,
  ) => {
    const terms: { now: { percent: number; keep?: number } | null } = { now: { percent: 25 } };
    const app = await billed({
      store: await open(),
      features: [
        api,
        defineFeature({
          name: "lee",
          resources: {
            directory: {
              partner: () =>
                Promise.resolve(
                  terms.now && { name: "lee", title: "Lee", plugins: [], terms: terms.now },
                ),
              claimCode: () => Promise.resolve({ id: "c1", amount: 5 }),
            },
          },
        }),
      ],
    });
    try {
      await fn({ ...app, terms });
    } finally {
      await app.rt.close();
    }
  };
  const shares = (kept: Kept[]) => kept.map((p) => p.share?.amount);

  test(`shares (${name}): of what was paid, on the terms as they were, in dollars`, async () => {
    await withLee(async ({ account, send, kept, terms }) => {
      await send(
        account.invoice("a", "org-1", { list: 2000, discount: 400, tax: 160 }).paid,
      );
      terms.now = { percent: 10, keep: 5 };
      await send(account.checkout("b", "org-1", { credits: 25, tax: 250 }).paid);
      // R$100 at 0.2: 20 dollars.
      await send(account.invoice("c", "org-1", { list: 10000, currency: "brl" }).paid, "br");
      // Less than what's kept first: nothing, not a debt.
      await send(account.invoice("d", "org-1", { list: 300 }).paid);
      terms.now = null;
      await send(account.invoice("e", "org-1", { list: 2000 }).paid);
      const found = await kept();
      assertEquals(
        found.map((p) => p.share && [p.share.partner, p.share.percent, p.share.keep]),
        [["lee", 25, undefined], ["lee", 10, 5], ["lee", 10, 5], ["lee", 10, 5], undefined],
      );
      assertEquals(shares(found), [4, 2, 1.5, 0, undefined]);
      assertEquals(found[0].share?.at, found[0].at);
    });
  });

  test(`shares (${name}): money back takes its part of its payment's, on its terms, not today's`, async () => {
    await withLee(async ({ rt, account, send, kept, terms }) => {
      terms.now = { percent: 25, keep: 4 };
      const { paid, charge } = account.invoice("a", "org-1", { list: 2000, tax: 200 });
      await send(paid);
      terms.now = { percent: 90 };
      await send(refunded(charge, 550));
      await send(refunded(charge, 1650, 550));
      await send(disputed(charge, "created", "needs_response", 550));
      await send(disputed(charge, "closed", "won", 550));
      const found = await kept();
      assertEquals(shares(found), [4, -1, -2, -1, 1]);
      // They're due when the payment is, so a refund is never paid out first.
      assert(found.every((p) => p.share?.at === found[0].at && p.share?.percent === 25));

      assertEquals(await rt.query("payment.shares", {}), [
        { partner: "lee", day: found[0].at.slice(0, 10), amount: 1 },
      ]);
    });
  });

  test(`shares (${name}): a refund that comes before its payment waits for it`, async () => {
    await withLee(async ({ account, send, kept }) => {
      const { paid, charge } = account.invoice("a", "org-1", { list: 2000 });
      const quiet = console.error;
      console.error = () => {};
      try {
        assertEquals((await send(refunded(charge, 1000))).status, 500);
      } finally {
        console.error = quiet;
      }
      assertEquals(await kept(), []);
      await send(paid);
      // Stripe sends the same event again.
      assertEquals((await send(refunded(charge, 1000))).status, 200);
      assertEquals(shares(await kept()), [5, -2.5]);
    });
  });

  test(`shares (${name}): a seller with no rate sells it nothing; what it paid already is kept`, async () => {
    await withLee(async ({ rt, account, send, kept, terms }) => {
      const checkout = (input: Record<string, unknown>) =>
        rt.call("billing.checkout", { country: "JP", ...input }, { actor: ANA });
      await assertRejects(() => checkout({ plan: "team" }), Error, "isn't set up");
      const said: unknown[] = [];
      const real = console.error;
      console.error = (...words: unknown[]) => said.push(words.join(" "));
      try {
        const { paid } = account.invoice("a", "org-1", { list: 3000, currency: "jpy" });
        assertEquals((await send(paid, "jp")).status, 200);
      } finally {
        console.error = real;
      }
      assertEquals((await kept()).map((p) => [p.amount, p.share]), [[3000, undefined]]);
      assert(/lee gets no share of stripe:in_a: its jpy has no rate/.test(String(said)));
      // An org nobody brought is sold a plan as before, and credits, counted in dollars, not.
      terms.now = null;
      await checkout({ plan: "team" });
      await assertRejects(() => checkout({ credits: 25 }), Error, "isn't set up");
    });
  });

  test(`shares (${name}): by hand too, once; what's given has none`, async () => {
    await withLee(async ({ rt, kept }) => {
      const pay = (input: Record<string, unknown>) =>
        rt.call("billing.pay", { currency: "usd", purpose: "contract", ...input }, { actor: sam });
      for (let i = 0; i < 2; i++) await pay({ ref: "w1", amount: 100 });
      await rt.call("billing.grant", { amount: 50, reason: "Sorry" }, { actor: sam });
      await rt.call("billing.redeem", { code: "GIFT" }, { actor: ANA });
      assertEquals(shares(await kept()), [25]);

      const back = { ref: "w2", purpose: "refund", of: "manual:w1" };
      await assertRejects(() => pay({ ...back, amount: 40 }), Error, "negative");
      await assertRejects(() => pay({ ...back, amount: -101 }), Error, "no more than was paid");
      await assertRejects(() => pay({ ...back, amount: -1, of: "manual:no" }), Error, "no payment");
      await assertRejects(() => pay({ ...back, amount: -1, currency: "brl" }), Error, "Only a");
      await pay({ ...back, amount: -40 });
      // Twice, it would take back more than was paid.
      await assertRejects(
        () => pay({ ...back, ref: "w2b", amount: -70 }),
        Error,
        "went back already",
      );
      await pay({ ...back, amount: -40 });
      // One that names no payment takes nobody's share.
      await pay({ ref: "w3", purpose: "refund", amount: -5 });
      await assertRejects(() => pay({ ref: "w4", amount: 10, currency: "BRL" }), Error, "rate");
      await pay({ ref: "w5", amount: 10, currency: "BRL", rate: 0.2 });
      assertEquals(shares(await kept()), [25, -10, undefined, 0.5]);
    });
  });

  test(`shares (${name}): what a won dispute gives back isn't a payment to refund`, async () => {
    await withLee(async ({ rt, account, send, kept }) => {
      const won = account.invoice("w", "org-1", { list: 2000 });
      await send(won.paid);
      await send(disputed(won.charge, "funds_withdrawn"));
      await send(disputed(won.charge, "closed", "won"));
      const [paid, , back] = await kept();
      assertEquals([paid.amount, back.amount], [20, 20]);
      const refund = (of: string) =>
        rt.call("billing.pay", {
          ref: `back-${of}`,
          purpose: "refund",
          currency: "usd",
          amount: -20,
          of,
        }, { actor: sam });
      await assertRejects(() => refund(back._id), Error, "Only a refund");
      await refund(paid._id);
      assertEquals((await kept()).reduce((sum, one) => sum + one.amount, 0), 0);
    });
  });

  test(`shares (${name}): nobody in the org is shown one, whichever way they ask`, async () => {
    await withLee(async ({ rt, account, send }) => {
      const { session } = await rt.call<{ session: string }>("session.start", { person: "ana" });
      const ask = (path: string) =>
        rt.fetch(
          new Request(`https://app.test/api/${path}`, {
            headers: { cookie: `__Host-session=${session}` },
          }),
        );
      assertEquals((await ask("collections/space")).status, 200, "she's signed in");
      const events = (await ask("events")).body!.pipeThrough(new TextDecoderStream()).getReader();

      await send(account.invoice("a", "org-1", { list: 2000 }).paid);
      const state = JSON.stringify(await rt.call("billing.state", {}, { actor: ANA }));
      assert(state.includes("in_a"), "she does see the payment");
      const said = [state];
      for (
        const path of [
          "collections/payment",
          "collections/payment/stripe:in_a",
          "queries/payment.shares",
        ]
      ) {
        const answer = await ask(path);
        said.push(await answer.text());
      }
      // What happens in the org, as it happens, up to something of hers.
      await rt.call("space.create", { name: "Marker" }, { actor: ANA });
      let heard = "";
      while (!heard.includes("Marker")) heard += (await events.read()).value ?? "";
      await events.cancel();
      said.push(heard);
      for (const text of said) {
        assert(!/"share"|percent|"lee"/.test(text), text);
      }
      await assertRejects(() => rt.query("payment.shares", {}, { actor: ANA }));
    });
  });
}

test("shares: what comes from a test mode says so", async () => {
  const app = await billed({
    store: await STORES.sqlite(),
    features: [defineFeature({
      name: "lee",
      resources: {
        directory: { partner: () => Promise.resolve({ name: "lee", terms: { percent: 50 } }) },
      },
    })],
  });
  try {
    const { paid } = app.account.invoice("a", "org-1", { list: 2000 });
    await app.rt.fetch(await signed({ ...paid, livemode: false }));
    const [share] = await app.rt.query<{ sandbox?: true; amount: number }[]>("payment.shares", {});
    assertEquals([share.sandbox, share.amount], [true, 10]);
  } finally {
    await app.rt.close();
  }
});
