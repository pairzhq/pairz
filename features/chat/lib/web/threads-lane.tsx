/**
 * Every thread in a conversation where threads fold under their messages
 * (channels'), at any depth, in one list beside it: "Threads" in its header's
 * menu opens it, in the lane where a thread opens (the staff notes' lane's
 * place). Latest first, each row says the thread's name (its title, else the
 * first words of the message it hangs from), for one inside another the
 * threads it's in (`First words › Nested`), how many replies it has, and
 * when it last moved; it opens the thread beside the conversation
 * (`?thread=`), over the list, which closing it comes back to; on a thread's
 * page, as a page. The list (kind `chat.threads`, item the conversation
 * `{ _id }`, hints `{ in, beside }`, `thread.recent` with `under`) is read
 * only while it's open, and kept live. It and the staff notes take turns in
 * the lane (lane.ts); whether it's open is this page's, nothing is kept.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  EmptyState,
  go,
  Icon,
  IconButton,
  LazyView,
  type MenuItem,
  Time,
} from "../../../../hosts/web/mod.ts";
import type { Listed } from "../../collections/thread.ts";
import { setThreadsOpen, threadsOpen } from "./lane.ts";
import { NotesLoading } from "./notes-lane.tsx";
import { calledBy, repliesPath } from "./replies.tsx";
import STYLE from "./style.css.ts";
import { pageIn } from "./here.ts";
import { say } from "./words.ts";

/** The most threads the list shows, latest first. */
const MOST = 100;

/**
 * A conversation's threads, for `who` (their staff notes make way). With a
 * thread open beside it (`leave`: its address without it), the list takes the
 * thread's place.
 */
export type Threads = { chat: string; who: string; leave?: string };

/** The menu's item that lists them, or, with the list open, puts it away. */
export const threadsItem = ({ chat, who, leave }: Threads): MenuItem => ({
  label: say("threadsTitle"),
  icon: "branch",
  onSelect: () => {
    setThreadsOpen(chat, !!leave || !threadsOpen(chat), who);
    if (leave) go(leave);
  },
});

/** The list beside the conversation: its head, then the threads (read only while it's shown). */
export function ThreadsLane(
  { chat, space, beside, name }: {
    chat: string;
    space?: string;
    /** The conversation's address threads open beside; without it, they open as pages. */
    beside?: string;
    /** The conversation, as its head says it ("#launch"). */
    name: string;
  },
): ReactNode {
  const close = () => setThreadsOpen(chat, false);
  return (
    <aside className="notes-lane thread-lane" aria-label={say("threadsTitle")}>
      <header className="notes-head">
        <IconButton
          icon="chevron-left"
          size="sm"
          label={say("threadsClose")}
          className="thread-back"
          onClick={close}
        />
        <div className="notes-head-text">
          <h2>{say("threadsTitle")}</h2>
          <p>{name}</p>
        </div>
        <IconButton
          icon="close"
          size="sm"
          label={say("threadsClose")}
          className="thread-close"
          onClick={close}
        />
      </header>
      <div className="notes-body">
        <LazyView
          kind="chat.threads"
          item={{ _id: chat }}
          hints={{ ...(space ? { in: space } : {}), ...(beside ? { beside } : {}) }}
          fallback={<NotesLoading />}
        />
      </div>
    </aside>
  );
}

/** Every thread in the conversation, at any depth, latest first (kind `chat.threads`). */
export const threadsView = (chat: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  if (!chat._id) return null;
  const space = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const beside = typeof ctx.hints.beside === "string" ? ctx.hints.beside : undefined;
  const found = ctx.db.collection("thread").query<Listed[]>("recent", {
    under: chat._id,
    limit: MOST,
  }).value;
  if (!found) return <NotesLoading />;
  return (
    <div className="threads-list">
      <style href="chat-web" precedence="pairz">{STYLE}</style>
      {found.length
        ? (
          <ul>
            {found.map((t) => {
              const inside = (t.path ?? []).map((up) => calledBy(up.title, up.root, 28));
              return (
                <li key={t._id}>
                  <a className="threads-row" href={repliesPath(t._id, beside, pageIn(t, space))}>
                    {inside.length
                      ? (
                        <span className="threads-path">
                          <Icon name="branch" size={12} />
                          <span>{inside.join(" › ")}</span>
                        </span>
                      )
                      : null}
                    <b className="threads-name">{calledBy(t.title, t.root, 80)}</b>
                    <span className="threads-meta">
                      {say("repliesCount", { count: t.messages ?? 0 })}
                      <span aria-hidden="true">·</span>
                      <Time at={t.at} />
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        )
        : (
          <EmptyState icon="branch" heading="h3" title={say("threadsNoneTitle")}>
            {say("threadsNoneBody")}
          </EmptyState>
        )}
    </div>
  );
};
