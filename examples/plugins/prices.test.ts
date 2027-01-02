/**
 * A plugin that charges, whole: installed in a space with a press, its
 * finished cards take from the org's credits, once each, and its agents' AI
 * is as it says; Billing and Usage name it, and only staff see a cost; what
 * its prices read of a workflow isn't taken off without asking; one that nobody
 * approved isn't installed; and another org's credits are its own. On every
 * store. (Each rule of prices alone: runtime/tests/prices.test.ts.)
 */
import { assert, assertAlmostEquals, assertEquals, assertStringIncludes } from "@std/assert";
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Feature,
  grant,
  type Runtime,
  type Store,
  type UsageEntry,
} from "../../runtime/mod.ts";
import type { LlmAdapter } from "../../features/models/contract.ts";
import { usage } from "../../features/usage/mod.ts";
import { credits } from "../../packages/billing/mod.ts";
import { type Install, type Plugin, pluginOf } from "../../packages/plugins/mod.ts";
import { install as installing } from "../../packages/plugins/features/plugins/lib/install.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { sqliteStore } from "../../stores/sql/sqlite/mod.ts";
import { env, tempFile, test, TEST_ACTOR, testWho } from "../../testing/mod.ts";
import { app, features, reviews } from "./app.ts";

const ana: Actor = { kind: "person", id: "ana" };
const bob: Actor = { kind: "person", id: "bob" };
const staff: Actor = { kind: "person", id: "sam", staff: true };

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
/** Two orgs' stores; on PostgreSQL, in the same tables. */
const stores: Record<string, () => Promise<{ orgs: Store[]; done?: () => Promise<void> }>> = {
  memory: () => Promise.resolve({ orgs: [memoryStore(), memoryStore()] }),
  sqlite: async () => ({
    orgs: [
      await sqliteStore({ path: tempFile(".sqlite") }),
      await sqliteStore({ path: tempFile(".sqlite") }),
    ],
  }),
  ...(POSTGRES
    ? {
      postgres: async () => {
        const pool = await postgresPool({ url: POSTGRES });
        const schema = `pp_${crypto.randomUUID().slice(0, 8)}`;
        return {
          orgs: [
            await postgresStore({ pool, schema, tenant: "one" }),
            await postgresStore({ pool, schema, tenant: "two" }),
          ],
          done: () => pool.close(),
        };
      },
    }
    : {}),
};

const DONE = {
  "doc.workflow": "{{workflow.jobs}}",
  "doc.column": "done",
  $or: [{ changed: { $exists: false } }, { changed: "column" }],
};
/** The example's plugin, with a field and prices. */
const priced = (manifest: Record<string, unknown> = {}): Plugin => {
  const [workflow] = reviews.manifest.workflows!;
  return pluginOf({
    ...reviews.files,
    "plugin.json": JSON.stringify({
      ...reviews.manifest,
      workflows: [{ ...workflow, fields: [{ name: "Pages", type: "number" }] }],
      prices: [
        {
          name: "long",
          title: "A long review",
          on: ["card.created", "card.updated"],
          where: { ...DONE, "doc.fields.pages": { $gt: 10 } },
          once: "doc._id",
          price: { $add: [5, { $multiply: ["$doc.fields.pages", 0.4] }] },
        },
        {
          name: "finished",
          title: "A finished review",
          on: ["card.created", "card.updated"],
          where: DONE,
          once: "doc._id",
          cost: 1,
          price: 5,
        },
        { name: "ai", use: { "tags.agent": { $in: "{{agents}}" } }, price: 0 },
      ],
      ...manifest,
    }),
  });
};

const script: LlmAdapter = {
  async *generate() {
    yield { type: "text", text: "done" };
    yield { type: "usage", input: 1_000_000, output: 0 };
  },
};

