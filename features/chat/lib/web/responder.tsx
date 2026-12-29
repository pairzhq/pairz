/**
 * Who answers in a conversation by default (`chat.answering`), chosen in the
 * command palette: whoever what it's in says (its space, or the thread it
 * hangs from), an agent that answers there, or no agent. Every way to choose
 * comes here: its header's menu, a thread's lane, the palette. The choices
 * are a View's (kind `chat.responder`), read as the step opens.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Avatar,
  Menu,
  type MenuItem,
  openPalette,
  type PaletteGroup,
  type PaletteStep,
} from "../../../../hosts/web/mod.ts";
import type { Thread } from "../../collections/thread.ts";
import type { Team } from "../agents.ts";
import { isSubthread } from "../chat-of.ts";
import { mentionable } from "./agents.ts";
import { names } from "./who.ts";
import { say } from "./words.ts";

export const responderStep = (thread: string): PaletteStep => ({
  title: say("responder"),
  note: say("responderAbout"),
  view: "chat.responder",
  item: { _id: thread },
});

/** A menu's item that says who answers there now, and changes it. */
export const responderItem = (thread: string, now: string[]): MenuItem => ({
  label: say("responderNow", { name: now.length ? names(now) : say("noAgent") }),
  icon: "sparkles",
  onSelect: () => openPalette(responderStep(thread)),
});

export const responderView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): PaletteGroup[] | null => {
  const id = item._id ?? "";
  const thread = ctx.db.collection<Thread>("thread").findOne({ _id: id }).value;
  if (!thread) return null;
  // Whom it would follow: whoever answers in what it's in.
  const above = thread.about ?? (isSubthread(thread) ? thread.parent!.thread : undefined);
  const team = ctx.db.collection("thread").query<Team>("agents", {
    ...(thread.in ? { in: thread.in } : {}),
    ...(above ? { thread: above } : {}),
  }).value;
  if (!team) return null;
  const own = thread.agents;
  const choose = (agents?: string[]) => () =>
    ctx.call("chat.answering", { thread: id, ...(agents ? { agents } : {}) });
  const chosen = (on: boolean) => on ? { description: say("responderChosen") } : {};
  const followed = team.default.map((name) => team.agents[name]?.name || name);
  return [{
    title: "",
    items: [
      {
        key: "responder:follow",
        label: say(above ? "responderAsAbove" : "responderAsSpace", {
          name: followed.length ? names(followed) : say("noAgent"),
        }),
        icon: above ? "branch" : "home",
        run: choose(),
        ...chosen(!own),
      },
      ...mentionable(team).map((agent) => ({
        key: `responder:${agent.id}`,
        label: agent.name,
        leading: <Avatar name={agent.name} kind="agent" icon={agent.icon} size={20} />,
        run: choose([agent.id]),
        ...chosen(!!own?.includes(agent.id)),
      })),
      {
        key: "responder:none",
        label: say("noAgent"),
        icon: "users",
        run: choose([]),
        description: say(own?.length === 0 ? "responderChosen" : "responderNone"),
      },
    ],
  }];
};

/** A thread's own menu, over it in the lane (kind `chat.thread-menu`): none until it's made. */
export const threadMenuView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const id = item._id ?? "";
  const thread = ctx.db.collection<Thread>("thread").findOne({ _id: id }).value;
  if (!thread) return null;
  const team = ctx.db.collection("thread").query<Team>("agents", {
    ...(thread.in ? { in: thread.in } : {}),
    thread: id,
  }).value;
  if (!team) return null;
  const now = team.default.map((name) => team.agents[name]?.name || name);
  return <Menu label={say("threadMore")} align="end" size="sm" items={[responderItem(id, now)]} />;
};
