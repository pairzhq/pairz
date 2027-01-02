/**
 * A conversation on the web (kind `thread`): its header, what was said
 * (subthreads' messages beside its own), what agents are writing right now,
 * and where you type. Each message and each reply being written is a part
 * of its own: a token redraws its reply alone. Messages from one author in a
 * row group under one name; questions an agent waits on you for say so.
 * Over where you type, what other front ends put there (the `conversation`
 * resource: a View each, with hints `{ thread, in, working }`), such as an
 * agent waiting on your OK once its turn is over. Its header's menu moves it
 * to another space (the command palette's space picker), as the palette
 * does. Agents show as they're named (Maya, with her emoji), wherever they
 * wrote, are written to or work, and `@` lists those answering in the
 * chat's space and its people (`thread.agents`). A message refused for a reason another
 * front end helps with (the `refusals` resource: `not_here`, spaces') shows
 * that front end's View over where you type, as does what they want known
 * before sending (`composerNotes`); what they want done first, before it
 * sends (the `conversation` resource's `beforeSend`: take the chat over,
 * check what's typed), is asked as it does, and may hold it. A message of yours waiting for an agent
 * still at work on an earlier one says so (see queued.tsx).
 *
 * Its header's menu archives it, or restores it (`chat.archive`), saying
 * the newest message it draws (its notes' too, while their lane is open);
 * archived, the page says so calmly under the header, with Restore, as its
 * staff notes' page does (archived with it). Writing in it brings it back.
 *
 * Where threads under messages fold (channels'), the one the address names
 * (`?thread=`) opens in a lane beside it, and one opened as a page says the
 * way down to it (see replies.tsx). A thread under a message goes where its
 * chat goes: it isn't moved alone.
 *
 * A chat shared with someone outside its space (a contact, a member of the
 * chat alone: `thread:<id>`) has staff notes beside it, its team's alone
 * (see notes-lane.tsx and notes.tsx): the header's button opens them (a
 * switch on a phone), its box says who it's shared with, and naming an
 * agent there offers to ask in the notes instead. Notes opened as a page
 * say what they're about, and their messages' words can go on to the chat.
 */
import { type ReactNode, useEffect } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Icon } from "../../../../hosts/web/mod.ts";
import type { Live } from "../../collections/live.ts";
import type { Mention } from "../../collections/mention.ts";
import type { Message } from "../../collections/message.ts";
import type { Thread } from "../../collections/thread.ts";
import type { Team } from "../agents.ts";
import { placeIn, seenOf, usedAt } from "../chat-of.ts";
import { notesOf } from "../notes.ts";
import type {
  ComposerControl,
  ComposerNote,
  ConversationView,
  RefusalView,
  Sending,
} from "../types.ts";
import { mentionable, mentionablePeople, shownAll } from "./agents.ts";
import { beforeSend } from "./before-send.ts";
import { Composer, type Mentioned } from "./composer.tsx";
import { drawnLatest } from "./archive.tsx";
import { ArchivedNote } from "./archived-note.tsx";
import { notesOpen, setNotesOpen } from "./lane.ts";
import { Header, type Someone } from "./header.tsx";
import { pageIn, threadPath } from "./here.ts";
import { Missing } from "./missing.tsx";
import {
  type Lane,
  MentionHint,
  NotesBanner,
  NotesSwitch,
  NotesToggle,
  OnlyTeam,
  WithNotes,
} from "./notes-lane.tsx";
import { threadTitle } from "./listed.ts";
import { Over } from "./over.tsx";
import { plain } from "./plain.ts";
import type { SendTo } from "./send-on.tsx";
import STYLE from "./style.css.ts";
import { Transcript } from "./transcript.tsx";
import { waitingOn } from "./waiting.ts";
import { foldWork } from "./work.ts";
import { byAgent, names } from "./who.ts";
import { say } from "./words.ts";
import {
  ALL,
  nameOf,
  namesIn,
  picturesIn,
  type Seen as SeenList,
  spaceAt,
} from "../../../spaces/contract.ts";
import { SeenTag, useAlone } from "../../../spaces/contract.web.ts";
import { DELEGATED } from "../types.ts";
import { channels, threadsOf } from "../threads.ts";
import { rememberLast } from "./add.tsx";
import { Seen } from "./seen.tsx";
import {
  hangs,
  openIn,
  type Replies,
  rootOf,
  ThreadBanner,
  threadName,
  threadTalk,
  trailOf,
} from "./replies.tsx";

