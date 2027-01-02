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
import { placeOf, type Seen, sharedWith } from "../../spaces/contract.ts";
import type { Message } from "../collections/message.ts";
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
  run: async (ctx, input: { id: string; in?: string[] }) => {
    const system = ctx.as();
    const thread = await system.db.collection<Thread>("thread").findOne({ _id: input.id });
    if (!thread) return {};
    if (input.in && !await starts(system, thread, input.in)) return {};
    await goesOn(system, input.id);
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
  if (list.length > 1 && (await sharedWith(ctx, "thread", thread._id)).length) {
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
  const messages = ctx.db.collection<Message>("message");
  const files = ctx.db.collection("file");
  const root = await threads.findOne({ _id: id });
  if (!root?.showing) return;
  const { since } = root.showing;
  const notes = await threads.findOne({ _id: notesOf(id) });
  const wholes = [root, ...(notes ? [notes] : [])];
  const places = await Promise.all(wholes.map(async (whole) => ({
    place: placeIn(whole)!,
    whole: whole._id,
    hanging: await subthreadsOf(ctx, whole._id),
  })));
  /** One commit: what changes, and how far it got. Whether a timer goes on from here. */
  const step = async (
    write: (tx: Parameters<Parameters<Context["transaction"]>[0]>[0]) => unknown,
    n: number,
    at: { thread: string; after?: string },
  ): Promise<boolean> => {
    const over = Date.now() > until;
    await ctx.transaction(async (tx) => {
      await write(tx);
      await tx.db.collection("thread").updateOne({ _id: id }, {
        $inc: { "showing.done": n },
        $set: { "showing.at": at },
      });
      tx.schedule("chat.place", { id }, later(id, over ? 0 : RESUME));
    });
    return over;
  };
  const from = root.showing.at;
  // (Where it got to may be gone since: from the start, then, over what's left.)
  let reached = !places.some(({ whole, hanging }) =>
    [whole, ...hanging].includes(from?.thread ?? "")
  );
  for (const { place, whole, hanging } of places) {
    // A subthread that says the conversation is read by its list, whatever its messages say still;
    // one that says a space, by what they say: so the first goes ahead of them, the other after.
    const first = place.startsWith("thread:");
    for (const thread of [whole, ...hanging]) {
      if (!reached && thread !== from!.thread) continue;
      let after = reached ? undefined : from!.after;
      reached = true;
      const says = (when: boolean) =>
        when && thread !== whole
          ? threads.updateOne({ _id: thread, in: { $ne: place } }, { $set: { in: [place] } })
          : undefined;
      await says(first);
      const rest = { thread, in: { $ne: place } };
      for (;;) {
        const page = await messages.find(after ? { ...rest, at: { $gte: after } } : rest, {
          sort: { at: 1 },
          limit: PAGE,
          projection: { at: 1 },
        });
        if (!page.length) break;
        after = page.at(-1)!.at;
        const ids = page.map((m) => m._id);
        const over = await step(
          (tx) =>
            tx.db.collection("message").updateMany({ _id: { $in: ids } }, { $set: { in: place } }),
          ids.length,
          { thread, after },
        );
        if (over) return;
      }
      for (;;) {
        const page = await files.find(rest, { limit: FILES, projection: { _id: 1 } });
        if (!page.length) break;
        const ids = page.map((f) => f._id);
        const over = await step(
          (tx) =>
            tx.db.collection("file").updateMany({ _id: { $in: ids } }, { $set: { in: place } }),
          0,
          { thread, after },
        );
        if (over) return;
      }
      await says(!first);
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
