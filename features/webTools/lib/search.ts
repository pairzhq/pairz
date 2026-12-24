/**
 * Searching, its use told like a model call's: the listeners of `modelUse`
 * may refuse it first (a budget spent), then the `spending` check, and what
 * it used (one `search` query) is priced from the app's `cost` and `price`
 * resources by subject (`"serper": { queries: 0.001, per: 1 }`), and tagged as
 * its agent's model calls are, its turn included (`tags`).
 */
import type { Context } from "../../../runtime/mod.ts";
import { refused } from "./refused.ts";
import { mayUse, unasked, used } from "../../models/contract.ts";
import type { SearchAdapter, SearchResult } from "../contract.ts";
import { settingsOf } from "./settings.ts";

export type Ask = { query: string; count?: number; language?: string; country?: string };

export async function search(
  ctx: Context,
  ask: Ask,
  whose: Record<string, string> = {},
): Promise<SearchResult[]> {
  const s = settingsOf(ctx);
  const query = ask.query.trim();
  if (!query) throw refused("invalid", "A search needs a query");
  const adapter = ctx.adapters.search?.[s.search.adapter] as SearchAdapter | undefined;
  if (!adapter) throw refused("invalid", `No search adapter "${s.search.adapter}"`);
  const subject = adapter.subject ?? s.search.adapter;

  const tags = { ...whose, purpose: "search" };
  await mayUse(ctx, { type: "search", subject, tags });
  const spending = ctx.resources.spending as { check?: string } | undefined;
  if (spending?.check) {
    const verdict = await ctx.as().call<{ ok: boolean; why?: string; message?: string }>(
      spending.check,
      { purpose: "search" },
    );
    if (!verdict.ok) {
      throw Object.assign(
        refused(verdict.why ?? "spending", verdict.message ?? "This org can't spend right now."),
        { final: true },
      );
    }
  }

  const stop = AbortSignal.any([ctx.signal, AbortSignal.timeout(s.timeout)]);
  let results: SearchResult[];
  try {
    results = await adapter.search({
      connection: {
        apiKey: s.search.apiKey,
        endpoint: s.search.endpoint,
        options: s.search.options,
      },
      query,
      count: Math.max(1, Math.min(Math.floor(ask.count ?? 5), s.search.maxResults)),
      ...(ask.language ? { language: ask.language } : {}),
      ...(ask.country ? { country: ask.country } : {}),
      fetch: ctx.fetch,
      signal: stop,
    });
  } catch (error) {
    // Whether the engine counted it isn't known.
    if (!unasked(error)) {
      await used(ctx, { type: "search", subject, quantities: {}, failed: true, tags });
    }
    if (ctx.signal.aborted) throw ctx.signal.reason ?? error;
    if (stop.aborted) throw refused("timeout", "The search engine didn't answer in time");
    throw error;
  }
  await used(ctx, { type: "search", subject, quantities: { queries: 1 }, tags });
  return results;
}
