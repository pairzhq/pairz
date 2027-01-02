/**
 * A chat as a space's lists show it (its Chats tab, its archived ones): a
 * link that opens it full screen, with what it's called, what was said
 * last, when, and how long it is (all but on a side panel's compact rows);
 * and a menu to rename it, move it to another space, and archive it, or,
 * archived, restore it.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { SeenTag } from "../../../spaces/contract.web.ts";
import { spaceIn } from "../chat-of.ts";
import { pageIn, threadPath } from "./here.ts";
import { Icon, Menu, openPalette, Time } from "../../../../hosts/web/mod.ts";
import { archiveItem } from "./archive.tsx";
import { lastOf, type Listed, titleOf } from "./listed.ts";
import { moveStep } from "./move.tsx";
import { renameItem } from "./rename.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/**
 * What a chat's row shows last, for archiving it: its own latest message, or
 * its notes row's, drawn beside it in the same list (`drawn`), when newer.
 */
export const rowLatest = (t: Listed, drawn: Listed[]) => {
  const notes = drawn.find((n) => n.about === t._id);
  return notes?.latest && notes.at > t.at ? notes.latest : t.latest;
};

export function ChatRow(
  { thread: t, latest = t.latest, compact, here, ctx, call, named = false }: {
    thread: Listed;
    /** Threads are named channels here: renaming one makes it one. */
    named?: boolean;
    /** What it shows last (see `rowLatest`): its own latest, unless said. */
    latest?: string | null;
    compact: boolean;
    /** The page it's listed on, a space's or the org's (`*`): who else sees it, it says. */
    here?: string;
    ctx: ViewContext<ReactNode>;
    call: Call;
  },
): ReactNode {
  const title = titleOf(t);
  const last = lastOf(t);
  const at = pageIn(t, here);
  return (
    <li className="chats-item">
      <a
        className="chats-row"
        href={threadPath(t._id, at)}
      >
        {compact ? null : (
          <span className="chats-row-icon" aria-hidden="true">
            <Icon name={named && t.channel ? "hash" : "chat"} size={16} />
          </span>
        )}
        <span className="chats-row-text">
          <span className="chats-row-title">
            {title}
            {t.in && here ? <SeenTag ctx={ctx} value={t.in} here={here} /> : null}
          </span>
          {last ? <span className="chats-row-last">{last}</span> : null}
        </span>
        <span className="chats-row-meta">
          <Time at={t.at} />
          {compact ? null : (
            <span className="chats-row-count">
              {say("messageCount", { count: t.messages })}
            </span>
          )}
        </span>
      </a>
      <span className="chats-row-menu">
        <Menu
          label={say("rowMore", { title })}
          align="end"
          size="sm"
          items={[
            renameItem({ thread: t._id, title, call, channel: named }),
            // A space's starter stays where it is: it's where the space opens.
            ...(t.starter ? [] : [
              {
                label: say("moveToSpace"),
                icon: "move" as const,
                onSelect: () =>
                  openPalette(moveStep({ thread: t._id, title, from: spaceIn(t), call })),
              },
            ]),
            ...(t.starter ? [] : [archiveItem({
              thread: t._id,
              archived: !!t.archived,
              latest,
              open: threadPath(t.about ?? t._id, at),
              call,
            })]),
          ]}
        />
      </span>
    </li>
  );
}
