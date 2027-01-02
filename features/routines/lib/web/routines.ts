/**
 * Routines as their web front end says them: each one's page and its
 * space's tab, how it stands (set to run, paused, done, failing, or unable
 * to run as its maker), what a schedule picker starts with and keeps, the
 * examples an empty tab teaches with, what it does and what starts it in
 * words, and a routine as a form holds it. Pure, so tested.
 */
import type { Listed, Routine, Starts } from "../../collections/routine.ts";
import type { RoutineRun } from "../../collections/routineRun.ts";
import { ALL, placePath, type Seen, sees, spacesOn } from "../../../spaces/contract.ts";
import { describe, type Given, type Kind, localOf, type Schedule } from "../schedule.ts";
import { sayText } from "../../../../hosts/web/words.ts";
import { say } from "./words.ts";

/** A routine's page, where the person is; `edit`, open to change it. */
export { routinePath } from "../routines.ts";

/** A chat, where its space is. */
export const threadPath = (thread: string, space?: string) =>
  `/thread/${encodeURIComponent(thread)}${space ? `?in=${encodeURIComponent(space)}` : ""}`;

/** The Routines tab of a space, or of the org (`"*"`). */
export const routinesTab = (place: string) => placePath(place, "routines");

/** A space as the pages read it (`space.reached`). */
export type Place = { _id: string; name: string; kind: string; can?: string[]; archived?: string };

/** What a space is called where it shows: yours is "Personal". */
export const placeName = (p: Pick<Place, "name" | "kind">) =>
  p.kind === "personal" ? "Personal" : p.name;

/**
 * Where the page of a routine with this list goes back to: where the person came from (`asked`),
 * when it runs there; else a space of theirs on it, or the org, when it's for all.
 */
export function placeFor(list: Seen, asked: unknown, places: Place[]): string | undefined {
  const theirs = places.filter((p) => sees(list, p._id));
  if (asked === ALL || theirs.some((p) => p._id === asked)) return asked as string;
  const named = spacesOn(list);
  return theirs.find((p) => named.includes(p._id))?._id ?? (list.includes(ALL) ? ALL : undefined);
}

/** Where a run was, as its row says it: the space's name; nothing for a chat they share. */
export const ranIn = (place: string, places: Place[]): string | undefined => {
  const found = places.find((p) => p._id === place);
  return found ? placeName(found) : place === ALL ? say("everySpace") : undefined;
};

/** How a routine stands, said in a word, with a tone. */
export type Standing = {
  key: "left" | "paused" | "done" | "waiting" | "failing" | "set";
  label: string;
  tone: "neutral" | "success" | "warning" | "destructive" | "info";
};

/** The outcomes of a run that didn't go. */
export const WRONG: RoutineRun["outcome"][] = ["failed", "forbidden", "refused"];

export function standingOf(
  r: Pick<Listed, "left" | "paused" | "next" | "last" | "schedule">,
): Standing {
  if (r.left) return { key: "left", label: "Can't run", tone: "destructive" };
  if (r.paused) return { key: "paused", label: "Paused", tone: "neutral" };
  if (!r.next && r.schedule.kind !== "event") {
    return { key: "done", label: "Done", tone: "neutral" };
  }
  if (r.last?.outcome === "waiting") {
    return { key: "waiting", label: say("waiting"), tone: "warning" };
  }
  if (r.last && WRONG.includes(r.last.outcome)) {
    return { key: "failing", label: "Last run failed", tone: "warning" };
  }
  return { key: "set", label: "On", tone: "success" };
}

/** An event that starts routines, as people read it: by its title, in the app's words, else its type. */
export const eventSaid = (type: string, starts: Starts[]): string =>
  sayText(starts.find((e) => e.type === type)?.title ?? type);

/** When a routine runs, in words: its schedule's (`describe`), or what starts it, by its title. */
export function whenSaid(
  schedule: Schedule,
  starts: Starts[],
  options: { locale?: string; here?: string } = {},
): string {
  if (schedule.kind !== "event") return describe(schedule, options);
  const events = schedule.on.map((type) => eventSaid(type, starts))
    .reduce((one, other) => say("or", { one, other }));
  return say(schedule.where ? "onEventFiltered" : "onEvent", { events });
}

/** A schedule as the picker holds it: every field any kind takes, so switching kinds keeps them. */
export type Picking = {
  kind: Kind;
  time: string;
  days: number[];
  every: number;
  /** A wall-clock time in `timezone`, as a `datetime-local` field takes it. */
  at: string;
  cron: string;
  timezone: string;
  /** The events that start it, and the filter they match, as it's typed (JSON). */
  on: string[];
  where: string;
};

