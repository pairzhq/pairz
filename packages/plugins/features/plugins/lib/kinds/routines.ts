/**
 * Routines (`routine.create`), run as whoever installs the plugin. They
 * arrive paused, unless that person turns them on as they install.
 */
import type { Context } from "pairz";
import { type GivenSchedule, normalize } from "pairz/features/routines/contract";
import type { RoutineSaid } from "../manifest.ts";
import { keyFrom } from "../ids.ts";
import { filled } from "../names.ts";
import { heldTo, lookAt } from "../filters.ts";
import { type Attempt, madeSince, only, type Part, type PartKind, type Place } from "./kind.ts";
import { agrees } from "../differ.ts";

type Its = Part & { said: RoutineSaid };
type Event = { kind?: unknown; on?: unknown; where?: unknown };

const input = ({ said: { key: _, chatKey, agent, routine, ...said } }: Its, { names }: Place) => ({
  ...filled(said, names),
  ...(chatKey === undefined ? {} : { key: chatKey }),
  ...(agent === undefined ? {} : { agent: names.agent[agent] ?? agent }),
  ...(routine === undefined ? {} : { routine: names.routine[routine] ?? routine }),
});

/** One a stopped attempt made: a routine's maker is kept as a bare id. */
const stray = (ctx: Context, space: string, tried: Attempt) =>
  madeSince(ctx, "routine", space, { ...tried, by: tried.by.replace(/^person:/, "") });

/** A schedule as it is, when what the plugin says of it is the same said shorter. */
function scheduled(said: Record<string, unknown>, now?: Record<string, unknown>) {
  const same = now &&
    Object.entries(said).every(([field, value]) => agrees([now[field]].flat(), [value].flat()));
  return same ? now : said;
}

const keyOf = (said: RoutineSaid) => said.key ?? keyFrom(said.name);

/** How many routines run one after another from this one; endless, for one that comes round again. */
function chained(all: RoutineSaid[], from: RoutineSaid, seen: RoutineSaid[] = []): number {
  if (seen.includes(from)) return Infinity;
  const next = all.find((one) => keyOf(one) === from.routine);
  return next ? 1 + chained(all, next, [...seen, from]) : 0;
}

export const routines: PartKind<Its> = {
  kind: "routines",
  on: (app) => !!app.actions["routine.create"],
  // One that runs another is made after it.
  parts: ({ manifest: { routines = [] } }) =>
    routines.map((said, i) => ({
      key: keyOf(said),
      title: said.name,
      at: `plugin.json: routines[${i}]`,
      said,
    })).sort((a, b) => chained(routines, a.said) < chained(routines, b.said) ? -1 : 1),
  action: "routine.create",
  input: (part, place) => ({
    ...input(part, place),
    in: place.space,
    paused: !place.running,
  }),
  check({ said }, { plugin: { manifest }, names }, app, tell) {
    const all = manifest.routines ?? [];
    const known = [...manifest.agents ?? [], ...manifest.uses ?? []];
    if (said.agent !== undefined && !known.includes(said.agent)) {
      tell(".agent", `the plugin has no agent "${said.agent}": it's one of agents or uses`);
    }
    const work = [said.text ?? said.agent, said.tool, said.routine].filter((one) => one);
    if (work.length !== 1) {
      tell("", "it does one thing: text to an agent, a tool, or another of its routines");
    } else if (!said.text !== !said.agent) tell("", "say what it asks (text), and whom (agent)");
    if (said.tool && !app.tools.includes(said.tool.name)) {
      tell(".tool", `this app has no tool "${said.tool.name}"`);
    }
    if (said.routine !== undefined && !all.some((one) => keyOf(one) === said.routine)) {
      tell(".routine", `the plugin has no routine "${said.routine}"`);
    } else if (chained(all, said) === Infinity) tell(".routine", "it ends up running itself");
    const { kind, on, where } = said.schedule as Event;
    if (kind !== "event") {
      try {
        normalize(said.schedule as GivenSchedule);
      } catch (error) {
        tell(".schedule", (error as Error).message.replace(/\.$/, ""));
      }
      return;
    }
    const types = [on ?? []].flat() as string[];
    if (!types.length) tell(".schedule.on", "say which events start it");
    for (const type of types.filter((one) => !app.starts.includes(one))) {
      tell(
        ".schedule.on",
        app.events.includes(type)
          ? `in this app, "${type}" doesn't start routines`
          : `this app has no event "${type}"`,
      );
    }
    lookAt(
      where,
      manifest.boards ?? [],
      names,
      (at, message) => tell(`.schedule.where${at}`, message),
    );
    // Its space's events are the ones it's for: a filter on a board keeps it to the plugin's.
    if (types.some((type) => type.startsWith("card.")) && !heldTo(where, "doc.board").length) {
      tell(".schedule.where", 'say which board: "doc.board": "{{board.<key>}}"');
    }
  },
  stray: (ctx, { space }, tried) => stray(ctx, space, tried),
  async create(ctx, part, place, tried) {
    const made = tried && await stray(ctx, place.space, tried);
    return {
      id: made ?? (await ctx.call<{ routine: string }>("routine.create", {
        ...input(part, place),
        in: place.space,
        paused: !place.running,
      })).routine,
    };
  },
  read: async (ctx, id) =>
    only(await ctx.db.collection<Record<string, unknown>>("routine").findOne({ _id: id }), [
      "name",
      "schedule",
      "agent",
      "text",
      "tool",
      "routine",
      "post",
      "key",
      "chatName",
    ]),
  would(part, place, now) {
    const said = input(part, place);
    return {
      post: "same",
      ...said,
      ...(said.tool ? { tool: { input: {}, ...said.tool } } : {}),
      schedule: scheduled(said.schedule, now?.schedule as Record<string, unknown> | undefined),
    };
  },
  async update(ctx, id, part, place) {
    const now = await ctx.db.collection<Record<string, unknown>>("routine").findOne({ _id: id });
    const { routine: runs, schedule, ...said } = input(part, place);
    // The same schedule given again would start its beat again.
    const same = now && scheduled(schedule, now.schedule as Record<string, unknown>) !== schedule;
    await ctx.call("routine.update", {
      post: "same",
      key: "",
      chatName: "",
      ...said,
      ...(same ? {} : { schedule }),
      ...(runs ? { runs } : {}),
      routine: id,
    });
  },
  remove: (ctx, id) => ctx.call("routine.delete", { routine: id }),
};
