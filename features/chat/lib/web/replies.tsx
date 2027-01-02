/**
 * Threads under a message, as channels show them (`threads.replies:
 * "folded"`): the message says "3 replies · Ana, Maya · 10:42" and opens
 * them in a lane beside the conversation (over it on a phone, with a way
 * back), the staff notes' lane's place. Which thread is open is the page's
 * address (`?thread=<message>:sub`), so a reload keeps it, a link opens it,
 * and Back closes it. The lane (kind `chat.replies`, item the message
 * `{ _id }`, hints `{ in, name, nested, beside }`) shows the message, its
 * replies, what agents write there, and where you type: the first reply
 * makes the thread (`chat.send`'s `under`), and "Also send to #name" says it
 * where the thread hangs too. Its messages work as the channel's: each
 * offers "Reply in thread", and says its own thread's replies. There's one
 * lane: a thread opened from it takes its place, and the lane's head says
 * the way down to it (`#launch › Can you check… › The numbers…`), each step
 * opening there, the channel's closing the lane. Opened as a page (a
 * notification's tap, the lane's "open as a page"), a thread says the same
 * way down, and a thread opened from it is a page too.
 */
import { type ReactNode, useSyncExternalStore } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { go, Icon, IconButton, Input, LazyView, Menu } from "../../../../hosts/web/mod.ts";
import type { Message } from "../../collections/message.ts";
import type { Thread } from "../../collections/thread.ts";
import type { Team } from "../agents.ts";
import { placeIn, subthreadOf } from "../chat-of.ts";
import { LONGEST_TITLE } from "../types.ts";
import { talk } from "./conversation.tsx";
import { NotesLoading } from "./notes-lane.tsx";
import { threadPath } from "./here.ts";
import { firstWords } from "./plain.ts";
import { renameItem } from "./rename.tsx";
import { responderItem } from "./responder.tsx";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const changed = () => {
  for (const listener of listeners) listener();
};

/** Threads whose next reply goes where they hang too ("Also send to #name"). */
const also = new Set<string>();

/** What a thread is to be called, typed before the first reply, which makes it. */
const titles = new Map<string, string>();

/** The address's parameter that says which thread is open beside a conversation. */
const OPEN = "thread";

/** The message a thread hangs from, by the thread's id (`<message>:sub`). */
export const rootOf = (thread: string): string | undefined =>
  thread.endsWith(":sub") ? thread.slice(0, -":sub".length) : undefined;

/** Whether `thread` hangs from a message: a subthread, not another fork. */
export const hangs = (thread: Pick<Thread, "_id" | "fork" | "parent">): boolean =>
  !!thread.fork && !!thread.parent && thread._id === subthreadOf(thread.parent.message);

/** The thread the address says is open beside the conversation (`hints.query`), if it's one. */
export function openIn(query: unknown): string | undefined {
  const asked = (query as Record<string, unknown> | undefined)?.[OPEN];
  return typeof asked === "string" && rootOf(asked) ? asked : undefined;
}

/** A conversation's address (`page`), with `thread` open beside it, or none. */
export function besideOf(page: string, thread?: string): string {
  const [path, search = ""] = page.split("?");
  const query = new URLSearchParams(search);
  if (thread) query.set(OPEN, thread);
  else query.delete(OPEN);
  const said = query.toString();
  return said ? `${path}?${said}` : path;
}

/** Where the thread `sub` opens: beside the conversation whose address is `beside`, else as a page. */
export const repliesPath = (sub: string, beside?: string, space?: string): string =>
  beside ? besideOf(beside, sub) : threadPath(sub, space);

/** What a message says, in words: its text, or a voice message's transcript. */
const wordsOf = (m: Message) => m.text || m.files?.find((f) => f.transcript)?.transcript;

/**
 * What a thread under a message is called: its title, else the first words
 * of what the message it hangs from says (up to `most` characters), else
 * "Thread".
 */
export const calledBy = (title: string | undefined, said: string | undefined, most = 40): string =>
  firstWords(title, most) || firstWords(said, most) || say("threadTitle");

/** What a thread under a message is called, by its document and that message (`calledBy`). */
export const threadName = (
  thread: Pick<Thread, "title"> | null | undefined,
  root: Message | null | undefined,
  most = 40,
): string => calledBy(thread?.title, root ? wordsOf(root) : undefined, most);

/** A thread on the way down to the one open, and what it's called. */
export type Step = { thread: string; name: string };

/** The most levels of threads read up from one (where messages loop, it stops there). */
const DEEPEST = 16;

/**
 * The way down to a thread under a message, from the conversation it's all
 * in (`chat`): each thread, outermost first, with its name, read up through
 * the messages they hang from. Undefined while it's read; `chat` left out
 * when a message on the way isn't there to see.
 */