const business = (given: Plugin = priced()): Feature =>
  defineFeature({
    name: "business",
    adapters: { llm: { script } },
    resources: {
      plugins: { reviews: given },
      provider: { script: { adapter: "script" } },
      cost: { "script/*": { input: 0.8 } },
      price: { "*": { margin: 0.2 } },
      agents: { assistant: { model: "script/m" } },
      billing: { plans: { free: { title: "Free", credits: { once: 100 } } }, budget: null },
    },
    actions: {
      "test.all": {
        record: false,
        input: { type: "object", properties: { collection: { type: "string" } } },
        run: (ctx, { collection }: { collection: string }) =>
          ctx.as(grant("plugins")).db.collection(collection).find({}),
      },
      // A plugin brought from elsewhere: not one the app offers.
      "test.bring": {
        allow: () => true,
        input: { type: "object", properties: {}, additionalProperties: true },
        run: (ctx, { files, space }: { files: Record<string, string>; space: string }) =>
          installing(ctx, pluginOf(files), [space], {}),
      },
    },
  });

const opened = async (store: Store, more: Feature[] = [], given?: Plugin) => {
  const rt = await createRuntime({
    store,
    features: [...features, usage, credits, app, business(given), testWho, ...more],
    warn: false,
  });
  await rt.call("org.join", { person: "ana", role: "owner" });
  await rt.call("org.join", { person: "bob" });
  const { space } = await rt.call<{ space: string }>("space.create", { name: "Launch" }, {
    actor: ana,
  });
  return { rt, space };
};

const installed = async (rt: Runtime, space: string) =>
  await rt.call<Pick<Install, "parts"> & { install: string }>("plugin.install", {
    plugin: "reviews",
    space,
  }, { actor: ana });

