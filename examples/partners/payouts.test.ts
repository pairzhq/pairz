/**
 * What partners are owed, and paying it: added up over every org a partner brought, wherever its
 * rows are, held a while, less what was paid. Nothing goes out before a staff member approves the
 * exact amounts; each partner and month is paid once, however often it's asked for or whatever
 * the provider's answer; and a partner sees counts and amounts, never which org, nor anything in
 * one. On SQLite, each org's own file; on PostgreSQL, orgs sharing a schema's tables.
 *
 * It's here because it takes both packages, as an app does: `@pairz/billing` in each org, whose
 * payments keep the shares, and `@pairz/directory`, which adds them up and pays them.
 */
import { assert, assertEquals, assertRejects } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Runtime,
  runtimes,
  type Store,
} from "../../runtime/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import {
  aggregateTenants,
  copyTenant,
  dropTenant,
  type PostgresPool,
  postgresPool,
  postgresStore,
} from "../../stores/sql/postgres/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { devSignIn } from "../../features/dev-sign-in/mod.ts";
import { identity } from "../../features/identity/mod.ts";
import { spaces } from "../../features/spaces/mod.ts";
import { contacts } from "../../features/contacts/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { env, tempDir, test } from "../../testing/mod.ts";
import { credits, stripePayouts } from "../../packages/billing/mod.ts";
import { sharesBy } from "../../packages/billing/contract.ts";
import stripe from "../../packages/billing/features/stripe-payouts/adapters/payouts/stripe.ts";
import {
  directory,
  directoryMember,
  type Operations,
  type OrgInfo,
  type OrgShares,
  type PayoutAdapter,
  type PayoutSettings,
} from "../../packages/directory/mod.ts";
import { browser } from "../../packages/directory/features/directory/tests/orgs-served.ts";
import { payeesServed } from "./payees-served.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const DAY = 86400_000;
const HOLD = 14;
const ago = (days: number) => new Date(Date.now() - days * DAY).toISOString();
/** Long enough ago to be due as this month began. */
const OLD = 31 + HOLD + 1;
const MONTH = new Date().toISOString().slice(0, 7);
const TERMS = { percent: 25 };

// Stripe's adapter is what the directory's port asks for, though neither package imports the other.
stripe satisfies PayoutAdapter;

type Place = {
  store(schema: string, org: string): Promise<Store>;
  operations(orgs: () => ReturnType<typeof runtimes>): Operations;
  end(): Promise<void>;
};

const places: Record<string, () => Promise<Place>> = {
  sqlite: () => {
    const dir = tempDir();
    const file = (schema: string, org: string) => `${dir}/${schema}-${org}.sqlite`;
    return Promise.resolve({
      store: async (schema, org) => await sqliteStore({ path: file(schema, org) }),
      // Each org has a file of its own, so each is asked.
      operations: (orgs) => ({
        shares: async ({ orgs: ids }) =>
          (await Promise.all(ids.map(async (org) => {
            const runtime = (await orgs().get(org))!;
            const shares = await runtime.query<Omit<OrgShares, "org">[]>("payment.shares", {});
            return shares.map((share) => ({ org, ...share }));
          }))).flat(),
        drop: () => Promise.resolve(),
      }),
      end: () => Promise.resolve(),
    });
  },
  ...(POSTGRES
    ? {
      postgres: async () => {
        const pool: PostgresPool = await postgresPool({ url: POSTGRES });
        const of = `pay_${crypto.randomUUID().slice(0, 8)}_`;
        const made = new Set<string>();
        return {
          store: async (schema: string, org: string) => {
            made.add(schema);
            return await postgresStore({ pool, schema: of + schema, tenant: org });
          },
          operations: () => ({
            // One statement for all of a schema's orgs, none of them opened.
            shares: ({ schema, orgs }) =>
              sharesBy(async (pipeline) =>
                (await aggregateTenants({
                  pool,
                  schema: of + schema,
                  tenants: orgs,
                  collection: "payment",
                  pipeline,
                })).map(({ tenant, row }) => ({ org: tenant, row }))
              ),
            async move(org, to) {
              made.add(to.schema);
              await copyTenant({
                from: { pool, schema: of + org.placement.schema },
                to: { pool, schema: of + to.schema },
                tenant: org.id,
              });
              // What was there stays, as after a restore: it mustn't count.
            },
            drop: async (org) =>
              void await dropTenant({ pool, schema: of + org.placement.schema, tenant: org.id }),
          }),
          end: async () => {
            for (const schema of made) {
              await pool.writes.query(`DROP SCHEMA IF EXISTS "${of}${schema}" CASCADE`);
            }
            await pool.close();
          },
        };
      },
    }
    : {}),
};

