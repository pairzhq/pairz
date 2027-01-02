/**
 * A space's computers (kind `computer.space`: its Computers tab, item
 * `{ _id }`, the space; spaces' `tabs`): those it has (its desks), each
 * a machine of someone's (or a cloud computer: `computerKinds`) with a
 * folder for this space, and adding one (a cloud computer, connecting a
 * computer here, or putting one of yours here); then the one
 * picked (the default, at first) to work on: its terminal, jobs, files and
 * previews in this space's folder (agents' jobs by their names: chat's
 * `thread.agents`). With several, the list, each opening as an item of the
 * tab (`hints.item`, its desk: its own address, Back to the list); with
 * one, it's worked on in place. A viewer sees them; those who may write here
 * work on them. In a side panel (`hints.mode: "panel"`), the same, compact,
 * to watch what agents do while you chat. In the person's own Personal
 * space, every computer of theirs is listed, wherever it is, with the plans
 * it runs and its month. On the org's page (`_id` is `"*"`), those of every
 * space they're in (or of the one picked there: `hints.space`), each row
 * saying its space, and each opening as in its own.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Notice, Skeleton } from "../../../../hosts/web/mod.ts";
import { ALL, type Reached } from "../../../spaces/contract.ts";
import { SeenTag } from "../../../spaces/contract.web.ts";
import type { Team } from "../../../chat/contract.ts";
import type { Computer } from "../../collections/computer.ts";
import type { Desk } from "../../collections/desk.ts";
import type { Preview } from "../../collections/preview.ts";
import { Desks } from "./desks.tsx";
import { blockedBy, type JobAction, jobActionsOf, type Kind, kindsIn, queryOf } from "./kinds.ts";
import { machineOf, type Named, namedOf } from "./names.ts";
import { PreviewsTab } from "./serve.tsx";
import { type PlansData, plansData } from "./plans-data.ts";
import { previewsAt } from "./previews.ts";
import STYLE from "./style.css.ts";
import { Workspace } from "./workspace.tsx";
import { nameOf as personName, namesIn } from "../../../spaces/contract.ts";
import type { Grant } from "../../../chat/contract.ts";
import { Allowed } from "./allowed.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export const spaceComputersView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  // The space picked on the org's page, when one is: its own, as on its page.
  const place = typeof ctx.hints.space === "string"
    ? ctx.hints.space
    : item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  const desks = ctx.db.collection("desk").query<Desk[]>("here", { in: place }).value;
  const opened = typeof ctx.hints.item === "string"
    ? desks?.find((d) => d._id === ctx.hints.item)
    : undefined;
  // The space shown: on the org's page, the one of the computer opened, if one is.
  const id = place === ALL ? opened?.in : place;
  const mine = ctx.db.collection("computer").query<Computer[]>("mine", {}).value;
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  // The agents answering here, as they're named: whose its jobs are.
  const team = id ? ctx.db.collection("thread").query<Team>("agents", { in: id }).value : undefined;
  // What the person has let agents do here.
  const grants = ctx.db.collection("grant").query<Grant[]>("mine", {}).value ?? [];
  // What its computers serve, at addresses of their own.
  const previews = id
    ? ctx.db.collection("preview").query<Preview[]>("here", { in: id }).value
    : undefined;
  // Kinds of computer beyond people's own machines (cloud ones), and which of the person's are.
  const { kinds, kindOf } = kindsIn(ctx);
  // Whether the person may make each kind here now (only admins, a budget spent): why not, shown.
  const makeable = kinds.map((k) => {
    const named = k.add?.available ? queryOf(k.add.available) : undefined;
    return named ? ctx.db.collection(named[0]).query<unknown>(named[1], {}).value : undefined;
  });
  const offered = kinds.map((k, i) => {
    const blocked = blockedBy(k, makeable[i]);
    return blocked ? { ...k, blocked } : k;
  });
  const compact = ctx.hints.mode === "panel";
  const style = <style href="computers-web" precedence="pairz">{STYLE}</style>;
  if (
    desks === undefined || mine === undefined || spaces === undefined || kindOf === undefined
  ) {
    return (
      <div className="space-computers" aria-busy="true">
        {style}
        <Skeleton height={60} radius="xl" width={compact ? "100%" : 320} />
        <Skeleton height={compact ? 260 : 380} radius="xl" />
      </div>
    );
  }
  const space = spaces.find((s) => s._id === id);
  if (!space && place !== ALL) return null;
  // People by name: its members (who started jobs), whose its computers are.
  const members = space
    ? ctx.db.collection<{ member: string }>("member").find({ space: space._id }).value ?? []
    : [];
  const names = namesIn(ctx, [
    ...members.map((m) => m.member).filter((m) => m.startsWith("person:")),
    ...desks.map((d) => d.owner),
  ]);
  if (!space) {
    return (
      <div className={`space-computers${compact ? " space-computers-compact" : ""}`}>
        {style}
        {typeof ctx.hints.item === "string"
          ? <Notice tone="neutral" icon="computer">{say("deskGone")}</Notice>
          : (
            <Desks
              spaces={spaces}
              desks={desks}
              mine={mine}
              seen={(d) => <SeenTag ctx={ctx} value={[d.in]} here={ALL} />}
              opens
              me={ctx.viewer?.name}
              call={ctx.call}
              compact={compact}
              kinds={offered}
              kindOf={kindOf}
              names={names}
            />
          )}
      </div>
    );
  }
  // Their own Personal space lists every computer of theirs, with what it runs.
  const own = space.kind === "personal" && space.owner === ctx.viewer?.name;
  const yours = own && !compact ? plansData(ctx) : undefined;
  return (
    <>
      {style}
      <SpaceComputers
        key={space._id}
        space={space}
        desks={desks}
        mine={mine}
        me={ctx.viewer?.name}
        agents={namedOf(team?.agents)}
        names={names}
        compact={compact}
        call={ctx.call}
        kinds={offered}
        kindOf={kindOf}
        previews={previews ?? []}
        jobActions={jobActionsOf(ctx.resources.jobActions)}
        {...(yours ? { yours } : {})}
        {...(typeof ctx.hints.item === "string" ? { item: ctx.hints.item } : {})}
      />
      <Allowed
        grants={grants}
        desks={desks}
        named={(agent) => team?.agents[agent]?.name || agent}
        call={ctx.call}
      />
    </>
  );
};

function SpaceComputers(
  {
    space,
    desks,
    mine,
    me,
    agents,
    names,
    compact,
    call,
    kinds,
    kindOf,
    previews,
    jobActions,
    yours,
    item,
  }: {
    space: Reached;
    desks: Desk[];
    mine: Computer[];
    me?: string;
    agents: Record<string, Named>;
    names: Record<string, string>;
    compact: boolean;
    call: Call;
    kinds: Kind[];
    kindOf: Record<string, Kind>;
    previews: Preview[];
    jobActions: JobAction[];
    /** In the person's own Personal space: every computer of theirs, and the plans each runs. */
    yours?: PlansData;
    /** The desk opened as an item of the tab (several: from the list). */
    item?: string;
  },
): ReactNode {
  const write = space.can.includes("write");
  // Theirs that are elsewhere are in their list too.
  const several = desks.length > 1 ||
    (!!desks.length && !!yours && yours.computers.length > desks.length);
  // Opened as an item: that one alone, worked on (Back to the list is the page's).
  if (item) {
    const opened = desks.find((d) => d._id === item);
    return (
      <div className={`space-computers${compact ? " space-computers-compact" : ""}`}>
        {opened
          ? (
            <Work
              desk={opened}
              write={write}
              space={space}
              mine={mine}
              me={me}
              agents={agents}
              names={names}
              compact={compact}
              call={call}
              kindOf={kindOf}
              previews={previews}
              jobActions={jobActions}
            />
          )
          : <Notice tone="neutral" icon="computer">{say("deskGone")}</Notice>}
      </div>
    );
  }
  // One: worked on here, under it. Several: the list, each opening as an item.
  const desk = several ? undefined : desks[0];
  return (
    <div className={`space-computers${compact ? " space-computers-compact" : ""}`}>
      <Desks
        space={space}
        desks={desks}
        mine={mine}
        {...(yours ? { yours } : {})}
        opens={several}
        me={me}
        call={call}
        compact={compact}
        kinds={kinds}
        kindOf={kindOf}
        names={names}
      />
      {desk
        ? (
          <Work
            desk={desk}
            write={write}
            space={space}
            mine={mine}
            me={me}
            agents={agents}
            names={names}
            compact={compact}
            call={call}
            kindOf={kindOf}
            previews={previews}
            jobActions={jobActions}
          />
        )
        : null}
    </div>
  );
}

