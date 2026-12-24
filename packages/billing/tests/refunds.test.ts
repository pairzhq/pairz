/**
 * What a payment is kept as: what was paid, before tax and after a coupon, in the money it was
 * paid in, with its rate. And money that goes back on one, a plan's as much as credits': a payment
 * of its own, once however often it's said, in the part that went back, on the org the charge's
 * invoice or checkout names.
 */
import { assert, assertEquals } from "@std/assert";
import { test } from "pairz/testing";
import { type Billed, billed, disputed, type Kept, refunded, STORES } from "./stripe-served.ts";

for (const [name, open] of Object.entries(STORES)) {
  const withApp = async (fn: (app: Billed) => Promise<void>) => {
    const app = await billed({ store: await open() });
    try {
      await fn(app);
    } finally {
      await app.rt.close();
    }
  };
  const amounts = (kept: Kept[]) => kept.map((p) => [p.purpose, p.amount]);

  test(`payments (${name}): a plan's is what was paid: after its coupon, before tax, with its rate`, async () => {
    await withApp(async ({ account, send, kept }) => {
      await send(account.invoice("full", "org-1", { list: 2000 }).paid);
      await send(account.invoice("cut", "org-1", { list: 2000, discount: 500, tax: 150 }).paid);
      // Some of it paid from what the seller owed the customer: only the rest came in.
      await send(account.invoice("owed", "org-1", { list: 2000, tax: 200, balance: 1100 }).paid);
      // All of it off: nothing was paid, so there's no payment.
      await send(account.invoice("gone", "org-1", { list: 2000, discount: 2000 }).paid);
      await send(
        account.invoice("brl", "org-1", { list: 10000, discount: 1000, currency: "brl" }).paid,
        "br",
      );
      assertEquals(
        (await kept()).map((p) => [p._id, p.amount, p.currency, p.rate]),
        [
          ["stripe:in_full", 20, "usd", undefined],
          ["stripe:in_cut", 15, "usd", undefined],
          ["stripe:in_owed", 10, "usd", undefined],
          ["stripe:in_brl", 90, "brl", 0.2],
        ],
      );
    });
  });

  test(`payments (${name}): in a currency with no cents, and in one with thousandths`, async () => {
    await withApp(async ({ account, send, kept }) => {
      const { paid, charge } = account.invoice("yen", "org-1", { list: 3000, currency: "jpy" });
      await send(paid);
      await send(refunded(charge, 1000));
      await send(account.invoice("kwd", "org-1", { list: 12500, currency: "kwd" }).paid);
      assertEquals(amounts(await kept()), [["seats", 3000], ["refund", -1000], ["seats", 12.5]]);
    });
  });

  test(`refunds (${name}): a plan's, in parts, each once; its credits stay for staff to decide`, async () => {
    await withApp(async ({ account, send, kept, balance }) => {
      const { paid, charge } = account.invoice("a", "org-1", {
        list: 2000,
        discount: 400,
        tax: 400,
      });
      await send(paid);
      const had = await balance();
      for (let i = 0; i < 2; i++) assertEquals((await send(refunded(charge, 500))).status, 200);
      // The same news in another event.
      await send({ ...refunded(charge, 500), id: "evt_again" });
      await send(refunded(charge, 2000, 500));
      assertEquals(
        (await kept()).map((p) => [p._id, p.purpose, p.amount, p.of, p.part]),
        [
          ["stripe:in_a", "seats", 16, undefined, undefined],
          ["stripe:refund:ch_a:500", "refund", -4, "stripe:in_a", -0.25],
          ["stripe:refund:ch_a:2000", "refund", -12, "stripe:in_a", -0.75],
        ],
      );
      assertEquals(await balance(), had);
    });
  });

  test(`refunds (${name}): a dispute on a plan takes its money once; lost, for good; won, it's back`, async () => {
    await withApp(async ({ account, send, kept }) => {
      const lost = account.invoice("l", "org-1", { list: 2000 });
      await send(lost.paid);
      await send(disputed(lost.charge, "created"));
      await send(disputed(lost.charge, "funds_withdrawn"));
      // Refunding what's disputed takes nothing more, and losing it says nothing new.
      await send(refunded(lost.charge, 2000, 0, true));
      await send(disputed(lost.charge, "closed", "lost"));
      assertEquals(amounts(await kept()), [["seats", 20], ["refund", -20]]);

      const won = account.invoice("w", "org-1", { list: 3000 });
      await send(won.paid);
      // A bank only asking holds nothing; then it takes it.
      await send(disputed(won.charge, "created", "warning_needs_response"));
      assertEquals((await kept()).length, 3);
      await send(disputed(won.charge, "funds_withdrawn"));
      await send(disputed(won.charge, "closed", "won"));
      assertEquals(amounts(await kept()).slice(2), [["seats", 30], ["refund", -30], [
        "refund",
        30,
      ]]);

      // One it only asked about, and dropped.
      const asked = account.invoice("q", "org-1", { list: 1000 });
      await send(asked.paid);
      await send(disputed(asked.charge, "created", "warning_needs_response"));
      await send(disputed(asked.charge, "closed", "warning_closed"));
      assertEquals(amounts(await kept()).slice(5), [["seats", 10]]);
    });
  });

  test(`refunds (${name}): refunded and disputed, a payment is taken back once, in any order`, async () => {
    await withApp(async ({ account, send, kept }) => {
      const parts = async (id: string) =>
        (await kept()).filter((p) => p.of === `stripe:in_${id}`).map((p) => [p.amount, p.part]);
      const paid = async (id: string) => {
        const invoice = account.invoice(id, "org-1", { list: 2000 });
        await send(invoice.paid);
        return invoice.charge;
      };
      // An inquiry most often ends with its charge refunded: the charge says it was disputed.
      const asked = await paid("a");
      await send(disputed(asked, "created", "warning_needs_response"));
      await send(refunded(asked, 2000, 0, true));
      await send(disputed(asked, "closed", "warning_closed"));
      assertEquals(await parts("a"), [[-20, -1]]);

      // Refunded in part, then disputed whole: the rest. Won: what the dispute took.
      const both = await paid("b");
      await send(refunded(both, 500));
      await send(disputed(both, "created"));
      assertEquals(await parts("b"), [[-5, -0.25], [-15, -0.75]]);
      for (const what of ["funds_reinstated", "closed"] as const) {
        assertEquals((await send(disputed(both, what, "won"))).status, 200);
      }
      assertEquals(await parts("b"), [[-5, -0.25], [-15, -0.75], [15, 0.75]]);
      // Then refunded whole, after all.
      await send(refunded(both, 2000, 500, true));
      assertEquals((await parts("b")).at(-1), [-15, -0.75]);

      // Refunded whole, then disputed: the dispute takes nothing here, so winning it gives nothing.
      const whole = await paid("c");
      await send(refunded(whole, 2000));
      await send(disputed(whole, "created"));
      await send(disputed(whole, "closed", "won"));
      assertEquals(await parts("c"), [[-20, -1]]);

      // A bank may take more than was paid: another payment's money, or a rate that moved.
      const more = await paid("d");
      await send(disputed(more, "created", "needs_response", 6000));
      assertEquals(await parts("d"), [[-20, -1]]);
      await send(disputed(more, "closed", "won", 6000));
      assertEquals(await parts("d"), [[-20, -1], [20, 1]]);
    });
  });

  test(`refunds (${name}): refunded and disputed at the same moment, it's taken back once`, async () => {
    const { rt, account, send, kept } = await billed({ store: await open() });
    try {
      const { paid, charge } = account.invoice("a", "org-1", { list: 2000 });
      await send(paid);
      await Promise.all([
        send(refunded(charge, 2000)),
        send(disputed(charge, "created", "needs_response", 2000)),
      ]);
      assertEquals((await kept()).reduce((sum, { amount }) => sum + amount, 0), 0);
    } finally {
      await rt.close();
    }
  });

  test(`refunds (${name}): credits' go in proportion, before tax; other charges aren't ours`, async () => {
    await withApp(async ({ account, send, kept, balance }) => {
      const { paid, charge } = account.checkout("c", "org-1", { credits: 25, tax: 500 });
      await send(paid);
      assertEquals(await balance(), 25);
      await send(refunded(charge, 1200));
      assertEquals(await balance(), 15);
      assertEquals(
        (await kept()).map((p) => [p.amount, p.credits, p.of]),
        [[25, 25, undefined], [-10, -10, "stripe:cs_c"]],
      );
      const other = { id: "ch_x", amount: 900, currency: "usd", metadata: {} };
      const ignored = { status: 200, said: { ignored: "charge.refunded" } };
      assertEquals(await send(refunded(other, 900)), ignored);
      // One with an intent that paid no invoice; one whose plan another seller sold.
      assertEquals(await send(refunded({ ...other, payment_intent: "pi_shop" }, 900)), ignored);
      const theirs = account.invoice("t", "org-1", { list: 900, seller: "br" });
      assertEquals(await send(refunded(theirs.charge, 900)), ignored);
      assertEquals((await kept()).length, 2);
      assert(!account.asked.includes("/v1/invoices/undefined"));
    });
  });
}
