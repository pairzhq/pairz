/**
 * `routine.update`: changes a routine, by its maker or a manager of its
 * space: what it's called, what it does (what it sends and to whom, the tool
 * it calls, the routine it runs), when, where it posts. A new
 * schedule resets its timer (still as its maker); posting somewhere else
 * starts from a new chat. `adopt` (a manager, for a routine whose maker
 * can't run it anymore) makes it theirs: it runs as them from then on.
 * Changing what it does (what, on what, as whom: for one that events start,
 * which ones too, as they're what it works on) makes it a new version,
 * so a yes given for the old one doesn't cover it: anyone who may change a
 * routine may not thereby spend someone else's yes. Nor have what's theirs
 * alone: what someone else had it do (`changedBy`) runs without its maker's
 * Personal space and own apps, until they save it themselves.
 */
import { defineAction, people, personOf } from "../../../runtime/mod.ts";
import type { Routine } from "../collections/routine.ts";
import {
  arm,
  asked,
  editable,
  forbidden,
  inOwnName,
  invalid,
  posted,
  type RoutineInput,
  started,
  timing,
  type Work,
  worked,
} from "../lib/routines.ts";
import { type Given, normalize } from "../lib/schedule.ts";
import { may } from "../../spaces/contract.ts";

/** What a routine does, and what it works on: what a yes given for it is about. */
const doing = (r: Routine) =>
  JSON.stringify([
    r.text,
    r.agent,
    r.tool,
    r.routine,
    r.by,
    r.schedule.kind === "event" ? r.schedule : null,
  ]);

export default defineAction({
  description:
    "Changes a routine: its name, what it does, its schedule or what starts it, where it posts",
  allow: people,
  atomic: true,
  run: async (
    ctx,
    input: Partial<RoutineInput> & {
      /** @minLength 1 */
      routine: string;
      // The routine of this space it runs, from now on.
      /** @minLength 1 */
      runs?: string;
      // Make it the caller's: it runs as them from now on.
      adopt?: boolean;
    },
  ) => {
    asked(ctx);
    inOwnName(ctx);
    const found = await editable(ctx, input.routine);
    const me = personOf(ctx.actor)!;
    const adopt = input.adopt === true && found.by !== me;
    if (adopt) {
      if (!await may(ctx, "manage", found.in)) {
        throw forbidden("Only those who manage this space take a routine over.");
      }
    }
    const schedule = input.schedule
      ? await started(ctx, found.in, normalize(input.schedule as Given))
      : found.schedule;
    // It does one thing: given another, it does that instead.
    const asks = input.text !== undefined || input.agent !== undefined;
    // A tool it keeps is checked again when something else starts it: an event's work has fewer.
    const again = !!found.tool && schedule.kind === "event" && found.schedule.kind !== "event";
    const work: Work = asks || input.tool || input.runs || again
      ? await worked(
        ctx,
        found.in,
        {
          ...(asks ? { text: input.text ?? found.text, agent: input.agent ?? found.agent } : {}),
          ...(input.tool ? { tool: input.tool } : asks || input.runs ? {} : { tool: found.tool }),
          ...(input.runs ? { routine: input.runs } : {}),
        },
        schedule,
        found._id,
      )
      : { text: found.text, agent: found.agent, tool: found.tool, routine: found.routine };
    const { text: _, agent: __, tool: ___, routine: ____, chatName, key, ...rest } = found;
    // A chat for each document is for events: back on time, it's one chat again.
    const post = input.post ??
      (found.post === "card" && schedule.kind !== "event" ? "same" : found.post);
    const named = input.chatName === undefined ? chatName : input.chatName.trim();
    const keyed = input.key === undefined ? key : input.key.trim();
    const next: Routine = {
      ...rest,
      ...work,
      name: input.name?.trim() || found.name,
      post: posted(post, schedule),
      schedule,
      by: adopt ? me : found.by,
      ...(named ? { chatName: named } : {}),
      ...(keyed && post === "card" ? { key: keyed } : {}),
    };
    const did = doing(next) !== doing(found);
    // Its timer is set again when its schedule, or who it runs as, changed; unless it's paused.
    const rearm = !found.paused && (!!input.schedule || adopt);
    // A timer set again starts its beat again (every so long, from now).
    const when = rearm ? timing(schedule) : {};
    const changed = {
      name: next.name,
      text: next.text,
      agent: next.agent,
      tool: next.tool,
      routine: next.routine,
      post: next.post,
      key: next.key,
      chatName: next.chatName,
      schedule: next.schedule,
      by: next.by,
      changedBy: me === next.by ? undefined : did ? me : found.changedBy,
      ...(next.post !== found.post ? { thread: undefined } : {}),
      ...(rearm ? { next: undefined, ...when } : {}),
    };
    // What it no longer has goes.
    const gone = Object.entries(changed).flatMap(([field, value]) =>
      value === undefined && found[field as keyof Routine] !== undefined ? [[field, ""]] : []
    );
    const done = await ctx.db.collection("routine").updateOne({ _id: found._id }, {
      $set: {
        ...Object.fromEntries(Object.entries(changed).filter(([, value]) => value !== undefined)),
        updated: new Date().toISOString(),
      },
      ...(gone.length ? { $unset: Object.fromEntries(gone) } : {}),
      ...(did ? { $inc: { rev: 1 } } : {}),
    });
    if (!done.matchedCount) throw invalid("No such routine here: it may have been deleted.");
    if (rearm) await arm(ctx, next);
    return { routine: found._id, ...when };
  },
});
