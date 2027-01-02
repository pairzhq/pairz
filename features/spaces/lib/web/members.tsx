/**
 * Who works here (kind `members`, item `{ _id }`): one screen for the org and each of its spaces.
 * People, you first, then agents, each once: their role (in the org, or in the space shown) and
 * where else they are; one opens their sheet (member-sheet.tsx), where those who may change them
 * do. Over them, for those who manage it, who's waiting to join, and inviting people; after them,
 * who was invited and hasn't joined, and the spaces that draw on this one. On the org's page, a
 * space chosen (hint `space`) shows that space's.
 *
 * Other front ends add to a space's agents (`spaceAgents`): above them, and on each one's row
 * (tiers: the models); and sections of their own (`spaceMembers`: developer keys). A Personal
 * space is just you and your agents, and says how to work with others; an archived one invites
 * no one. In an app of one org, people join by being invited to a space.
 */
import { Fragment, type ReactNode, useEffect, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Icon,
  Input,
  message,
  Notice,
  Select,
  Skeleton,
  Time,
} from "../../../../hosts/web/mod.ts";
import { sayText } from "../../../../hosts/web/words.ts";
import { orgRoleName, useOrg } from "../../../web-shell/contract.ts";
import type { Invitation, Reached, Request, SpaceAgents, SpaceMembers } from "../../contract.ts";
import { aroundOf, makesAt } from "../around.ts";
import { namesIn, picturesIn } from "../names.ts";
import { ORG } from "../reach.ts";
import type { Everyone, Someone } from "../who.ts";
import { AddAgent } from "./invite-dialog.tsx";
import { InviteForm, inviteToOrg, inviteToSpace } from "./invite.tsx";
import { MemberSheet } from "./member-sheet.tsx";
import { Pending, type Waiting, waitingIn } from "./pending.tsx";
import { SeenTag } from "./seen-by.tsx";
import STYLE from "./style.css.ts";
import { kindsOf } from "./tabs.ts";
import {
  type AgentShown,
  ownersOf,
  roleName,
  ROLES,
  type Roster,
  spaceName,
  whoOf,
} from "./who.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What the org knows of its people beside their name here, as `org.people` answers. */
export type Known = { person: string; name?: string; email?: string; picture?: string };

/** Someone as they're listed: who they are, as people say it, and what changing them needs. */
export type Listed = Someone & {
  kind: string;
  id: string;
  name: string;
  email?: string;
  picture?: string;
  agent?: AgentShown;
};

/** What the list and the sheet know of where they show. */
export type Where = {
  /** The space shown; none: the whole org. */
  space?: Reached;
  /** Every space the person reaches, as they're called. */
  spaces: (Reached & { called: string })[];
  ctx: ViewContext<ReactNode>;
  me?: string;
  /** The org's people change, and its owners, by who's looking. */
  runs: boolean;
  owns: boolean;
  /** What the org is called, where it's known. */
  org?: string;
  /** The place's default responder: the space's, or the org's. */
  responder?: string;
  call: Call;
};

const style = <style href="spaces-web" precedence="pairz">{STYLE}</style>;

const Loading = () => (
  <div className="space-members" aria-busy="true">
    {style}
    {[0, 1, 2].map((i) => <Skeleton key={i} height={52} radius="lg" />)}
  </div>
);

