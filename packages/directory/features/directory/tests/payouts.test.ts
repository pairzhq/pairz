/**
 * What goes wrong around a payout that isn't its amount: the app turned from a test mode to real
 * money with payouts half done, two calls that send one at once, a month that begins while another
 * is approved, and a partner that said the wrong country. With a stand-in for who pays, and orgs
 * whose payments gave what the test says. The whole of it, with both packages, is in
 * examples/partners.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { type Actor, createRuntime, defineAction, defineFeature, type Runtime } from "pairz";
import { tempFile, test } from "pairz/testing";
import { sqliteStore } from "pairz/stores/sqlite";
import { identity } from "pairz/features/identity";
import {
  directory,
  type OrgShares,
  type PayoutAdapter,
  payoutRefused,
  type PayoutSaid,
} from "../mod.ts";

const MONTH = new Date().toISOString().slice(0, 7);
const SAM: Actor = { kind: "person", id: "sam" };

/** Who pays: what it was asked, and what a test has it say instead. */
function payer() {
  const asked: { what: string; [field: string]: unknown }[] = [];
  const ready = new Set<string>();
  const does: { send?: () => Promise<PayoutSaid>; ready?: () => Promise<void> } = {};
  const adapter: PayoutAdapter = {
    payee: ({ key, country, kind }) => {
      asked.push({ what: "payee", key, country, kind });
      return Promise.resolve({ account: `acct_${country}_${key.split(":").at(-1)}` });
    },
    form: ({ account }) => Promise.resolve({ url: `https://pay.example/${account}` }),
    ready: async (account) => {
      await does.ready?.();
      return ready.has(account) ? { to: `bank_${account}` } : null;
    },
    send: ({ key, account, cents }) => {
      asked.push({ what: "send", key, account, cents });
      return does.send?.() ?? Promise.resolve({ id: `po_${asked.length}`, state: "sending" });
    },
    check: (id) => Promise.resolve({ id, state: "sending" }),
  };
  return { asked, ready, does, adapter };
}

/** A directory where Lee is a partner whose one org gave `due` dollars. */
async function withLee(
  { path = tempFile(), live = false, due = 25, pays = payer() }: {
    path?: string;
    live?: boolean;
    due?: number;
    pays?: ReturnType<typeof payer>;
  } = {},
) {
  const dir: Runtime = await createRuntime({
    store: await sqliteStore({ path }),
    features: [
      identity,
      directory,
      defineFeature({
        name: "app",
        adapters: { payouts: { pays: pays.adapter } },
        actions: {
          "app.payouts": defineAction({ run: (ctx) => ctx.db.collection("partnerPayout").find() }),
          "app.keep": defineAction({
            input: { type: "object", additionalProperties: true },
            run: async (ctx, input: Record<string, unknown>) => {
              await ctx.db.collection("partnerPayout").insertOne(input);
            },
          }),
        },
        resources: {
          directory: {
            staff: ["sam"],
            payouts: { hold: 14, adapter: "pays", ...(live ? { live } : {}) },
            operations: {
              shares: ({ orgs }: { orgs: string[] }): Promise<OrgShares[]> =>
                Promise.resolve(
                  orgs.map((org) => ({ org, partner: "lee", day: "2020-01-01", amount: due })),
                ),
            },
          },
        },
      }),
    ],
  });
  const staff = <R>(action: string, input: unknown = {}) =>
    dir.call<R>(action, input, { actor: SAM });
  return {
    dir,
    path,
    pays,
    staff,
    async start() {
      const made = (id: string, partner?: string) =>
        dir.call("org.create", { id, name: id, by: id, ...(partner ? { partner } : {}) });
      await made("o-lee");
      await dir.call("partner.create", {
        partner: "lee",
        org: "o-lee",
        title: "Lee",
        terms: { percent: 25 },
      });
      await made("o-acme", "lee");
    },
    payee: (input: Record<string, unknown> = {}) =>
      dir.call<{ url: string }>("partner.payee", {
        org: "o-lee",
        email: "lee@example.com",
        back: "/org",
        ...input,
      }).then(({ url }) => url.split("/").at(-1)!),
    approve: () =>
      staff("payout.approve", { month: MONTH, payouts: [{ partner: "lee", amount: 25 }] }),
    kept: () => dir.call<{ _id: string; state: string; why?: string }[]>("app.payouts", {}),
  };
}

const quietly = async <R>(fn: () => Promise<R>): Promise<R> => {
  const said = console.error;
  console.error = () => {};
  try {
    return await fn();
  } finally {
    console.error = said;
  }
};

