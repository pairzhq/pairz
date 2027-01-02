/** Threads: conversations, which may fork from another at a message. */
import type { Message } from "./message.ts";
import { type Team, teamOf } from "../lib/agents.ts";
import { isSubthread } from "../lib/chat-of.ts";
import { peopleNamed } from "../lib/people.ts";
import { respondersOf } from "../lib/responders.ts";
import { conversationOf } from "../lib/notes.ts";
import { said } from "../lib/summary.ts";
import { DREW, SAID } from "../lib/lineage.ts";
import {
  listedFrom,
  listOf,
  only,
  reachOf,
  rightsTo,
  type Seen,
  spacesOn,
} from "../../spaces/contract.ts";
import type { Integer } from "../lib/types.ts";
import {
  type Collection,
  defineCollection,
  people,
  personOf,
  type ReadContext,
} from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface ThreadFields {
  title?: string;
  // Named as one of its space's channels (`chat.open` or `chat.rename` with `channel`): front
  // ends that show channels list it among them, and every other thread (a routine's run, one an
  // agent started, an older chat) apart. Front ends that show chats don't tell them apart.
  channel?: boolean;
  // Its space's starter (`starterOf(space)`, its id): the channel it opens on when nothing else
  // is there. It stays: never archived, nor moved.
  starter?: boolean;
  // Its own default responder (`chat.answering`, or whom it was started with): who a message that
  // names nobody goes to. Empty, no agent: people talk there, and agents answer when @named (or a
  // question one of them asked). Without it, it follows what it's in (lib/responders.ts).
  agents?: string[];
  // Where it came from: a thread, and the message there it started at.
  parent?: { thread: string; message: string; [field: string]: unknown };
  // Its history starts with the parent's, up to and including that message: a fork (a subthread
  // is one). Without it, it starts empty (a new thread).
  fork?: boolean;
  // Who sees it: a list of spaces, or all of them (spaces' `Seen`). What's in it says its place
  // (`placeIn`): that one space, or, when several see it, the thread itself. A subthread says only
  // its conversation's place.
  in?: string[];
  // Who sees it changed, and its messages are on their way to say so (`chat.place`): how many it
  // has, how many say it, and where that got to.
  showing?: {
    of: Integer;
    done: Integer;
    since: string;
    at?: { thread: string; after?: string; [field: string]: unknown };
    [field: string]: unknown;
  };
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
  // When what agents had going here was last stopped (`chat.stop`): what turns over by then left
  // going wakes nobody as it ends (lib/delivery.ts `stoppedSince`).
  stopped?: string;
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
  // And those several spaces see, by themselves: what's in one says it (the spaces' rules).
  indexes: [["in", "at"], ["parent.thread"], {
    fields: ["at"],
    where: { "in.1": { $exists: true } },
  }],
  queries: {
    /**
     * Who answers in a space's conversations, or at a place several see (`here`, `default`; every agent,
     * `open`, without a roster), with what each is, and what any of `names`
     * that's an agent is: for front ends (who `@` offers, how an author shows).
     * With `thread`, `default` is who answers there by default. Its people
     * (`people`) are the others `@` names there, for those who are of it.
     */
    agents: {
      description:
        "Who answers in a space's conversations, with what each is, and the people of it",
      allow: people,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: async (_, asked, ctx): Promise<Team> => {
        const params = asked as { in?: string; names?: string[]; thread?: string };
        const { people, ...team } = await teamOf(ctx, params.in, params.names ?? []);
        const [named, responders] = await Promise.all([
          peopleNamed(ctx, { people, here: team.here }),
          params.thread ? respondersOf(ctx, params.thread, team) : team.default,
        ]);
        const me = personOf(ctx.actor);
        return {
          ...team,
          default: responders,
          people: named.filter((one) => one.id !== me),
          ...(!team.open && await onlyReads(ctx, params) ? { reads: true as const } : {}),
        };
      },
    },
    /**
     * What a conversation shows to who'd see it next (`in`, a list: `seen.set`,
     * and `chat.move`, to one space), for front ends to say before it's done:
     * how many messages and files anyone there reads in it (its subthreads'
     * and notes' too), and the other spaces its messages drew on (`drew`):
     * those the asker reaches, each with its name, and how many others
     * (`elsewhere`). Moved to one space, that one (`to`) and how many people
     * are in it (its members, as its page counts them). Null when they don't
     * reach one of those spaces.
     */
    moving: {
      description: "What a conversation shows to who'd see it next, before it's done",
      allow: people,
      run: async (_threads, asked, ctx) => {
        const params = asked as { thread: string; in: Seen };
        type Place = { _id: string; name: string; kind: string; owner?: string };
        const spaces = ctx.db.collection<Place>("space");
        const named = spacesOn(params.in);
        const into = named.length ? await spaces.find({ _id: { $in: named } }) : [];
        if (into.length < named.length) return null;
        const to = only(params.in) ? into[0] : undefined;
        const all = await conversationOf(ctx, params.thread);
        const messages = ctx.db.collection<Message>("message");
        const [drawn, said, files, members] = await Promise.all([
          messages.find({ thread: { $in: all }, ...DREW }, { projection: { drew: 1 } }),
          messages.countDocuments({ thread: { $in: all }, ...SAID }),
          ctx.db.collection("file").countDocuments({ thread: { $in: all }, ...SAID }),
          to ? ctx.db.collection<{ member: string }>("member").find({ space: to._id }) : [],
        ]);
        const ids = [...new Set(drawn.flatMap((m) => m.drew ?? []))]
          .filter((id) => id !== to?._id).sort();
        const reached = ids.length ? await spaces.find({ _id: { $in: ids } }) : [];
        const drew = ids.flatMap((id) => {
          const found = reached.find((s) => s._id === id);
          return found ? [placed(found)] : [];
        });
        return {
          ...(to
            ? {
              to: placed(to),
              people: new Set(
                members.flatMap((m) => m.member.startsWith("person:") ? [m.member] : []),
              ).size,
            }
            : {}),
          messages: said,
          files,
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
     * The latest conversations (with `in`, those a space sees, or, `*`, the
     * org; with `named` too, only those whose list names it), newest first, each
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
        "or the subthreads hanging from one's messages, at every depth",
      allow: people,
      run: async (threads, asked, ctx) => {
        const params = (asked === undefined ? {} : asked) as {
          limit?: number;
          in?: string;
          named?: boolean;
          archived?: boolean;
          channel?: boolean;
          // The subthreads hanging from this thread's messages instead, at every depth.
          under?: string;
        };
        if (params.under) return await subthreads(threads, ctx, params.under, params.limit ?? 20);
        const shelved = params.archived === true;
        const found = await threads.find(
          {
            fork: { $ne: true },
            archived: { $exists: shelved },
            ...(params.in ? params.named ? { in: params.in } : listedFrom(params.in, ctx) : {}),
            // Channels alone, or every other thread; both without it.
            ...(params.channel === undefined
              ? {}
              : { channel: params.channel ? true : { $ne: true } }),
          },
          { sort: { at: -1 }, limit: params.limit ?? 20 },
        );
        const recent = shelved ? found : await notesOut(threads, found);
        const by = await saying(ctx, recent.flatMap((t) => [t.opened, t.latest]));
        return recent.map((t) => ({
          ...t,
          first: said(by.get(t.opened ?? "")),
          last: said(by.get(t.latest ?? "")),
        }));
      },
    },
  },
});

/** Whether the asker, a person, reads what's at a place (or this thread, shared with them) and can't write. */
async function onlyReads(
  ctx: ReadContext,
  { in: place, thread }: { in?: string; thread?: string },
): Promise<boolean> {
  if (!place || ctx.actor?.kind !== "person" || ctx.actor.for) return false;
  const reach = await reachOf(ctx.actor, ctx);
  if (reach.get(place)?.can.has("write") || reach.get(`thread:${thread}`)?.can.has("write")) {
    return false;
  }
  return !(await rightsTo(ctx, await listOf(place, ctx))).write;
}

export type Thread = ThreadFields & { _id: string };

type Finds = Pick<Collection<Thread>, "find">;

/** A subthread as listed: what it opens and ends with, what it hangs from, and the way down. */
export type Listed = Thread & {
  first?: string;
  last?: string;
  // The message it hangs from.
  root?: string;
  // The subthreads it's in, from the one under the conversation down (none: right under it).
  path?: { thread: string; title?: string; root?: string }[];
};

/** What messages say, by id, read as whoever asks: what they may read, nothing more. */
async function saying(
  ctx: { db: { collection<T>(name: string): Pick<Collection<T>, "find"> } },
  ids: (string | undefined)[],
): Promise<Map<string, Message>> {
  const wanted = [...new Set(ids)].filter((id): id is string => !!id);
  const read = wanted.length
    ? await ctx.db.collection<Message>("message").find({ _id: { $in: wanted } })
    : [];
  return new Map(read.map((m) => [m._id, m]));
}

/**
 * The subthreads hanging from `under`'s messages, at every depth, latest
 * first: a read for each level down (another fork, `chat.fork`'s, isn't one).
 * Each says what it hangs from, and the subthreads it's in (`path`).
 */
async function subthreads(
  threads: Finds,
  ctx: { db: { collection<T>(name: string): Pick<Collection<T>, "find"> } },
  under: string,
  limit: number,
): Promise<Listed[]> {
  const all = new Map<string, Thread>();
  for (let level = [under]; level.length;) {
    const found = (await threads.find({ "parent.thread": { $in: level }, fork: true }))
      .filter(isSubthread)
      .filter((t) => !all.has(t._id));
    for (const t of found) all.set(t._id, t);
    level = found.map((t) => t._id);
  }
  const latest = [...all.values()].sort((a, b) => a.at < b.at ? 1 : a.at > b.at ? -1 : 0)
    .slice(0, limit);
  const above = (t: Thread): Thread[] => {
    const up: Thread[] = [];
    for (let at = all.get(t.parent!.thread); at; at = all.get(at.parent!.thread)) up.unshift(at);
    return up;
  };
  const paths = new Map(latest.map((t) => [t._id, above(t)]));
  const by = await saying(ctx, [
    ...latest.flatMap((t) => [t.opened, t.latest, t.parent!.message]),
    ...[...paths.values()].flat().map((t) => t.parent!.message),
  ]);
  return latest.map((t) => ({
    ...t,
    first: said(by.get(t.opened ?? "")),
    last: said(by.get(t.latest ?? "")),
    root: said(by.get(t.parent!.message)),
    path: paths.get(t._id)!.map((p) => ({
      thread: p._id,
      ...(p.title ? { title: p.title } : {}),
      ...(said(by.get(p.parent!.message)) ? { root: said(by.get(p.parent!.message)) } : {}),
    })),
  }));
}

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

/** What `thread.moving` answers: what a conversation shows to who'd see it next, and what it drew on. */
export type Moving = {
  /** Moved to one space: that one, and the people in it, as its page counts them. */
  to?: MovingPlace;
  people?: number;
  /** What anyone who sees it reads in it: its messages, and its files. */
  messages: number;
  files: number;
  /** The other spaces it drew on that the asker reaches. */
  drew: MovingPlace[];
  /** How many more it drew on that the asker doesn't reach. */
  elsewhere: number;
};

const placed = (s: MovingPlace): MovingPlace => ({
  _id: s._id,
  name: s.name,
  kind: s.kind,
  ...(s.owner ? { owner: s.owner } : {}),
});
