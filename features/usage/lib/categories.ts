/**
 * Categories: what people read a use as, by its type. Agents' are the
 * models' types (`llm`, `embeddings`, `transcription`, `image`) and the web search's
 * (`search`), computers' the
 * cloud's (`computer`), apps' theirs (`app`), plugins' what their prices add
 * (`plugin`: see runtime/prices.ts). A type in none is a category of its own,
 * by its name (an app's `tool`).
 *
 * Totals group by `category` and filter by it (`{ category: "agents" }`) as
 * by any field: it reads as the types it holds, so rollups serve it as they
 * serve `type`.
 */
import type { Filter } from "../../../runtime/mod.ts";

/** Each category's types: the `usage` resource's `categories`, these by default. */
export type Categories = Record<string, string[]>;

export const CATEGORIES: Categories = {
  agents: ["llm", "embeddings", "transcription", "image", "search"],
  computers: ["computer"],
  apps: ["app"],
  plugins: ["plugin"],
};

/** What a conversation pays for whoever talks in it: summaries, memory notes, transcription. */
export const UPKEEP = ["history", "memory", "transcription"];

/** A type's category: the one that holds it, else its own name. */
export const categoryOf = (type: unknown, categories: Categories): string | null => {
  if (typeof type !== "string") return null;
  for (const [name, types] of Object.entries(categories)) if (types.includes(type)) return name;
  return type;
};

/** A category's types: those it holds, else (a type of its own) itself. */
export const typesOf = (category: string, categories: Categories): string[] =>
  categories[category] ?? [category];

const invalid = (message: string) => Object.assign(new Error(message), { code: "invalid" });

/**
 * A filter with `category` said as the types it holds: a name, or names
 * (`{ $in: [...] }`). With a type named too, what both allow.
 */
export function byTypes(filter: Filter, categories: Categories): Filter {
  if (!("category" in filter)) return filter;
  const { category, ...rest } = filter as Filter & { category: unknown };
  const names = typeof category === "string"
    ? [category]
    : category && typeof category === "object" && Array.isArray((category as { $in?: unknown }).$in)
    ? (category as { $in: unknown[] }).$in
    : undefined;
  if (!names?.every((name) => typeof name === "string")) {
    throw invalid("A category filter is a name, or { $in: [names] }");
  }
  const types = [...new Set((names as string[]).flatMap((name) => typesOf(name, categories)))];
  if (rest.type === undefined) return { ...rest, type: { $in: types } };
  if (typeof rest.type !== "string") throw invalid("Filter by category or by type, not both");
  return { ...rest, type: types.includes(rest.type) ? rest.type : { $in: [] } };
}
