/**
 * What every routine Action shares: who's asking (a person, or the person
 * an agent works for), whether they may change a routine (its maker, or a
 * manager of its space), its timer (`routine:<id>`, always set as its maker,
 * so time runs it as them whoever changed it), and its fields as Actions
 * take them: when it runs, and the one thing it does (ask an agent, call a
 * tool, or run another routine), checked against what's there (`worked`,
 * `started`).
 */
import type { Context, Infer } from "../../../runtime/mod.ts";
import { byEvent, failure, personOf, principalOf, valueAt } from "../../../runtime/mod.ts";
import { SEND, sourcedTools, type Team, type Tool, toolsOf } from "../../chat/contract.ts";
import type { Routine } from "../collections/routine.ts";
import { type About, calledOf, eventsOf, filled, names } from "./about.ts";
import { localOf, nextRuns, type Schedule, type scheduleSchema, whenOf } from "./schedule.ts";
import { may, nameOf, namesFor } from "../../spaces/contract.ts";

/** Routines' refusals, in words for whoever asked, a model included (public failures). */
export const invalid = (message: string) => failure("invalid", message, { public: true });
export const forbidden = (message: string) => failure("forbidden", message, { public: true });

// Where a routine posts, and how a run went: bare enums, as routines' schemas have always said
// them (a type would add `type: "string"`), for the types to name (`Infer<typeof POST>`).
// `card` is one chat for each document that starts it (or each value of `key`).
export const POST = { enum: ["new", "same", "card"] } as const;
// `sent`: its message went; `done`: its tool ran, or the routine it runs started; `waiting`: its
// tool waits for someone's yes; `refused`: it didn't start (a loop, the hour's most), or its tool
// was told no.
export const OUTCOME = {
  enum: ["running", "sent", "done", "waiting", "failed", "forbidden", "refused"],
} as const;
export type Outcome = typeof OUTCOME.enum[number];

/** The most routines in a row, each started by the one before's work. */
export const CHAIN = 5;

/** The `routines` resource: the most times an hour events and other routines start each one. */
export type RoutineSettings = { runsPerHour?: number };

/** A tool a routine calls itself, with no agent, and what it's given. */
export type Call = {
  /** @minLength 1 */
  name: string;
  input?: Record<string, unknown>;
};

/**
 * A routine's fields, as `routine.create` takes them (`routine.update`: each optional). A schedule
 * is as the tools take it too (`scheduleSchema`). What it does is one of three: `text` to an
 * `agent`, a `tool`, or another `routine` of its space.
 */
export type RoutineInput = {
  /**
   * @minLength 1
   * @maxLength 80
   */
  name?: string;
  /**
   * @minLength 1
   * @maxLength 8000
   */
  text?: string;
  /** @minLength 1 */
  agent?: string;
  tool?: Call;
  schedule: Infer<typeof scheduleSchema>;
  post?: Infer<typeof POST>;
  // With `post: "card"`: a path in its event's data, for one chat each value rather than each
  // document (`doc.customer`).
  /** @maxLength 120 */
  key?: string;
  /** @maxLength 120 */
  chatName?: string;
};

/** A routine's page, on the web. */
export const routinePath = (id: string, edit = false) =>
  `/routine/${encodeURIComponent(id)}${edit ? "?edit=1" : ""}`;

/**
 * A new chat's name, unless the routine says: its name and what it's about, for a chat of that;
 * else the day, the time too if it runs more often.
 */
export const defaultChatName = (schedule: Schedule, post: Routine["post"] = "new") =>
  post === "card"
    ? "{name} · {title}"
    : schedule.kind === "hours" || schedule.kind === "cron" || schedule.kind === "event"
    ? "{name} · {date} {time}"
    : "{name} · {date}";

/**
 * What a run's new chat is called: `chatName` (or the default) with `{name}`,
 * `{date}` (2026-11-02), `{time}` (09:00, in the routine's timezone) and
 * `{run}` (its number) filled in; and, of what started it (`about`),
 * `{title}` and any part of it (`{card.fields.site}`).
 */
export function chatTitle(
  routine:
    & Pick<Routine, "name" | "chatName" | "schedule" | "runs">
    & Partial<Pick<Routine, "post">>,
  at: string | number = Date.now(),
  about?: About,
): string {
  const zone = "timezone" in routine.schedule ? routine.schedule.timezone : "UTC";
  const [date, time] = localOf(at, zone).split("T");
  const says: Record<string, string> = {
    name: routine.name,
    date,
    time,
    run: String((routine.runs ?? 0) + 1),
    ...(about ? { title: calledOf(about) } : {}),
  };
  return filled(routine.chatName?.trim() || defaultChatName(routine.schedule, routine.post), about)
    .replace(/\{(name|date|time|run|title)\}/g, (written, token: string) => says[token] ?? written)
    .replace(/\s+/g, " ").trim().slice(0, 120);
}