export function trailOf(
  ctx: ViewContext<ReactNode>,
  sub: string,
): { chat?: string; steps: Step[] } | undefined {
  const steps: Step[] = [];
  let at = sub;
  for (let level = 0; level < DEEPEST; level++) {
    const root = rootOf(at);
    if (!root) return { chat: at, steps };
    const message = ctx.db.collection<Message>("message").findOne({ _id: root }).value;
    if (message === undefined) return undefined;
    const thread = ctx.db.collection<Thread>("thread").findOne({ _id: at }).value;
    steps.unshift({ thread: at, name: threadName(thread, message) });
    if (!message) return { steps };
    at = message.thread;
  }
  return { steps };
}

/** Under a message: its thread's title, how many replies, who wrote them, when last, and whether an agent writes. */
export type Replies = {
  title?: string;
  count: number;
  at?: string;
  who: string[];
  writing: boolean;
};

/** What a message with a thread shows under it, opening it. */
export function RepliesButton(
  { replies, open: show }: { replies: Replies; open(): void },
): ReactNode {
  return (
    <button type="button" className="msg-replies" onClick={show}>
      <Icon name="branch" size={14} />
      {replies.title ? <b className="msg-replies-title">{replies.title}</b> : null}
      <b>
        {replies.count ? say("repliesCount", { count: replies.count }) : say("askedInSideThread")}
      </b>
      {replies.who.length ? <span>{replies.who.join(", ")}</span> : null}
      {replies.writing ? <span className="msg-replies-live">{say("writingReply")}</span> : null}
    </button>
  );
}

/**
 * Where a thread is: its conversation, then each thread down to it, each but
 * the last a link there (`href`).
 */
