/**
 * The places you work in, for the sidebar (kind `web.spaces`): the org, then
 * the spaces you reach, Personal first, then shared spaces by name, each a
 * link to its page, with what it shows under it once unfolded (its latest
 * chats: the `spaceSidebar` resource); where you work (`hints.in`) and the
 * page open (`hints.path`) marked. Making a space works there next, and opens
 * its page. Archived spaces are listed apart, folded under Archived. An org's
 * owners and admins reach every space in it: the sidebar lists those they're
 * in, and the org's Overview all of them. An org of one space has no row of
 * its own: that space is where its work is. On the rail, the sidebar folded
 * (kind `spaces.rail`), those in use that are yours, each its face, named
 * beside it.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { go, Skeleton } from "../../../../hosts/web/mod.ts";
import type { Seeing } from "../../collections/space.ts";
import type { Member, Reached, SpaceSidebar } from "../../contract.ts";
import STYLE from "./style.css.ts";
import { newPath } from "./tabs.ts";
import { SpaceRail, SpaceTree } from "./tree.tsx";
import { apart, ownersOf } from "./who.ts";
import { namesIn } from "../names.ts";

/** Whether the org has more than one space: until it does, it's no place of its own here. */
const severalIn = (ctx: ViewContext<ReactNode>) =>
  ctx.db.collection("space").query<Seeing>("seeing", {}).value?.several;

export const spacesView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const me = ctx.viewer?.name ?? "";
  const several = severalIn(ctx);
  // The spaces they're in, and their role in the org (where one runs it, it reaches them all).
  const mine = ctx.db.collection<Member>("member").find({ member: `person:${me}` }).value;
  const under = Object.values((ctx.resources.spaceSidebar ?? {}) as Record<string, SpaceSidebar>)
    .filter((u) => u?.view)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const style = <style href="spaces-web" precedence="pairz">{STYLE}</style>;
  if (spaces === undefined || mine === undefined || several === undefined) {
    return (
      <ul className="spaces" aria-busy="true">
        {style}
        {[0, 1].map((i) => <Skeleton key={i} as="li" height={36} />)}
      </ul>
    );
  }
  const { active, archived } = apart(spaces);
  return (
    <>
      {style}
      <SpaceTree
        spaces={active}
        archived={archived}
        joined={mine}
        here={typeof ctx.hints.in === "string" ? ctx.hints.in : undefined}
        path={typeof ctx.hints.path === "string" ? ctx.hints.path : undefined}
        under={under}
        viewer={ctx.viewer?.name ?? ""}
        names={namesIn(ctx, ownersOf(spaces, ctx.viewer?.name))}
        orgs={ctx.resources.orgs}
        several={several}
        call={ctx.call}
        create={async (name) => {
          const { space } = await ctx.call<{ space: string }>("space.create", { name });
          go(newPath(space, ctx.resources.spaceStarts));
        }}
      />
    </>
  );
};

export const spacesRailView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const me = ctx.viewer?.name ?? "";
  const mine = ctx.db.collection<Member>("member").find({ member: `person:${me}` }).value;
  const several = severalIn(ctx);
  if (spaces === undefined || mine === undefined || several === undefined) return null;
  return (
    <>
      <style href="spaces-web" precedence="pairz">{STYLE}</style>
      <SpaceRail
        spaces={apart(spaces).active}
        joined={mine}
        here={typeof ctx.hints.in === "string" ? ctx.hints.in : undefined}
        path={typeof ctx.hints.path === "string" ? ctx.hints.path : undefined}
        viewer={me}
        orgs={ctx.resources.orgs}
        several={several}
        call={ctx.call}
      />
    </>
  );
};