type Row = UsageEntry & { _id: string };
const uses = (rt: Runtime) => rt.call<Row[]>("test.all", { collection: "usage" });
type Billing = { balance: number; plugins: Record<string, unknown>[] };
const billing = async (rt: Runtime, actor = ana) => {
  await rt.idle();
  return await rt.call<Billing>("billing.state", {}, { actor });
};
const failed = (work: Promise<unknown>): Promise<Error & { code?: string }> =>
  work.then(() => Promise.reject(new Error("It didn't fail")), (error) => error);

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: a finished card takes credits once, and Billing and Usage say whose it was`, async () => {
    const { orgs, done } = await make();
    const { rt, space } = await opened(orgs[0]);
    const other = await opened(orgs[1]);
    try {
      const { parts, install } = await installed(rt, space);
      const theirs = await installed(other.rt, other.space);
      const workflow = parts.workflows!.jobs;
      const add = async (title: string, more: Record<string, unknown> = {}) =>
        (await rt.call<{ card: string }>("card.create", { workflow, title, ...more }, {
          actor: ana,
        }))
          .card;
      const move = (card: string, column: string) =>
        rt.call("card.move", { card, column }, { actor: ana });

      assertEquals((await billing(rt)).balance, 100);
      const card = await add("One");
      assertEquals((await billing(rt)).balance, 100);
      await move(card, "done");
      assertEquals((await billing(rt)).balance, 95);
      await move(card, "to-do");
      await move(card, "done");
      await rt.call("card.update", { card, title: "First" }, { actor: ana });
      assertEquals((await billing(rt)).balance, 95);
      // A long one: the rule above the general one. And one made there.
      await add("Two", { column: "done", fields: { pages: 12 } });
      assertAlmostEquals((await billing(rt)).balance, 85.2);
      const [third] = await Promise.all([add("Three", { column: "done" }), add("Four")]);

      const state = await billing(rt);
      assertAlmostEquals(state.balance, 80.2);
      assertEquals(
        state.plugins.map(({ price, ...one }) => [Math.round(Number(price) * 100), one]),
        [[1980, {
          plugin: "reviews",
          title: "Reviews",
          counts: [{ of: "card", count: 3 }],
          work: 0,
        }]],
      );
      assertEquals(JSON.stringify(state).includes("cost"), false);

      // On Usage: by plugin, for who runs the org; its cost, for staff alone.
      type Totals = { totals: { key: object; price: number; cost?: number; uses: number }[] };
      const totals = (actor: Actor) =>
        rt.call<Totals>("usage.org", { by: ["category", "tags.plugin"] }, { actor });
      const [seen] = (await totals(ana)).totals;
      assertEquals([seen.key, seen.uses], [{ category: "plugins", "tags.plugin": "reviews" }, 3]);
      assertEquals([seen.cost, (await totals(staff)).totals[0].cost], [undefined, 2]);
      type Activity = { items: { kind: string; uses: number; tags: object }[]; names: object };
      const { items, names } = await rt.call<Activity>("usage.activity", {}, { actor: ana });
      assertEquals(items.map(({ kind, uses, tags }) => [kind, uses, tags]), [
        ["plugin", 3, { plugin: "reviews", space, person: "ana" }],
      ]);
      assertEquals(JSON.stringify(items).includes("cost"), false);
      assertEquals((names as Record<string, object>)["tags.plugin"], {
        reviews: { name: "Reviews" },
      });

      // Given back, it stays charged for: once is once.
      const entry = (await uses(rt)).find((one) => one.price === 5)!;
      assertEquals(entry.rule, `${install}/finished`);
      await rt.call("usage.correct", { entry: entry._id }, { actor: staff });
      assertAlmostEquals((await billing(rt)).balance, 85.2);
      await move(card, "to-do");
      await move(card, "done");
      await move(third, "to-do");
      await move(third, "done");
      assertAlmostEquals((await billing(rt)).balance, 85.2);

      // The other org has a card of its own, whatever happened here.
      assertEquals((await billing(other.rt)).balance, 100);
      await other.rt.call("card.create", {
        workflow: theirs.parts.workflows!.jobs,
        title: "One",
        column: "done",
      }, { actor: ana });
      assertEquals((await billing(other.rt)).balance, 95);
      assertAlmostEquals((await billing(rt)).balance, 85.2);
    } finally {
      await rt.close();
      await other.rt.close();
      await done?.();
    }
  });

  test(`${store}: taken away, it charges nothing; back, nothing twice; the whole org's, each card once`, async () => {
    const { orgs, done } = await make();
    const given = priced({ where: ["org", "space"] });
    const { rt, space } = await opened(orgs[0], [], given);
    const other = await opened(orgs[1], [], given);
    try {
      const call = <R>(action: string, input: object) => rt.call<R>(action, input, { actor: ana });
      const plugin = "reviews";
      const { parts, install } = await installed(rt, space);
      const workflow = parts.workflows!.jobs;
      const add = async (title: string) =>
        (await call<{ card: string }>("card.create", { workflow, title, column: "done" })).card;
      const again = async (card: string) => {
        await call("card.move", { card, column: "to-do" });
        await call("card.move", { card, column: "done" });
      };
      const balance = async () => (await billing(rt)).balance;
      assertEquals(await balance(), 100);
      const first = await add("One");
      assertEquals(await balance(), 95);

      await call("plugin.remove", { plugin, space });
      const between = await add("Two");
      await again(first);
      assertEquals(await balance(), 95);

      // Back: the same workflow, and what it charged for stays charged for.
      await add("Three");
      assertEquals(await balance(), 95, "not on here yet");
      const back = await installed(rt, space);
      assertEquals([back.install, back.parts.workflows!.jobs], [install, workflow]);
      await again(first);
      assertEquals(await balance(), 95);
      await again(between);
      assertEquals(await balance(), 90, "one it never charged for");
      await add("Four");
      assertEquals(await balance(), 85);

      // Another org has none of it.
      for (const collection of ["pluginInstall", "priceRule", "skill", "agent", "workflow"]) {
        assertEquals(await other.rt.call("test.all", { collection }), [], collection);
      }
      // For all spaces, each card is charged for once, in its own.
      const { space: shop } = await call<{ space: string }>("space.create", { name: "Shop" });
      await call("seen.set", { on: "pluginInstall", id: install, in: ["*"] });
      await call("card.create", { workflow, in: [space], title: "Five", column: "done" });
      assertEquals(await balance(), 80);
      const { card } = await call<{ card: string }>("card.create", {
        workflow,
        in: [shop],
        title: "Six",
        column: "done",
      });
      assertEquals(await balance(), 75);
      await again(card);
      await again(first);
      assertEquals(await balance(), 75);
      await rt.idle();
      const paid = (await uses(rt)).filter((one) => one.price === 5);
      assertEquals(
        paid.map((one) => one.tags!.space),
        [space, space, space, space, shop],
      );

      const { plugins } = await other.rt.call<{ plugins: { state: string; in?: string[] }[] }>(
        "plugin.list",
        { space: other.space },
        { actor: ana },
      );
      assertEquals(plugins.map((one) => [one.state, one.in]), [["offered", undefined]]);
    } finally {
      await rt.close();
      await other.rt.close();
      await done?.();
    }
  });

  test(`${store}: a plugin's agents work at its price, and others' at the usual one`, async () => {
    const { orgs, done } = await make();
    const { rt, space } = await opened(orgs[0]);
    try {
      const { parts } = await installed(rt, space);
      const asked = async (agent: string) => {
        await rt.call("agent.update", { agent, model: "script/m" }, { actor: ana }).catch(() => {});
        await rt.call("chat.send", { in: space, text: `@${agent} hello` }, { actor: ana });
        await rt.idle();
      };
      await asked(parts.agents!.reader);
      const own = (await uses(rt)).filter((one) => one.type === "llm");
      assert(own.length > 0);
      for (const one of own) {
        assertEquals([one.tags!.agent, one.price, one.cost, one.tags!.plugin], [
          "reader",
          0,
          0.8,
          "reviews",
        ]);
      }
      assertEquals((await billing(rt)).balance, 100);
      await asked("assistant");
      const all = (await uses(rt)).filter((one) => one.tags?.agent === "assistant");
      assertEquals(all.map((one) => [one.price, one.cost, one.rule]), [[1, 0.8, undefined]]);
      assertEquals((await billing(rt)).balance, 99);
    } finally {
      await rt.close();
      await orgs[1].close();
      await done?.();
    }
  });
}

