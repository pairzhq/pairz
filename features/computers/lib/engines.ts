/**
 * Engines: a plan's CLI on a person's own computer (Claude Code, Codex,
 * Antigravity, Grok Build; Cursor's SDK), which an agent's model call can run on instead of an API
 * key. The CLI is only the engine: the agent's instructions replace its
 * own, its built-in tools are off, and the agent's tools reach it from the
 * computer program (see lib/program/agents/), where each engine keeps a home of
 * its own: its sign-in, apart from the person's own use of the CLI.
 *
 * Whose plan: the person the call is for (in an agent's turn, the person
 * it works for), on a computer of theirs, never anyone else's, and only one
 * that others' agents don't work on as them (shared into a space where its
 * agents answer to whoever they work for, the engine's sign-in would be
 * theirs to reach). One sign-in on a computer serves every conversation and
 * space of theirs in the org. So a cloud computer signed in to a plan isn't
 * shared that way until its person signs out of it there (`shareable`); a
 * person's own machine may be, as theirs to decide, and then runs no plan.
 */
import { type Context, failure } from "../../../runtime/mod.ts";
import type { Computer } from "../collections/computer.ts";
import type { Desk } from "../collections/desk.ts";
import { servingOrder } from "./serving.ts";
import { type EngineStatus, type Failed, type PromptEvent, WORK } from "./workloads.ts";

/** The engines a computer program runs, by its own name for each. */
export const ENGINES = ["claude", "codex", "antigravity", "grok", "cursor"] as const;
export type EngineName = (typeof ENGINES)[number];

/** One step's events (`computer.engine`), which computer they come from, and its waking first when it slept. */
export type EngineEvent =
  | PromptEvent
  | { type: "computer"; computer: string }
  | { type: "waking"; seconds?: number; slower?: true };

/** One computer of a person's, and its engines (`computer.engines`). */
export type ComputerEngines = {
  computer: string;
  name?: string;
  online: boolean;
  /** A computer the app keeps (a cloud computer): `kind`, and how it is. */
  status?: Computer["status"];
  /** Others' agents work on it as its owner: their plans can't run here. */
  shared: boolean;
  engines: Partial<Record<EngineName, EngineSeen>>;
};

/** One computer of the person's, ready for plans, as it is now (`computer.prepare`). */
export type Prepared = ComputerEngines & {
  /** Its program's version, and whether it's the app's release or newer. */
  program: { version?: string; current: boolean };
};

/** What a computer last said of an engine (`computer.engines` keeps it on the computer). */
export type EngineSeen = {
  installed: boolean;
  signedIn: boolean;
  version?: string;
  account?: string;
  /**
   * The models its plan runs, by its own names, as it last listed them
   * (Antigravity, Grok Build, Cursor): what `computer.connected` says the
   * plan runs. Unset where it lists none, or its program is older than
   * 1.0.0-rc.68: its provider's `serves` map says then.
   */
  models?: string[];
  /** When it said so. */
  at: string;
  /**
   * When the plan last reached its limit there (a call failed `limit`),
   * until a call there next succeeds: Your AI says since when.
   */
  limited?: string;
  /**
   * The models at its limit there, each until it resets (`limitOf`): a call
   * for one goes straight to the next option until then, and Your AI says
   * until when.
   */
  limits?: { model: string; until: string }[];
};

/** A failure an engine's call answers with: its `code` tells the model list to move on. */
export const engineFailure = (code: string, message: string) =>
  Object.assign(new Error(message), { code, public: true });

/**
 * Whether others' agents work on `computer` as its owner: a desk in a space
 * other than its owner's Personal one, where agents answer to whoever they
 * work for. (Where the owner answers everything, nothing runs there without them.)
 */
export async function sharedWithOthers(ctx: Context, computer: string): Promise<boolean> {
  const desks = await ctx.as().db.collection<Desk>("desk").find({ computer, answers: "asker" });
  if (!desks.length) return false;
  const spaces = await ctx.as().db.collection<{ kind?: string }>("space")
    .find({ _id: { $in: desks.map((desk) => desk.in) } }, { projection: { kind: 1 } });
  const personal = new Set(spaces.filter((s) => s.kind === "personal").map((s) => s._id));
  return desks.some((desk) => !personal.has(desk.in));
}

/** Until when `engine`'s plan on `computer` is at its limit for `model`, as kept: none, past it. */
const limitedUntil = (computer: Computer, engine: EngineName, model: string, now: number) =>
  (computer.engines as Partial<Record<EngineName, EngineSeen>> | undefined)?.[engine]?.limits
    ?.find((limit) => limit.model === model && Date.parse(limit.until) > now)?.until;