export function Trail(
  { chat, steps }: {
    chat: { name: string; href: string };
    steps: (Step & { href: string })[];
  },
): ReactNode {
  return (
    <nav className="thread-trail" aria-label={say("threadTrail")}>
      <ol>
        <li>
          <a href={chat.href}>{chat.name}</a>
        </li>
        {steps.map((step, i) => (
          <li key={step.thread}>
            {i < steps.length - 1
              ? <a href={step.href}>{step.name}</a>
              : <span aria-current="page">{step.name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** The conversation's lane with a thread open: its head, with the way down to it, then the thread. */
export function RepliesLane(
  { page, open, space, name, steps }: {
    /** The conversation's address, with no thread open: where closing the lane goes. */
    page: string;
    /** The thread open (`<message>:sub`). */
    open: string;
    space?: string;
    /** The conversation, as the way down says it ("#launch"). */
    name: string;
    /** The threads down to the one open, outermost first (none while they're read). */
    steps: Step[];
  },
): ReactNode {
  const close = () => go(page);
  // A thread inside another sends there too, by its name; a thread in the conversation, there.
  const above = steps.length > 1 ? steps[steps.length - 2].name : name;
  return (
    <aside className="notes-lane thread-lane" aria-label={say("threadTitle")}>
      <header className="notes-head">
        <IconButton
          icon="chevron-left"
          size="sm"
          label={say("threadClose")}
          className="thread-back"
          onClick={close}
        />
        <div className="notes-head-text">
          <h2>{say("threadTitle")}</h2>
          <Trail
            chat={{ name, href: page }}
            steps={steps.map((step) => ({ ...step, href: besideOf(page, step.thread) }))}
          />
        </div>
        <LazyView kind="chat.thread-menu" item={{ _id: open }} hints={{}} fallback={null} />
        <IconButton
          icon="external"
          size="sm"
          label={say("threadAsPage")}
          href={threadPath(open, space)}
        />
        <IconButton
          icon="close"
          size="sm"
          label={say("threadClose")}
          className="thread-close"
          onClick={close}
        />
      </header>
      <div className="notes-body">
        <LazyView
          key={open}
          kind="chat.replies"
          item={{ _id: rootOf(open) }}
          hints={{
            ...(space ? { in: space } : {}),
            name: above,
            ...(steps.length > 1 ? { nested: true } : {}),
            beside: page,
          }}
          fallback={<NotesLoading />}
        />
      </div>
    </aside>
  );
}

/**
 * Under where you type in a thread: whether the reply goes where it hangs too, and, before the
 * first reply (`fresh`), what the thread is called, if one says.
 */
function AlsoSend(
  { thread, name, nested, fresh }: {
    thread: string;
    name: string;
    nested?: boolean;
    fresh?: boolean;
  },
): ReactNode {
  const get = () => also.has(thread);
  const on = useSyncExternalStore(subscribe, get, get);
  const label = (
    <label className="thread-also">
      <input
        type="checkbox"
        checked={on}
        onChange={(e) => {
          if (e.currentTarget.checked) also.add(thread);
          else also.delete(thread);
          changed();
        }}
      />
      {say(nested ? "alsoSendToThread" : "alsoSendTo", { name })}
    </label>
  );
  if (!fresh) return label;
  return (
    <>
      <Input
        size="sm"
        className="thread-title"
        aria-label={say("threadName")}
        placeholder={say("threadName")}
        maxLength={LONGEST_TITLE}
        defaultValue={titles.get(thread)}
        onChange={(e) => titles.set(thread, e.currentTarget.value)}
      />
      {label}
    </>
  );
}

/**
 * What a thread under `root` sends with each reply: under it, and where it hangs once if asked;
 * the first, with what it's called, if that was typed (one that's made keeps its title).
 */
const sendingUnder = (root: string, thread: string) => () => {
  const once = also.delete(thread);
  if (once) changed();
  const title = titles.get(thread)?.trim();
  return { under: root, ...(once ? { also: true } : {}), ...(title ? { title } : {}) };
};

/**
 * A thread, from the message it hangs from (`talk`'s, with that message
 * first, folded: its own messages' threads under them): for the lane, and
 * for the thread opened as a page. `name` is where it hangs (the
 * conversation, or the thread it's in: `nested`), which "Also send to" says;
 * threads opened from it open beside the conversation whose address is
 * `beside`, else as pages.
 */
export function threadTalk(
  ctx: ViewContext<ReactNode>,
  o: {
    root: string;
    thread: Thread | null;
    in?: string;
    name: string;
    nested?: boolean;
    beside?: string;
    autoFocus?: boolean;
  },
) {
  const id = subthreadOf(o.root);
  // Before its first reply: the message alone, where the thread will be.
  const first = o.thread
    ? undefined
    : ctx.db.collection<Message>("message").findOne({ _id: o.root }).value;
  return talk(ctx, {
    id,
    thread: o.thread,
    ...(o.in ? { in: o.in } : {}),
    folded: true,
    root: o.root,
    ...(first ? { first } : {}),
    ...(o.beside ? { beside: o.beside } : {}),
    placeholder: say("replyPlaceholder"),
    note: <AlsoSend thread={id} name={o.name} nested={o.nested} fresh={!o.thread} />,
    ...(!o.thread && first === undefined ? { empty: <NotesLoading /> } : {}),
    made: () => Promise.resolve(id),
    sendWith: sendingUnder(o.root, id),
    ...(o.autoFocus !== undefined ? { autoFocus: o.autoFocus } : {}),
  });
}

/** The thread in the lane (kind `chat.replies`). */
export const repliesView = (m: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  if (!m._id) return null;
  const thread = ctx.db.collection<Thread>("thread").findOne({ _id: subthreadOf(m._id) }).value;
  if (thread === undefined) return <NotesLoading />;
  const space = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const name = typeof ctx.hints.name === "string" ? ctx.hints.name : say("thisChat");
  const beside = typeof ctx.hints.beside === "string" ? ctx.hints.beside : undefined;
  const { main } = threadTalk(ctx, {
    root: m._id,
    thread,
    ...(space ? { in: space } : {}),
    name,
    ...(ctx.hints.nested === true ? { nested: true } : {}),
    ...(beside ? { beside } : {}),
    autoFocus: true,
  });
  return (
    <div className="notes-talk thread-talk">
      <style href="chat-web" precedence="pairz">{STYLE}</style>
      {main}
    </div>
  );
};

/** A thread's own menu, over it in the lane (kind `chat.thread-menu`): none until it's made. */
export const threadMenuView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const id = item._id ?? "";
  const thread = ctx.db.collection<Thread>("thread").findOne({ _id: id }).value;
  const root = ctx.db.collection<Message>("message").findOne({ _id: rootOf(id) ?? "" }).value;
  if (!thread || root === undefined) return null;
  const team = ctx.db.collection("thread").query<Team>("agents", {
    ...(thread.in ? { in: placeIn(thread) } : {}),
    thread: id,
  }).value;
  if (!team || team.reads) return null;
  const now = team.default.map((name) => team.agents[name]?.name || name);
  const title = threadName(thread, root, 88);
  return (
    <Menu
      label={say("threadMore")}
      align="end"
      size="sm"
      items={[renameItem({ thread: id, title, call: ctx.call }), responderItem(id, now)]}
    />
  );
};

/** Over a thread opened as a page: the way down to it, each step the way back there. */
export function ThreadBanner(
  { chat, steps }: {
    chat: { name: string; href: string };
    steps: (Step & { href: string })[];
  },
): ReactNode {
  return (
    <div className="notes-banner thread-banner">
      <span className="notes-mark">
        <Icon name="branch" size={14} />
      </span>
      <Trail chat={chat} steps={steps} />
    </div>
  );
}