/**
 * A desk worked on: its terminal, jobs, files and previews here, for those who may write; for
 * the rest, why not, and its previews.
 */
function Work(
  { desk, write, space, mine, me, agents, names, compact, call, kindOf, previews, jobActions }: {
    desk: Desk;
    write: boolean;
    space: Reached;
    mine: Computer[];
    me?: string;
    agents: Record<string, Named>;
    names: Record<string, string>;
    compact: boolean;
    call: Call;
    kindOf: Record<string, Kind>;
    previews: Preview[];
    jobActions: JobAction[];
  },
): ReactNode {
  if (!write) {
    const served = previewsAt(previews, desk.computer, space._id);
    return (
      <>
        <Notice tone="neutral" icon="lock">
          You can see {space.name}'s computers; its editors work on them.
        </Notice>
        {served.length ? <PreviewsTab previews={served} call={call} me={me} names={names} /> : null}
      </>
    );
  }
  return (
    <Workspace
      key={desk._id}
      computer={machineOf(desk, mine)}
      spaces={[space]}
      desks={[desk]}
      here={space._id}
      me={me}
      agents={agents}
      names={names}
      call={call}
      fixed
      compact={compact}
      {...(desk.owner === me ? {} : { theirs: personName(desk.owner, names) })}
      {...(kindOf[desk.computer] ? { kind: kindOf[desk.computer] } : {})}
      previews={previews}
      jobActions={jobActions}
    />
  );
}
