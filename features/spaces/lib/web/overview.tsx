/**
 * The org's first tab (kind `org.overview`): its spaces, each a link to its
 * page with how many people and agents are in it, and, for whoever manages
 * it, who's waiting to join; making one; then what front ends show of the org
 * at a glance (the `overview` resource), of which the people in it are
 * spaces' own (`org.people`). Someone sees the spaces they're in; the org's
 * owners and admins, every one, those they aren't in marked, with people's
 * Personal spaces and the archived ones apart.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  go,
  Icon,
  Input,
  LazyView,
  openPalette,
  Skeleton,
  Tabs,
} from "../../../../hosts/web/mod.ts";
import { orgRoleName, runs } from "../../../web-shell/contract.ts";
import type { Counted, Member, Overview, Reached, Request } from "../../contract.ts";
import { nameOf, namesIn } from "../names.ts";
import { placePath } from "../places.ts";
import { ORG } from "../reach.ts";
import { Glance } from "./glance.tsx";
import { newSpaceStep } from "./steps.ts";
import STYLE from "./style.css.ts";
import { newPath } from "./tabs.ts";
import { apart, ownersOf, peopleIn, spaceName, whoOf } from "./who.ts";
import { say } from "./words.ts";

const style = <style href="spaces-web" precedence="pairz">{STYLE}</style>;

export const overviewView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const me = ctx.viewer?.name ?? "";
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const counts = ctx.db.collection("member").query<Counted[]>("counts", {}).value;
  const mine = ctx.db.collection<Member>("member").find({ member: `person:${me}` }).value;
  const requests = ctx.db.collection<Request>("request").query<Request[]>("open", {}).value;
  const glances = Object.entries((ctx.resources.overview ?? {}) as Record<string, Overview | null>)
    .flatMap(([key, one]) => one?.view ? [{ ...one, key }] : [])
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key));
  if (!spaces || !counts || !mine) {
    return (
      <div className="overview" aria-busy="true">
        {style}
        {[0, 1, 2].map((i) => <Skeleton key={i} height={56} radius="lg" />)}
      </div>
    );
  }
  const starts = ctx.resources.spaceStarts;
  return (
    <div className="overview">
      {style}
      <Spaces
        // Their own Personal space is theirs to open from the sidebar, not one of the org's.
        spaces={spaces.filter((s) => s.owner !== me || s.kind !== "personal")}
        counts={new Map(counts.map((c) => [c.space, c]))}
        joined={new Set(mine.map((m) => m.space))}
        waiting={requests ?? []}
        names={namesIn(ctx, ownersOf(spaces, me))}
        me={me}
        make={() => openPalette(newSpaceStep(ctx.call, (space) => go(newPath(space._id, starts))))}
      />
      {glances.length
        ? (
          <div className="overview-glances">
            {glances.map(({ key, view }) => (
              <LazyView
                key={key}
                kind={view}
                item={{ _id: ORG }}
                hints={{ in: ORG, mode: "overview" }}
                fallback={null}
              />
            ))}
          </div>
        )
        : null}
    </div>
  );
};

/** Past this many, a search shows. */
const SEARCHED = 8;

type Kind = "active" | "personal" | "archived";

