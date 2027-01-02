/**
 * `chat.place`: who sees a conversation changes (`seen.set`, which checks who
 * may, and `chat.move`, which shows it to another space instead), and all
 * that's in it goes with it. From several spaces to several others, that's
 * its list alone: what's in it says the conversation, which says who reads
 * it. Where it is changes when one space sees it, before or after, or all do:
 * then each message and file says another place (`placeIn`), and so does each
 * subthread, and its notes go beside it still.
 *
 * **Reads are right halfway.** The list is first, in the commit that starts
 * it: whoever is taken off loses the conversation there and then. A message
 * still saying the old place is read by whoever that place lets, among those
 * who read it before, so nobody new sees more than they will, and whoever is
 * on both lists never misses any of it (lib/rules.ts reads what says the
 * conversation itself by its list too). Whoever is new to it sees its
 * history arrive.
 *
 * **However long it is.** It goes a page at a time, each its own commit that
 * says how far it got (`showing`, on the thread: a page shows it), so no
 * commit is ever long, and a timer set with each one goes on from there if
 * this stops, or has gone on for a while.
 *
 * Not while agents are writing in it: a running turn writes where the
 * conversation was when it started (a waiting one, resumed, reads it again).
 * Its notes and subthreads go only with it, never on their own; a space's
 * first channel stays there, and so does a chat with someone outside the org,
 * in one space. Internal: no one calls it but for who may.
 */
import { type Context, defineAction, failure } from "../../../runtime/mod.ts";
import { placeOf, type Seen, sharedWith, thingAt } from "../../spaces/contract.ts";
import type { Thread } from "../collections/thread.ts";
import { isSubthread, placeIn } from "../lib/chat-of.ts";
import { notesOf, subthreadsOf } from "../lib/notes.ts";

/** How many messages a commit rewrites; files, which carry their content, fewer. */
const PAGE = 2_000;
const FILES = 25;
/** How long a call goes on before a timer takes it on, and how long after a commit one would. */
const SPELL = 3_000;
const RESUME = 60_000;

const refused = (message: string, code = "invalid") => failure(code, message, { public: true });

export default defineAction({
  description: "Takes a conversation, with everything in it, to who sees it now",
  record: false,
  run: async (given, input: { id: string; in?: string[] }) => {
    const ctx = given.as();
    const thread = await ctx.db.collection<Thread>("thread").findOne({ _id: input.id });
    if (!thread) return {};
    if (input.in && !await starts(ctx, thread, input.in)) return {};
    await goesOn(ctx, input.id);
    return {};
  },
});

/** Its list changes, and where it is, if it does: whether anything in it has to follow. */
async function starts(ctx: Context, thread: Thread, list: Seen): Promise<boolean> {
  if (thread.about) throw refused("Staff notes go wherever their chat goes: move the chat.");
  if (isSubthread(thread)) {
    throw refused(
      "A thread under a message goes wherever its conversation goes: move the conversation.",
    );
  }
  if (thread.starter) {
    throw refused("A space's first channel stays in its space: it's where the space opens.");
  }
  if (list.length > 1 && (await sharedWith(`thread:${thread._id}`, ctx)).length) {
    throw refused("A chat with someone outside the org stays in one space: they're in it too.");
  }
  const notes = notesOf(thread._id);
  const mine = { _id: { $in: [thread._id, notes] } };
  if (placeIn(thread) === placeOf("thread", { _id: thread._id, in: list })) {
    await ctx.db.collection("thread").updateMany(mine, { $set: { in: list } });
    return false;
  }
  if (thread.showing) {
    throw refused(
      "Its messages are still on their way from the last time who sees it changed: wait for them.",
      "busy",
    );
  }
  const all = [
    thread._id,
    notes,
    ...await subthreadsOf(ctx, thread._id),
    ...await subthreadsOf(ctx, notes),
  ];
  if (await ctx.db.collection("live").countDocuments({ thread: { $in: all } })) {
    throw refused("Agents are writing in this conversation: wait for them, or stop them.", "busy");
  }
  const of = await ctx.db.collection("message").countDocuments({ thread: { $in: all } });
  await ctx.transaction(async (tx) => {
    await tx.db.collection("thread").updateMany(mine, { $set: { in: list } });
    const showing = { of, done: 0, since: new Date().toISOString() };
    await tx.db.collection("thread").updateOne({ _id: thread._id }, { $set: { showing } });
    tx.schedule("chat.place", { id: thread._id }, later(thread._id));
  });
  return true;
}

/** The timer that goes on with it: one each, set again with every commit. */
const later = (id: string, ms = RESUME) => ({ at: Date.now() + ms, id: `chat.place:${id}` });

/** What's in it says where it is now, from where it got to; or, after a while, a timer goes on. */
async function goesOn(ctx: Context, id: string): Promise<void> {
  const until = Date.now() + SPELL;
  const threads = ctx.db.collection<Thread>("thread");
  const root = await threads.findOne({ _id: id });
  if (!root?.showing) return;
  const { since } = root.showing;
  /** One commit: these say `place`, and how far it got. Whether a timer goes on from here. */
  const step = async (of: "message" | "file", ids: string[], place: string): Promise<boolean> => {
    const over = Date.now() > until;
    await ctx.transaction(async (tx) => {
      await tx.db.collection(of).updateMany({ _id: { $in: ids } }, { $set: { in: place } });
      if (of === "message") {
        await tx.db.collection("thread").updateOne({ _id: id }, {
          $inc: { "showing.done": ids.length },
        });
      }
      tx.schedule("chat.place", { id }, later(id, over ? 0 : RESUME));
    });
    return over;
  };
  const places: { place: string; whole: string }[] = [];
  for (const whole of await threads.find({ _id: { $in: [id, notesOf(id)] } })) {
    const place = placeIn(whole)!;
    places.push({ place, whole: whole._id });
    // A subthread that says the conversation is read by its list, whatever its messages say still;
    // one that says a space, by what they say: so the first goes ahead of them, the other after.
    const first = !!thingAt(place);
    for (const thread of [whole._id, ...await subthreadsOf(ctx, whole._id)]) {
      const says = async () => {
        if (thread === whole._id) return;
        await threads.updateOne({ _id: thread, in: { $ne: place } }, { $set: { in: [place] } });
      };
      if (first) await says();
      for (const [of, limit] of [["message", PAGE], ["file", FILES]] as const) {
        for (let after = "";;) {
          const page = await ctx.db.collection<{ _id: string; at: string }>(of).find(
            { thread, in: { $ne: place }, at: { $gte: after } },
            { sort: { at: 1 }, limit, projection: { at: 1 } },
          );
          if (!page.length) break;
          after = page.at(-1)!.at;
          if (await step(of, page.map((one) => one._id), place)) return;
        }
      }
      if (!first) await says();
    }
  }
  // What was being said as it changed, by whoever had read where it was: it says so now too.
  await ctx.transaction(async (tx) => {
    for (const { place, whole } of places) {
      const hanging = await subthreadsOf(ctx, whole);
      const to = { $set: { in: place } };
      const late = {
        thread: { $in: [whole, ...hanging] },
        at: { $gte: since },
        in: { $ne: place },
      };
      await tx.db.collection("message").updateMany(late, to);
      await tx.db.collection("file").updateMany(late, to);
      if (hanging.length) {
        await tx.db.collection("thread").updateMany(
          { _id: { $in: hanging }, in: { $ne: place } },
          { $set: { in: [place] } },
        );
      }
    }
    await tx.db.collection("thread").updateOne({ _id: id }, { $unset: { showing: "" } });
    tx.unschedule(`chat.place:${id}`);
  });
}