test("an agent of a space's plugin works at its price there, and at the usual one anywhere else", () =>
  one(async (rt, space) => {
    const { parts } = await installed(rt, space);
    const agent = parts.agents!.reader;
    const { space: other } = await rt.call<{ space: string }>("space.create", { name: "Other" }, {
      actor: ana,
    });
    await rt.call("seen.set", { on: "agent", id: agent, in: [space, other] }, { actor: ana });
    await rt.call("agent.update", { agent, model: "script/m" }, { actor: ana });
    const asked = async (where: string) => {
      const before = new Set((await uses(rt)).map((use) => use._id));
      await rt.call("chat.send", { in: where, text: `@${agent} hello` }, { actor: ana });
      await rt.idle();
      return (await uses(rt)).filter((use) => use.type === "llm" && !before.has(use._id))
        .map((use) => [use.tags!.space === where, use.tags!.agent, use.price, use.cost]);
    };
    assertEquals(await asked(space), [[true, agent, 0, 0.8]]);
    assertEquals((await billing(rt)).balance, 100);
    assertEquals(await asked(other), [[true, agent, 1, 0.8]]);
    assertEquals((await billing(rt)).balance, 99);
    // The same is said before a call. One that names no space is charged: it isn't the plugin's.
    const charged = async (tags: Record<string, string>) =>
      (await rt.call<{ charged: boolean }>("usage.charged", {
        type: "llm",
        subject: "script/m",
        tags,
      })).charged;
    assertEquals(await charged({ agent, space }), false);
    assertEquals(await charged({ agent, space: other }), true);
    assertEquals(await charged({ agent }), true);
    assertEquals(await charged({ agent: "assistant", space }), true);
  }));

