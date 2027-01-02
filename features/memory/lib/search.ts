/** Finding memories (by meaning and words) and keeping them (updating what they repeat). */
import { type Context, grant, type ReadContext } from "../../../runtime/mod.ts";
import { type ToolContext, usedAt } from "../../chat/contract.ts";
import {
  ALL,
  listOf,
  mustCoverChange,
  mustSee,
  only,
  type Seen,
  spaceAt,
} from "../../spaces/contract.ts";
import type { Memory } from "../collections/memory.ts";
import { settingsOf, vectors } from "./settings.ts";
import { now, overlap, readable, SAME, type Scope, shortId, words } from "./scope.ts";

type Scored = Memory & { _score: number };

/**
 * The memories most relevant to `text`, best first: by meaning (with an
 * embedder) and by shared words; `core` ones only when asked (or those
 * learned since `coreSince`). Several texts (a message and what came before
 * it): each memory scores by the one it's closest to.
 */
export async function search(
  ctx: ReadContext | ToolContext,
  scope: Scope,
  text: string | string[],
  limit: number,
  o: { core?: boolean; coreSince?: string; least?: number } = {},
): Promise<Scored[]> {
  const memories = ctx.db.collection<Memory>("memory");
  const filter = {
    ...readable(scope),
    ...(o.core
      ? {}
      : o.coreSince
      ? { $or: [{ core: { $ne: true } }, { at: { $gte: o.coreSince } }] }
      : { core: { $ne: true } }),
  };
  const texts = [...new Set([text].flat().filter((t) => t.trim()))];
  if (!texts.length) return [];
  const queries = texts.map(words);
  const found = await vectors(ctx, texts, {
    thread: scope.thread,
    ...usedBy(scope.in),
  });
  // Each memory, at its closest: by meaning to any of the texts, plus the words it shares with it.
  const best = new Map<string, Scored>();
  const score = (m: Scored) => {
    const total = m._score + 0.2 * Math.max(...queries.map((q) => overlap(q, m.text)));
    if (total > (best.get(m._id)?._score ?? -Infinity)) best.set(m._id, { ...m, _score: total });
  };
  if (found) {
    const near = await Promise.all(
      found.map((vector) => memories.nearest(vector, { filter, limit: limit * 4 })),
    );
    near.flat().forEach(score);
  } else {
    (await memories.find(filter, { sort: { at: -1 }, limit: 500 }))
      .forEach((m) => score({ ...m, _score: 0 }));
  }
  return [...best.values()]
    .filter((m) => m._score >= (o.least ?? 0) && (found || m._score > 0))
    .sort((a, b) => b._score - a._score)
    .slice(0, limit);
}

/** Where usage says it was: the one space that sees it, or the org. */
const usedBy = (list?: Seen) => usedAt(list && (only(list) ?? ALL));

/**
 * Writes a memory, or updates the one it repeats (as similar as `SAME`, or
 * named by `id`). Returns what it did, in words for the agent.
 */
export async function keep(
  ctx: Pick<Context, "db" | "resources" | "call" | "as" | "actor">,
  entry: {
    text: string;
    about: string;
    core?: boolean;
    by: string;
    source?: Memory["source"];
    /** Where it's learned (`ctx.in`, a message's `in`): whoever sees that sees it. */
    in?: string;
  },
  id?: string,
): Promise<string> {
  const memories = ctx.db.collection<Memory>("memory");
  const list = entry.in ? await listOf(entry.in, ctx.as()) : undefined;
  const [embedding] = await vectors(ctx, [entry.text], {
    ...(entry.source?.thread ? { thread: entry.source.thread } : {}),
    ...usedAt(entry.in),
  }) ?? [];
  const embedded = embedding ? { embedding } : settingsOf(ctx).embedder ? { unembedded: true } : {};
  let existing: Memory | null = id
    ? await memories.findOne({ _id: id, forgotten: { $exists: false } })
    : null;
  if (id && !existing) return `Not remembered: there is no memory ${id}.`;
  if (!existing) {
    existing = embedding
      ? (await memories.nearest(embedding, {
        // The same thing, seen by the same: what's learned here stays here.
        filter: {
          about: entry.about,
          forgotten: { $exists: false },
          ...(list ? { in: list } : {}),
        },
        limit: 1,
      })).find((m) => m._score >= SAME) ?? null
      : await memories.findOne({
        about: entry.about,
        text: entry.text,
        forgotten: { $exists: false },
        ...(list ? { in: list } : {}),
      });
  }
  if (existing) {
    if (
      existing.text === entry.text && (entry.core === undefined || entry.core === existing.core)
    ) {
      return `Already remembered [${existing._id}].`;
    }
    // One more people see than are here: its person says yes first.
    await mustCoverChange(ctx as Context, existing.in ?? [], entry.text);
    const { matchedCount } = await memories.updateOne({ _id: existing._id }, {
      $set: {
        text: entry.text,
        was: existing.text,
        updated: now(),
        ...(entry.core !== undefined ? { core: entry.core } : {}),
        ...embedded,
      },
      // What it said before is no longer what it's found by.
      $unset: embedding ? { unembedded: "" } : { embedding: "" },
    });
    if (!matchedCount) return `Not changed: [${existing._id}] isn't yours to change here.`;
    return `Updated [${existing._id}]; it said: "${existing.text}".`;
  }
  const _id = shortId();
  // What several spaces see is made by who may in each of them, but what's learned where they talk
  // is everyone's there, as what they say is: whoever may write there has it kept.
  const wide = !!entry.in && !spaceAt(entry.in);
  if (wide) await mustSee(ctx as Context, "write", entry.in!, "You can only read here.");
  const kept = wide ? ctx.as(grant("memory.keep")).db.collection<Memory>("memory") : memories;
  await kept.insertOne({
    _id,
    text: entry.text,
    about: entry.about,
    ...(entry.core ? { core: true } : {}),
    by: entry.by,
    ...(entry.source ? { source: entry.source } : {}),
    ...(list ? { in: list } : {}),
    at: now(),
    ...embedded,
  } as Memory);
  if (embedding) {
    // This one's kept: those before it, which words find meanwhile, are tried again with the next.
    await catchUp(ctx).catch((error) =>
      console.error(
        "memory: giving vectors to memories kept without:",
        error instanceof Error ? error.message : error,
      )
    );
  }
  return `Remembered [${_id}].`;
}

/** The most memories given their vectors at once. */
const AT_ONCE = 100;

/** Gives vectors to the memories kept while the org couldn't spend on them, those `ctx` reaches. */
async function catchUp(ctx: Pick<Context, "db" | "resources" | "call">) {
  const memories = ctx.db.collection<Memory>("memory");
  const waiting = await memories.find({ unembedded: true, forgotten: { $exists: false } }, {
    limit: AT_ONCE,
  });
  const found = waiting.length ? await vectors(ctx, waiting.map((m) => m.text)) : undefined;
  for (const [i, embedding] of (found ?? []).entries()) {
    // Unless it changed meanwhile: then it's another text's.
    const { _id, text } = waiting[i];
    await memories.updateOne({ _id, text }, { $set: { embedding }, $unset: { unembedded: "" } });
  }
}
