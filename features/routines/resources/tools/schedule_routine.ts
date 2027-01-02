/**
 * `schedule_routine`, for agents ("remind me every Monday…"): a routine
 * posting back in this conversation, or in a new chat each run, made for the
 * person the agent works for, so it runs as them. Offered where that person
 * may make routines: a space they may write in. One that something which
 * happens would start goes on with nobody there to have asked, for whoever
 * causes it: the person says yes to that one first (chat's `ask`), each time.
 */
import type { Infer } from "../../../../runtime/mod.ts";
import { ask, tool } from "../../../chat/contract.ts";
import type { Routine } from "../../collections/routine.ts";
import { inOwnName, routinePath, started } from "../../lib/routines.ts";
import { describe, type Given, normalize, type scheduleSchema } from "../../lib/schedule.ts";
import { type In, line, offer, postsIn, whereFor } from "../../lib/tools.ts";
import { listOf, nameOf, namesFor } from "../../../spaces/contract.ts";

export default tool({
  // A routine runs as its person, with nothing of who asked for it.
  outside: false,
  offer,
  description: "Make a routine: a message sent to an agent on a schedule, here, as the person " +
    'you work for ("every weekday at 9:00, ask @researcher for the news on X", "remind me ' +
    "every Monday to send the report\"). text is what's sent each time, written as the person " +
    "would ask it; agent defaults to you. Give the person's timezone when you know it (ask " +
    "when the time matters and you don't); without one, it's UTC. Where it posts: by default " +
    "back in this chat (reminders, monitoring, anything that reads as one thread). Use post " +
    '"new" when each run is its own piece of work to open later (a daily analysis), and give ' +
    "chat_name. Tell them what you set up, and where it posts. In another space you can work " +
    "in, give in (its id): a routine there starts a new chat there each run; * runs it once in every " +
    "space, for who runs the org. It can also start " +
    "when something happens there (a card changes) instead of at a time: the person is asked " +
    "first. {card.title} in text is filled in from what started it.",
  run: async (input: {
    /** A short name: 'Monday report reminder'. */
    name?: string;
    /** @minLength 1 */
    text: string;
    /** Who it asks; you, by default. */
    agent?: string;
    /** kind daily, weekdays or weekly (days, 0 = Sunday) take time (24h, "09:00"); hours takes every (how many); once takes at ("2026-11-03T09:00", in timezone); cron takes cron (five fields). All but hours take timezone (IANA). event takes on (the event types that start it: "card.updated") and where (a filter on the event: { "doc.column": "done", "changed": "column" }), and no time. */
    schedule: Infer<typeof scheduleSchema>;
    /** same (default): always this chat; new: a new chat each run. */
    post?: "new" | "same";
    in?: In;
    /**
     * With post new, what each chat is called: "Pricing response · {date}". {date}, {time} (its timezone), {run} and {name} are filled in each run.
     * @maxLength 120
     */
    chat_name?: string;
  }, ctx) => {
    inOwnName(ctx);
    const where = await whereFor(ctx, input.in);
    if ("missing" in where) return where.missing;
    // A routine elsewhere can't post in this chat, which isn't there: a new chat there each run.
    const fresh = input.post === "new" || !where.here;
    const schedule = await started(
      ctx,
      await listOf(where.space, ctx),
      normalize(input.schedule as Given),
    );
    if (schedule.kind === "event") {
      const agent = input.agent ?? ctx.agent;
      const what = `${describe(schedule)}, ask @${agent}: ${input.text}`;
      const let_ = await ask(ctx, {
        owner: where.person,
        for: where.person,
        agent: ctx.agent,
        thread: ctx.thread,
        ...(ctx.in ? { in: ctx.in } : {}),
        work: "routines",
        on: where.space,
        detail: what,
        text: `set up a routine: ${what}`,
        answers: ["once", "deny"],
        doing: "set up a routine that starts by itself",
        question: `May I set up a routine that starts by itself, as you?\n${what}`,
      });
      if (let_ !== true) return let_;
    }
    const made = await where.as.call<{ routine: string; next?: string }>("routine.create", {
      in: where.space,
      ...(input.name ? { name: input.name } : {}),
      text: input.text,
      agent: input.agent ?? ctx.agent,
      schedule,
      ...(fresh
        ? {
          post: "new",
          ...(typeof input.chat_name === "string" ? { chatName: input.chat_name } : {}),
        }
        : { post: "same", thread: ctx.thread }),
    });
    const routine = await where.as.db.collection<Routine>("routine").findOne({
      _id: made.routine,
    });
    const names = await namesFor(ctx, [where.person, ...(routine ? [routine.by] : [])]);
    return routine
      ? `Made it: ${line(routine, names).slice(2)}. ${postsIn(routine)} It runs as ${
        nameOf(where.person, names)
      }; they can pause, ` +
        "change or delete it in this space's Routines. Whatever a run needs someone's yes " +
        "for stops that run until they answer: if it will, tell them they can allow it ahead " +
        `of time on its page (${routinePath(made.routine)}), or answer "for this routine" ` +
        "when it first asks."
      : "Made it.";
  },
});