/** Messages this close after the one before, from the same author, go under its name. */
const GROUP_MS = 5 * 60_000;

type Space = { _id: string; name: string; kind: string };

export const conversationView = (t: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  if (!t._id) return ctx.show("home", {}, ctx.hints);
  const here = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const me = ctx.viewer?.name ?? "";
  // Undefined while it's read; null when it isn't there, or isn't theirs to see.
  const thread = ctx.db.collection<Thread>("thread").findOne({ _id: t._id }).value;
  const fresh = here ? `/?in=${encodeURIComponent(here)}` : "/";
  const settings = threadsOf(ctx);
  const folded = settings.replies === "folded";
  // Where threads fold, one under a message not made yet (its first reply makes it): the message.
  const unmade = folded && thread === null ? rootOf(t._id) : undefined;
  const root = unmade ? ctx.db.collection<Message>("message").findOne({ _id: unmade }).value : null;
  if (thread === undefined || root === undefined) {
    return <section className="chat" aria-busy="true" />;
  }
  // A thread under a message, where they fold (channels'): that message first, the way down over it.
  if (folded && (thread ? hangs(thread) : !!root)) {
    return threadPage(ctx, t._id, thread);
  }
  if (thread === null) {
    return (
      <>
        <style href="chat-web" precedence="pairz">{STYLE}</style>
        <Missing fresh={fresh} />
      </>
    );
  }
  // The space its page is in: its own, or, when more see it, where the reader came from.
  const at = pageIn(thread, here);
  // Who's outside its space: this chat's, or, for notes, the chat's they're about.
  const outside = outsideIn(ctx, thread.about ?? t._id);
  const shared = !!outside && !thread.about;
  const notesId = notesOf(t._id);
  const notes = shared
    ? ctx.db.collection<Thread>("thread").findOne({ _id: notesId }).value
    : undefined;
  // Notes are archived with their chat: it says whether they are.
  const chat = thread.about
    ? ctx.db.collection<Thread>("thread").findOne({ _id: thread.about }).value
    : thread;
  const archived = !!chat?.archived;
  const lane: Lane | undefined = shared
    ? {
      chat: t._id,
      name: outside.name,
      ...(at ? { in: at } : {}),
      ...(notes ? { notes: notes._id } : {}),
    }
    : undefined;
  // The newest message the page draws: its own, and its notes' while their lane is open.
  const drawn = drawnLatest(ctx, t._id, false);
  const withNotes = lane ? drawnLatest(ctx, t._id, true) : drawn;
  // Its address, with no thread open; folded, the thread the address opens beside it (one of its
  // own: the way down to it ends here), and the way down.
  const page = threadPath(t._id, at);
  const asked = folded ? openIn(ctx.hints.query) : undefined;
  const trail = asked ? trailOf(ctx, asked) : undefined;
  const open = asked && (!trail || trail.chat === t._id) ? asked : undefined;
  const { main, title, people, space, seen, responder, reads } = talk(ctx, {
    id: t._id,
    thread,
    ...(folded ? { folded: true, beside: page, ...(open ? { open } : {}) } : {}),
    ...(thread.about
      ? {
        placeholder: say("notesPlaceholder"),
        note: <OnlyTeam />,
        ...(outside ? { sendTo: outside } : {}),
      }
      : {}),
    ...(shared
      ? {
        note: (
          <span className="chat-shared">
            <Icon name="eye" size={13} />
            {say("sharedWith", { name: outside.name })}
          </span>
        ),
        mentionNote: (typed: Mentioned) => (
          <MentionHint who={me} notes={notesId} name={outside.name} typed={typed} />
        ),
      }
      : {}),
  });

  return (
    <section className="chat" aria-label={say("conversation")}>
      <style href="chat-web" precedence="pairz">{STYLE}</style>
      {settings.landing === "last" && at && !thread.about && !thread.held &&
          !thread.fork && (!channels(settings) || thread.channel)
        ? <Remember space={at} thread={t._id} />
        : null}
      <Header
        title={title.length > 90 ? `${title.slice(0, 88)}…` : title}
        thread={t._id}
        space={space}
        seen={seen}
        people={people}
        reads={reads}
        {...(settings.create === "header" ? { fresh } : {})}
        named={channels(settings)}
        channel={!!thread.channel}
        starter={!!thread.starter}
        hangs={hangs(thread)}
        {...(responder ? { responder } : {})}
        {...(folded ? { threads: { chat: t._id, who: me, ...(open ? { leave: page } : {}) } } : {})}
        call={ctx.call}
        tools={lane ? <NotesToggle who={me} count={notes?.messages} /> : undefined}
        archive={{
          archived,
          // With a notes' lane, which may open after it's drawn: asked as it's archived.
          latest: lane ? () => notesOpen(me) ? withNotes : drawn : drawn,
          ...(lane?.notes
            ? { notes: () => setNotesOpen(me, true) }
            : thread.about
            ? { open: threadPath(thread.about, at) }
            : {}),
        }}
      />
      {thread.about
        ? (
          <NotesBanner
            name={outside?.name ?? say("yourContact")}
            href={threadPath(thread.about, at)}
          />
        )
        : null}
      {archived ? <ArchivedNote thread={t._id} notes={!!thread.about} call={ctx.call} /> : null}
      {lane ? <NotesSwitch who={me} count={notes?.messages} /> : null}
      <WithNotes
        who={me}
        lane={lane}
        aside={folded
          ? {
            page,
            ...(at ? { in: at } : {}),
            name: hashed(title, thread),
            ...(open ? { open } : {}),
            steps: trail?.steps ?? [],
          }
          : undefined}
        threads={folded
          ? {
            chat: t._id,
            ...(at ? { in: at } : {}),
            beside: page,
            name: hashed(title, thread),
          }
          : undefined}
      >
        {main}
      </WithNotes>
    </section>
  );
};