// What Actions on one routine take: which. (`//`: a doc comment would be a description its
// schemas never had.)
export type ById = {
  /** @minLength 1 */
  routine: string;
};

/** Which chat a run about something posts in, where there's one for each: its document's, or its value at `key`. */
export function keyOf(routine: Pick<Routine, "post" | "key">, about: About): string | undefined {
  if (routine.post !== "card") return undefined;
  const value = routine.key ? valueAt(about.data, routine.key) : about.ref?.id;
  return value === undefined || value === null ? undefined : String(value);
}

/** The timer that runs a routine. */
export const timerOf = (routine: string) => `routine:${routine}`;

/** This context, acting as the routine's maker (itself, when it already is them). */
export const asMaker = (ctx: Context, by: string): Context =>
  ctx.actor?.kind === "person" && ctx.actor.id === by && !ctx.actor.for
    ? ctx
    : ctx.as({ kind: "person", id: by });

/**
 * A routine the caller may change: theirs, or one in a space they manage.
 * Throws `invalid` when they can't see it, `forbidden` when they may only look.
 */
export async function editable(ctx: Context, id: string): Promise<Routine> {
  const found = await ctx.db.collection<Routine>("routine").findOne({ _id: id });
  if (!found) throw invalid("No such routine here: it may have been deleted.");
  if (found.by !== personOf(ctx.actor) && !await may(ctx, "manage", found.in)) {
    const maker = nameOf(found.by, await namesFor(ctx, [found.by]));
    throw forbidden(
      `Only ${maker}, who made "${found.name}", or those who manage its space change it.`,
    );
  }
  return found;
}

const teamIn = (ctx: Pick<Context, "db">, space: string) =>
  ctx.db.collection("thread").query<Team>("agents", { in: space });

/**
 * The tools a routine may call in a space, as whoever sets it up could have an
 * agent do: those of the agents that answer there, and those the person's
 * connected servers offer (`ctx` acts as them, there). Never `send_message`,
 * which only a turn sends with. `event`: as work an event starts has them, with
 * none of the person's own apps.
 */
export async function toolsIn(
  ctx: Context,
  space: string,
  event = false,
): Promise<Record<string, Tool>> {
  const team = await teamIn(ctx, space);
  const listed = new Set(team.here.flatMap((agent) => team.agents[agent]?.tools ?? []));
  const offered = (tool: Tool, name: string) =>
    Array.isArray(tool.offer)
      ? tool.offer.some((agent) => team.here.includes(agent))
      : !!tool.offer || listed.has(name);
  const there = ctx.actor
    ? ctx.as({
      ...ctx.actor,
      in: space,
      ...(event ? { byEvent: true } : {}),
    })
    : ctx;
  return {
    ...await sourcedTools(there, { agent: "routine", thread: "" }),
    ...Object.fromEntries(
      Object.entries(toolsOf(ctx)).filter(([name, tool]) => name !== SEND && offered(tool, name)),
    ),
  };
}

/** Why a tool of a person's own app isn't one for what an event starts. */
export const ownApp = (tool: string) =>
  `"${tool}" is a person's own app, and whoever sets off an event would use it as them: ` +
  "use one that's shared with the space, or that nobody signs in to.";

/** What a routine does: exactly one of a message to an agent, a tool, another routine. */
export type Work = Pick<Routine, "text" | "agent" | "tool" | "routine">;

/**
 * What a routine does, checked against what's in its space (`self`: the routine itself), as when
 * it runs (`schedule`) has it.
 */
export async function worked(
  ctx: Context,
  space: string,
  work: Work,
  schedule: Schedule,
  self?: string,
): Promise<Work> {
  const asks = work.text !== undefined || work.agent !== undefined;
  if ([asks, !!work.tool, !!work.routine].filter(Boolean).length !== 1) {
    throw invalid(
      "A routine does one thing: text to an agent, a tool, or another routine. Give one of them.",
    );
  }
  if (work.tool) {
    const { name, input = {} } = work.tool;
    const tools = await toolsIn(ctx, space, schedule.kind === "event");
    if (!Object.hasOwn(tools, name)) {
      const own = schedule.kind === "event" && Object.hasOwn(await toolsIn(ctx, space), name);
      throw invalid(
        own ? ownApp(name) : `No tool "${name}" here: none of this space's agents has it.`,
      );
    }
    if (JSON.stringify(input).length > 8_000) throw invalid("That tool's input is too long.");
    const run = tools[name].literal?.find((field) => names(input[field]));
    if (run) {
      throw invalid(
        `"${name}" runs its ${run} as it's written, and whoever writes what starts the routine ` +
          "would choose what runs: leave out what's in braces, or ask an agent to do it.",
      );
    }
    return { tool: { name, input } };
  }
  if (work.routine) {
    if (work.routine === self) throw invalid("A routine doesn't run itself.");
    const other = await ctx.db.collection<Routine>("routine").findOne({ _id: work.routine });
    if (other?.in !== space) throw invalid("No such routine in this space to run.");
    return { routine: work.routine };
  }
  if (!work.text?.trim() || !work.agent) {
    throw invalid("Say what it asks (text), and whom (agent).");
  }
  const { here } = await teamIn(ctx, space);
  if (!here.includes(work.agent)) {
    throw invalid(
      `${work.agent} doesn't answer in this space: add it as an editor first, or pick another.`,
    );
  }
  return { text: work.text.trim(), agent: work.agent };
}

