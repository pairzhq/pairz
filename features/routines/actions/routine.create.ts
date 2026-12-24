/**
 * `routine.create`: a routine in a space, made by someone who may write
 * there (an editor): what it does (what to send, to which of the agents
 * answering there; a tool of theirs to call; or another routine there to
 * run), when, and where it posts: always the same chat (`thread`, one in
 * that space they can read; else its first run's), a new one each run
 * (`post: "new"`), or one for each document that starts it (`post: "card"`).
 * It runs as them from then on: its timer is set in the same commit. One
 * that something which happens starts has none: `routine.start` hears it.
 */
import { defineAction, people, personOf } from "../../../runtime/mod.ts";
import type { Thread } from "../../chat/contract.ts";
import {
  asked,
  forbidden,
  inOwnName,
  invalid,
  nameFrom,
  posted,
  type RoutineInput,
  started,
  timerOf,
  timing,
  worked,
} from "../lib/routines.ts";
import { type Given, normalize, whenOf } from "../lib/schedule.ts";
import { may } from "../../spaces/contract.ts";

export default defineAction({
  description: "Makes a routine: a message to an agent, a tool or another routine, run in a " +
    "space on a schedule or when something happens there",
  allow: people,
  atomic: true,
  run: async (
    ctx,
    input: RoutineInput & {
      /** @minLength 1 */
      in: string;
      // Another routine of this space, which it runs.
      /** @minLength 1 */
      routine?: string;
      // The chat it posts in, with `post: "same"`: a chat in this space (where it's made from).
      /** @minLength 1 */
      thread?: string;
      // Made paused: it waits until it's resumed.
      paused?: boolean;
    },
  ) => {
    const by = personOf(ctx.actor);
    if (!by || ctx.actor?.kind !== "person") {
      throw forbidden("A routine is a person's: it runs as whoever makes it.");
    }
    if (!await may(ctx, "write", input.in)) {
      throw forbidden("Only those who may write in this space make routines there.");
    }
    asked(ctx);
    inOwnName(ctx);
    const schedule = await started(ctx, input.in, normalize(input.schedule as Given));
    const work = await worked(ctx, input.in, input, schedule);
    const post = posted(input.post ?? "same", schedule);
    // Read as the caller: a chat they can't see is as good as not there.
    const chat = post === "same" && input.thread
      ? await ctx.db.collection<Thread>("thread").findOne({ _id: input.thread })
      : null;
    if (post === "same" && input.thread && chat?.in !== input.in) {
      throw invalid("That chat isn't in this space, or isn't yours to see: pick one that is.");
    }
    const chatName = input.chatName?.trim();
    const id = crypto.randomUUID();
    const at = new Date().toISOString();
    const when = timing(schedule);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("routine").insertOne({
        _id: id,
        in: input.in,
        name: input.name?.trim() || nameFrom(work.text ?? work.tool?.name ?? ""),
        ...work,
        schedule,
        post,
        ...(post === "card" && input.key?.trim() ? { key: input.key.trim() } : {}),
        ...(chat ? { thread: chat._id } : {}),
        ...(chatName ? { chatName } : {}),
        by,
        at,
        ...(input.paused ? { paused: at } : when),
        runs: 0,
      });
      if (!input.paused && schedule.kind !== "event") {
        tx.schedule("routine.fire", { routine: id }, { ...whenOf(schedule), id: timerOf(id) });
      }
    });
    return { routine: id, ...(input.paused ? {} : when) };
  },
});
