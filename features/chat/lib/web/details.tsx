/**
 * A conversation's details (kind `chat.details`), in a dialog from its
 * header: who sees it, which whoever may changes there (spaces' `SeenBy`), who
 * answers in it by default, and how much was said. Showing it to more people
 * shows them all that was said, so the choice says what that is as it's made
 * (`chat.moving`). While its messages are on their way to who sees it now
 * (`chat.place`), it says how far they've got.
 */
import { type ReactNode, useEffect, useSyncExternalStore } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  DetailList,
  Dialog,
  formatNumber,
  LazyView,
  type MenuItem,
  Skeleton,
} from "../../../../hosts/web/mod.ts";
import type { Seen } from "../../../spaces/contract.ts";
import { SeenBy, SeenTag } from "../../../spaces/contract.web.ts";
import type { Thread } from "../../collections/thread.ts";
import type { Team } from "../agents.ts";
import { isSubthread, placeIn, seenOf } from "../chat-of.ts";
import { threadTitle } from "./listed.ts";
import { names } from "./who.ts";
import { say } from "./words.ts";

/** Whose details are open on this page, and who's told when that changes. */
let shown: string | undefined;
const listeners = new Set<() => void>();

/** Opens a conversation's details over its page; closes them, without one. */
export function showDetails(thread?: string): void {
  shown = thread;
  for (const listener of listeners) listener();
}

/** Its header's way in: an item of its menu. */
export const detailsItem = (thread: string): MenuItem => ({
  label: say("details"),
  icon: "info",
  onSelect: () => showDetails(thread),
});

/** The dialog a conversation's details open in, while they're open. */
export function Details({ thread, title }: { thread: string; title: string }): ReactNode {
  const open = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => shown === thread,
    () => false,
  );
  // Left for another page, they don't open by themselves on the way back.
  useEffect(() => () => showDetails(), [thread]);
  return open
    ? (
      <Dialog open onClose={() => showDetails()} title={title} className="chat-details">
        <LazyView
          kind="chat.details"
          item={{ _id: thread }}
          fallback={<Skeleton height={120} radius="lg" />}
        />
      </Dialog>
    )
    : null;
}

export const detailsView = (t: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const thread = ctx.db.collection<Thread>("thread").findOne({ _id: t._id ?? "" }).value;
  const list = seenOf(ctx, thread);
  const team = ctx.db.collection("thread").query<Team>("agents", {
    ...(thread?.in ? { in: placeIn(thread) } : {}),
    thread: t._id ?? "",
  }).value;
  // Shared with someone outside the org (a contact), it stays where it is.
  const outside = ctx.db.collection<{ member: string }>("member").find({
    space: `thread:${t._id}`,
  }).value;
  if (thread === undefined || !team || !outside) return undefined;
  if (!thread) return null;
  const { showing } = thread;
  const fixed = isSubthread(thread) || !!thread.about || !!thread.starter || !!outside.length;
  return (
    <DetailList
      fields={[
        ...(list
          ? [{
            field: "seen",
            label: say("seenLabel"),
            value: (
              <>
                {fixed
                  ? <Fixed ctx={ctx} thread={thread} list={list} outside={!!outside.length} />
                  : (
                    <SeenBy
                      ctx={ctx}
                      on="thread"
                      id={thread._id}
                      name={threadTitle(thread) ?? say("thisChat")}
                      value={list}
                      about={(to) =>
                        Promise.resolve(
                          thread.messages
                            ? (
                              <LazyView
                                kind="chat.moving"
                                item={{ _id: thread._id }}
                                hints={{ in: to }}
                                fallback={null}
                              />
                            )
                            : null,
                        )}
                    />
                  )}
                {showing
                  ? (
                    <p className="chat-details-note" role="status">
                      {say("showingProgress", {
                        done: formatNumber(showing.done),
                        of: formatNumber(showing.of),
                      })}
                    </p>
                  )
                  : null}
              </>
            ),
          }]
          : []),
        {
          field: "answers",
          label: say("answersLabel"),
          value: team.default.length
            ? names(team.default.map((name) => team.agents[name]?.name || name))
            : say("noAgent"),
        },
        {
          field: "messages",
          label: say("messagesLabel"),
          value: say("messageCount", { count: Number(thread.messages ?? 0) }),
        },
      ]}
    />
  );
};

/** Who sees one that stays where it is, and why it does. */
function Fixed(
  { ctx, thread, list, outside }: {
    ctx: ViewContext<ReactNode>;
    thread: Thread;
    list: Seen;
    outside: boolean;
  },
): ReactNode {
  return (
    <>
      <SeenTag ctx={ctx} value={list} />
      <p className="chat-details-note">
        {say(
          outside
            ? "seenWithOutside"
            : thread.starter
            ? "seenStarter"
            : thread.about
            ? "seenAsChat"
            : "seenAsAbove",
        )}
      </p>
    </>
  );
}