/** What was typed as JSON: an object, nothing when it's empty; else why it isn't (`wrong`). */
export function jsonOf(
  text: string,
  wrong: "filterWrong" | "toolInputWrong",
): Record<string, unknown> | undefined {
  if (!text.trim()) return undefined;
  try {
    const value = JSON.parse(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error("{ }");
    return value;
  } catch (error) {
    throw new Error(say(wrong, { why: (error as Error).message }));
  }
}

/** A JSON object, as a field shows it to change. */
export const typed = (value?: Record<string, unknown>): string =>
  value && Object.keys(value).length ? JSON.stringify(value, null, 2) : "";

/** Tomorrow at nine, where the person is: what a once starts with. */
const tomorrowAtNine = (zone: string, now: number) =>
  `${localOf(now + 86_400_000, zone).slice(0, 10)}T09:00`;

/** What the picker starts with: a schedule's fields, or every weekday at nine where they are. */
export function picking(zone: string, from?: Schedule, now = Date.now()): Picking {
  const base: Picking = {
    kind: "weekdays",
    time: "09:00",
    days: [1],
    every: 4,
    at: tomorrowAtNine(zone, now),
    cron: "0 9 * * 1-5",
    timezone: zone,
    on: [],
    where: "",
  };
  if (!from) return base;
  switch (from.kind) {
    case "daily":
    case "weekdays":
      return { ...base, kind: from.kind, time: from.time, timezone: from.timezone };
    case "weekly":
      return { ...base, kind: "weekly", days: from.days, time: from.time, timezone: from.timezone };
    case "hours":
      return { ...base, kind: "hours", every: from.every };
    case "once":
      return {
        ...base,
        kind: "once",
        at: localOf(from.at, from.timezone),
        timezone: from.timezone,
      };
    case "cron":
      return { ...base, kind: "cron", cron: from.cron, timezone: from.timezone };
    case "event":
      return { ...base, kind: "event", on: from.on, where: typed(from.where) };
  }
}

/** The schedule the picker says, as `routine.create` takes it. */
export function givenOf(p: Picking): Given {
  switch (p.kind) {
    case "daily":
    case "weekdays":
      return { kind: p.kind, time: p.time, timezone: p.timezone };
    case "weekly":
      return { kind: "weekly", days: p.days, time: p.time, timezone: p.timezone };
    case "hours":
      return { kind: "hours", every: p.every };
    case "once":
      return { kind: "once", at: p.at, timezone: p.timezone };
    case "cron":
      return { kind: "cron", cron: p.cron, timezone: p.timezone };
    case "event": {
      const where = jsonOf(p.where, "filterWrong");
      return { kind: "event", on: p.on, ...(where ? { where } : {}) };
    }
  }
}

/** A routine as a form holds it. */
export type Draft = {
  name: string;
  /** Which of the three it does; what each takes is kept while they choose. */
  does: "ask" | "tool" | "routine";
  text: string;
  agent: string;
  tool: string;
  /** The tool's input, as it's typed (JSON). */
  input: string;
  routine: string;
  post: Routine["post"];
  chatName?: string;
};

/** A routine, as its form starts from it. */
export const draftOf = (r: Routine): Draft => ({
  name: r.name,
  does: r.tool ? "tool" : r.routine ? "routine" : "ask",
  text: r.text ?? "",
  agent: r.agent ?? "",
  tool: r.tool?.name ?? "",
  input: typed(r.tool?.input),
  routine: r.routine ?? "",
  post: r.post,
  ...(r.chatName ? { chatName: r.chatName } : {}),
});

/** An example an empty tab offers: what it would send, when. */
export type Example = {
  name: string;
  text: string;
  when: Partial<Picking> & { kind: Kind };
  /** Says when, as the card shows it. */
  said: string;
};

export const EXAMPLES: Example[] = [
  {
    name: "Morning briefing",
    text: "What's new in our market since yesterday? Three short bullets, with sources.",
    when: { kind: "weekdays", time: "09:00" },
    said: "Weekdays at 9:00",
  },
  {
    name: "Plan the week",
    text: "Help me plan this week: the three things that matter most, and what can wait.",
    when: { kind: "weekly", days: [1], time: "08:30" },
    said: "Mondays at 8:30",
  },
  {
    name: "Check in",
    text: "Anything waiting on me here? Sum up what changed since you last looked.",
    when: { kind: "hours", every: 4 },
    said: "Every 4 hours",
  },
];

/** Days of the week, Sunday first, as their toggles say them. */
export const DAYS = [
  { day: 0, short: "S", name: "Sunday" },
  { day: 1, short: "M", name: "Monday" },
  { day: 2, short: "T", name: "Tuesday" },
  { day: 3, short: "W", name: "Wednesday" },
  { day: 4, short: "T", name: "Thursday" },
  { day: 5, short: "F", name: "Friday" },
  { day: 6, short: "S", name: "Saturday" },
];

/** How many hours "every few hours" offers. */
export const EVERY = [1, 2, 3, 4, 6, 8, 12, 24];

/** The kinds, as the picker names them. */
export const KIND_NAMES: Readonly<Record<Kind, string>> = {
  daily: "Daily",
  weekdays: "Weekdays",
  weekly: "Some days",
  hours: "Every few hours",
  once: "Once",
  cron: "Cron",
  get event() {
    return say("kindEvent");
  },
};