export const membersView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const place = item._id ?? "";
  const whole = place === ORG;
  const around = whole ? aroundOf(ctx) : undefined;
  const chosen = typeof ctx.hints.space === "string" ? ctx.hints.space : undefined;
  const id = whole ? chosen : place;
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const found = ctx.db.collection("member").query<Everyone>("who", id ? { in: id } : {}).value;
  if (!spaces || !found) return <Loading />;
  const space = spaces.find((s) => s._id === id);
  if (id && !space) return null;
  const me = ctx.viewer?.name;
  const manages = space ? space.can.includes("manage") : found.runs;
  const by = space ? { space: space._id } : {};
  // Only those who manage a space read who waits to join it, and its invitations (the rules).
  const requests = manages
    ? ctx.db.collection<Request>("request").find(by, { sort: { at: 1 } }).value ?? []
    : [];
  const invitations = manages
    ? ctx.db.collection<Invitation>("invitation").find(by, { sort: { at: -1 } }).value ?? []
    : [];
  const people = found.people.filter((one) => one.key.startsWith("person:"));
  const agents = found.people.flatMap((one) =>
    one.key.startsWith("agent:") ? [one.key.slice(6)] : []
  );
  const names = namesIn(ctx, [
    ...people.map((one) => one.key),
    ...requests.flatMap((r) => [r.member, ...(r.by ? [r.by] : [])]),
    ...invitations.map((i) => i.by),
    ...ownersOf(spaces, me),
  ]);
  const pictures = picturesIn(ctx, people.map((one) => one.key));
  // Agents can be added where the app has them (its front end adds the invite surface's Agents).
  // On the org's page, whoever may have one in some space adds it, and says for which.
  const adds = whole && !space ? !!around && makesAt(around, ORG, "manage") : manages;
  const adding = space || adds
    ? kindsOf(ctx.resources.spaceInvite, !space || space.kind === "personal")
      .find((k) => k.key === "agents")?.view
    : undefined;
  // What each agent is, as chat says (only when there are agents, or can be).
  const roster = adding || agents.length
    ? ctx.db.collection("thread").query<Roster>("agents", {
      in: id ?? ORG,
      names: agents,
    }).value
    : undefined;
  const compact = ctx.hints.mode === "panel";
  const hints = { in: place, manage: manages, mode: compact ? "panel" : "page" };
  // What other front ends add to a space's own tab.
  const added = <T extends { order?: number }>(given: unknown): [string, T][] =>
    whole ? [] : Object.entries((given ?? {}) as Record<string, T | null>)
      .flatMap(([key, one]): [string, T][] => one ? [[key, one]] : [])
      .sort(([a, x], [b, y]) => (x.order ?? 0) - (y.order ?? 0) || a.localeCompare(b));
  const draw = (key: string, view: string | undefined, _id: string) =>
    view ? [<Fragment key={key}>{ctx.show(view, { _id }, hints)}</Fragment>] : [];
  const extras = added<SpaceAgents>(ctx.resources.spaceAgents);
  return (
    <>
      {style}
      <Members
        orgs={ctx.resources.orgs}
        whole={whole}
        manages={manages}
        where={{
          ...(space ? { space } : {}),
          spaces: spaces.map((s) => ({ ...s, called: spaceName(s, me, names) })),
          ...(me ? { me } : {}),
          runs: found.runs,
          owns: found.owns,
          ...(roster?.default[0] ? { responder: roster.default[0] } : {}),
          ctx,
          call: ctx.call,
        }}
        people={found.people.map((one): Listed => {
          const who = whoOf(one.key, names);
          const agent = who.kind === "agent" ? roster?.agents[who.id] : undefined;
          return {
            ...one,
            ...who,
            name: agent?.name || (who.kind === "space"
              ? spaces.find((s) => s._id === who.id)?.name ?? who.name
              : who.name),
            ...(pictures[who.id] ? { picture: pictures[who.id] } : {}),
            ...(agent ? { agent } : {}),
          };
        })}
        adder={adding}
        adds={adds}
        above={extras.flatMap(([key, extra]) => draw(key, extra.view, place))}
        lines={Object.fromEntries(
          agents.map((agent) => [
            agent,
            extras.flatMap(([key, extra]) => draw(key, extra.row, agent)),
          ]),
        )}
        sections={added<SpaceMembers>(ctx.resources.spaceMembers)
          .flatMap(([key, section]) => draw(key, section.view, place))}
        requests={requests}
        invitations={invitations}
        names={names}
        compact={compact}
      />
    </>
  );
};

/** What the org says of its people (their email), and who it invited: asked again as `asked` changes. */
function useOrgPeople(
  { whole, team, call }: { whole: boolean; team: boolean; call: Call },
  asked: string,
): { known: Map<string, Known>; invites: Waiting[]; again(): void; error?: string } {
  const [known, setKnown] = useState(new Map<string, Known>());
  const [invites, setInvites] = useState<
    { id: string; email: string; role: string; at: string }[]
  >([]);
  const [error, setError] = useState<string>();
  const [times, ask] = useState(0);
  const again = () => ask((n) => n + 1);
  useEffect(() => {
    if (!whole) return;
    let current = true;
    call<{ people: Known[] }>("org.people", {}).then(
      (found) => current && setKnown(new Map(found.people.map((p) => [p.person, p]))),
      (e) => current && setError(message(e)),
    );
    if (team) {
      call<{ invites: typeof invites }>("org.invites", {})
        .then((found) => current && setInvites(found.invites), () => {});
    }
    return () => {
      current = false;
    };
  }, [whole, team, asked, times]);
  return {
    known,
    again,
    ...(error ? { error } : {}),
    invites: invites.map((i) => ({
      id: i.id,
      email: i.email,
      role: orgRoleName(i.role),
      note: say.nodes("invitedTime", { time: <Time at={i.at} long /> }),
      takeBack: () => call("org.uninvite", { email: i.email }).then(again),
    })),
  };
}

