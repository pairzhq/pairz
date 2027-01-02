/**
 * A space's page (kind `space`, at `/space/<id>`): its header (its name,
 * renamed in place by those who manage it; Personal or shared; its people;
 * inviting someone; a new chat there), then its tabs, which front ends add
 * (`tabs`, see contract.ts, drawn by page.tsx, as the org's are). An archived
 * space says so, calmly, over its tabs, with Restore for those who manage it. One
 * just made (`?new=1`) asks over its page what it starts with (`spaceStarts`),
 * and what closes that leaves its address as any space's. A space the person doesn't reach says so.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Button, go, message, Notice, Title } from "../../../../hosts/web/mod.ts";
import type { Counted, Member, Reached, Request } from "../../contract.ts";
import { namesIn } from "../names.ts";
import { placePath } from "../places.ts";
import { SpaceHeader } from "./header.tsx";
import { NotTheirs, PageLoading, PageTabs } from "./page.tsx";
import STYLE from "./style.css.ts";
import { startsOf, tabsOf } from "./tabs.ts";
import { ownersOf, spaceName } from "./who.ts";
import { say } from "./words.ts";

export const spaceView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = item._id ?? "";
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const members = ctx.db.collection<Member>("member").find({ space: id }).value;
  const requests = ctx.db.collection<Request>("request").find({ space: id }, { sort: { at: 1 } })
    .value;
  const counted = ctx.db.collection("member").query<Counted[]>("counts", { in: id }).value;
  const style = <style href="spaces-web" precedence="pairz">{STYLE}</style>;
  if (spaces === undefined || members === undefined) return <PageLoading>{style}</PageLoading>;
  const space = spaces.find((s) => s._id === id);
  if (!space) {
    return (
      <NotTheirs title={say("notYourSpace")} heading={say("notInSpace")}>
        {style}
        {say("notInSpaceAbout")}
      </NotTheirs>
    );
  }
  const query = (ctx.hints.query ?? {}) as Record<string, string>;
  const manage = space.can.includes("manage");
  const waiting = manage ? (requests ?? []).length : 0;
  // Its people by name, and whose it is (someone else's Personal).
  const names = namesIn(ctx, [
    ...members.map((m) => m.member),
    ...ownersOf([space], ctx.viewer?.name),
  ]);
  const name = spaceName(space, ctx.viewer?.name, names);
  return (
    <SpaceHeader
      space={space}
      members={members}
      agents={counted?.find((one) => one.space === id)?.agents ?? 0}
      manage={manage}
      me={ctx.viewer?.name}
      call={ctx.call}
      names={names}
      create={(ctx.resources.threads as { create?: "header" | "list" | "none" } | undefined)
        ?.create ?? "header"}
    >
      {style}
      <Title text={name} />
      {query.new === "1" && manage
        ? startsOf(ctx.resources.spaceStarts).map(({ view }) =>
          ctx.show(view, { _id: id }, {
            in: id,
            done: () => go(placePath(id), { replace: true }),
          })
        )
        : null}
      {space.archived ? <Archived space={space} manage={manage} call={ctx.call} /> : null}
      <PageTabs
        place={id}
        name={name}
        tabs={tabsOf(ctx.resources.tabs, id)}
        query={query}
        // Who's waiting to join, on what lets them in.
        counts={waiting ? { members: waiting } : {}}
      />
    </SpaceHeader>
  );
};

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** An archived space, said calmly: still readable, listed apart; Restore for those who manage it. */
function Archived(
  { space, manage, call }: { space: Reached; manage: boolean; call: Call },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Notice
      tone="neutral"
      icon="archive"
      className="space-archived"
      title={say("isArchived", { name: space.name })}
      action={manage
        ? (
          <Button
            size="sm"
            icon="restore"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              setError(undefined);
              try {
                await call("space.archive", { space: space._id, archived: false });
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {say("restore")}
          </Button>
        )
        : null}
    >
      {error ?? say("archivedNote")}
    </Notice>
  );
}
