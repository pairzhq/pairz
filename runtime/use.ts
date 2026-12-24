/**
 * What code says it used (`ctx.use`), made into the entry an event carries
 * (`Event.usage`): checked where it's said, dated, and tagged with who acted.
 *
 * An entry rides on the event of the work that used it, so what was used is
 * saved with what was done, in no commit of its own (see executor.ts):
 *
 * - in a recorded Action, on its `action.completed` or `action.failed`: the
 *   nearest one's, so a use counts once however deep the call;
 * - anywhere else (a Processor's own work, a query, a View), on one
 *   `job.used` event, which goes with the job's next write, or as it ends.
 */
import { behalfOf, personOf, unmigrated, whereOf } from "./actor.ts";
import { refuseBlobKeys } from "./blobs.ts";
import { invalid } from "./errors.ts";
import type { Actor, UsageEntry } from "./store.ts";

/** The event that carries what a job used outside any recorded Action. */
export const JOB_USED = "job.used";

/** The event the owner makes of each use kept as a document before (see usage-migration.ts). */
export const MOVED = "usage.moved";

/** The event that puts right what one use was charged or cost: a price rule never prices it. */
export const CORRECTED = "usage.corrected";

/** A use, as code says it: what and how much. The runtime adds whose it was, and when. */
export type Use = {
  /** What kind of use: `llm`, `embeddings`, `search`, `computer`. */
  type: string;
  /** What was used: a model, a tool, a size of computer. */
  subject: string;
  /** The catalog entry it was rated by, when no rate named it. */
  catalog?: string;
  /** How much of each unit: tokens, seconds, calls. */
  quantities: Record<string, number | undefined>;
  /**
   * Whose use it was. The runtime fills in who acted (`agent`, `person`) and
   * where (`space`, `thread`); one given here stays.
   */
  tags?: Record<string, string>;
  /** What it cost, and what's charged for it (USD); by part, too. None: not known. */
  cost?: number;
  price?: number;
  costs?: Record<string, number>;
  prices?: Record<string, number>;
  /** It failed, and nothing says how much was used. */
  failed?: true;
  /** The `_id` of the entry whose cost and price it puts right: no tags are filled in. */
  corrects?: string;
  /** When, as an ISO time (now, by default). */
  at?: string;
  /** Anything else about it: what rated it (`rated`), what caching saved… */
  [field: string]: unknown;
};

/**
 * The tags of who acted: the agent working, whose work it was, and where. An
 * agent's tool acting as its person, or as the system, is still the agent's.
 */
export function tagsOf(actor: Actor | undefined): Record<string, string> {
  if (!actor || unmigrated(actor)) return {};
  const worker = behalfOf(actor);
  const tags = {
    agent: worker?.kind === "agent" ? worker.id : undefined,
    space: whereOf(actor),
    thread: typeof actor.thread === "string" ? actor.thread : undefined,
    person: personOf(actor),
  };
  return Object.fromEntries(
    Object.entries(tags).filter((tag): tag is [string, string] => tag[1] !== undefined),
  );
}

const amounts = (value: unknown): boolean =>
  value !== null && typeof value === "object" && !Array.isArray(value) &&
  Object.values(value).every((n) => typeof n === "number");

/** The entry a use by `actor` is, checked: a bad one fails where it's said, never its event. */
export function entryOf(use: Use, actor: Actor | undefined): UsageEntry {
  // As it'll be stored: a number that isn't one (NaN) is null here, and refused below.
  const given = JSON.parse(JSON.stringify(use ?? null)) as Use | null;
  const wrong = (why: string) => invalid(`ctx.use: ${why}`);
  if (!given || typeof given !== "object") throw wrong("say what was used");
  for (const field of ["type", "subject"] as const) {
    if (typeof given[field] !== "string" || !given[field]) throw wrong(`${field} is a name`);
  }
  if (!amounts(given.quantities)) throw wrong("quantities are numbers, by unit");
  for (const field of ["cost", "price"] as const) {
    if (given[field] !== undefined && typeof given[field] !== "number") {
      throw wrong(`${field} is a number (USD)`);
    }
  }
  const { tags, at, ...entry } = given;
  if (tags !== undefined && Object.values(tags).some((tag) => typeof tag !== "string")) {
    throw wrong("tags are strings, by name");
  }
  // Days, months and what's read since a time go by it as text: a UTC one, as `toISOString` has it.
  const when = at === undefined ? new Date() : new Date(typeof at === "string" ? at : NaN);
  if (Number.isNaN(when.getTime())) throw wrong("at is a time");
  refuseBlobKeys(given);
  // A correction is of someone's use: theirs, not that of who corrects it.
  const whose = { ...(given.corrects === undefined ? tagsOf(actor) : {}), ...tags };
  return {
    ...entry,
    quantities: entry.quantities as Record<string, number>,
    ...(Object.keys(whose).length ? { tags: whose } : {}),
    at: when.toISOString(),
  } as UsageEntry;
}