/**
 * The computer `person`'s calls on `engine` run on: the first in
 * `servingOrder` (online, then one the app keeps, which wakes, then the
 * rest) that others' agents don't work on as them, and whose plan isn't at
 * its limit for `model` (kept, until it resets). With none it fails at
 * once, without asking (or waking) any computer, so a model list moves on
 * to its next without a wait.
 */
export async function engineComputer(
  ctx: Context,
  person: string,
  engine: EngineName,
  wanted?: string,
  model?: string,
): Promise<Computer> {
  const computers = await ctx.as().db.collection<Computer>("computer").find({ owner: person });
  const signed = servingOrder(computers, engine, wanted);
  if (!signed.length) {
    throw engineFailure(
      "engine_signed_out",
      "Your plan isn't signed in on a computer of yours: connect it from Your AI.",
    );
  }
  const now = Date.now();
  const ranked = model ? signed.filter((c) => !limitedUntil(c, engine, model, now)) : signed;
  if (!ranked.length) {
    const until = signed.map((c) => limitedUntil(c, engine, model!, now)!).sort()[0];
    throw engineFailure(
      "engine_limit",
      `Your plan is at its limit for ${model} until ${new Date(until).toUTCString()}: ` +
        "it isn't asked again until then.",
    );
  }
  for (const computer of ranked) {
    if (!await sharedWithOthers(ctx, computer._id)) return computer;
  }
  throw engineFailure(
    "engine_shared",
    "Your computers are shared into spaces where others' agents work on them as you: " +
      "your plan's sign-in would be theirs to reach. Make one only yours (or have yourself answer for it there).",
  );
}

/** Each plan's name, as its provider says it. */
const PLAN: Record<EngineName, string> = {
  claude: "Claude plan",
  codex: "ChatGPT plan",
  antigravity: "Google AI plan",
  grok: "Grok plan",
  cursor: "Cursor plan",
};

/**
 * Refuses a cloud computer (one the app keeps: `status`) a desk in `space`
 * that shares it with others' agents (`answers: "asker"`, in a space other
 * than a Personal one) while it's signed in to a plan, as it last said (it
 * isn't woken to ask): their agents would read the sign-in kept there. Its
 * person signs out of it first. A person's own machine is theirs to share:
 * the page says what it means, and their plans don't run on it then.
 */
export async function shareable(
  ctx: Context,
  computer: Pick<Computer, "name" | "engines" | "status">,
  space: string,
  answers: Desk["answers"],
): Promise<void> {
  if (answers !== "asker" || !computer.status) return;
  const seen = computer.engines as Partial<Record<EngineName, EngineSeen>> | undefined;
  const signed = ENGINES.find((engine) => seen?.[engine]?.signedIn);
  if (!signed) return;
  const found = await ctx.as().db.collection<{ kind?: string }>("space").findOne({ _id: space });
  if (found?.kind === "personal") return;
  throw failure(
    "plan_signed_in",
    `${computer.name ?? "This computer"} is signed in to your ${PLAN[signed]}. Sign out of it ` +
      "first: a computer shared with others can't keep plan sign-ins.",
    { public: true, status: 409 },
  );
}

const DAY = 86_400_000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** The wall clock in `zone` (UTC, or a time zone's name) at `at`, as if it were UTC. */
function wallIn(zone: string, at: number): number {
  if (/^(utc|gmt)$/i.test(zone)) return at;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    }).formatToParts(at).map((part) => [part.type, Number(part.value)]),
  );
  return Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute, parts.second);
}

/**
 * When a plan's limit resets, as its CLI says it ("You've hit your Fable
 * limit · resets Dec 6, 11am (UTC)", "resets 3:30pm (America/Sao_Paulo)"):
 * the time it names, in the zone it names, next after `now` (a date
 * without a year, this year's or the next). Undefined where it names none,
 * or a zone not known here.
 */
export function resetOf(said: string, now = Date.now()): number | undefined {
  const found =
    /resets\s+(?:at\s+)?(?:([a-z]{3,9})\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(?:at\s+)?)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*\(([^)]+)\)/i
      .exec(said);
  if (!found) return undefined;
  const [, monthName, day, hours, minutes = "0", half, zone] = found;
  const month = monthName ? MONTHS.indexOf(monthName.slice(0, 3).toLowerCase()) : -1;
  const hour = Number(hours) % (half ? 12 : 24) + (half?.toLowerCase() === "pm" ? 12 : 0);
  if ((monthName && month < 0) || Number(hours) > (half ? 12 : 23) || Number(minutes) > 59) {
    return undefined;
  }
  try {
    const today = new Date(wallIn(zone.trim(), now));
    const year = today.getUTCFullYear();
    const at = (y: number, m: number, d: number) => Date.UTC(y, m, d, hour, Number(minutes));
    let wall = monthName
      ? at(year, month, Number(day))
      : at(year, today.getUTCMonth(), today.getUTCDate());
    // A day gone by is next year's (or, without a date, today's hour gone by is tomorrow's).
    if (monthName && wall < today.getTime() - DAY) wall = at(year + 1, month, Number(day));
    if (!monthName && wall <= today.getTime()) wall += DAY;
    // The wall time in its zone, as an instant: its zone's offset then.
    const guess = wall - (wallIn(zone.trim(), wall) - wall);
    return wall - (wallIn(zone.trim(), guess) - guess);
  } catch {
    return undefined; // A zone Intl doesn't know.
  }
}

