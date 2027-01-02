/**
 * A space's latest chats, under it in the sidebar (kind `chats.recent`, item
 * `{ _id }`, the space; the org's, `*`, those all spaces see): a handful, newest first, each a link that opens it
 * full screen, the open one marked (`hints.path`); then all of them, on the
 * space's Chats tab. Where threads are channels (the `threads` resource,
 * lib/threads.ts), its channels instead, by name, its starter first (the
 * first 30; a space with more says how many more), "Add channel" (add.tsx)
 * at their foot when people add them there, and all of them on a page of
 * their own (`/channels/<space>`, channels-page.tsx).
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Icon, NavItem, openPalette, Skeleton, Time } from "../../../../hosts/web/mod.ts";
import { channels, threadsOf } from "../threads.ts";
import { ALL, placePath } from "../../../spaces/contract.ts";
import { AddForSpaces, addStep, byName } from "./add.tsx";
import { mayAdd, threadPath } from "./here.ts";
import { type Listed, titleOf } from "./listed.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

/** How many show under a space. */
const SHOWN = 5;
/** How many channels show under a space: all of them, but for a space that has a great many. */
const CHANNELS = 30;

type Space = { _id: string; name: string; kind: string };

export const recentView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = item._id ?? "";
  const settings = threadsOf(ctx);
  const named = channels(settings);
  // One past those shown, to know there are more.
  const threads = ctx.db.collection("thread").query<Listed[]>("recent", {
    limit: named ? CHANNELS + 1 : SHOWN,
    in: space,
    // Only what names it: what all spaces see is under the org (but for who has no org there).
    ...(ctx.hints.all === true ? {} : { named: true }),
    ...(named ? { channel: true } : {}),
  }).value;
  // Its name, for adding one to it.
  const found = named ? ctx.db.collection<Space>("space").findOne({ _id: space }).value : undefined;
  const style = <style href="chat-web" precedence="pairz">{STYLE}</style>;
  if (threads === undefined) {
    return (
      <ul className="chats-recent" aria-busy="true">
        {style}
        <Skeleton as="li" height={30} />
      </ul>
    );
  }
  // More than shown: the link to all of them says so.
  const more = named && threads.length > CHANNELS;
  const all = (
    <li>
      <NavItem
        quiet
        href={named ? `/channels/${encodeURIComponent(space)}` : placePath(space, "chats")}
        end={<Icon name="chevron" size={14} />}
      >
        {more ? say("moreChats") : say("allChats")}
      </NavItem>
    </li>
  );
  if (named) {
    // The latest 30, by name (all of them on their page).
    const shown = byName(threads.slice(0, CHANNELS));
    const add = settings.create === "list" && mayAdd(ctx, space)
      ? <AddItem space={space} found={found} existing={shown} ctx={ctx} />
      : null;
    return (
      <ul className="chats-recent" aria-label={say("namedList")}>
        {style}
        {shown.map((t) => {
          const path = `/thread/${encodeURIComponent(t._id)}`;
          return (
            <li key={t._id}>
              <NavItem
                href={threadPath(t._id, space)}
                icon="hash"
                current={ctx.hints.path === path ? "page" : undefined}
                title={titleOf(t)}
              >
                {titleOf(t)}
              </NavItem>
            </li>
          );
        })}
        {add}
        {all}
      </ul>
    );
  }
  if (!threads.length) {
    return (
      <p className="chats-recent-none">
        {style}
        {say("noChatsYet")}
      </p>
    );
  }
  return (
    <ul className="chats-recent" aria-label={say("latestChats")}>
      {style}
      {threads.map((t) => {
        const path = `/thread/${encodeURIComponent(t._id)}`;
        return (
          <li key={t._id}>
            <NavItem
              href={threadPath(t._id, space)}
              current={ctx.hints.path === path ? "page" : undefined}
              end={<Time at={t.at} />}
              title={titleOf(t)}
            >
              {titleOf(t)}
            </NavItem>
          </li>
        );
      })}
      {all}
    </ul>
  );
};

/** "Add channel", under a space's channels: its name (in the org, who sees it too), then it opens. */
function AddItem(
  { space, found, existing, ctx }: {
    space: string;
    found?: Space | null;
    existing: Listed[];
    ctx: ViewContext<ReactNode>;
  },
): ReactNode {
  const [adding, setAdding] = useState(false);
  return (
    <li>
      <NavItem
        quiet
        icon="plus"
        onClick={() =>
          space === ALL ? setAdding(true) : openPalette(addStep({
            space,
            name: found?.kind === "personal" ? say("personal") : found?.name ?? "",
            personal: found?.kind === "personal",
            existing,
            call: ctx.call,
          }))}
      >
        {say("addNamed")}
      </NavItem>
      {adding
        ? <AddForSpaces ctx={ctx} existing={existing} onClose={() => setAdding(false)} />
        : null}
    </li>
  );
}