/**
 * Who a chat is shared with outside its space (its members: contacts, or
 * people let into it alone), as the viewer reads them: as a sentence names
 * them, and how a message is addressed to them there (`to`); undefined when
 * it's shared with nobody outside.
 */
export function outsideIn(ctx: ViewContext<ReactNode>, chat: string): SendTo | undefined {
  const members = (ctx.db.collection<{ member: string }>("member")
    .find({ space: `thread:${chat}` }).value ?? [])
    .map((m) => m.member)
    .filter((id) => id.startsWith("contact:") || id.startsWith("person:"));
  if (!members.length) return undefined;
  const known = namesIn(ctx, members);
  // A contact with no name yet is "your contact"; a person shows by their id at least.
  const named = members.flatMap((id) =>
    known[id] ?? (id.startsWith("person:") ? [nameOf(id, known)] : [])
  );
  return {
    thread: chat,
    to: members.map((id) => id.startsWith("person:") ? id.slice("person:".length) : id),
    name: named.length ? names(named) : say("yourContact"),
  };
}

/** What a conversation shows under its header, for its page and for its notes' lane. */
export type Talk = {
  id: string;
  /** Its document; null for notes not made yet. */
  thread: Thread | null;
  /** Where it is (its place), until there's a document to say (the chat's, for its notes). */
  in?: string;
  /** Until there's a document, the conversation it will answer as (notes': their chat). */
  as?: string;
  placeholder?: string;
  /** Where its messages' words may go on to (notes': the chat, for its contact). */
  sendTo?: SendTo;
  /** A line under where you type. */
  note?: ReactNode;
  /** Over where you type, while what's typed names agents (see `Composer`). */
  mentionNote?(typed: Mentioned): ReactNode;
  /** In place of what was said, while there's no document (notes not made yet). */
  empty?: ReactNode;
  /** The conversation to send to, made first when it isn't yet (notes, on first use). */
  made?(): Promise<string>;
  /** Whether where you type takes the keys once shown (see `Composer`). */
  autoFocus?: boolean | (() => boolean);
  /** Threads under messages fold under them, opened beside (channels'), with "Reply in thread". */
  folded?: boolean;
  /**
   * Folded, the address of the conversation threads open beside (`?thread=`, see replies.tsx);
   * without it, a thread under a message here opens as a page (a thread's own page).
   */
  beside?: string;
  /** Folded, the thread open beside it: what's asked there shows in its lane, not here too. */
  open?: string;
  /** A thread under this message: it first, then the thread's own (not what came before it). */
  root?: string;
  /** That message, before the thread is (its first reply makes it): shown alone. */
  first?: Message;
  /** What each message sent here says besides (a thread's first reply makes it: `under`). */
  sendWith?(): Record<string, unknown>;
};

