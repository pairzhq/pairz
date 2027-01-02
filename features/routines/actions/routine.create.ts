/**
 * `routine.create`: a routine in a space, made by someone who may write
 * there (an editor), or in all of them (`in: "*"`), by who runs the org:
 * what it does (what to send, to which of the agents
 * answering there; a tool of theirs to call; or another routine there to
 * run), when, and where it posts: always the same chat (`thread`, one seen
 * there that they can read; else its first run's, in each space), a new one each run
 * (`post: "new"`), or one for each document that starts it (`post: "card"`).
 * It runs as them from then on: its timer is set in the same commit. One
 * that something which happens starts has none: `routine.start` hears it.
 */
import { defineAction, people, personOf } from "../../../runtime/mod.ts";
import { placeIn as chatPlace, type Thread } from "../../chat/contract.ts";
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
import { askedOf, spacesInUse } from "../lib/places.ts";
import { allSee, inBoth, listFor, listOf, may, mustMake, only } from "../../spaces/contract.ts";

/** @minLength 1 */
type Space = string;

export default defineAction({
  description: "Makes a routine: a message to an agent, a tool or another routine, run in a " +
    "space on a schedule or when something happens there",
  allow: people,
  atomic: true,
  run: async (
    ctx,
    input: RoutineInput & {
      // Where: a space's id, `*`, a channel several spaces see; or the list of who sees it.
      in: Space | Space[];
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
    if (typeof input.in === "string" && !await may(ctx, "write", input.in)) {
      throw forbidden("Only those who may write in this space make routines there.");
    }
    asked(ctx);
    inOwnName(ctx);
    const list = await listFor(ctx, input.in);
    await mustMake(ctx, list, input.name ?? input.text ?? "");
    const schedule = await started(ctx, list, normalize(input.schedule as Given));
    const post = posted(input.post ?? "same", schedule);
    // Read as the caller: a chat they can't see is as good as not there.
    const chat = post === "same" && input.thread
      ? await ctx.db.collection<Thread>("thread").findOne({ _id: input.thread })
      : null;
    const there = chatPlace(chat);
    const seen = there ? await listOf(there, ctx.as()) : [];
    if (post === "same" && input.thread && !inBoth(seen, list).length) {
      throw invalid("That chat isn't in this space, or isn't yours to see: pick one that is.");
    }
    if (chat && schedule.kind === "event" && !allSee(seen, list)) {
      throw invalid(
        "More spaces see that chat than what starts this: pick one that only its spaces see.",
      );
    }
    // It works where it posts: in a chat several spaces see, with what they all have.
    const work = await worked(
      ctx,
      there && only(seen) === undefined
        ? there
        : typeof input.in === "string"
        ? input.in
        : askedOf(list, await spacesInUse(ctx.as())),
      list,
      input,
      schedule,
    );
    const chatName = input.chatName?.trim();
    const id = crypto.randomUUID();
    const at = new Date().toISOString();
    const when = timing(schedule);
    await ctx.transaction(async (tx) => {
      await tx.db.collection("routine").insertOne({
        _id: id,
        in: list,
        name: input.name?.trim() || nameFrom(work.text ?? work.tool?.name ?? ""),
        ...work,
        schedule,
        post,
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
