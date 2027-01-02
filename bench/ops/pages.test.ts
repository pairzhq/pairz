/**
 * What a turn reads of the database doesn't grow with its conversation, nor
 * what a workflow's page reads with its finished cards: a page is what
 * PostgreSQL reads at a time (8 kB), and a turn reads as many in a channel
 * of 20,000 messages as in one of 1,000, another agent's steps among them or
 * not. Documents are found through indexes by their fields, and PostgreSQL
 * uses those only while it knows how many documents a value holds: a test
 * that fails here found a read that goes through a whole conversation, or
 * every card of a workflow, which takes the database down as they grow.
 *
 * SQLite doesn't say what a read took: there a turn takes 50 ms at 1,000 messages and at 270,000
 * (rc.128: 51 and 400 ms).
 *
 * Measured 2026-12-30, in pages:
 *
 *                                                 1.0.0-rc.128    since
 *   a turn, at 1,000 / 20,000 messages            299 / 3,121     92 / 92
 *   what was charged, after 10 / 200 days of 100  44 / 709        14 / 48
 *
 * Measured 2027-01-01, in pages, with 1,000 / 20,000 finished cards in a workflow:
 *
 *                                                 1.0.0-rc.132    since
 *   its cards, on its page                        87 / 1,709      24 / 30
 *   finishing one more                            139 / 1,739     56 / 58
 *   a turn in its space                           180 / 1,753     88 / 105
 *
 * Measured 2027-01-01, in pages, with 1,000 / 20,000 documents, each naming the spaces that see it:
 *
 *                                                 1.0.0-rc.134    since
 *   the latest 50 a space sees                    120 / 2,231     182 / 187
 *
 * Measured 2027-01-02, in pages, once a card says every space that sees it: a workflow of one space
 * with 1,000 / 20,000 finished cards, and one that ten spaces see with 10,000 / 50,000 cards:
 *
 *   one space's: its cards, on its page           376 / 370
 *     finishing one more                          73 / 73
 *     a turn in its space                         117 / 115
 *   ten spaces': its cards, in one of them        436 / 575
 *     all of them, in the org                     46 / 53
 *     those someone of one space sees there       432 / 577
 *     finishing one                               74 / 87
 *     choosing a card: the latest                 135 / 181
 *     by a title few have (it looks in them all)  3,251 / 21,222
 *
 * (Choosing one of 20,000 by its title took at most 71 ms the first time, PostgreSQL 16.)
 *
 * Measured 2027-01-02, in pages, for what the Documents page reads (who may do what with each, and
 * the spaces its reader is in, counted), with 1,000 / 50,000 documents of 20 spaces:
 *
 *   a space's latest 50                           679 / 888
 *   the org's, for someone in three spaces        825 / 1,081
 *   the org's, for who runs it                    37 / 47
 *
 * Measured 2027-01-02, in pages (PostgreSQL 16), what people and agents read most in one space, with
 * 1,000 / 20,000 of each (messages, finished cards, chats, documents). A list costs about three
 * pages more for each document shown, and no more as the rest grow:
 *
 *                                                 1.0.0-rc.134    since
 *   a turn                                        104 / 104       129 / 132
 *   a turn beside a workflow                      85 / 91         103 / 103
 *   a workflow's cards, on its page               24 / 24         377 / 355
 *   finishing one more                            56 / 57         73 / 73
 *   the latest 20 chats                           34 / 4          140 / 141
 *   its documents (rc.134 read them all)          251 / too many  333 / 334
 */