export function Spaces(
  { spaces, counts, joined, waiting, names, me, make }: {
    spaces: Reached[];
    counts: Map<string, Counted>;
    /** Those the person is in, not just runs. */
    joined: Set<string>;
    /** Who asked to join those they manage. */
    waiting: Pick<Request, "space">[];
    names: Record<string, string>;
    me: string;
    make(): void;
  },
): ReactNode {
  const [asked, setKind] = useState<Kind>("active");
  const [words, setWords] = useState("");
  const { active, archived } = apart(spaces);
  const lists: Record<Kind, Reached[]> = {
    active: active.filter((s) => s.kind !== "personal"),
    personal: active.filter((s) => s.kind === "personal"),
    archived,
  };
  const kinds = (["active", "personal", "archived"] as const).filter((k) =>
    k === "active" || lists[k].length
  );
  const kind = kinds.includes(asked) ? asked : "active";
  const named = lists[kind].map((space) => ({ space, name: spaceName(space, me, names) }));
  const typed = words.trim().toLowerCase();
  const shown = named.filter(({ name }) => name.toLowerCase().includes(typed));
  return (
    <section className="space-section" aria-labelledby="overview-spaces">
      <div className="overview-head">
        <h2 id="overview-spaces" className="space-section-title">
          {say("spacesGroup")} <span className="space-count">{lists.active.length}</span>
        </h2>
        <Button size="sm" icon="plus" onClick={make}>{say("newSpace")}</Button>
      </div>
      {kinds.length > 1
        ? (
          <Tabs
            label={say("whichSpaces")}
            className="overview-kinds"
            value={kind}
            onChange={setKind}
            panel="overview-list"
            tabs={kinds.map((k) => ({
              value: k,
              label: say(KINDS[k]),
              ...(k === "active" ? {} : { count: lists[k].length }),
            }))}
          />
        )
        : null}
      {named.length > SEARCHED
        ? (
          <Input
            icon="search"
            type="search"
            aria-label={say("searchSpaces")}
            placeholder={say("searchSpaces")}
            autoComplete="off"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        )
        : null}
      <div id="overview-list" {...(kinds.length > 1 ? { role: "tabpanel" } : {})}>
        {shown.length
          ? (
            <ul className="overview-spaces">
              {shown.map(({ space, name }) => (
                <SpaceRow
                  key={space._id}
                  space={space}
                  name={name}
                  counted={counts.get(space._id)}
                  joined={joined.has(space._id)}
                  waiting={waiting.filter((r) => r.space === space._id).length}
                />
              ))}
            </ul>
          )
          : named.length
          ? <p className="overview-none">{say("noSpaceNamed", { search: words.trim() })}</p>
          : (
            <EmptyState icon="users" title={say("noSpaces")}>
              {say("noSpacesAbout")}
            </EmptyState>
          )}
      </div>
    </section>
  );
}

/** The words for each list. */
const KINDS = {
  active: "spacesActive",
  personal: "spacesPersonal",
  archived: "spacesArchived",
} as const;

/** A space among the org's: its page, who's in it, and who's waiting to be. */
function SpaceRow(
  { space, name, counted, joined, waiting }: {
    space: Reached;
    name: string;
    counted?: Counted;
    joined: boolean;
    waiting: number;
  },
): ReactNode {
  const personal = space.kind === "personal";
  const { people = 0, agents = 0 } = counted ?? {};
  return (
    <Card as="li" padding="none" className="overview-space">
      {personal
        ? <Avatar name={name} size={32} />
        : <Avatar name={space.name} kind="space" size={32} />}
      <div className="space-row-text">
        <a className="space-row-name space-row-link" href={placePath(space._id)}>{name}</a>
        <p className="overview-what">
          <span>
            {[
              personal ? "" : say("peopleCount", { count: people }),
              agents ? say("agentsCount", { count: agents }) : "",
            ].filter(Boolean).join(" · ")}
          </span>
          {joined || personal
            ? null
            : <Badge variant="outline" title={say("notInHint")}>{say("notIn")}</Badge>}
          {waiting
            ? (
              <a href={placePath(space._id, "members")}>
                <Badge tone="primary">{say("waitingCount", { count: waiting })}</Badge>
              </a>
            )
            : null}
        </p>
      </div>
      <Icon name="chevron" size={16} className="overview-chevron" />
    </Card>
  );
}

/** How many of its people a glance names. */
const NAMED = 5;

/** The org's people at a glance (kind `org.people`): how many, and who runs it, to ask. */
export const peopleView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const members = ctx.db.collection<Member>("member").find({ space: ORG }).value;
  const people = peopleIn(members ?? []);
  if (!people.length) return null;
  const running = people.filter((m) => runs({ role: m.role, staff: false }))
    .sort((a, b) => Number(b.role === "owner") - Number(a.role === "owner"))
    .slice(0, NAMED);
  const names = namesIn(ctx, running.map((m) => m.member));
  return (
    <Glance
      title={say("people")}
      icon="users"
      count={people.length}
      href={placePath(ORG, "members")}
      items={running.map((m) => ({
        key: m._id,
        label: nameOf(whoOf(m.member).id, names),
        detail: orgRoleName(m.role),
      }))}
    />
  );
};
