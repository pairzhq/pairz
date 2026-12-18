/** Threads: conversations, which may fork from another at a message. */
import type { Message } from "./message.ts";
import { teamOf } from "../lib/agents.ts";
import { isSubthread } from "../lib/chat-of.ts";
import { conversationOf } from "../lib/notes.ts";
import { said } from "../lib/summary.ts";
import type { Integer } from "../lib/types.ts";
import { type Collection, defineCollection, people } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ThreadFields {
  title?: string;
  // An agent working here may name it, as what it found (a routine's run, its own chat).
  renamable?: boolean;
  // Named as one of its space's channels (`chat.open` or `chat.rename` with `channel`): front
  // ends that show channels list it among them, and every other thread (a routine's run, one an
  // agent started, an older chat) apart. Front ends that show chats don't tell them apart.
  channel?: boolean;
  // Its space's starter (`starterOf(space)`, its id): the channel it opens on when nothing else
  // is there. It stays: never archived, nor moved.
  starter?: boolean;
  // Who a message nobody is mentioned in goes to.
  agents?: string[];
  // People talk here: a message that names no agent goes to the people it names (else nobody),
  // and no agent answers it. Agents still answer when @named, and a question one asks.
  peopleOnly?: boolean;
  // Where it came from: a thread, and the message there it started at.
  parent?: { thread: string; message: string; [field: string]: unknown };
  // Its history starts with the parent's, up to and including that message: a fork (a subthread
  // is one). Without it, it starts empty (a new thread).
  fork?: boolean;
  // The space it's in (see the access feature): its messages are there too.
  in?: string;
  // The chat these are notes about (`chat.notes`): one shared with someone outside its space (a
  // contact). They're kept beside it, in its space, and never shared with whoever it's shared
  // with. Their `title` is the chat's own; views call them staff notes, in the reader's words.
  about?: string;
  // What was held out of a conversation (`from`): replies only one person there could read, kept
  // in their Personal space (`chat.unmark`). Its `title` is that conversation's, as it was, as
  // notes' is their chat's: views say what it is around it, in the reader's words.
  held?: { from: string; [field: string]: unknown };
  // When it was archived (`chat.archive`): left out of lists of chats, until it's restored or a
  // message brings it back. Only a chat's own document says it: its staff notes and subthreads
  // go with it, and never carry it.
  archived?: string;
  // Its summary, kept as messages come (lib/summary.ts): how many, its first and latest.
  messages?: Integer;
  opened?: string;
  latest?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<ThreadFields>({
  // A space's latest conversations; those started from one (`chat.stop` stops them too).
  indexes: [["in", "at"], ["parent.thread"]],
  queries: {
    /**
     * Who answers in a space's conversations (`here`, `default`; every agent,
     * `open`, without a roster), with what each is, and what any of `names`
     * that's an agent is: for front ends (who `@` offers, how an author shows).
     */
    agents: {
      description: "Who answers in a space's conversations, with what each is",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (_, asked, ctx) => {
        const params = asked as { in?: string; names?: string[] };
        return teamOf(ctx, params.in, params.names ?? []);
      },
    },
    /**
     * What moving a conversation to the space `to` shows (`chat.move`), for
     * front ends to say before it's done: that space (`to`, as the asker
     * reads it; null when they don't), how many people are in it (its
     * members, as its page counts them), and the other spaces its messages
     * drew on (`drew`, theirs and its subthreads' and notes'): those the
     * asker reaches, each with its name, and how many others (`elsewhere`).
     */
    moving: {
      description: "What moving a conversation to another space shows, before it's done",
      allow: people,
      run: async (_threads, asked, ctx) => {
        const params = asked as { thread: string; to: string };
        type Place = { _id: string; name: string; kind: string; owner?: string };
        const spaces = ctx.db.collection<Place>("space");
        const to = await spaces.findOne({ _id: params.to });
        if (!to) return null;
        const all = await conversationOf(ctx, params.thread);
        const [said, members] = await Promise.all([
          ctx.db.collection<Message>("message").find(
            { thread: { $in: all }, "drew.0": { $exists: true } },
            { projection: { drew: 1, in: 1 } },
          ),
          ctx.db.collection<{ member: string }>("member").find({ space: params.to }),
        ]);
        const ids = [...new Set(said.flatMap((m) => m.drew ?? []))]
          .filter((id) => id !== params.to).sort();
        const reached = ids.length ? await spaces.find({ _id: { $in: ids } }) : [];
        const drew = ids.flatMap((id) => {
          const found = reached.find((s) => s._id === id);
          return found ? [placeOf(found)] : [];
        });
        return {
          to: placeOf(to),
          people: new Set(members.flatMap((m) => m.member.startsWith("person:") ? [m.member] : []))
            .size,
          drew,
          elsewhere: ids.length - drew.length,
        } satisfies Moving;
      },
    },
    /**
     * What `agent` would be sent in this thread now: the `llm` View of the
     * thread, as the asker reads it. What it was told before (`told`) is the
     * agent's: the turn part counts it (`chat.told`), so it has only what's
     * new, and the history goes without it, unless trusted code asks.
     */
    prompt: {
      description: "What an agent would be sent in a thread now, as the asker reads it",
      // People, and the agent itself.
      allow: (actor, params: { agent: string }) =>
        actor.kind === "person" || (actor.kind === "agent" && actor.id === params.agent),
      run: async (threads, asked, ctx) => {
        const params = asked as { thread: string; agent: string };
        const thread = await threads.findOne({ _id: params.thread });
        if (!thread) return null;
        const told = await ctx.call("chat.told", { thread: thread._id, agent: params.agent });
        return await ctx.render("llm.thread", thread, {
          viewer: { kind: "agent", name: params.agent },
          hints: { told },
        });
      },
    },
    /**
     * The latest conversations (in a space, with `in`), newest first, each
     * with how many messages it has and what its first and latest say, as
     * the asker may read them: at most `limit` (20), in two reads. Forks
     * (subthreads) show under the message they start at instead. Archived
     * chats (`chat.archive`) are left out, with their staff notes (one more
     * read only for notes whose chat isn't on the same page). `archived:
     * true` answers the archived chats instead (their notes and subthreads
     * go with them, unlisted).
     */
    recent: {
      description: "The latest conversations the asker reads, newest first, the archived ones, " +
        "or the subthreads hanging from one's messages",
      allow: people,
      run: async (threads, asked, ctx) => {
        const params = (asked === undefined ? {} : asked) as {
          limit?: number;
          in?: string;
          archived?: boolean;
          channel?: boolean;
          // The subthreads hanging from this thread's messages instead.
          under?: string;
        };
        const shelved = params.archived === true;
        const found = await threads.find(
          {
            ...(params.under
              ? { "parent.thread": params.under, fork: true }
              : { fork: { $ne: true } }),
            archived: { $exists: shelved },
            ...(params.in ? { in: params.in } : {}),
            // Channels alone, or every other thread; both without it.
            ...(params.channel === undefined
              ? {}
              : { channel: params.channel ? true : { $ne: true } }),
          },
          { sort: { at: -1 }, limit: params.limit ?? 20 },
        );
        // Hanging from a message only: another fork (`chat.fork`) isn't a subthread.
        const recent = params.under
          ? found.filter(isSubthread)
          : shelved
          ? found
          : await notesOut(threads, found);
        // What they open and end with, read as whoever asks: what they may read, nothing more.
        const ids = [...new Set(recent.flatMap((t) => [t.opened, t.latest]))]
          .filter((id): id is string => !!id);
        const read = ids.length
          ? await ctx.db.collection<Message>("message").find({ _id: { $in: ids } })
          : [];
        const by = new Map(read.map((m) => [m._id, m]));
        return recent.map((t) => ({
          ...t,
          first: said(by.get(t.opened ?? "")),
          last: said(by.get(t.latest ?? "")),
        }));
      },
    },
  },
});

export type Thread = ThreadFields & { _id: string };

type Finds = Pick<Collection<Thread>, "find">;

/**
 * A page of chats as listed, without the staff notes of a chat that's
 * archived. A chat on the page isn't (archived ones aren't listed), so only
 * notes whose chat is off it ask whether theirs is: no read when none are.
 */
async function notesOut(threads: Finds, found: Thread[]): Promise<Thread[]> {
  const listed = new Set(found.map((t) => t._id));
  const about = [
    ...new Set(found.flatMap((t) => t.about && !listed.has(t.about) ? [t.about] : [])),
  ];
  if (!about.length) return found;
  const away = new Set(
    (await threads.find({ _id: { $in: about }, archived: { $exists: true } }, {
      projection: { _id: 1 },
    })).map((t) => t._id),
  );
  return found.filter((t) => !t.about || !away.has(t.about));
}

/** A space as `thread.moving` names it: a Personal one by its person (`owner`). */
export type MovingPlace = { _id: string; name: string; kind: string; owner?: string };

/** What `thread.moving` answers: who'd see a conversation moved there, and what it drew on. */
export type Moving = {
  to: MovingPlace;
  /** People in that space, as its page counts them. */
  people: number;
  /** The other spaces it drew on that the asker reaches. */
  drew: MovingPlace[];
  /** How many more it drew on that the asker doesn't reach. */
  elsewhere: number;
};

const placeOf = (s: MovingPlace): MovingPlace => ({
  _id: s._id,
  name: s.name,
  kind: s.kind,
  ...(s.owner ? { owner: s.owner } : {}),
});
