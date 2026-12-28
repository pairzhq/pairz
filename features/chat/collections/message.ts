/** Messages: what people and agents said, and agents' private steps (their tool calls). */
import { type Collection, defineCollection, type Json, people } from "../../../runtime/mod.ts";
import { HISTORY } from "../lib/agents.ts";
import { awaitedOf } from "../lib/awaits.ts";
import { rootOf } from "../lib/chat-of.ts";
import { lineage } from "../lib/lineage.ts";
import { DELEGATED, type Integer, type Step } from "../lib/types.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface MessageFields {
  thread: string;
  // An agent's name or a person's.
  from: string;
  to: string[];
  text?: string;
  // An agent's step: the tools it called, with what each returned.
  toolCalls?: Json[];
  // Seen only by its sender (an agent's steps).
  private?: boolean;
  // The message this one answers.
  replyTo?: string;
  // False when the sender wants no reply.
  expectReply?: boolean;
  // The subthread that hangs from this message.
  subthread?: string;
  // The reply that opened it, when one did after this message was written (a person's, under
  // it): agents read the subthread there, where it came. Without it, it opened with this message.
  firstReply?: string;
  // Said in a subthread first, this one ("Also send to the channel"): its copy here.
  also?: string;
  // Agent messages since the last person's message.
  hops?: Integer;
  // The turn that wrote it: its steps, its answer, and what it sent.
  turn?: string;
  // Sent by a run of an agent to itself elsewhere (its copy, or its lead): the thread that run
  // works in, so each reads the other as it stands to it (lib/places.ts `Kin`).
  sentFrom?: string;
  // A notice's (the system's word that a job ended, `chat.notice`): the run that started the
  // job. The answer to it goes where that run's answer went: the work was for its asker.
  run?: string;
  // Sent by a run with a mode (send_message's, a tool's question): `await`, its run waits for
  // the reply (its step's `awaits`); `notify`, its run goes on, and a reply wakes its agent at
  // home. `step` is the step that sent it.
  mode?: string;
  step?: string;
  // Where what comes back to it goes: its run's thread, what the run answers, how many agent
  // messages in a row led to it, and whom it works for. Only trusted code reads it.
  home?: {
    thread: string;
    trigger: string;
    hops: Integer;
    by?: { kind: string; id: string; [field: string]: unknown };
    [field: string]: unknown;
  };
  // A step's: the replies its run waits for, each `<message>\n<who owes it>` (lib/awaits.ts).
  // Checked off as they come; empty, the run resumes.
  awaits?: string[];
  // What a run writes: the replies to its agent it read since what it wrote before, or as it
  // started or resumed. A notification of one it read has nothing left to tell it.
  took?: string[];
  // Ms its sender may write on before agents answer it (`chat.send`'s `quiet`).
  quiet?: Integer;
  failed?: boolean;
  // An answer with no words: its turn had nothing to say. Whoever asked is told so.
  silent?: boolean;
  // The space its thread is in.
  in?: string;
  // Files attached to it: what they are, and their id in the `file` collection.
  files?: {
    id: string;
    name: string;
    type: string;
    size: Integer;
    // A recording's length (ms) and loudness over time, for its player.
    voice?: { duration?: number; peaks?: number[]; [field: string]: unknown };
    // What an audio file says.
    transcript?: string;
    // Why it has none, when the org couldn't spend: `credits`, `budget`… (`spending`, to a contact).
    untranscribed?: string;
    [field: string]: unknown;
  }[];
  // Other spaces the work that wrote it read (the access feature's labels, for an agent's): on
  // the record, for whoever moves its conversation; never a gate.
  drew?: string[];
  // It stands where a reply went that not everyone here could read, and says only where (never
  // what it said, and no `text`): to the Personal space of `for`, the only one who could; with
  // no `for`, nowhere anyone here reads. Handed back from another space (`via` delegated), it's
  // that answer: it went to `for` alone, or stayed where it was written. Views say it in the
  // reader's words; it's stored as what happened, not as a sentence.
  held?: { for?: string; [field: string]: unknown };
  // Its turn was stopped (`chat.stop`): what it had written so far.
  stopped?: boolean;
  // What it answers by a tap, not typed: the choice tapped (`id`: what it means, as the app gave
  // it; its text is the `title`, what was read), and the addition it was in (`key`). A choice,
  // not a permission: anyone can send any id, and agents read it as it came (`[tapped: <id>]`),
  // so a tool acting on one checks it against what was shown there (`shown`, or the app's own
  // record of what it offered).
  tap?: { id: string; title?: string; key?: string; [field: string]: unknown };
  // How a person's message came, when not typed there: sent for them by what they set up (a
  // routine). It's still theirs; people and agents are told.
  via?: {
    // What sent it: `routine`.
    kind: string;
    // Which: "Morning news".
    name: string;
    // Where to see it, on this app.
    path?: string;
    [field: string]: unknown;
  };
  // Where an answer goes, when this was sent from another space: the chat that handed the work
  // here, which its sender waits in.
  back?: { thread: string; in?: string; from?: string; [field: string]: unknown };
  // Its model's state (thinking, signatures) on a step or an answer: sent back to that model in
  // its later calls, this turn's and the next ones'. Only trusted code reads it.
  state?: Record<string, unknown>;
  // What its sender was told before writing it, at the start of its turn (its `turn` contexts
  // that said something new): sent to it again here, in later turns. Only trusted code reads it.
  told?: { name: string; text: string; [field: string]: unknown }[];
  // An agent's answer: how far its turn had read its thread (the `at` of the newest message
  // there then). What others said there after that, while it wrote, it reads after the answer;
  // a person's message it had read is answered by it.
  knew?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<MessageFields>({
  // What it was told, its model's state and whom its run works for are the agent's: people's reads
  // and events go without.
  private: ["told", "state", "home"],
  // A thread's messages by when they were written: every read of a conversation, an agent's
  // window, its history's. The answer to a question, by what it answers; a turn's own, when its
  // turn runs again; what runs working in a thread sent (a person's next message there may answer
  // one of them).
  // A space's files, newest first (its Files tab).
  indexes: [["thread", "at"], ["replyTo"], ["turn"], ["home.thread", "at"], ["in", "at"]],
  queries: {
    /**
     * Everything in a thread, oldest first, agents' private steps included.
     * With `lineage`, a fork's history starts with what it inherited.
     */
    history: {
      description: "Everything in a thread, oldest first, agents' private steps included",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (messages, params, ctx) => {
        const { thread, lineage: inherited } = params as { thread: string; lineage?: boolean };
        return inherited
          ? lineage(ctx.db, thread, { limit: 1_000 })
          : messages.find({ thread }).sort({ at: 1 });
      },
    },
    /**
     * A conversation as people read it, oldest first: the thread through its
     * lineage, with the messages of the subthreads hanging from it beside
     * its own, the last `limit` (40) of them.
     */
    conversation: {
      description: "A conversation as people read it, its subthreads' messages beside its own",
      allow: people,
      run: async (messages, asked, ctx) => {
        const params = asked as { thread: string; limit?: number; folded?: boolean };
        const limit = params.limit ?? 40;
        const own = await lineage(ctx.db, params.thread, { limit });
        // Folded (channels'): subthreads show under their message, opened apart.
        if (params.folded) return own;
        // Opened on a subthread, its lineage holds the message it hangs from: its own messages
        // are already there, and aren't added twice.
        const subthreads = own.flatMap((m) =>
          m.subthread && m.subthread !== params.thread ? [m.subthread] : []
        );
        const inside = subthreads.length
          ? await messages.find({ thread: { $in: subthreads } }, { sort: { at: -1 }, limit })
          : [];
        const seen = new Set(own.map((m) => m._id));
        return [...own, ...inside.filter((m) => !seen.has(m._id))].sort((a, b) =>
          a.at < b.at ? -1 : a.at > b.at ? 1 : 0
        )
          .slice(-limit);
      },
    },
    /**
     * What an agent sees in a thread, oldest first: the thread through its
     * lineage (shared messages and its own steps), and the replies to what it
     * sent elsewhere, in place of the messages it sent (its steps show them).
     * A reply written in another thread says so (`elsewhere`: see `Visible`).
     */
    visible: {
      description: "What an agent sees in a thread, oldest first, with replies to what it sent",
      run: async (messages, asked, ctx): Promise<Visible[]> => {
        const params = asked as { thread: string; agent: string; since?: string };
        // Summarized (another feature's), from where it says; else a window that moves in batches.
        const read = await lineage(ctx.db, params.thread, {
          agent: params.agent,
          ...(params.since !== undefined ? { since: params.since } : { batched: true }),
        });
        // A subthread inherits the conversation up to the step that opened it: not that step, nor
        // what it sent beside the message it hangs from. Those commit as the step's calls end,
        // maybe after a run here first read this, so what it reads doesn't depend on when.
        const root = rootOf(params.thread);
        const opener = root ? read.find((m) => m._id === root)?.step : undefined;
        const recent = opener
          ? read.filter((m) => m._id !== opener && (m.step !== opener || m._id === root))
          : read;
        const sent = new Set(
          recent.flatMap((m) =>
            m.from === params.agent
              ? ((m.toolCalls ?? []) as Step[]).flatMap((c) => c.sent ?? [])
              : []
          ),
        );
        // Replies to what it sent, wherever they were written: found by what they reply to.
        const elsewhere = sent.size
          ? (await messages.find({ replyTo: { $in: [...sent] }, to: params.agent })
            .sort({ at: -1 })
            .limit(HISTORY))
            .filter((m) => m.thread !== params.thread)
            .map((m) => ({ ...m, elsewhere: true as const }))
          : [];
        const { hangs, opened } = await subthreadsIn(ctx.db, recent, params.thread);
        const got = new Set(elsewhere.map((m) => m._id));
        return [
          ...recent.map((m) => hangs.has(m._id) ? { ...m, hangs: hangs.get(m._id) } : m),
          ...elsewhere,
          ...opened.filter((m) => !got.has(m._id)).map((m) => ({
            ...m,
            elsewhere: true as const,
            opened: true as const,
          })),
        ]
          .map((m): Visible => fromItself(m, params) ? { ...m, self: true } : m)
          // What it sent, its steps show; what it sent itself from elsewhere, it reads as sent to it.
          .filter((m) => m.self || !sent.has(m._id))
          .sort((a, b) => a.at < b.at ? -1 : a.at > b.at ? 1 : 0);
      },
    },
    /**
     * Questions to `person` that an agent is still waiting on, newest first.
     * With `threads`, those asked there (a conversation and its subthreads):
     * found by thread, not among every message to them.
     */
    questions: {
      description: "Questions to a person that an agent is still waiting on, newest first",
      allow: (actor, params: { person: string }) =>
        actor.kind === "person" && actor.id === params.person,
      run: async (messages, given, ctx) => {
        const params = given as { person: string; threads?: string[] };
        const asked = await messages.find(
          {
            ...(params.threads ? { thread: { $in: params.threads } } : {}),
            to: params.person,
            replyTo: { $exists: false },
            expectReply: { $ne: false },
          },
          { sort: { at: -1 }, limit: 20 },
        );
        // Those a run still waits on them for (a message's, a tool's question), in one read.
        const open = new Set((await awaitedOf(ctx.db, asked, params.person)).map((m) => m._id));
        return asked.filter((m) => open.has(m._id));
      },
    },
  },
});

