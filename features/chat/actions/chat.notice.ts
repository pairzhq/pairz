/**
 * `chat.notice`: word, from the system, to an agent at home (its run's
 * thread), of how something its run started ended (a job on a computer): a
 * reply to the tool call that started it, which wakes the agent there, for
 * whom its run worked. Its turn is a notification's (it doesn't run if a turn
 * of that agent there read the notice already), but the work was someone's:
 * its answer goes where the answer of the run that started the job went, to
 * whoever that run answered (lib/delivery.ts `answer`). Said
 * once, however often it's called (`<of>:ended`); never to a run that was
 * stopped, and after a stop of the chat's work it's only said: it wakes
 * nobody (lib/delivery.ts `stoppedSince`). Trusted code's (the feature that
 * started it), as the system.
 */
import { defineAction } from "../../../runtime/mod.ts";
import type { Message } from "../collections/message.ts";
import { now } from "../lib/agents.ts";
import { chatOfId } from "../lib/chat-of.ts";
import { noted } from "../lib/summary.ts";
import type { Integer } from "../lib/types.ts";

// What it says, and to whom. Its comments are `//`: a doc comment would be a description its
// schema never had.
type Notice = {
  // What ended (the notice is `<of>:ended`), the tool call that started it (what the notice
  // replies to), and the run that made that call.
  of: string;
  replyTo?: string;
  run?: string;
  // The agent, at home: its run's thread (in space `in`), its hops, whom it worked for.
  agent: string;
  thread: string;
  in?: string;
  hops: Integer;
  by?: { kind: string; id: string; [field: string]: unknown };
  text: string;
  // What it's about, as the chat shows it: a job, by name.
  via: { kind: string; name: string };
};

export default defineAction({
  run: async (ctx, input: Notice) => {
    const system = ctx.as();
    const messages = system.db.collection<Message>("message");
    if (input.run && (await messages.findOne({ _id: `${input.run}:reply` }))?.stopped) {
      return { told: false };
    }
    const notice = {
      _id: `${input.of}:ended`,
      thread: input.thread,
      ...(input.in ? { in: input.in } : {}),
      from: "system",
      to: [input.agent],
      text: input.text,
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
      // Whose work it was: the answer to it goes where that run's answer went (lib/delivery.ts).
      ...(input.run ? { run: input.run } : {}),
      via: input.via,
      hops: input.hops,
      at: now(),
    };
    const chat = await chatOfId(system.db, input.thread);
    try {
      await system.transaction(async (tx) => {
        await tx.db.collection("message").insertOne(notice);
        await noted(tx, notice, chat);
        tx.emit("turn.requested", {
          thread: input.thread,
          agent: input.agent,
          trigger: notice._id,
          hops: input.hops,
          notified: notice.at,
          ...(input.by ? { by: input.by } : {}),
        }, { id: `${notice._id}:${input.agent}:notified` });
      });
    } catch (error) {
      // Said already, by a call before this one.
      if ((error as { code?: string }).code === "duplicate_key") return { told: false };
      throw error;
    }
    return { told: true };
  },
});
