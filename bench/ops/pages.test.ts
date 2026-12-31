/**
 * What a turn reads of the database doesn't grow with its conversation: a
 * page is what PostgreSQL reads at a time (8 kB), and a turn reads as many
 * in a channel of 20,000 messages as in one of 1,000, another agent's steps
 * among them or not. Its messages are found through indexes by their fields,
 * and PostgreSQL uses those only while it knows how many documents a value
 * holds: a test that fails here found a read that goes through a whole
 * conversation, which takes the database down as conversations grow.
 *
 * SQLite doesn't say what a read took: there a turn takes 50 ms at 1,000 messages and at 270,000
 * (rc.128: 51 and 400 ms).
 *
 * Measured 2026-12-30, in pages:
 *
 *                                                 1.0.0-rc.128    since
 *   a turn, at 1,000 / 20,000 messages            299 / 3,121     92 / 92
 *   what was charged, after 10 / 200 days of 100  44 / 709        14 / 48
 */
import { assert, assertEquals } from "@std/assert";
import type { Outline } from "../../features/history/mod.ts";
import type { Store } from "../../runtime/mod.ts";
import { type PostgresPool, postgresPool, postgresStore } from "../../stores/sql/postgres/mod.ts";
import { env, test } from "../../testing/mod.ts";
import { ana, start } from "./app.ts";

const POSTGRES = env("PAIRZ_TEST_POSTGRES_URL");
const databases = { pglite: ":memory:", ...(POSTGRES ? { postgres: POSTGRES } : {}) };

type Node = Record<string, unknown>;
type Plan = { Plan: { "Shared Hit Blocks": number; "Shared Read Blocks": number } };

/** A pool that asks PostgreSQL what each of its reads costs, as it's run. */
function counting(pool: PostgresPool) {
  const seen = { pages: 0 };
  const on = (db: PostgresPool["reads"]) =>
    new Proxy(db, {
      get(target, key) {
        const value = Reflect.get(target, key, target);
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

for (const [name, url] of Object.entries(databases)) {
  test(`${name}: a turn reads as much of the database in a long channel as in a short one`, async () => {
    const [short, long] = [await turn(url, 1_000), await turn(url, 20_000)];
    assert(long < short * 1.5, `${long} pages at 20,000 messages, ${short} at 1,000`);
  });

  test(`${name}: what was charged reads as much after many days as after few`, async () => {
    const [short, long] = [await charged(url, 10), await charged(url, 200)];
    // A day's totals are a row or so each.
    assert(long < short + 200, `${long} pages after 200 days, ${short} after 10`);
  });
}
