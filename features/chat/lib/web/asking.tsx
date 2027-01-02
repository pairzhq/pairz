/**
 * What waits on you in other chats, at the top of the sidebar (kind
 * `chat.waiting`): what agents ask, whatever its kind (a command, a share, an
 * answer handed back), then what people said to you (`mention`), each a link
 * to its chat, the oldest first; nothing at all when nothing waits. Live: an
 * agent asking, an answer, a message to you, redraws it. The chat open
 * (`hints.path`) says so in place, so it isn't listed here. Everyone shows as
 * they're named. On the rail, the sidebar folded (kind `chat.waiting.rail`):
 * one mark, counting the chats waiting, that goes to the first.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Badge, Icon, type IconName, NavItem, RailItem, Time } from "../../../../hosts/web/mod.ts";
import type { Approval } from "../../collections/approval.ts";
import type { Mention } from "../../collections/mention.ts";
import type { Message } from "../../collections/message.ts";
import type { Thread } from "../../collections/thread.ts";
import { agentsShown } from "../agents.ts";
import { askerName, asking, sentence } from "../asked.ts";
import { nameOf, namesIn } from "../../../spaces/contract.ts";
import { firstWords } from "./plain.ts";
import STYLE from "./style.css.ts";
import { placeIn } from "../chat-of.ts";
import { threadPath } from "./here.ts";
import { say } from "./words.ts";

/** At most this many chats waiting are listed; the rest are counted. */
const LISTED = 3;

/** A chat waiting on you: what for, and where it goes. */
type Waiting = {
  thread: string;
  in?: string;
  at: string;
  icon: IconName;
  /** What it says, in a few words; whole (`title`); and what it's about. */
  label: string;
  title: string;
  about: string;
  count: number;
  /** How many, said to screen readers. */
  counted: string;
};

const hrefOf = (w: Waiting) => threadPath(w.thread, w.in);

/** By thread, but the one open: what waits there, the oldest first. */
function byThread<T extends { thread: string }>(
  ctx: ViewContext<ReactNode>,
  all: T[],
): [string, T[]][] {
  const path = typeof ctx.hints.path === "string" ? ctx.hints.path : "";
  const open = path.startsWith("/thread/") ? decodeURIComponent(path.slice(8)) : undefined;
  const threads = new Map<string, T[]>();
  for (const one of all) {
    if (one.thread !== open) threads.set(one.thread, [...threads.get(one.thread) ?? [], one]);
  }
  return [...threads];
}

/** What agents ask of you, in other chats. */
function asked(ctx: ViewContext<ReactNode>): Waiting[] {
  const pending = ctx.db.collection("approval").query<Approval[]>("pending", {}).value ?? [];
  const threads = byThread(ctx, pending);
  if (!threads.length) return [];
  const agents = agentsShown(ctx, threads.map(([, [first]]) => first.agent));
  return threads.map(([thread, asks]) => {
    const [first] = asks;
    const agent = askerName(first, agents);
    return {
      thread,
      in: first.in,
      at: first.at,
      icon: "alert",
      label: say("needsYourOk", { agent }),
      title: sentence(first, agent),
      about: asking(first),
      count: asks.length,
      counted: say("asksCount", { count: asks.length }),
    };
  });
}

/** What people said to you in other chats (but `asking`, listed already), that you haven't opened. */
function mentioned(ctx: ViewContext<ReactNode>, asking: string[]): Waiting[] {
  const mentions = ctx.db.collection<Mention>("mention").find(
    { thread: { $nin: asking } },
    { sort: { at: 1 } },
  ).value ?? [];
  const threads = byThread(ctx, mentions);
  if (!threads.length) return [];
  // Read as you read them: one you no longer reach isn't shown.
  const messages = ctx.db.collection<Message>("message").find({
    _id: { $in: threads.map(([, [first]]) => first.message) },
  }).value ?? [];
  const chats = ctx.db.collection<Thread>("thread").find({
    _id: { $in: threads.map(([thread]) => thread) },
  }).value ?? [];
  const names = namesIn(ctx, messages.map((m) => m.from));
  return threads.flatMap(([thread, [first, ...more]]) => {
    const said = messages.find((m) => m._id === first.message);
    const chat = chats.find((t) => t._id === thread);
    if (!said || !chat) return [];
    const label = say("mentionedYou", { name: nameOf(said.from, names) });
    const about = firstWords(said.text || said.files?.map((f) => f.name).join(", "), 80);
    return [{
      thread,
      in: placeIn(chat),
      at: first.at,
      icon: "chat",
      label,
      title: `${label}: ${about}`,
      about,
      count: more.length + 1,
      counted: say("mentionsCount", { count: more.length + 1 }),
    }];
  });
}

const waitingOn = (ctx: ViewContext<ReactNode>) => {
  const asks = asked(ctx);
  return [...asks, ...mentioned(ctx, asks.map((a) => a.thread))];
};

export const waitingView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const waiting = waitingOn(ctx);
  if (!waiting.length) return null;
  const more = waiting.length - LISTED;
  return (
    <>
      <style href="chat-web" precedence="pairz">{STYLE}</style>
      <ul className="asks-waiting" aria-label={say("waitingOnYou")}>
        {waiting.slice(0, LISTED).map((w) => (
          <li key={w.thread}>
            <NavItem
              href={hrefOf(w)}
              leading={
                <span className="asks-waiting-mark">
                  <Icon name={w.icon} size={13} />
                </span>
              }
              description={w.about}
              end={w.count > 1
                ? <Badge tone="warning" aria-label={w.counted}>{w.count}</Badge>
                : <Time at={w.at} />}
              title={w.title}
            >
              {w.label}
            </NavItem>
          </li>
        ))}
        {more > 0
          ? <li className="asks-waiting-more">{say("moreWaiting", { count: more })}</li>
          : null}
      </ul>
    </>
  );
};

/** On the rail: one mark, counting the chats waiting on you, that goes to the first. */
export const waitingRailView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const waiting = waitingOn(ctx);
  if (!waiting.length) return null;
  const [first] = waiting;
  return (
    <RailItem
      href={hrefOf(first)}
      icon={first.icon}
      tone="warning"
      badge={waiting.length}
      label={waiting.length === 1 ? first.label : say("chatsWaiting", { count: waiting.length })}
    />
  );
};