type Listed = {
  on: boolean;
  byHand?: boolean;
  month: string;
  partners: {
    partner: string;
    pending: number;
    held: number;
    paid: number;
    pays: number;
    paying: number;
    can: boolean;
  }[];
  payouts: { partner: string; amount: number; state: string; why?: string; byHand?: boolean }[];
};

/** Many orgs that pay, Lee's org a partner, and a Stripe to pay it with. */
async function paid(at: string, more: Partial<PayoutSettings> = {}, stripe = true) {
  const place = await places[at]();
  const account = payeesServed();
  /** Everything on record, in the directory and in the orgs. */
  const stores: Store[] = [];
  const keeping = (store: Store) => (stores.push(store), store);
  const orgs = runtimes(async (id) => {
    const org = await dir.query<OrgInfo | null>("org.info", { org: id });
    return org
      ? await createRuntime({
        store: keeping(await place.store(org.placement.schema, org.id)),
        features: [
          spaces,
          identity,
          contacts,
          usage,
          credits,
          directoryMember(dir, org),
          defineFeature({ name: "shared", resources: { shared: {} } }),
        ],
      })
      : undefined;
  });
  const dir: Runtime = await createRuntime({
    store: keeping(memoryStore()),
    fetch: account.fetch,
    features: [
      identity,
      directory,
      devSignIn,
      ...(stripe ? [stripePayouts] : []),
      defineFeature({
        name: "app",
        resources: {
          directory: {
            orgs,
            staff: ["sam@example.com"],
            operations: place.operations(() => orgs),
            payouts: { hold: HOLD, adapter: "stripe", ...more },
          },
          stripe: {
            url: "https://app.test",
            payouts: { key: "rk_test_payouts", account: "fa_1" },
          },
        },
      }),
    ],
  });
  const made = (name: string, partner?: string) =>
    dir.call<{ org: string }>("org.create", {
      name,
      by: name.toLowerCase(),
      ...(partner ? { partner } : {}),
    }).then(({ org }) => org);
  const lees = await made("Lee");
  await dir.call("partner.create", {
    partner: "lee",
    org: lees,
    title: "Lee's studio",
    plugins: [{ name: "reviews", version: "1.2.0" }, { name: "notes" }],
    terms: TERMS,
  });
  const lee: Actor = { kind: "person", id: "lee" };
  await (await orgs.get(lees))!.call("org.join", { person: "lee", role: "owner" });
  await (await orgs.get(lees))!.call("person.set", { person: "lee", email: "lee@example.com" });
  const sam = browser(dir);
  await sam.signIn("sam@example.com");
  const staff = async <R>(action: string, input: unknown = {}) => {
    const answer = await sam.send("POST", `/api/actions/${action}`, input);
    const said = await answer.json();
    if (!answer.ok) throw Object.assign(new Error(said.error.message), { code: said.error.code });
    return (said.result ?? said) as R;
  };
  const list = () => staff<Listed>("payout.list");
  const app = {
    dir,
    orgs,
    account,
    lees,
    lee,
    logged: async () => (await Promise.all(stores.map((store) => store.events(0, 10_000)))).flat(),
    made,
    staff,
    list,
    /** Where Lee stands: due, held, paid, and what this month pays. */
    stands: async () => {
      const [found] = (await list()).partners;
      return [found.pending, found.held, found.paid, found.pays];
    },
    /** What an org pays, or gets back, as Stripe's webhook would say it. */
    pays: async (org: string, ref: string, payment: Record<string, unknown>) => {
      const runtime = (await orgs.get(org))!;
      await runtime.call("billing.apply", {
        payment: { channel: "stripe", ref, currency: "usd", purpose: "seats", ...payment },
      }, { id: `stripe:evt_${ref}` });
    },
    /** Lee says how he's paid, on Stripe's page. */
    async payee() {
      const { url } = await (await orgs.get(lees))!.call<{ url: string }>("partner.payee", {
        country: "US",
        kind: "company",
      }, { actor: lee });
      account.fills(url.split("/")[3]);
    },
    approve: (amount: number, month = MONTH) =>
      staff("payout.approve", { month, payouts: [{ partner: "lee", amount }] }),
    async close() {
      await orgs.close();
      await dir.close();
      await place.end();
    },
  };
  return app;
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

for (const at of Object.keys(places)) {
  test(`payouts (${at}): two orgs with the same ids both count, one that moved once, others never`, async () => {
    const app = await paid(at);
    const { dir, made, pays, stands } = app;
    try {
      const [a, b, other] = [await made("A", "lee"), await made("B", "lee"), await made("C")];
      for (const org of [a, b, other]) await pays(org, "in_1", { amount: 40, at: ago(OLD) });
      // Not due yet; in reais, at its own rate; and one from before, part of it refunded today.
      await pays(a, "in_2", { amount: 40, at: ago(1) });
      await pays(b, "in_3", { amount: 100, currency: "brl", rate: 0.2, at: ago(OLD) });
      await pays(b, "re_1", { amount: -10, purpose: "refund", of: "stripe:in_1", part: -0.25 });
      // 10 and 10, 5, less 2.5.
      assertEquals(await stands(), [22.5, 10, 0, 22.5]);
      // A refund of what's held comes off what's held.
      await pays(a, "re_2", { amount: -40, purpose: "refund", of: "stripe:in_2", part: -1 });
      assertEquals(await stands(), [22.5, 0, 0, 22.5]);

      if (at === "postgres") {
        await app.staff("org.place", { org: a, placement: { schema: "org_a" } });
        assertEquals((await dir.query<OrgInfo>("org.info", { org: a })).placement.schema, "org_a");
        assertEquals(await stands(), [22.5, 0, 0, 22.5], "its rows are in both schemas");
        await pays(a, "in_4", { amount: 40, at: ago(OLD) });
        assertEquals(await stands(), [32.5, 0, 0, 32.5]);
      }
    } finally {
      await app.close();
    }
  });

  test(`payouts (${at}): staff approve the exact amount; it's paid once; then it comes back`, async () => {
    const app = await paid(at);
    const { dir, account, made, pays, stands, list, approve, staff } = app;
    try {
      const org = await made("A", "lee");
      await pays(org, "in_1", { amount: 100, at: ago(OLD) });
      assertEquals(await dir.call("payout.prepare", {}), { month: MONTH, partners: 1, amount: 25 });
      assertEquals(account.payments.size, 0, "adding up pays nothing");

      // He has said nowhere to be paid yet.
      assertEquals((await list()).partners[0].can, false);
      await assertRejects(() => approve(25), Error, "nowhere to be paid");
      await app.payee();
      assertEquals((await list()).partners[0].can, true);

      // More paid since they looked, another month, or an amount of their own: they look again.
      await pays(org, "in_2", { amount: 20, at: ago(OLD) });
      await assertRejects(() => approve(25), Error, "changed since");
      await assertRejects(() => approve(30, "2020-01"), Error, "changed since");
      await assertRejects(() => approve(1000), Error, "changed since");
      assertEquals([account.payments.size, (await list()).payouts.length], [0, 0]);

      const asked = await Promise.allSettled([approve(30), approve(30)]);
      assertEquals(asked.map((a) => a.status).sort(), ["fulfilled", "rejected"]);
      await dir.idle();
      await assertRejects(() => approve(30), Error, "changed since");
      for (let i = 0; i < 2; i++) await dir.call("payout.send", { payout: `lee:${MONTH}:test` });
      const [payment, ...more] = [...account.payments.values()];
      assertEquals([more.length, payment.amount, payment.to], [
        0,
        { value: 3000, currency: "usd" },
        { recipient: "acct_1", payout_method: "usba_acct_1" },
      ]);
      const sent = account.asked.filter((a) => a.path.endsWith("/outbound_payments"));
      assertEquals(sent.map((a) => a.idempotency), [`partner-payout:lee:${MONTH}:test`]);
      assertEquals(await stands(), [0, 0, 30, 0]);
      assertEquals((await list()).payouts[0].state, "sending");

      payment.status = "posted";
      await staff("payout.check");
      assertEquals((await list()).payouts[0].state, "paid");
      // The bank sends it back: it's owed again, and goes with next month's.
      payment.status = "returned";
      payment.status_details = { returned: { reason: "payout_method_closed" } };
      await staff("payout.check");
      const after = await list();
      assertEquals([after.payouts[0].state, after.payouts[0].why], [
        "returned",
        "payout_method_closed",
      ]);
      assertEquals(await stands(), [30, 0, 0, 0]);
      await assertRejects(() => approve(30), Error, "changed since");
      assertEquals(account.payments.size, 1);
    } finally {
      await app.close();
    }
  });

  test(`payouts (${at}): a refund after it was paid is owed back, and carried over`, async () => {
    const app = await paid(at, { minimum: 10 });
    const { dir, made, pays, stands, approve } = app;
    try {
      const org = await made("A", "lee");
      await pays(org, "in_0", { amount: 36, at: ago(OLD) });
      assertEquals(await stands(), [9, 0, 0, 0], "under the minimum, it waits");
      await pays(org, "in_1", { amount: 100, at: ago(OLD) });
      await app.payee();
      await approve(34);
      await dir.idle();
      await pays(org, "re_1", { amount: -100, purpose: "refund", of: "stripe:in_1", part: -1 });
      assertEquals(await stands(), [-25, 0, 34, 0]);
      await pays(await made("B", "lee"), "in_1", { amount: 60, at: ago(OLD) });
      assertEquals(await stands(), [-10, 0, 34, 0]);
    } finally {
      await app.close();
    }
  });

  test(`payouts (${at}): an org deleted takes nothing from what its partner had`, async () => {
    const app = await paid(at);
    const { dir, made, pays, stands, approve, staff } = app;
    try {
      const org = await made("A", "lee");
      await pays(org, "in_1", { amount: 100, at: ago(OLD) });
      await pays(org, "in_2", { amount: 40, at: ago(1) });
      await app.payee();
      await approve(25);
      await dir.idle();
      assertEquals(await stands(), [0, 10, 25, 0]);
      await assertRejects(() => staff("org.delete", { org, confirm: "B" }), Error, "name");
      assertEquals(await stands(), [0, 10, 25, 0]);
      await staff("org.delete", { org, confirm: "A" });
      assertEquals(await stands(), [0, 10, 25, 0]);
    } finally {
      await app.close();
    }
  });
}

test("payouts: an answer that never came, and an empty account, are tried again under one key", async () => {
  const app = await paid("sqlite");
  const { dir, account, made, pays, list, approve, staff } = app;
  try {
    await pays(await made("A", "lee"), "in_1", { amount: 100, at: ago(OLD) });
    await app.payee();
    // Stripe made it, and the answer was lost: it stays approved, and counts as paid.
    account.state.next = "lost";
    await quietly(async () => {
      await approve(25);
      await dir.idle();
    });
    let [payout] = (await list()).payouts;
    assertEquals([payout.state, payout.why, payout.byHand], [
      "approved",
      "connection reset",
      undefined,
    ]);
    assertEquals(await app.stands(), [0, 0, 25, 0]);
    // While it may still be sent, only Stripe says what became of it.
    await assertRejects(
      () => staff("payout.settle", { partner: "lee", month: MONTH, paid: false }),
      Error,
      "provider",
    );
    account.state.next = "down";
    await quietly(() => staff("payout.check"));
    assertEquals((await list()).payouts[0].state, "approved");
    await staff("payout.check");
    [payout] = (await list()).payouts;
    assertEquals([payout.state, payout.why, account.payments.size], ["sending", undefined, 1]);
  } finally {
    await app.close();
  }

  const poor = await paid("sqlite");
  try {
    await poor.pays(await poor.made("A", "lee"), "in_1", { amount: 100, at: ago(OLD) });
    await poor.payee();
    poor.account.state.balance = 100;
    await quietly(async () => {
      await poor.approve(25);
      await poor.dir.idle();
    });
    const [waiting] = (await poor.list()).payouts;
    assertEquals([waiting.state, waiting.why], ["approved", "Stripe says insufficient_funds"]);
    poor.account.state.balance = 5000;
    await poor.staff("payout.check");
    assertEquals((await poor.list()).payouts[0].state, "sending");
  } finally {
    await poor.close();
  }
});

test("payouts: one its provider refuses failed, and is owed again", async () => {
  const app = await paid("sqlite");
  const { dir, account, made, pays, list, approve } = app;
  try {
    await pays(await made("A", "lee"), "in_1", { amount: 100, at: ago(OLD) });
    await app.payee();
    account.state.next = { status: 400, code: "recipient_capability_not_active" };
    await approve(25);
    await dir.idle();
    const [payout] = (await list()).payouts;
    assertEquals([payout.state, account.payments.size], ["failed", 0]);
    assertEquals(await app.stands(), [25, 0, 0, 0]);
    await dir.call("payout.check", {});
    assertEquals(account.payments.size, 0, "nor is it tried again");
  } finally {
    await app.close();
  }
});

test("payouts: with no adapter, staff pay by hand and say so; without settings, there are none", async () => {
  const app = await paid("sqlite", { adapter: undefined });
  const { dir, account, made, pays, list, approve, staff } = app;
  try {
    await pays(await made("A", "lee"), "in_1", { amount: 100, at: ago(OLD) });
    assertEquals((await list()).byHand, true);
    await approve(25);
    await dir.idle();
    assertEquals((await list()).payouts.map((p) => [p.state, p.byHand]), [["approved", true]]);
    await staff("payout.settle", { partner: "lee", month: MONTH, paid: true, ref: "wire 7" });
    assertEquals((await list()).payouts[0].state, "paid");
    assertEquals(await app.stands(), [0, 0, 25, 0]);
    await assertRejects(
      () => staff("payout.settle", { partner: "lee", month: MONTH, paid: false }),
      Error,
      "provider",
    );
    assertEquals(account.asked, []);
  } finally {
    await app.close();
  }
  const none = await createRuntime({ store: memoryStore(), features: [identity, directory] });
  try {
    assertEquals(await none.call("payout.list", {}), { on: false });
    assertEquals([await none.call("payout.check", {}), await none.call("payout.prepare", {})], [
      { asked: 0 },
      {},
    ]);
  } finally {
    await none.close();
  }
});

test("payouts: test money stops counting once the app is live; a key of the other mode won't start", async () => {
  const app = await paid("sqlite", { adapter: undefined, live: true }, false);
  try {
    const org = await app.made("A", "lee");
    await app.pays(org, "in_1", { amount: 100, at: ago(OLD), sandbox: true });
    await app.pays(org, "in_2", { amount: 40, at: ago(OLD) });
    assertEquals(await app.stands(), [10, 0, 0, 10]);
  } finally {
    await app.close();
  }
  await assertRejects(() => paid("sqlite", { live: true }), Error, "key is a test one");
});

test("payouts: only platform staff, in person, see and approve them", async () => {
  const app = await paid("sqlite");
  const { dir, made, pays } = app;
  try {
    await pays(await made("A", "lee"), "in_1", { amount: 100, at: ago(OLD) });
    await app.payee();
    const ana = browser(dir);
    await ana.signIn("lee");
    for (
      const [action, input] of [
        ["payout.list", {}],
        ["payout.approve", { month: MONTH, payouts: [{ partner: "lee", amount: 25 }] }],
        ["payout.check", {}],
        ["payout.settle", { partner: "lee", month: MONTH, paid: true }],
        ["payout.send", { payout: `lee:${MONTH}:test` }],
        ["payout.prepare", {}],
        ["partner.standing", { org: app.lees }],
        ["partner.choose", { org: app.lees, plugin: null }],
        ["partner.payee", { org: app.lees, back: "/" }],
      ] as const
    ) {
      const refused = await ana.send("POST", `/api/actions/${action}`, input);
      assert([403, 404].includes(refused.status), `${action}: ${refused.status}`);
    }
    for (const path of ["collections/partnerPayout", "collections/closedOrg"]) {
      const answer = await ana.send("GET", `/api/${path}`);
      assert(answer.status >= 400, `${path}: ${answer.status}`);
    }
    // Trusted code approves no money either: a person does.
    await assertRejects(
      () => dir.call("payout.approve", { month: MONTH, payouts: [{ partner: "lee", amount: 25 }] }),
      Error,
      "staff member approves",
    );
    assertEquals(app.account.payments.size, 0);
  } finally {
    await app.close();
  }
});

test("a partner sees its link, counts and amounts, and nothing of its customers", async () => {
  const app = await paid("sqlite");
  const { dir, orgs, lee, lees, made, pays } = app;
  try {
    const org = await made("Quillfeather", "lee");
    await made("Brindlewood", "lee");
    await pays(org, "in_1", { amount: 100, at: ago(OLD) });
    await pays(org, "in_2", { amount: 40, at: ago(1) });
    const hash = "a".repeat(64);
    await dir.call("pluginVersion.approve", { plugin: "reviews", version: "1.2.0", hash });
    await dir.call("pluginVersion.approve", {
      plugin: "reviews",
      version: "2.0.0",
      hash: "b".repeat(64),
    });
    const mine = (await orgs.get(lees))!;
    const standing = await mine.call<Record<string, unknown>>("partner.mine", {}, { actor: lee });
    assertEquals(standing, {
      name: "lee",
      title: "Lee's studio",
      link: "/join/lee",
      plugins: [
        { name: "reviews", version: "1.2.0", priced: ["1.2.0"] },
        { name: "notes", priced: [] },
      ],
      brought: 2,
      earnings: {
        paying: 1,
        pending: 25,
        held: 10,
        paid: 0,
        hold: HOLD,
        sandbox: true,
        payouts: [],
      },
      payee: { made: false, ready: false },
    });
    assert(!/Quill|Brindle|o-|percent/.test(JSON.stringify(standing)));

    // The plugin its new orgs start with: one approved for it, or the app's.
    const choose = (plugin: string | null, actor = lee) =>
      mine.call("partner.choose", { plugin }, { actor });
    await choose("notes");
    assertEquals((await dir.query<OrgInfo>("org.info", { org }))!.partner?.plugin, "notes");
    await assertRejects(() => choose("other"), Error, "approved");
    await choose(null);
    assertEquals((await dir.query<OrgInfo>("org.info", { org }))!.partner?.plugin, undefined);

    // A member of its org, and staff visiting it, change nothing; a member sees no earnings.
    const bob: Actor = { kind: "person", id: "bob" };
    await mine.call("org.join", { person: "bob" });
    assertEquals(await mine.call("partner.is", {}, { actor: lee }), true);
    assertEquals(await mine.call("partner.is", {}, { actor: bob }), false);
    await assertRejects(() => mine.call("partner.mine", {}, { actor: bob }), Error, "owners");
    await assertRejects(() => choose("notes", bob), Error, "owners");
    const sam: Actor = { kind: "person", id: "sam", staff: true };
    await assertRejects(() => choose("notes", sam), Error, "owners");
    await assertRejects(
      () => mine.call("partner.payee", { country: "US", kind: "company" }, { actor: sam }),
      Error,
      "owners",
    );

    // An org that isn't one has nothing to see; and Lee can't go into one he brought.
    const theirs = (await orgs.get(org))!;
    await theirs.call("org.join", { person: "quill", role: "owner" });
    const quill: Actor = { kind: "person", id: "quill" };
    assertEquals(await theirs.call("partner.is", {}, { actor: quill }), false);
    assertEquals(await theirs.call("partner.mine", {}, { actor: quill }), null);
    const page = browser(dir);
    await page.signIn("lee");
    const entered = await page.send("POST", "/orgs/enter", { org });
    assertEquals(entered.status, 403);
  } finally {
    await app.close();
  }
});

test("a partner earns nothing from an org its own people made by its link", async () => {
  const app = await paid("sqlite");
  const { dir, orgs, lee, lees, pays, stands } = app;
  try {
    // Made by Lee, who belongs to the partner's org; and by somebody who does no more.
    const make = (by: string) =>
      dir.call<{ org: string }>("org.create", { name: by, by, partner: "lee" });
    const { org: own } = await make("lee");
    const { org: other } = await make("ana");
    for (const org of [own, other]) await pays(org, "in_1", { amount: 100, at: ago(OLD) });
    assertEquals(await stands(), [25, 0, 0, 25]);
    // It starts as any other of the partner's does, which is how a partner tries its link.
    const told = async (org: string) => (await dir.query<OrgInfo>("org.info", { org })).partner;
    assertEquals([(await told(own))?.name, (await told(own))?.terms], ["lee", { percent: 0 }]);
    assertEquals((await told(other))?.terms, TERMS);
    const mine = await (await orgs.get(lees))!.call<{ brought: number }>("partner.mine", {}, {
      actor: lee,
    });
    assertEquals(mine.brought, 1);
  } finally {
    await app.close();
  }
});

test("how a partner is paid is typed on Stripe's page: only its account's id is kept", async () => {
  const app = await paid("sqlite");
  const { dir, orgs, lee, lees, account } = app;
  try {
    const mine = (await orgs.get(lees))!;
    const payee = (input: Record<string, unknown> = {}) =>
      mine.call<{ url: string }>("partner.payee", input, { actor: lee });
    await assertRejects(() => payee(), Error, "Say the country");
    assertEquals(await payee({ country: "br", kind: "individual" }), {
      url: "https://connect.stripe.test/acct_1/account_onboarding",
    });
    const [made] = [...account.accounts.values()];
    assertEquals([made.contact_email, made.identity, made.configuration.recipient.capabilities], [
      "lee@example.com",
      { country: "BR", entity_type: "individual" },
      { pix: { requested: true } },
    ]);
    const link = account.asked.at(-1)!.body!.use_case.account_onboarding;
    assertEquals(link.return_url, "https://app.test/org?tab=partner");
    // Again, it's the same account; with its bank's details there, to change them.
    account.fills("acct_1");
    assertEquals(await payee(), { url: "https://connect.stripe.test/acct_1/account_update" });
    assertEquals(account.accounts.size, 1);
    const list = await dir.call<{ partners: Record<string, unknown>[] }>("partner.list", {});
    assert(!JSON.stringify(list).includes("acct_"));
    // Who said where the money goes is on their org's record, without the page that takes it.
    const logged = await app.logged();
    const asked = logged.filter(({ type, data, actor }) =>
      type === "action.started" && data.action === "partner.payee" && actor?.id === "lee"
    );
    assertEquals(asked.map(({ data }) => data.input), [
      {},
      { country: "br", kind: "individual" },
      {},
    ]);
    assert(!JSON.stringify(logged).includes("connect.stripe.test"));
  } finally {
    await app.close();
  }
});