test("payouts: approved in a test mode, one is never sent once the app is live, nor shown as paid", async () => {
  const before = await withLee();
  const { pays, path } = before;
  await before.start();
  pays.ready.add(await before.payee({ country: "US", kind: "company" }));
  pays.does.send = () => Promise.reject(new Error("no answer"));
  await quietly(async () => {
    await before.approve();
    await before.dir.idle();
  });
  assertEquals((await before.kept())[0].state, "approved");
  await before.dir.close();

  pays.does.send = undefined;
  pays.asked.length = 0;
  const after = await withLee({ path, live: true, pays });
  try {
    assertEquals(await after.staff("payout.check"), { asked: 0, failed: 0 });
    await after.dir.call("payout.send", { payout: `lee:${MONTH}:test` });
    assertEquals(pays.asked, [], "real money for a test");
    type Listed = { partners: { pays: number; can: boolean }[]; payouts: unknown[] };
    const { partners, payouts } = await after.staff<Listed>("payout.list");
    // What it's owed is all there, and its account was a test mode's: it says where again.
    assertEquals([partners[0].pays, partners[0].can, payouts], [25, false, []]);
    await assertRejects(() => after.approve(), Error, "nowhere to be paid");
    type Standing = { payee: { made: boolean }; earnings: { payouts: unknown[] } };
    const mine = await after.dir.call<Standing>("partner.standing", { org: "o-lee" });
    assertEquals([mine.payee.made, mine.earnings.payouts], [false, []]);
    pays.ready.add(await after.payee({ country: "US", kind: "company" }));
    await after.approve();
    await after.dir.idle();
    assertEquals((await after.kept()).map((p) => [p._id, p.state]), [
      [`lee:${MONTH}:test`, "approved"],
      [`lee:${MONTH}`, "sending"],
    ]);
  } finally {
    await after.dir.close();
  }
});

test("payouts: one that's on its way stays so, whatever another call that sent it was told", async () => {
  const app = await withLee();
  const { dir, pays } = app;
  try {
    await app.start();
    pays.ready.add(await app.payee({ country: "US", kind: "company" }));
    pays.does.send = () => Promise.reject(new Error("no answer"));
    await quietly(async () => {
      await app.approve();
      await dir.idle();
    });
    const both = [Promise.withResolvers<PayoutSaid>(), Promise.withResolvers<PayoutSaid>()];
    let calls = 0;
    pays.does.send = () => both[calls++].promise;
    const send = () => dir.call("payout.send", { payout: `lee:${MONTH}:test` });
    const [first, second] = [send(), send()];
    while (calls < 2) await new Promise((done) => setTimeout(done, 5));
    both[0].resolve({ id: "po_1", state: "sending" });
    await first;
    // Were it said to have failed, next month would pay it again.
    both[1].reject(payoutRefused("no such bank"));
    await second;
    const [payout] = await app.kept();
    assertEquals([payout.state, payout.why], ["sending", undefined]);
  } finally {
    await dir.close();
  }
});

test("payouts: the month before approved as this one begins isn't paid again", async () => {
  const app = await withLee();
  const { dir, pays } = app;
  try {
    await app.start();
    pays.ready.add(await app.payee({ country: "US", kind: "company" }));
    // The amounts are worked out; then the other approval, begun before midnight, is kept.
    pays.does.ready = async () => {
      pays.does.ready = undefined;
      await dir.call("app.keep", {
        _id: "lee:2020-01:test",
        partner: "lee",
        month: "2020-01",
        amount: 25,
        state: "approved",
        sandbox: true,
        by: "kim",
        at: new Date().toISOString(),
      });
    };
    await assertRejects(() => app.approve(), Error, "changed since");
    assertEquals((await app.kept()).length, 1);
  } finally {
    await dir.close();
  }
});

test("payouts: until it can be paid, a partner may say another country; after, only on the page", async () => {
  const app = await withLee();
  const { dir, pays } = app;
  try {
    await app.start();
    const wrong = await app.payee({ country: "US", kind: "company" });
    assertEquals(await app.payee(), wrong, "asked again, it goes on where it was");
    assertEquals(await app.payee({ country: "US", kind: "company" }), wrong);
    const right = await app.payee({ country: "br", kind: "individual" });
    assertEquals([right.startsWith("acct_BR_"), await app.payee()], [true, right]);
    pays.ready.add(right);
    assertEquals(await app.payee({ country: "US", kind: "company" }), right);
  } finally {
    await dir.close();
  }
});
