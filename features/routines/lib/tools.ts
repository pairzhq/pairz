/**
 * What routines' tools share: where the person an agent works for may make
 * routines (`offer`), where a routine is and whose it is (`whereFor`), and a
 * routine as an agent reads it (`line`, `postsIn`).
 */
import type { ViewContext } from "../../../runtime/mod.ts";
import { personOf } from "../../../runtime/mod.ts";
import {
  placeIn,
  type Thread,
  type ToolContext,
  workIn,
  type WorkVerb,
} from "../../chat/contract.ts";
import type { Routine } from "../collections/routine.ts";
import { chatTitle } from "./routines.ts";
import { describe, moment, oftenPerDay, type Schedule } from "./schedule.ts";
import { nameOf } from "../../spaces/contract.ts";

type Space = { _id: string; can?: string[] };

/** Where the person an agent works for may write: its own conversation's space. */
export const offer = (_agent: string, thread: Thread, ctx: ViewContext) => {
  if (!thread.in || !personOf(ctx.actor)) return false;
  const spaces = ctx.db.collection("space").query<Space[]>("reached", {}).value;
  return !!spaces?.find((s) => s._id === placeIn(thread))?.can?.includes("write");
};

/**
 * Where the routine is (here, or `there`: another space the agent's work reaches) and the person
 * it works for, or why there are none. A routine is its person's, and runs as them: made as them
 * (`ctx.as` keeps where the work is).
 */
export async function whereFor(ctx: ToolContext, there?: unknown, verb: WorkVerb = "write") {
  const person = personOf(ctx.actor);
  if (!person) return { missing: "Routines are a person's, and you aren't working for one here." };
  const at = await workIn(ctx, there, verb);
  if (typeof at === "string") return { missing: at };
  return {
    person,
    space: at.in,
    here: at.in === ctx.in,
    as: ctx.as({ kind: "person", id: person }),
  };
}

/**
 * Another space, by its id (your context lists them).
 */
export type In = string;

/** What a routine does, as an agent reads it. */
const does = (r: Routine) =>
  r.tool
    ? `calls ${r.tool.name} ${JSON.stringify(r.tool.input ?? {})}`
    : r.routine
    ? `runs the routine [${r.routine}]`
    : `asks @${r.agent}: "${r.text}"`;

/** A routine, as an agent reads it: one line, with its id (who made it by name). */
export const line = (r: Routine, names: Record<string, string> = {}) => {
  const zone = "timezone" in r.schedule ? r.schedule.timezone : "UTC";
  const next = r.next
    ? `next ${moment(r.next, zone, "en-US")} ${zone}`
    : r.paused
    ? `paused${r.pausedFor ? `: ${r.pausedFor}` : ""}`
    : r.schedule.kind === "event"
    ? "on"
    : "done";
  const last = r.last ? `; last ${r.last.outcome}${r.last.error ? ` (${r.last.error})` : ""}` : "";
  return `- "${r.name}" [${r._id}]: ${describe(r.schedule, { locale: "en-US" })}, ${does(r)} ` +
    `(${next}${last}; made by ${nameOf(r.by, names)})`;
};

/** Where a routine posts, as an agent tells it on; and how many chats that is, when it's a lot. */
export function postsIn(r: Routine) {
  if (r.post === "same") return "Each run posts in this chat.";
  const often = oftenPerDay(r.schedule as Schedule);
  return `Each run starts a new chat, like "${chatTitle(r)}".` +
    (often ? ` That's about ${often} new chats a day: say so.` : "");
}