/**
 * What was said, what's being written, what's asked, and where you type,
 * as one conversation's page and a chat's notes both show them: in that
 * order, so where you type stays the same while a document appears (notes
 * made by their first message), and what's typed there stays. With what
 * the header says: the conversation's title, who's in it, and its space.
 */
export function talk(
  ctx: ViewContext<ReactNode>,
  o: Talk,
): {
  main: ReactNode;
  title: string;
  people: Someone[];
  space?: Space;
  /** Who sees it, when more than one space does. */
  seen?: ReactNode;
  /** Who answers there by default, by name; undefined while it's read. */
  responder?: string[];
  /** They read here and don't write. */
  reads?: boolean;
} {
  const me = ctx.viewer?.name ?? "";
  const { id, thread } = o;
  const within = placeIn(thread) ?? o.first?.in ?? o.in;
  // For other front ends' Views: its space, or the org, when more than one sees it.
  const { space: at } = usedAt(within);
  const alone = spaceAt(within);
  const read = thread
    ? ctx.db.collection<Message>("message").query<Message[]>("conversation", {
      thread: id,
      limit: 120,
      ...(o.folded ? { folded: true } : {}),
    }).value ?? []
    : o.first
    ? [o.first]
    : [];
  // A thread under a message: that message, then its own (what came before it is the channel's).
  const said = o.root ? read.filter((m) => m.thread === id || m._id === o.root) : read;
  // The threads hanging from what's said here (but this one, on its own page).
  const subthreads = said.flatMap((m) => m.subthread && m.subthread !== id ? [m.subthread] : []);
  // What's said here, or in a thread hanging from it; anything else it inherited (the history of
  // the thread it hangs from, or a fork's) shows as said where it was.
  const side = new Set(subthreads);
  const ours = (m: Message) => m.thread === id || side.has(m.thread);
  const lively = thread
    ? ctx.db.collection<Live>("live").find({ thread: { $in: [id, ...subthreads] } }, {
      sort: { at: 1 },
    }).value ?? []
    : [];
  // Folded, what's written in a thread shows in it, and under its message as "writing…".
  const live = o.folded ? lively.filter((l) => l.thread === id) : lively;
  const folds = o.folded ? repliesUnder(ctx, subthreads, lively) : {};
  // What agents still wait on me for, among these messages: asked by their threads.
  const threads = [...new Set(said.map((m) => m.thread))].sort();
  const asked = new Set(
    (threads.length
      ? ctx.db.collection<Message>("message").query<Message[]>("questions", {
        person: me,
        threads,
      }).value ?? []
      : []).map((m) => m._id),
  );
  const space = alone
    ? ctx.db.collection<Space>("space").findOne({ _id: alone }).value ?? undefined
    : undefined;
  const list = within && !alone
    ? thread ? seenOf(ctx, thread) : seenOf(ctx, { in: [within] })
    : undefined;
  const seen = list ? <SeenTag value={list} /> : undefined;
  // Who answers in its space, and here by default, and what each is; and its people, for `@`.
  const team = ctx.db.collection("thread").query<Team>("agents", {
    ...(within ? { in: within } : {}),
    thread: thread ? id : o.as ?? id,
  }).value;
  const usual = team?.default ?? [];
  const mates = team?.people ?? [];
  // What people said to me here that waits for me: seen, now it's shown.
  const [waiting] = ctx.db.collection<Mention>("mention").find({ thread: id }, {
    sort: { at: -1 },
    limit: 1,
  }).value ?? [];

  const working = [...new Set(live.map((l) => l.agent))];
  // Who works here or in a thread hanging from it: what they'll ask waits for their turn's end.
  const busy = [...new Set(lively.map((l) => l.agent))];
  const everyone = [...usual, ...said.flatMap((m) => [m.from, ...m.to])];
  // What agents not answering there are, asked for only when there are some (one gone, one asked).
  const others = [
    ...new Set([
      ...said.filter(byAgent).map((m) => m.from),
      ...said.flatMap((m) => m.to),
      ...working,
    ]),
  ].filter((name) => name !== me && team && !team.agents[name]).sort();
  const more = others.length
    ? ctx.db.collection("thread").query<Team>("agents", { names: others }).value
    : undefined;
  const met = { ...more?.agents, ...team?.agents };
  // How each agent here shows: its name and emoji.
  const who = shownAll([...everyone, ...working], met);
  const agents = new Set([
    ...usual,
    ...said.filter(byAgent).map((m) => m.from),
    ...Object.keys(who),
  ]);
  // People by name (agents are by theirs): every message shows them so.
  const humans = [...new Set(everyone)].filter((name) => !agents.has(name));
  const known = namesIn(ctx, humans);
  const faces = picturesIn(ctx, [...humans, ...mates.map((one) => one.id)]);
  const shown = {
    ...Object.fromEntries(humans.map((name) => [name, { name: nameOf(name, known) }])),
    ...who,
  };
  const people: Someone[] = [...new Set(everyone)]
    .map((name) => ({
      name: shown[name]?.name ?? name,
      agent: agents.has(name),
      ...(who[name]?.icon ? { icon: who[name].icon } : {}),
      ...(faces[name] ? { picture: faces[name] } : {}),
    }))
    .sort((a, b) => Number(a.agent) - Number(b.agent));
  // What a message says: its words, or a voice message's transcript.
  const words = (m: Message) => m.text || m.files?.find((f) => f.transcript)?.transcript;
  const own = said.filter((m) => m.thread === id && !m.private && words(m));
  const first = own.find((m) => !byAgent(m)) ?? own[0];
  const title = (thread && threadTitle(thread)) || plain(first && words(first)) ||
    say("newChat");
  const last = said[said.length - 1];
  // The agent waiting on an answer from me here: what I send naming nobody answers it.
  const asking = [...said].reverse().find((m) => m.thread === id && asked.has(m._id))?.from;
  const responder = usual.map((name) => who[name]?.name ?? name);
  const addressed = responder.length
    ? say("messageAgents", { names: names(responder) })
    : say("messageTheAgents");
  // What other front ends add where you type: Views over it, and what they do before it sends.
  const added = Object.values(
    (ctx.resources.conversation ?? {}) as Record<string, ConversationView | null>,
  )
    .filter((entry): entry is ConversationView => !!entry)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const over = thread
    ? added.filter((entry): entry is ConversationView & { view: string } => !!entry.view)
    : [];
  const hooks = added.filter((entry) => entry.beforeSend);
  // Who sees what's written here, when it's more than a space: said where it's typed.
  const note = o.note ??
    (list ? <WritesTo list={list} /> : undefined);
  const made = o.made ?? (() => Promise.resolve(id));

  // A turn's steps fold into its answer, or into one row while it goes on.
  const { shown: rows, work } = foldWork(said, lively);
  const main = (
    <>
      {waiting ? <Seen thread={id} latest={waiting._id} call={ctx.call} /> : null}
      {thread || o.first || o.empty === undefined
        ? (
          <Transcript last={last?._id} mine={last?.from === me}>
            {rows.map((m, i) => {
              const before = rows[i - 1];
              // Yours, while an agent it's to finishes an earlier one: it waits its turn.
              const queued = m.from === me && !byAgent(m) ? waitingOn(m, live, said) : [];
              // What's handed between spaces stands apart, or an agent's hand-off and answer read as one.
              const follows = !!before && before.from === m.from && before.thread === m.thread &&
                !before.failed && before.via?.kind !== DELEGATED && m.via?.kind !== DELEGATED &&
                Date.parse(m.at) - Date.parse(before.at) < GROUP_MS;
              const replies = m.subthread ? folds[m.subthread] : undefined;
              return ctx.show("web.message", m, {
                // What it inherited (the message a thread hangs from, first) is where it was said.
                thread: ours(m) ? id : m.thread,
                ...(o.folded && ours(m)
                  ? {
                    folded: true,
                    ...(replies ? { replies } : {}),
                    ...(m.thread === id && !m.private && !team?.reads ? { reply: true } : {}),
                    ...(o.beside ? { beside: o.beside } : {}),
                  }
                  : {}),
                ...(m._id === o.root || m.subthread === id ? { hung: true } : {}),
                who: shown,
                usual,
                ...(work[m._id] ? { work: work[m._id] } : {}),
                ...(follows ? { follows: true } : {}),
                ...(asked.has(m._id) ? { asked: true } : {}),
                ...(queued.length ? { queued } : {}),
                ...(o.sendTo ? { sendTo: o.sendTo } : {}),
              });
            })}
            {live.map((l) => ctx.show("web.live", l, { thread: id, who }))}
          </Transcript>
        )
        : o.empty}
      {over.length
        ? (
          <div className="chat-asks">
            <Over
              entries={over}
              thread={id}
              space={at}
              side={subthreads.filter((sub) => sub !== o.open)}
              live={busy}
            />
          </div>
        )
        : null}
      {team?.reads ? <OnlyRead /> : (
        <Composer
          attach={async (file) =>
            ctx.call<{ id: string }>("chat.attach", { ...file, thread: await made() })}
          send={async (text, files, options) => {
            await ctx.call("chat.send", {
              thread: await made(),
              ...(text ? { text } : {}),
              ...(files.length ? { files } : {}),
              ...options,
              ...o.sendWith?.(),
            });
          }}
          working={working.map((name) => who[name]?.name ?? name)}
          stop={() => ctx.call("chat.stop", { thread: id })}
          placeholder={o.placeholder ?? addressed}
          agents={team ? mentionable(team) : undefined}
          people={mentionablePeople(mates, faces)}
          usual={usual}
          {...(asking ? { asking } : {})}
          where={space ? space.kind === "personal" ? say("personal") : space.name : undefined}
          refusals={ctx.resources.refusals as Record<string, RefusalView | null> | undefined}
          notes={ctx.resources.composerNotes as Record<string, ComposerNote | null> | undefined}
          controls={ctx.resources.composerControls as
            | Record<string, ComposerControl | null>
            | undefined}
          place={{ thread: id, ...(at ? { in: at } : {}) }}
          {...(note ? { note } : {})}
          {...(o.mentionNote ? { mentionNote: o.mentionNote } : {})}
          {...(o.autoFocus !== undefined ? { autoFocus: o.autoFocus } : {})}
          {...(hooks.length
            ? {
              before: (sending: Omit<Sending, "thread" | "in">) =>
                beforeSend(
                  hooks,
                  { thread: id, ...(at ? { in: at } : {}), ...sending },
                  ctx.call,
                ),
            }
            : {})}
        />
      )}
    </>
  );
  return {
    main,
    title,
    people,
    ...(space ? { space } : {}),
    ...(seen ? { seen } : {}),
    ...(team ? { responder } : {}),
    ...(team?.reads ? { reads: true } : {}),
  };
}