/** Past this many, a search shows. */
const SEARCHED = 8;

function Members(
  {
    orgs,
    whole,
    manages,
    where: at,
    people: given,
    adder,
    adds,
    above,
    lines,
    sections,
    requests,
    invitations,
    names,
    compact,
  }: {
    /** The `orgs` resource, which says what the org is called now, in an app of many. */
    orgs: unknown;
    /** On the org's page, whether one of its spaces is chosen or not. */
    whole: boolean;
    /** Whether the person manages what's shown: the space, or the org. */
    manages: boolean;
    where: Where;
    people: Listed[];
    /** The View that adds an agent, where they can be. */
    adder?: string;
    /** Whether it's the reader's to add one here. */
    adds: boolean;
    above: ReactNode[];
    lines: Record<string, ReactNode[]>;
    sections: ReactNode[];
    requests: Request[];
    invitations: Invitation[];
    names: Record<string, string>;
    compact: boolean;
  },
): ReactNode {
  const org = useOrg(orgs, at.call)?.org;
  const where = { ...at, ...(org ? { org: org.name } : {}) };
  const { space, me, call } = where;
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string>();
  const [note, setNote] = useState<string>();
  const [words, setWords] = useState("");
  const personal = space?.kind === "personal";
  const team = whole && !space && where.runs && org?.kind === "team";
  const asked = given.map((one) => `${one.key}=${one.role}`).join();
  const { known, invites, again, error } = useOrgPeople({ whole, team, call }, asked);
  const all = given.map((one): Listed => {
    const more = one.kind === "person" ? known.get(one.id) : undefined;
    return more
      ? {
        ...one,
        name: more.name || more.email || one.name,
        ...(more.email ? { email: more.email } : {}),
        ...(more.picture ? { picture: more.picture } : {}),
      }
      : one;
  });
  const typed = words.trim().toLowerCase();
  const shown = all.filter((one) =>
    `${one.name} ${one.email ?? ""} ${one.id}`.toLowerCase().includes(typed)
  )
    .sort((a, b) =>
      Number(b.id === me) - Number(a.id === me) ||
      Number(b.id === where.responder) - Number(a.id === where.responder) ||
      a.name.localeCompare(b.name, undefined, { sensitivity: "base" })
    );
  const of = (kind: string) => shown.filter((one) => one.kind === kind);
  const list = (rows: Listed[]) => (
    <ul className="space-rows">
      {rows.map((one) => (
        <Row
          key={one.key}
          one={one}
          where={where}
          line={one.kind === "agent" ? lines[one.id] : undefined}
          onOpen={() => setOpen(one.key)}
        />
      ))}
    </ul>
  );
  const [people, agents, drawing] = [of("person"), of("agent"), of("space")];
  const called = (id: string) => where.spaces.find((s) => s._id === id)?.called ?? id;
  const waiting = [
    ...waitingIn(invitations, { me, call, names, ...(space ? {} : { where: called }) }),
    ...(team ? invites : []),
  ];
  const invites_ = space
    ? manages && !personal && !space.archived ? inviteToSpace(space._id, call) : undefined
    : team
    ? inviteToOrg(org!.name, call, again)
    : undefined;
  const opened = all.find((one) => one.key === open);
  return (
    <div className={`space-members${compact ? " space-members-compact" : ""}`}>
      {personal ? <Notice tone="neutral" icon="person">{say("membersPersonal")}</Notice> : null}
      {whole && !space && org?.kind === "personal"
        ? <Notice tone="neutral" icon="person">{say("orgPersonalAlone")}</Notice>
        : null}
      {whole && !space && where.runs && org?.kind === "app"
        ? <Notice tone="neutral" icon="invite">{say("orgJoinBySpace")}</Notice>
        : null}
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      {note ? <Notice tone="success" role="status">{note}</Notice> : null}
      {!personal && requests.length
        ? (
          <section className="space-section" aria-labelledby="space-requests">
            <h3 id="space-requests" className="space-section-title">
              {say("waitingToJoin")} <Badge tone="warning">{requests.length}</Badge>
            </h3>
            <ul className="space-rows">
              {requests.map((r) => (
                <Asking
                  key={r._id}
                  request={r}
                  {...(space ? {} : { space: called(r.space) })}
                  call={call}
                  names={names}
                />
              ))}
            </ul>
          </section>
        )
        : null}
      {invites_
        ? (
          <section className="space-section" aria-labelledby="space-invite">
            <h3 id="space-invite" className="space-section-title">{say("invitePeople")}</h3>
            <InviteForm key={space?._id ?? ORG} to={invites_} compact={compact} />
          </section>
        )
        : null}
      {all.length > SEARCHED
        ? (
          <Input
            icon="search"
            type="search"
            aria-label={say("searchMembers")}
            placeholder={say("searchMembers")}
            autoComplete="off"
            value={words}
            onChange={(event) => setWords(event.target.value)}
          />
        )
        : null}
      {shown.length || !typed
        ? null
        : <p className="overview-none">{say("noMemberNamed", { search: words.trim() })}</p>}
      {people.length
        ? (
          <section className="space-section" aria-labelledby="space-people">
            <h3 id="space-people" className="space-section-title">
              {say("people")} <span className="space-count">{people.length}</span>
            </h3>
            {list(people)}
          </section>
        )
        : null}
      <Pending waiting={waiting} />
      {agents.length || (adder && !typed)
        ? (
          <section className="space-section" aria-labelledby="space-agents">
            <div className="space-section-head">
              <h3 id="space-agents" className="space-section-title">
                {say("agents")} <span className="space-count">{agents.length}</span>
              </h3>
              {adds && adder && !space?.archived
                ? (
                  <Button size="sm" variant="ghost" icon="plus" onClick={() => setAdding(true)}>
                    {say("addAgent")}
                  </Button>
                )
                : null}
            </div>
            <p className="space-section-about">
              {agents.length
                ? say(
                  !space
                    ? "agentsAboutOrg"
                    : personal
                    ? "agentsAboutPersonal"
                    : "agentsAboutShared",
                )
                : say("noAgents")}
            </p>
            {agents.length ? above : null}
            {agents.length ? list(agents) : null}
          </section>
        )
        : null}
      {sections}
      {drawing.length
        ? (
          <section className="space-section" aria-labelledby="space-drawing">
            <h3 id="space-drawing" className="space-section-title">
              {say("spacesDrawing")} <span className="space-count">{drawing.length}</span>
            </h3>
            {list(drawing)}
          </section>
        )
        : null}
      {adds && adder
        ? (
          <AddAgent
            view={adder}
            open={adding}
            onClose={() => setAdding(false)}
            place={space?._id ?? ORG}
            name={space ? spaceName(space) : org?.name ?? say("organization")}
          />
        )
        : null}
      {opened
        ? (
          <MemberSheet
            key={opened.key}
            one={opened}
            all={all}
            where={where}
            close={() => setOpen(undefined)}
            removed={(said) => {
              setOpen(undefined);
              setNote(said);
            }}
          />
        )
        : null}
    </div>
  );
}