/**
 * Keeps that `engine`'s plan reached its limit on `computer` for `model`,
 * as its CLI `said`: since when (`limited`, from the first time), and until
 * it resets (`limits`), dropping limits past. Only a limit that says when it
 * resets is kept until then: a brief one ("too many requests", a 429) isn't,
 * so the next call tries the plan again.
 */
export async function limitOf(
  ctx: Context,
  computer: Pick<Computer, "_id" | "engines">,
  engine: EngineName,
  model: string,
  said: string,
) {
  const now = Date.now();
  const seen = (computer.engines as Partial<Record<EngineName, EngineSeen>> | undefined)?.[engine];
  const reset = resetOf(said, now);
  const limits = [
    ...(seen?.limits ?? []).filter((l) => l.model !== model && Date.parse(l.until) > now),
    ...(reset === undefined ? [] : [{ model, until: new Date(reset).toISOString() }]),
  ];
  await ctx.as().db.collection<Computer>("computer").updateOne({ _id: computer._id }, {
    $set: {
      [`engines.${engine}.limits`]: limits,
      ...(seen?.limited ? {} : { [`engines.${engine}.limited`]: new Date(now).toISOString() }),
    },
  });
}

/** Says `engine`'s plan on `computer` answers again: since when it was at its limit, no longer. */
export async function answering(ctx: Context, computer: string, engine: EngineName) {
  await ctx.as().db.collection<Computer>("computer").updateOne(
    { _id: computer },
    { $unset: { [`engines.${engine}.limited`]: "" } },
  );
}

/** Says `computer` isn't signed in to `engine` anymore (its CLI said so), so calls stop going there. */
export async function signedOut(ctx: Context, computer: string, engine: EngineName) {
  await ctx.as().db.collection<Computer>("computer").updateOne({ _id: computer }, {
    $set: { [`engines.${engine}.signedIn`]: false },
  });
}

/**
 * Asks `computer` what its plans' CLIs are now (`computer.agents.status`:
 * `engines`, or every one), and keeps what it said on it, field by field (a
 * plan's `limited` stays; its `models` as said, or unset when it listed
 * none): what it said, by engine, or undefined when it didn't answer (it's
 * offline, or its program is older than the work).
 * Asked after a wake, it's what's true there now, not what was before it
 * slept.
 */
export async function engineStatus(
  ctx: Context,
  computer: string,
  engines?: EngineName[],
): Promise<Partial<Record<EngineName, EngineSeen>> | undefined> {
  const said = await ctx.workers.call<EngineStatus[] | Failed>(
    "computer",
    computer,
    WORK.agentsStatus,
    engines ? { engines } : {},
  ).catch(() => undefined);
  if (!Array.isArray(said)) return undefined;
  const at = new Date().toISOString();
  const seen: Partial<Record<EngineName, EngineSeen>> = {};
  const set: Record<string, unknown> = {};
  const unset: Record<string, ""> = {};
  for (const status of said) {
    if (!(ENGINES as readonly string[]).includes(status.engine)) continue;
    const name = status.engine as EngineName;
    const models = Array.isArray(status.models)
      ? status.models.filter((model) => typeof model === "string")
      : [];
    const said = {
      ...(status.version ? { version: status.version } : {}),
      ...(status.account ? { account: status.account } : {}),
      ...(models.length ? { models } : {}),
    };
    seen[name] = { installed: status.installed, signedIn: status.signedIn, ...said, at };
    const field = `engines.${name}`;
    Object.assign(set, {
      [`${field}.installed`]: status.installed,
      [`${field}.signedIn`]: status.signedIn,
      [`${field}.at`]: at,
    });
    for (const key of ["version", "account", "models"] as const) {
      if (said[key]) set[`${field}.${key}`] = said[key];
      else unset[`${field}.${key}`] = "";
    }
  }
  await ctx.as().db.collection<Computer>("computer").updateOne({ _id: computer }, {
    $set: set,
    ...(Object.keys(unset).length ? { $unset: unset } : {}),
  });
  return seen;
}