/**
 * A `routineChecks` resource: what a routine answers to that's another feature's (a board's
 * column). `gone` says, as a sentence, why nothing would start it there now, or nothing when
 * it's all there: asked before one is made, changed or turned on again.
 */
export type RoutineCheck = {
  gone(
    routine: Pick<Routine, "in" | "schedule">,
    ctx: Context,
  ): string | undefined | Promise<string | undefined>;
};

/**
 * Throws unless what a schedule waits for can happen: the app lets each event it names start a
 * routine (`routineEvents`), and what it answers to is still there (`routineChecks`).
 */
export async function started(ctx: Context, space: string, schedule: Schedule): Promise<Schedule> {
  if (schedule.kind !== "event") return schedule;
  const known = Object.entries(eventsOf(ctx.resources)).flatMap(([type, e]) => e ? [type] : []);
  const other = schedule.on.find((type) => !known.includes(type));
  if (other !== undefined) {
    throw invalid(
      known.length
        ? `"${other}" doesn't start routines here: these do: ${known.join(", ")}.`
        : "No event starts routines in this app.",
    );
  }
  const checks = (ctx.resources.routineChecks ?? {}) as Record<string, RoutineCheck | null>;
  for (const check of Object.values(checks)) {
    const why = await check?.gone({ in: space, schedule }, ctx);
    if (why) throw invalid(`${why} Bring it back, or change what starts the routine.`);
  }
  return schedule;
}

/**
 * Refuses setting routines up, or taking them away, in work an event started:
 * what's written in a space would then decide what runs there by itself, with
 * nobody asking for it. Trusted code, as the system, may.
 */
export function asked(ctx: Pick<Context, "actor">): void {
  if (ctx.actor?.kind !== "system" && byEvent(ctx.actor)) {
    throw forbidden("Work that an event started doesn't set up, change or delete routines.");
  }
}

/**
 * Refuses saying what a routine does with a person's key, whoever calls with
 * it (an agent asked through one too): a routine runs as its person, who
 * reaches more than the key does.
 */
export function inOwnName(ctx: Pick<Context, "actor">): void {
  if (typeof principalOf(ctx.actor)?.key === "string") {
    throw forbidden(
      "A routine runs as its person, with all they reach: a key doesn't make or change one.",
    );
  }
}

/** Where a routine posts, checked: a chat for each document takes a document. */
export function posted(post: Routine["post"], schedule: Schedule): Routine["post"] {
  if (post === "card" && schedule.kind !== "event") {
    throw invalid("One chat for each document is for a routine that an event starts.");
  }
  return post;
}

/** When it runs next, and where an `hours` beat starts, from now. */
export function timing(schedule: Schedule, now = Date.now(), since?: string) {
  const start = schedule.kind === "hours" ? since ?? new Date(now).toISOString() : undefined;
  const [next] = nextRuns(schedule, { from: now, count: 1, since: start });
  return { ...(next ? { next: next.toISOString() } : {}), ...(start ? { since: start } : {}) };
}

/** Sets its timer, as its maker: time calls `routine.fire`. One an event starts has none. */
export const arm = (ctx: Context, routine: Pick<Routine, "_id" | "by" | "schedule">) =>
  routine.schedule.kind === "event"
    ? disarm(ctx, routine._id)
    : asMaker(ctx, routine.by).schedule("routine.fire", { routine: routine._id }, {
      ...whenOf(routine.schedule),
      id: timerOf(routine._id),
    });

/** Takes its timer away. */
export const disarm = (ctx: Context, routine: string) => ctx.unschedule(timerOf(routine));

/** A name for a routine from what it sends: its first words. */
export function nameFrom(text: string): string {
  const words = text.replace(/@[\w.-]+|\{[\w.-]+\}/g, "").replace(/\s+/g, " ").trim();
  const short = words.length > 40 ? `${words.slice(0, 40).replace(/\s+\S*$/, "")}…` : words;
  return short ? short[0].toUpperCase() + short.slice(1) : "Routine";
}