/** At most this many spaces are named on a row; the rest are counted. */
const NAMED = 3;

/** Where someone is besides the space shown, as people say it; nothing when that's all. */
function placesSaid(one: Listed, { space, spaces, runs }: Where): string {
  const ids = new Set(one.in.map((seat) => seat.space).filter((id) => id !== space?._id));
  const names = spaces.filter((s) => ids.has(s._id)).map((s) => s.called);
  // Who runs the org sees every space: to anyone else, they may be in one of others.
  if (!names.length) return !space && runs ? say("memberNowhere") : "";
  const more = names.length - NAMED;
  const said = names.slice(0, NAMED).join(", ") + (more > 0 ? ` +${more}` : "");
  return say(space ? "memberAlso" : "memberIn", { spaces: said });
}

/** Someone in the list: who they are, their role here, and the way to all there is to say of them. */
function Row(
  { one, where, line, onOpen }: {
    one: Listed;
    where: Where;
    /** What other front ends say of an agent here (its model). */
    line?: ReactNode[];
    onOpen(): void;
  },
): ReactNode {
  const { space, me, responder } = where;
  const agent = one.kind === "agent";
  const seat = space ? one.in.find((each) => each.space === space._id) : undefined;
  const role = agent
    ? ""
    : space
    ? seat && space?.kind !== "personal" ? roleName(seat.role) : ""
    : orgRoleName(one.role);
  const about = agent
    ? sayText(one.agent?.description ?? "")
    : one.kind === "space"
    ? say("spaceMembersIn")
    : [
      space && one.role === "guest" ? orgRoleName(one.role) : one.email ?? "",
      placesSaid(one, where),
    ]
      .filter((each) => each && each !== one.name).join(" · ");
  return (
    <Card as="li" padding="none" className="member">
      <button
        type="button"
        className="space-row member-open"
        aria-haspopup="dialog"
        onClick={onOpen}
      >
        <Avatar
          name={one.name}
          kind={agent ? "agent" : one.kind === "space" ? "space" : "person"}
          {...(one.agent?.icon ? { icon: one.agent.icon } : {})}
          {...(one.picture ? { picture: one.picture } : {})}
          size={32}
        />
        <span className="space-row-text">
          <span className="space-row-name">
            <span className="member-name">{one.name}</span>
            {agent ? <span className="space-row-handle">@{one.id}</span> : null}
            {one.kind === "person" && one.id === me
              ? <Badge tone="primary">{say("you")}</Badge>
              : null}
            {agent && one.id === responder
              ? <Badge tone="primary">{say("responder")}</Badge>
              : null}
          </span>
          {about ? <span className="space-row-what">{about}</span> : null}
          {one.seen
            ? one.seen.length
              ? <SeenTag value={one.seen} {...(space ? { here: space._id } : {})} />
              : <span className="space-row-what">{say("agentNowhere")}</span>
            : null}
        </span>
        <span className="space-row-end">
          {role ? <Badge variant="outline">{role}</Badge> : null}
          <Icon name="chevron" size={16} className="member-chevron" />
        </span>
      </button>
      {line?.length ? <div className="space-row-more">{line}</div> : null}
    </Card>
  );
}