const one = async (
  fn: (rt: Runtime, space: string) => Promise<void>,
  more: Feature[] = [],
  given?: Plugin,
) => {
  const { rt, space } = await opened(memoryStore(), more, given);
  try {
    await fn(rt, space);
  } finally {
    await rt.close();
  }
};

test("a column or a field a price reads isn't taken off its workflow without asking", async () => {
  await one(async (rt, space) => {
    const { parts } = await installed(rt, space);
    const workflow = parts.workflows!.jobs;
    type Workflow = {
      _id: string;
      columns: { id: string; name: string }[];
      fields: { id: string }[];
    };
    const now = async () =>
      (await rt.call<Workflow[]>("test.all", { collection: "workflow" })).find((b) =>
        b._id === workflow
      )!;
    const { columns, fields } = await now();
    const without = async (change: Record<string, unknown>) =>
      await failed(rt.call("workflow.update", { workflow, ...change }, { actor: ana }));
    const column = await without({ columns: columns.filter((c) => c.id !== "done") });
    assertEquals(column.code, "in_use");
    assertStringIncludes(column.message, "“Done” is used by the prices of “Reviews”.");
    const field = await without({ fields: fields.filter((f) => f.id !== "pages") });
    assertStringIncludes(field.message, "“Pages” is used by the prices of “Reviews”.");
    // One no price reads goes; and that one too, once they say so.
    const rest = columns.filter((c) => c.id !== "reading");
    await rt.call("workflow.update", { workflow, columns: rest }, { actor: ana });
    await rt.call("workflow.update", { workflow, fields: [], confirm: true }, { actor: ana });
    // Its cards go on, and nobody is charged by what isn't there.
    await rt.call("card.create", { workflow, title: "One", column: "done" }, { actor: ana });
    assertEquals((await uses(rt)).map((use) => use.price), [5]);
  });
});

test("a plugin with prices nobody approved isn't installed, and changes nothing", async () => {
  const theirs = priced({ version: "2.0.0" });
  const asked: Record<string, unknown>[] = [];
  let says: () => boolean = () => false;
  const directory = defineFeature({
    name: "platform",
    resources: {
      directory: {
        pluginApproved: (version: Record<string, unknown>) => {
          asked.push(version);
          return says();
        },
      },
    },
  });
  await one(async (rt, space) => {
    const bring = (files: Record<string, string>) =>
      rt.call<Install>("test.bring", { files, space }, { actor: ana });
    const refused = async (files = theirs.files) => {
      const { message } = await failed(bring(files));
      assertStringIncludes(
        message,
        "plugin.json: prices: the prices of this version aren't approved",
      );
      for (const collection of ["pluginInstall", "priceRule", "workflow", "agent"]) {
        assertEquals(await rt.call("test.all", { collection }), [], collection);
      }
    };
    await refused();
    // Nobody to ask, or who can't say: no.
    says = () => {
      throw new Error("the platform is away");
    };
    await refused();
    // The app's own name isn't enough: its files are what's offered.
    says = () => false;
    await refused(priced({ description: "Another" }).files);
    assertEquals([asked[0].plugin, asked[0].version], ["reviews", "2.0.0"]);

    // Approved, by the hash of its files, it is; and one without prices needs nobody's yes.
    says = () => true;
    assertEquals((await bring(theirs.files)).state, "installed");
    assertEquals((await rt.call<unknown[]>("test.all", { collection: "priceRule" })).length, 3);
  }, [directory]);
  await one(async (rt, space) => {
    const plain = priced({ version: "3.0.0", prices: undefined });
    const { state } = await rt.call<Install>("test.bring", { files: plain.files, space }, {
      actor: ana,
    });
    assertEquals(state, "installed");
  });
});