/**
 * Under each message with a thread: how many replies, who wrote the latest
 * (up to three, by name), when, and whether an agent writes there now.
 */
function repliesUnder(
  ctx: ViewContext<ReactNode>,
  subthreads: string[],
  live: Live[],
): Record<string, Replies> {
  if (!subthreads.length) return {};
  const threads = ctx.db.collection<Thread>("thread").find({ _id: { $in: subthreads } }).value ??
    [];
  const latest = ctx.db.collection<Message>("message").find(
    { thread: { $in: subthreads }, private: { $ne: true } },
    { sort: { at: -1 }, limit: 200 },
  ).value ?? [];
  const authors = [...new Set(latest.map((m) => m.from))];
  const team = ctx.db.collection("thread").query<Team>("agents", { names: authors }).value;
  const known = namesIn(ctx, authors.filter((a) => !team?.agents[a]));
  const named = (a: string) => team?.agents[a]?.name ?? nameOf(a, known);
  return Object.fromEntries(subthreads.map((sub) => {
    const doc = threads.find((t) => t._id === sub);
    const by = [...new Set(latest.filter((m) => m.thread === sub).map((m) => m.from))];
    return [sub, {
      ...(doc?.title ? { title: doc.title } : {}),
      count: doc?.messages ?? 0,
      ...(doc?.at ? { at: doc.at } : {}),
      who: by.slice(0, 3).map(named),
      writing: live.some((l) => l.thread === sub),
    }];
  }));
}