/** Someone who asked to join, and why: let them in (with a role) or turn them down. */
function Asking(
  { request: r, space, call, names }: {
    request: Request;
    /** What they asked to join, where more than one space is shown. */
    space?: string;
    call: Call;
    names: Record<string, string>;
  },
): ReactNode {
  const who = whoOf(r.member, names);
  const [role, setRole] = useState("viewer");
  const [busy, setBusy] = useState<"grant" | "deny">();
  const [error, setError] = useState<string>();
  const decide = async (how: "grant" | "deny") => {
    setBusy(how);
    setError(undefined);
    try {
      await call(`request.${how}`, how === "grant" ? { id: r._id, role } : { id: r._id });
    } catch (e) {
      setError(message(e));
      setBusy(undefined);
    }
  };
  const by = r.by ? whoOf(r.by, names) : undefined;
  const asked = by && by.id !== who.id ? by.name : undefined;
  return (
    <Card as="li" padding="none" className="space-row space-row-asking">
      <Avatar name={who.name} size={32} />
      <div className="space-row-text">
        <p className="space-row-name">
          {who.name}
          {space ? <Badge variant="outline">{space}</Badge> : null}
          <Time at={r.at} />
        </p>
        <p className="space-row-what">
          {error ?? (asked
            ? say(r.reason ? "askedByWhy" : "askedBy", { by: asked, reason: r.reason ?? "" })
            : say(r.reason ? "askedWhy" : "asked", { reason: r.reason ?? "" }))}
        </p>
      </div>
      <div className="space-row-end">
        <Select
          size="sm"
          value={role}
          aria-label={say("roleOf", { name: who.name })}
          onChange={(event) => setRole(event.target.value)}
        >
          {ROLES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
        </Select>
        <Button
          size="sm"
          variant="primary"
          loading={busy === "grant"}
          disabled={!!busy}
          onClick={() => void decide("grant")}
        >
          {say("letIn")}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          loading={busy === "deny"}
          disabled={!!busy}
          onClick={() => void decide("deny")}
        >
          {say("turnDown")}
        </Button>
      </div>
    </Card>
  );
}