export type Message = MessageFields & { _id: string };

/**
 * A message as the `visible` query answers it: a reply it brings in from
 * another thread than the one asked about says so (`elsewhere`), so the
 * agent's prompt can say where it was written; one a subthread was opened
 * with says which (`hangs`), and so does the reply that opened one later
 * (`opened`), which the prompt shows only as that; one the agent sent itself
 * from elsewhere, which it reads as sent to it, says so (`self`). Never
 * stored.
 */
export type Visible = Message & { elsewhere?: true; hangs?: string; self?: true; opened?: true };

/**
 * Whether the agent sent `m` itself, from another run of its own, to the thread asked about: a
 * message a run sent with a mode, there (or opening the subthread that's there), or what it
 * answered there, brought in as a reply. Not what it handed to another space: that reads as
 * handed over (`via`).
 */
export const fromItself = (m: Visible, asked: { thread: string; agent: string }) =>
  m.from === asked.agent && m.to.includes(asked.agent) && m.via?.kind !== DELEGATED &&
  (m.elsewhere === true || (m.mode !== undefined && (m.subthread ?? m.thread) === asked.thread));

/**
 * The subthreads hanging from what an agent sees (`recent`), but the one it's in. One opened
 * with its message (an agent's `in: "subthread"`) is said on that message (`hangs`, by message);
 * one opened later, by a reply under a message it had read (`firstReply`), by that reply
 * (`opened`), where it came: what the agent was sent before stays as it was, so the provider's
 * prompt cache keeps it. One read, only when a subthread there opened later.
 */
async function subthreadsIn(
  db: { collection<T>(name: string): Pick<Collection<T>, "find"> },
  recent: Message[],
  here: string,
): Promise<{ hangs: Map<string, string>; opened: Message[] }> {
  const roots = recent.filter((m) => m.subthread && m.subthread !== here);
  const hangs = new Map(roots.flatMap((m) => m.firstReply ? [] : [[m._id, m.subthread!]]));
  const later = roots.flatMap((m) => m.firstReply ? [m.firstReply] : []);
  const opened = later.length
    ? await db.collection<Message>("message").find({ _id: { $in: later }, private: { $ne: true } })
    : [];
  return { hangs, opened };
}