import { assert, assertEquals } from "@std/assert";
import type { Outline } from "../../features/history/mod.ts";
import {
  type Actor,
  defineFeature,
  type Doc,
  type Runtime,
  type Store,
  type ViewContext,
} from "../../runtime/mod.ts";
import { type PostgresPool, postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { env, test } from "../../testing/mod.ts";
import { documents, workflows } from "../../packages/work/mod.ts";
import type { Card, Workflow } from "../../packages/work/contract.ts";
import { cardReads } from "../../packages/work/features/workflows/lib/cards.ts";
import { seenIn } from "../../features/spaces/contract.ts";
import { ana, start } from "./app.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const databases = { pglite: ":memory:", ...(POSTGRES ? { postgres: POSTGRES } : {}) };

type Node = Record<string, unknown>;
type Plan = { Plan: { "Shared Hit Blocks": number; "Shared Read Blocks": number } };

/** A pool that asks PostgreSQL what each of its reads costs, as it's run, in transactions too. */
function counting(pool: PostgresPool) {
  const seen = { pages: 0 };
  const on = <D extends Pick<PostgresPool["reads"], "query">>(db: D): D =>
    new Proxy(db, {
      get(target, key) {
        const value: unknown = Reflect.get(target, key, target);
        if (key === "transaction") {
          return (work: (tx: D) => unknown, ...more: unknown[]) =>
            Reflect.apply(value as CallableFunction, target, [(tx: D) => work(on(tx)), ...more]);
        }
        if (key !== "query") return typeof value === "function" ? value.bind(target) : value;
        return async (sql: string, params?: unknown[]) => {
          if (/^\s*SELECT\b/i.test(sql)) {
            const { rows } = await target.query(
              `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) ${sql}`,
              params,
            );
            const said = Object.values(rows[0] as Node)[0];
            const [{ Plan }] = (typeof said === "string" ? JSON.parse(said) : said) as Plan[];
            seen.pages += Plan["Shared Hit Blocks"] + Plan["Shared Read Blocks"];
          }
          return await target.query(sql, params);
        };
      },
    });
  return { seen, pool: { ...pool, reads: on(pool.reads), writes: on(pool.writes) } };
}

/** A database of its own, in a schema that goes with it. */
async function within<T>(
  url: string,
  work: (base: PostgresPool, schema: string) => Promise<T>,
): Promise<T> {
  const base = await postgresPool({ url, writes: 3, reads: 3 });
  const schema = `t_${crypto.randomUUID().replaceAll("-", "").slice(0, 12)}`;
  try {
    return await work(base, schema);
  } finally {
    await base.writes.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await base.close();
  }
}

/**
 * A channel of `n` messages, summarized but its latest, one in three a step of another agent's (its
 * latest are all steps). The app's closed.
 */
async function channel(open: () => Promise<Store>, n: number): Promise<string> {
  const first = await start([], open());
  const { thread } = await first.runtime.call<{ thread: string }>("chat.send", {
    text: "hello",
    in: first.space,
  }, { actor: ana });
  await first.runtime.idle();
  await first.runtime.close();
  const store = await open();
  const { epoch } = await store.open();
  const at = (k: number) => new Date(Date.now() - (n - k) * 1_000).toISOString();
  for (let from = 0; from < n; from += 1_000) {
    await store.transaction(epoch, async (tx) => {
      await tx.insert(
        "message",
        Array.from({ length: Math.min(1_000, n - from) }, (_, i) => {
          const k = from + i;
          const step = k % 3 === 0 || k > n * 0.9;
          const [who, to] = step ? ["worker", []] : k % 2 ? ["assistant", ["ana"]] : ["ana", []];
          return {
            _id: `old-${k}`,
            thread,
            in: first.space,
            from: who,
            to,
            text: `${k}: ${crypto.randomUUID().repeat(step ? 100 : 6)}`,
            ...(step
              ? { private: true, toolCalls: [], turn: `run-${k}` }
              : k % 2
              ? { replyTo: `old-${k - 1}`, hops: 1, turn: `run-${k}` }
              : {}),
            at: at(k),
          };
        }),
      );
      if (from) return;
      await tx.update("outline", { _id: thread }, {
        $set: { boundary: n - 60, count: n, since: at(n - 60) } satisfies Partial<Outline>,
      });
    });
  }
  await store.close();
  return thread;
}

/** The pages a turn reads in a channel of `n` messages. */
const turn = (url: string, n: number) =>
  within(url, async (base, schema) => {
    const thread = await channel(() => postgresStore({ pool: base, schema }), n);
    await base.writes.query(`ANALYZE "${schema}".nodes`);
    const { seen, pool } = counting(base);
    const { runtime } = await start([], postgresStore({ pool, schema }));
    await runtime.idle();
    seen.pages = 0;
    await runtime.call("chat.send", { thread, text: "and now?" }, { actor: ana });
    await runtime.idle();
    await runtime.close();
    return seen.pages;
  });

/**
 * The pages it takes to add up what was charged since an afternoon long ago (as a credit check
 * does when an org opens), after `days` of 100 uses, each closed.
 */
const charged = (url: string, days: number) =>
  within(url, async (base, schema) => {
    const { seen, pool } = counting(base);
    const { runtime } = await start([], postgresStore({ pool, schema }));
    await base.writes.query(
      `INSERT INTO "${schema}".events (tenant, seq, id, type, data, at, usage) SELECT '', ` +
        `1000000 + k, 'use-' || k, 'worked', '{}', t, jsonb_build_array(jsonb_build_object(` +
        `'type', 'llm', 'subject', 'm', 'quantities', '{"input": 1}'::jsonb, 'price', 1, 'cost', ` +
        `1, 'at', t)) FROM (SELECT k, to_char((now() AT TIME ZONE 'UTC')::date - ${days} + k * ` +
        `interval '864 seconds', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS t FROM generate_series(0, ` +
        `${days * 100}) k) u`,
    );
    await runtime.call("usage.close", {});
    await base.writes.query(`ANALYZE "${schema}".events`);
    const first = new Date(Date.now() - days * 86_400_000).toISOString().slice(0, 10);
    seen.pages = 0;
    const [{ price }] = await runtime.query<{ price: number }[]>("usage.totals", {
      filter: { at: { $gte: `${first}T12:00:00.000Z` } },
      units: [],
    });
    assertEquals(price, days * 100 - 49);
    await runtime.close();
    return seen.pages;
  });

/** What a workflow's page reads of its cards, where it's looked at from (a space, or `*`). */
const cards = (item: { _id: string; from: string }, ctx: ViewContext) => {
  const workflow = ctx.db.collection<Workflow>("workflow").findOne({ _id: item._id }).value;
  return workflow &&
    cardReads(workflow, { in: seenIn(item.from) }).map((r) =>
      ctx.db.collection<Card>("card").find(r.filter, r.options).value?.length
    );
};

/**
 * The pages it takes to show a workflow with `n` finished cards, to finish one more, and for a turn
 * in its space, whose agents know what's under way on it.
 */
const workflow = (url: string, n: number) =>
  within(url, async (base, schema) => {
    const features = [workflows, defineFeature({ name: "page", views: { cards } })];
    const first = await start(features, postgresStore({ pool: base, schema }));
    const as = { actor: ana };
    const made = await first.runtime.call<{ workflow: string }>(
      "workflow.create",
      { in: first.space, name: "Plan" },
      as,
    );
    const { card } = await first.runtime.call<{ card: string }>(
      "card.create",
      { workflow: made.workflow, title: "One more" },
      as,
    );
    await first.runtime.close();
    const store = await postgresStore({ pool: base, schema });
    const { epoch } = await store.open();
    for (let from = 0; from < n; from += 1_000) {
      await store.transaction(epoch, async (tx) => {
        await tx.insert(
          "card",
          Array.from({ length: Math.min(1_000, n - from) }, (_, i) => {
            const at = new Date(Date.now() - (n - from - i) * 60_000).toISOString();
            return {
              _id: `old-${from + i}`,
              in: [first.space],
              own: [first.space],
              workflow: made.workflow,
              column: "done",
              order: (from + i + 1) * 1_024,
              title: `Card ${from + i}`,
              description: crypto.randomUUID().repeat(10),
              at,
              updated: at,
            };
          }),
        );
      });
    }
    await store.close();
    await base.writes.query(`ANALYZE "${schema}".nodes`);
    const { seen, pool } = counting(base);
    const { runtime } = await start(features, postgresStore({ pool, schema }));
    await runtime.idle();
    seen.pages = 0;
    const page = runtime.observe("cards", { _id: made.workflow, from: first.space }, as);
    assertEquals((await page.ready).status, "ready");
    page.close();
    const shown = seen.pages;
    seen.pages = 0;
    await runtime.call("card.move", { card, column: "done" }, as);
    const moved = seen.pages;
    seen.pages = 0;
    await runtime.call("chat.send", { in: first.space, text: "how is it going?" }, as);
    await runtime.idle();
    const turn = seen.pages;
    await runtime.close();
    return { shown, moved, turn };
  });

/**
 * The pages a workflow that ten spaces see takes, with `n` cards (20 of each space's under way, the
 * rest finished): its board in one space, all of it in the org, what someone of one space sees of
 * it there, finishing a card, and choosing a card to point to, the latest first or by its title.
 */
const sharedWorkflow = (url: string, n: number) =>
  within(url, async (base, schema) => {
    const features = [workflows, defineFeature({ name: "page", views: { cards } })];
    const first = await start(features, postgresStore({ pool: base, schema }));
    const { workflow } = await first.runtime.call<{ workflow: string }>(
      "workflow.create",
      { in: first.space, name: "Delivery" },
      { actor: ana },
    );
    await first.runtime.close();
    const spaces = Array.from({ length: 10 }, (_, i) => `space-${i}`);
    const one = { actor: { kind: "person" as const, id: "one" } };
    const store = await postgresStore({ pool: base, schema });
    const { epoch } = await store.open();
    const member = (space: string, who: string, role: string) => ({
      _id: `${space}|person:${who}`,
      space,
      member: `person:${who}`,
      role,
    });
    await store.transaction(epoch, async (tx) => {
      await tx.insert("space", spaces.map((_id) => ({ _id, name: _id, kind: "shared" })));
      await tx.insert("member", [
        member("*", "ana", "owner"),
        member("*", "one", "member"),
        member("space-3", "one", "editor"),
      ]);
      await tx.update("workflow", { _id: workflow }, { $set: { in: spaces } });
    });
    for (let from = 0; from < n; from += 1_000) {
      await store.transaction(epoch, (tx) =>
        tx.insert(
          "card",
          Array.from({ length: 1_000 }, (_, i) => {
            const k = from + i;
            const own = k % 50 ? [spaces[k % 10]] : [spaces[k % 10], "space-9"];
            const at = new Date(1.8e12 + k * 60_000).toISOString();
            return {
              _id: `card-${k}`,
              in: own,
              own,
              workflow,
              column: k < 200 ? k % 2 ? "doing" : "backlog" : "done",
              order: (k + 1) * 1_024,
              title: `Card ${k} ${crypto.randomUUID().slice(0, 8)}`,
              description: crypto.randomUUID().repeat(10),
              at,
            };
          }),
        ));
    }
    await store.close();
    await base.writes.query(`ANALYZE "${schema}".nodes`);
    const { seen, pool } = counting(base);
    const { runtime } = await start(features, postgresStore({ pool, schema }));
    await runtime.idle();
    const reads = async (work: () => Promise<unknown>) => {
      seen.pages = 0;
      await work();
      return seen.pages;
    };
    const board = (from: string, as: { actor: Actor }, count: number) =>
      reads(async () => {
        const page = runtime.observe("cards", { _id: workflow, from }, as);
        const out = await page.ready as { value: number[] };
        assertEquals(out.value.reduce((all, one) => all + one, 0), count);
        page.close();
      });
    const found = {
      space: await board("space-3", one, 20 + 51),
      org: await board("*", { actor: ana }, 200 + 51),
      member: await board("*", one, 20 + 51),
      finished: await reads(() =>
        runtime.call("card.move", { card: "card-3", column: "done" }, one)
      ),
      latest: await reads(() => runtime.query("card.find", {}, one)),
      titled: await reads(() => runtime.query("card.find", { typed: `card ${n - 7}` }, one)),
    };
    await runtime.close();
    return found;
  });

/** The pages it takes to find the latest 50 of `n` documents that one of 20 spaces sees. */
const seen = (url: string, n: number) =>
  within(url, async (base, schema) => {
    const { seen, pool } = counting(base);
    const store = await postgresStore({ pool, schema });
    const { epoch } = await store.open();
    const string = { type: "string" as const };
    await store.index({
      note: [{ fields: [{ path: "in", ...string, list: true }, { path: "at", ...string }] }],
    });
    for (let from = 0; from < n; from += 1_000) {
      await store.transaction(epoch, (tx) =>
        tx.insert(
          "note",
          Array.from({ length: 1_000 }, (_, i) => ({
            _id: `note-${from + i}`,
            in: i % 5 ? [`space-${i % 19}`, `space-${i % 7}`] : ["*"],
            at: new Date(1.8e12 + (from + i) * 60_000).toISOString(),
            text: crypto.randomUUID().repeat(20),
          })),
        ));
    }
    await base.writes.query(`ANALYZE "${schema}".nodes`);
    seen.pages = 0;
    const filter = { in: { $in: ["space-18", "*"] } };
    assertEquals((await store.find("note", filter, { sort: { at: -1 }, limit: 50 })).length, 50);
    await store.close();
    return seen.pages;
  });

/** Documents of the person's spaces, as stored: 1,000 a commit. */
async function put(
  open: () => Promise<Store>,
  collection: string,
  n: number,
  doc: (k: number) => Doc,
) {
  const store = await open();
  const { epoch } = await store.open();
  for (let from = 0; from < n; from += 1_000) {
    const docs = Array.from({ length: Math.min(1_000, n - from) }, (_, i) => doc(from + i));
    await store.transaction(epoch, (tx) => tx.insert(collection, docs));
  }
  await store.close();
}

/** Twenty spaces; Ana runs the org, and Bob is in three of them. */
async function spaces20(runtime: Runtime) {
  await runtime.call("put", {
    docs: [
      ...Array.from(
        { length: 20 },
        (_, i) => ["space", { _id: `space-${i}`, name: `${i}`, kind: "shared" }],
      ),
      ["member", { _id: "*|person:ana", space: "*", member: "person:ana", role: "owner" }],
      ["member", { _id: "*|person:bob", space: "*", member: "person:bob", role: "member" }],
      ...[3, 7, 18].map((i) => ["member", {
        _id: `space-${i}|person:bob`,
        space: `space-${i}`,
        member: "person:bob",
        role: "editor",
      }]),
    ],
  });
}

const putting = defineFeature({
  name: "putting",
  actions: {
    put: {
      run: async (ctx, { docs }: { docs: [string, Doc][] }) => {
        for (const [on, doc] of docs) await ctx.as().db.collection(on).insertOne(doc);
      },
    },
  },
});

/** One list in ten is all spaces', one of all but one, one of two spaces; the rest are one's. */
const seenBy = (k: number) =>
  k % 10 === 0
    ? ["*"]
    : k % 10 === 1
    ? ["*", "-", "-space-18"]
    : k % 10 === 2
    ? [`space-${k % 19}`, "space-19"]
    : [`space-${k % 20}`];

/** The pages it takes to list the latest 50 of `n` documents: a space's, the org's, and search. */
const documentsOf = (url: string, n: number) =>
  within(url, async (base, schema) => {
    const features = [documents, putting];
    const first = await start(features, postgresStore({ pool: base, schema }));
    await spaces20(first.runtime);
    await first.runtime.close();
    await put(() => postgresStore({ pool: base, schema }), "document", n, (k) => {
      const at = new Date(1.7e12 + k * 60_000).toISOString();
      return {
        _id: `doc-${k}`,
        in: seenBy(k),
        title: `Document ${k}`,
        text: crypto.randomUUID().repeat(40),
        version: 1,
        bytes: 1_440,
        by: "person:ana",
        at,
        savedBy: "person:ana",
        savedAt: at,
      };
    });
    await base.writes.query(`ANALYZE "${schema}".nodes`);
    const { seen, pool } = counting(base);
    const { runtime } = await start(features, postgresStore({ pool, schema }));
    await runtime.idle();
    const pages: Record<string, number> = {};
    for (
      const [what, who, asked] of [
        ["space", "bob", { in: "space-18", limit: 50 }],
        ["org, member", "bob", { in: "*", limit: 50 }],
        ["org, owner", "ana", { in: "*", limit: 50 }],
      ] as const
    ) {
      seen.pages = 0;
      const found = await runtime.query<unknown[]>("document.list", asked, {
        actor: { kind: "person", id: who },
      });
      assertEquals(found.length, 50, what);
      pages[what] = seen.pages;
    }
    await runtime.close();
    return pages;
  });

for (const [name, url] of Object.entries(databases)) {
  test(`${name}: what a space sees is found as quickly among many documents as among few`, async () => {
    const [few, many] = [await seen(url, 1_000), await seen(url, 20_000)];
    assert(many < few * 1.5, `${many} pages at 20,000 documents, ${few} at 1,000`);
  });

  test(`${name}: a page of documents reads as much among many as among few`, async () => {
    const [few, many] = [await documentsOf(url, 1_000), await documentsOf(url, 20_000)];
    for (const [what, pages] of Object.entries(few)) {
      assert(
        many[what] < pages * 1.5,
        `${what}: ${many[what]} at 20,000 documents, ${pages} at 1,000`,
      );
    }
  });

  test(`${name}: a turn reads as much of the database in a long channel as in a short one`, async () => {
    const [short, long] = [await turn(url, 1_000), await turn(url, 20_000)];
    assert(long < short * 1.5, `${long} pages at 20,000 messages, ${short} at 1,000`);
  });

  test(`${name}: a workflow reads as much after many finished cards as after few`, async () => {
    const [few, many] = [await workflow(url, 1_000), await workflow(url, 20_000)];
    for (const what of ["shown", "moved", "turn"] as const) {
      assert(
        many[what] < few[what] * 1.5,
        `${what}: ${many[what]} pages at 20,000 cards, ${few[what]} at 1,000`,
      );
    }
  });

  test(`${name}: a workflow ten spaces see reads as much among many cards as among few`, async () => {
    const [few, many] = [await sharedWorkflow(url, 10_000), await sharedWorkflow(url, 50_000)];
    for (const what of ["space", "org", "member", "finished", "latest"] as const) {
      assert(
        many[what] < few[what] * 1.5,
        `${what}: ${many[what]} pages at 50,000 cards, ${few[what]} at 10,000`,
      );
    }
  });

  test(`${name}: what was charged reads as much after many days as after few`, async () => {
    const [short, long] = [await charged(url, 10), await charged(url, 200)];
    // A day's totals are a row or so each.
    assert(long < short + 200, `${long} pages after 200 days, ${short} after 10`);
  });
}
