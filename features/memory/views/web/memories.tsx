/**
 * What agents remember (kind `memories`), newest first, as the person may
 * read them (`memory.list`): grouped by whom each is about, core ones
 * starred, each with who wrote it, when and the chat it came from.
 * Searchable; core ones alone, on a tap. Agents show as they're named, with
 * their emoji (chat's `agentsShown`). Given a space (item `{ _id }`: a
 * space's Memories tab, `hints.mode: "page"`, or beside a chat, `"panel"`),
 * what that space sees, under its own header, or the org (`*`), each saying
 * who else sees it; at `/memories`, everything, as a page of its own.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Page, Skeleton, Title } from "../../../../hosts/web/mod.ts";
import { agentsShown } from "../../../chat/contract.ts";
import type { Memory } from "../../collections/memory.ts";
import { peopleOf } from "../../lib/scope.ts";
import { MemoryList, type Named } from "../../lib/web/list.tsx";
import STYLE from "../../lib/web/style.css.ts";
import { say } from "../../lib/web/words.ts";
import { ALL, namesIn } from "../../../spaces/contract.ts";

const memoriesView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  // On the org's page, the space it's shown by, when one's chosen.
  const space = typeof ctx.hints.space === "string" ? ctx.hints.space : item._id;
  const memories = ctx.db.collection("memory").query<Memory[]>("list", {
    limit: 200,
    ...(space ? { in: space } : {}),
  }).value;
  // The agents they're about or by, as each is named.
  const ids = (memories ?? []).flatMap((m) => [
    ...(m.about.startsWith("agent:") ? [m.about.slice(6)] : []),
    ...(m.by !== "memory" ? [m.by] : []),
  ]);
  const met = memories ? agentsShown(ctx, ids) : {};
  // People by name: whom they're about, who wrote them, and whom older ones name by id.
  const names = namesIn(
    ctx,
    (memories ?? []).flatMap(peopleOf),
  );
  const agents: Record<string, Named> = Object.fromEntries(
    Object.entries(met ?? {}).map(([id, a]) => [id, { name: a.name || id, icon: a.icon }]),
  );
  const mode = ctx.hints.mode;
  const list = memories === undefined || met === undefined
    ? (
      <ul className="mem-list" aria-busy="true">
        {[0, 1, 2].map((i) => <Skeleton key={i} as="li" height={66} radius="xl" />)}
      </ul>
    )
    : (
      <MemoryList
        memories={memories}
        {...(space ? { here: space } : {})}
        agents={agents}
        names={names}
        me={ctx.viewer?.name}
        fresh={space && space !== ALL ? `/?in=${encodeURIComponent(space)}` : "/"}
        compact={mode === "panel"}
        ctx={ctx}
      />
    );
  const style = <style href="memory-web" precedence="pairz">{STYLE}</style>;
  // A space's tab: its page is the frame.
  if (space && (mode === "page" || mode === "panel")) {
    return (
      <div className={`mem-tab${mode === "panel" ? " mem-tab-compact" : ""}`}>
        {style}
        {mode === "page" && memories?.length
          ? (
            <p className="mem-intro">
              {say.nodes(space === ALL ? "orgIntro" : "spaceIntro", {
                star: <span className="mem-star">★</span>,
              })}
            </p>
          )
          : null}
        {list}
      </div>
    );
  }
  return (
    <Page
      title={say("memories")}
      density={mode === "panel" ? "panel" : "full"}
      description={
        <>
          {say.nodes("pageIntro", { star: <span className="mem-star">★</span> })}
        </>
      }
    >
      {style}
      <Title text={say("memories")} />
      {list}
    </Page>
  );
};

export default memoriesView;