test("nobody writes a plugin's prices, or reads what they cost: not REST, not another's Action", async () => {
  await one(async (rt, space) => {
    await installed(rt, space);
    const outside = (method: string, path: string, actor: Actor, body?: unknown) =>
      rt.fetch(
        new Request(`http://localhost/api/${path}`, {
          method,
          ...(body ? { body: JSON.stringify(body) } : {}),
          headers: { "content-type": "application/json", [TEST_ACTOR]: JSON.stringify(actor) },
        }),
      );
    const rules = await rt.call<{ _id: string; install: string }[]>("test.all", {
      collection: "priceRule",
    });
    const id = encodeURIComponent(rules[0]._id);
    const rule = { plugin: "x", install: "x", order: 0, installedAt: "", use: {}, price: 0 };
    for (const actor of [ana, bob, staff]) {
      for (
        const [method, path, body] of [
          ["GET", "collections/priceRule"],
          ["GET", `collections/priceRule/${id}`],
          ["POST", "collections/priceRule", rule],
          ["PATCH", `collections/priceRule/${id}`, { price: 0 }],
          ["DELETE", `collections/priceRule/${id}`],
        ] as [string, string, unknown?][]
      ) {
        const { status } = await outside(method, path, actor, body);
        assert(status === 403 || status === 404, `${method} ${path} as ${actor.id}: ${status}`);
      }
    }
    assertEquals(await rt.call("test.all", { collection: "priceRule" }), rules);
    // Nor what the install keeps of them: a hash of a price is as good as the price, tried enough.
    const kept = await outside(
      "GET",
      `collections/pluginInstall/${encodeURIComponent(rules[0].install)}`,
      ana,
    ).then((answer) => answer.json());
    assertEquals(kept.plugin, "reviews");
    for (const field of ["agreed", "hashes", "said"]) assertEquals(kept[field], undefined);
    // How the prices went is staff's to see.
    assertEquals((await failed(rt.call("usage.prices", {}, { actor: ana }))).code, "forbidden");
  });
});

test("staff see charges that couldn't be worked out, and prices of two plugins on one thing", async () => {
  const paged = priced({
    prices: [{
      name: "page",
      on: "card.created",
      where: { "doc.workflow": "{{workflow.jobs}}" },
      price: { $multiply: ["$doc.fields.pages", 0.4] },
    }],
  });
  await one(
    async (rt, space) => {
      // The org's plan starts, the first time anyone looks.
      assertEquals((await billing(rt)).plugins, []);
      const { parts, install } = await installed(rt, space);
      const workflow = parts.workflows!.jobs;
      const add = (more = {}) =>
        rt.call("card.create", { workflow, title: "One", ...more }, { actor: ana });
      await add();
      // Another plugin's rule, on the same workflow.
      await rt.call("test.rule", {
        _id: "later@x/any",
        plugin: "later",
        install: "later@x",
        order: 0,
        installedAt: "9999-01-01T00:00:00.000Z",
        on: "card.created",
        price: 1,
      });
      await add({ fields: { pages: 10 } });
      const { unpriced, clashes } = await rt.call<Record<string, Record<string, unknown>[]>>(
        "usage.prices",
        {},
        { actor: staff },
      );
      const said = (rows: Record<string, unknown>[]) => rows.map(({ last: _, ...row }) => row);
      assertEquals(said(unpriced), [{ rule: `${install}/page`, plugin: "reviews", uses: 1 }]);
      assertEquals(said(clashes), [
        { rule: `${install}/page`, plugin: "reviews", with: ["later@x/any"], uses: 1 },
      ]);
      const state = await billing(rt);
      assertEquals([state.balance, state.plugins[0].counts], [96, [{ of: "card", count: 1 }]]);
    },
    [defineFeature({
      name: "rules",
      actions: {
        "test.rule": {
          input: { type: "object", properties: {}, additionalProperties: true },
          run: (ctx, rule: Record<string, unknown>) =>
            ctx.as(grant("plugins")).db.collection("priceRule").insertOne(rule),
        },
      },
    })],
    paged,
  );
});