/** Who sees what's written here, over where it's typed; nothing where there's nobody else to say. */
function WritesTo({ list }: { list: SeenList }): ReactNode {
  if (useAlone(list)) return null;
  return (
    <span className="chat-shared">
      {list.join() === ALL
        ? say("writesToAll")
        : say.nodes("writesTo", { who: <SeenTag value={list} /> })}
    </span>
  );
}

/** In place of where they'd type, for whoever only reads there: a guest, where all spaces write. */
const OnlyRead = (): ReactNode => (
  <p className="chat-only-read" role="note">
    <Icon name="eye" size={14} />
    {say("onlyRead")}
  </p>
);

/** A channel's name as a thread's lane says it is in: "#launch". */
const hashed = (title: string, thread: Thread): string => thread.channel ? `#${title}` : title;

/**
 * A thread under a message opened as a page (made, or not yet): called by
 * its name, the way down to it over that message and its replies, and
 * whether its conversation is archived, with Restore; its conversation's
 * threads listed beside it, as there, each opening as a page. It goes where
 * its conversation goes: its menu doesn't move it. Part of the
 * View, not a component: what it reads and shows, it does while the View runs.
 */
function threadPage(
  ctx: ViewContext<ReactNode>,
  id: string,
  thread: Thread | null,
): ReactNode {
  const root = rootOf(id)!;
  const message = ctx.db.collection<Message>("message").findOne({ _id: root }).value;
  const trail = trailOf(ctx, id);
  const steps = trail?.steps ?? [];
  const top = trail?.chat ?? thread?.parent?.thread ?? message?.thread;
  const chat = top ? ctx.db.collection<Thread>("thread").findOne({ _id: top }).value : undefined;
  const name = chat ? hashed(threadTitle(chat) ?? say("thisChat"), chat) : say("thisChat");
  const within = placeIn(thread) ?? message?.in ?? placeIn(chat);
  const here = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const at = pageIn(thread ?? chat, here);
  const { main, people, space, seen, responder, reads } = threadTalk(ctx, {
    root,
    thread,
    ...(within ? { in: within } : {}),
    // Where it hangs, which "Also send to" says: the thread it's in, or the conversation.
    ...(steps.length > 1 ? { name: steps[steps.length - 2].name, nested: true } : { name }),
  });
  return (
    <section className="chat" aria-label={say("threadTitle")}>
      <style href="chat-web" precedence="pairz">{STYLE}</style>
      <Header
        title={threadName(thread, message, 88)}
        thread={id}
        space={space}
        seen={seen}
        people={people}
        reads={reads}
        hangs
        made={!!thread}
        call={ctx.call}
        {...(thread && responder ? { responder } : {})}
        {...(top ? { threads: { chat: top, who: ctx.viewer?.name ?? "" } } : {})}
      />
      <ThreadBanner
        chat={{ name, href: top ? threadPath(top, at) : "/" }}
        steps={steps.map((step) => ({ ...step, href: threadPath(step.thread, at) }))}
      />
      {chat?.archived ? <ArchivedNote thread={chat._id} call={ctx.call} /> : null}
      <WithNotes
        who={ctx.viewer?.name ?? ""}
        {...(top ? { threads: { chat: top, ...(at ? { in: at } : {}), name } } : {})}
      >
        {main}
      </WithNotes>
    </section>
  );
}

/** Where its space opens next time, on this device: here (`threads.landing: "last"`). */
function Remember({ space, thread }: { space: string; thread: string }): null {
  useEffect(() => rememberLast(space, thread), [space, thread]);
  return null;
}
