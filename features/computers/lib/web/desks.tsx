/**
 * A space's computers (its desks), as its Computers tab lists them: each with
 * whether it's online (a cloud computer: its state, from its kind's View),
 * whose it is, and whether it's the default (when there are several: agents
 * use it unless they name another); its menu (make it the default, ask its
 * owner first, rename it, open its page, share it with another space or move
 * it there, through the command palette's space picker; take it out of the
 * space, which asks first). On the org's page (no `space`), those of every
 * space, each saying its own; adding one asks which space first. In the
 * person's own Personal space (`yours`), every computer of theirs, wherever
 * it is, each with the plans it runs and what it cost this month. Then
 * adding one: where the app has kinds of computer that make one (a cloud
 * computer), the ways to add one as a choice, in a dialog (and as cards
 * while there's none yet); else connecting a computer to this space; or
 * putting one of yours here. Sharing one into a shared space says plainly
 * what it means first: members' agents run commands as you, on your
 * machine (your own: they can read your own sign-ins there too); and lets
 * you keep the yes to yourself. A cloud computer signed in to a plan is
 * shared that way only once it's signed out (with a link to the plans),
 * unless you keep the yes to yourself.
 */
import { type ReactNode, useState } from "react";
import {
  Badge,
  Button,
  Card,
  Checkbox,
  Dialog,
  EmptyState,
  Icon,
  LazyView,
  Menu,
  type MenuItem,
  message,
  Notice,
  openPalette,
  Time,
} from "../../../../hosts/web/mod.ts";
import type { Reached } from "../../../spaces/contract.ts";
import type { Computer } from "../../collections/computer.ts";
import type { Desk } from "../../collections/desk.ts";
import { AddChoices, AddDialog, type AddStep } from "./add.tsx";
import type { Kind } from "./kinds.ts";
import { ComputerMark } from "./mark.tsx";
import { moveStep, pickStep, renameStep } from "./move.ts";
import { folderPath, nameOf } from "./names.ts";
import { nameOf as personName } from "../../../spaces/contract.ts";
import { SignedInNotice } from "./plan-shared.tsx";
import { type Machine, signedPlan } from "./plan-states.ts";
import type { PlansData } from "./plans-data.ts";
import { Runs } from "./runs.tsx";
import { ItemLink } from "../../../../hosts/web/mod.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** A space as people say it: yours is Personal. */
const called = (space: Reached) => space.kind === "personal" ? "Personal" : space.name;

/** What it means to share a computer into a shared space, said before it's done. */
export function ShareWarning(
  { space, name, kept }: { space: Reached; name: string; kept?: boolean },
): ReactNode {
  return (
    <Notice tone="warning" icon="alert" title={`${called(space)}'s members will work on ${name}`}>
      {say(kept ? "shareKeptWarning" : "shareOwnWarning", {
        space: called(space),
        computer: name,
      })}
    </Notice>
  );
}

export function Desks(
  {
    space: here,
    spaces = here ? [here] : [],
    desks,
    mine,
    yours,
    seen,
    opens,
    me,
    call,
    compact,
    kinds = [],
    kindOf = {},
    names = {},
  }: {
    /** The space whose page it's on; none, the org's page. */
    space?: Reached;
    /** The spaces these are in, on the org's page. */
    spaces?: Reached[];
    desks: Desk[];
    /** The person's computers. */
    mine: Computer[];
    /** In their own Personal space: what every computer of theirs runs, and where each is. */
    yours?: PlansData;
    /** What a row says of whose it is, on the org's page: its space. */
    seen?(desk: Desk): ReactNode;
    /** Each opens as an item of the tab (`ItemLink`); one alone is worked on right below. */
    opens?: boolean;
    me?: string;
    call: Call;
    compact?: boolean;
    /** Kinds of computer beyond people's own machines, and the person's computers of one. */
    kinds?: Kind[];
    kindOf?: Record<string, Kind>;
    /** People by name (`namesIn`): whose each is. */
    names?: Record<string, string>;
  },
): ReactNode {
  const [adding, setAdding] = useState<{ step: AddStep; to: Reached }>();
  const [sharing, setSharing] = useState<{ computer: Computer; to: Reached }>();
  const [removing, setRemoving] = useState<Desk>();
  const [error, setError] = useState<unknown>();
  const shared = here?.kind !== "personal";
  const inSpace = (id: string) => desks.filter((d) => d.in === id);
  /** The person's computers that aren't in a space (from the org's page, a Personal one's aren't known). */
  const elsewhere = (to: Reached) =>
    !here && to.kind === "personal"
      ? []
      : mine.filter((c) => !inSpace(to._id).some((d) => d.computer === c._id));
  const others = here ? elsewhere(here) : [];
  const makers = kinds.filter((k) => k.add);
  const add = (step: AddStep) => here && setAdding({ step, to: here });
  const pick = (title: string, then: (to: Reached) => void, from?: string) =>
    openPalette(pickStep({ title, pick: then, ...(from ? { from } : {}) }));
  const act = async (action: string, input: unknown) => {
    setError(undefined);
    try {
      await call(action, input);
    } catch (e) {
      setError(e);
    }
  };
  const share = (computer: Computer, to: Reached) =>
    to.kind === "personal"
      ? void act("computer.share", { computer: computer._id, in: to._id })
      : setSharing({ computer, to });
  /** What its owner does with a computer wherever it is: its name, and another space. */
  const owned = (computer: Computer, from?: string): MenuItem[] => [
    {
      label: say("rename"),
      icon: "pencil",
      onSelect: () => openPalette(renameStep({ computer, name: nameOf(computer), call })),
    },
    {
      label: say("shareWith"),
      icon: "share",
      onSelect: () =>
        pick(
          say("shareWithTitle", { computer: nameOf(computer) }),
          (to) => share(computer, to),
          from,
        ),
    },
  ];
  /** One of yours, as a menu says it: a kind's, or offline. */
  const mineAs = (c: Computer) =>
    `${nameOf(c)}${
      kindOf[c._id] ? ` (${kindOf[c._id].title.toLowerCase()})` : c.online ? "" : " (offline)"
    }`;
  const menu: (MenuItem | "separator")[] = [
    ...makers.map((k): MenuItem => ({
      label: `${k.add!.heading ?? k.add!.title}…`,
      icon: k.icon ?? "server",
      onSelect: () => add(`kind:${k.key}`),
    })),
    {
      label: makers.length ? "Connect your own machine…" : "Connect a computer",
      icon: makers.length ? "computer" : "plus",
      onSelect: () => add("connect"),
    },
    ...(others.length ? ["separator" as const] : []),
    ...others.map((c): MenuItem => ({
      label: `Add ${mineAs(c)}`,
      icon: kindOf[c._id]?.icon ?? "computer",
      onSelect: () => here && share(c, here),
    })),
  ];
  const machine = (id: string) => yours?.machines.find((m) => m.computer._id === id);
  // A person's own, in their Personal space: each with what it runs; and those elsewhere too.
  const away = yours?.machines.filter((m) => !desks.some((d) => d.computer === m.computer._id)) ??
    [];
  const rows = !here || !!yours;
  return (
    <div className={`desks${compact ? " desks-compact" : ""}${rows ? " desks-rows" : ""}`}>
      {error
        ? (
          <Notice
            tone="destructive"
            role="alert"
            // Signed in to a plan: where to sign out of it.
            action={(error as { code?: string }).code === "plan_signed_in"
              ? <Button size="sm" href="/accounts">{say("plansTitle")}</Button>
              : undefined}
          >
            {message(error)}
          </Notice>
        )
        : null}
      {desks.length || away.length
        ? (
          <ul
            className="desks-list"
            aria-label={here ? `${called(here)}'s computers` : say("computersTab")}
          >
            {desks.flatMap((d) => {
              const space = here ?? spaces.find((s) => s._id === d.in);
              if (!space) return [];
              const of = machine(d.computer);
              const own = mine.find((c) => c._id === d.computer);
              return [
                <DeskCard
                  key={d._id}
                  desk={d}
                  space={space}
                  several={inSpace(space._id).length > 1}
                  opens={opens}
                  mine={d.owner === me}
                  owner={personName(d.owner, names)}
                  manage={space.can.includes("manage")}
                  act={act}
                  remove={() => setRemoving(d)}
                  owned={own ? owned(own, space._id) : []}
                  move={() =>
                    openPalette(moveStep({ desk: d._id, name: nameOf(d), from: space._id, call }))}
                  kind={kindOf[d.computer] ?? kinds.find((k) => k.key === d.status?.kind)}
                  {...(seen ? { seen: seen(d) } : {})}
                  {...(of && yours ? { runs: <Runs machine={of} plans={yours.plans} here /> } : {})}
                />,
              ];
            })}
            {here
              ? away.map((m) => (
                <AwayCard
                  key={m.computer._id}
                  machine={m}
                  plans={yours!.plans}
                  kind={kindOf[m.computer._id]}
                  items={[
                    {
                      label: say("putHere"),
                      icon: "plus",
                      onSelect: () => share(m.computer, here),
                    },
                    ...owned(m.computer),
                  ]}
                />
              ))
              : null}
            <li className="desks-add">
              {here
                ? (
                  <Menu
                    label="Add a computer to this space"
                    text="Add a computer"
                    variant={compact ? "ghost" : "outline"}
                    size="sm"
                    items={menu}
                  />
                )
                : (
                  <Button
                    size="sm"
                    icon="plus"
                    onClick={() => pick(say("addWhere"), (to) => setAdding({ step: "choose", to }))}
                  >
                    {say("addComputer")}
                  </Button>
                )}
            </li>
          </ul>
        )
        : !here
        ? (
          <EmptyState
            icon="computer"
            tone="primary"
            title={say("orgNone")}
            action={
              <Button
                variant="primary"
                icon="plus"
                onClick={() => pick(say("addWhere"), (to) => setAdding({ step: "choose", to }))}
              >
                {say("addComputer")}
              </Button>
            }
          >
            {say("orgNoneAbout")}
          </EmptyState>
        )
        : (
          <div className={`desks-none${makers.length ? " desks-none-choices" : ""}`}>
            <span className="desks-none-icon">
              <Icon name="computer" size={26} />
            </span>
            <h3>{shared ? `No computer in ${here.name} yet` : "No computer here yet"}</h3>
            <p>
              {makers.length ? "Add one" : "Connect one"}, and agents in{" "}
              {shared ? "this space's" : "your"}{" "}
              chats run commands and jobs, read and write files, browse and search on it, in a
              folder of its own. They ask before they change anything.
            </p>
            {makers.length ? <AddChoices kinds={makers} pick={add} compact={compact} /> : null}
            <div className="desks-none-actions">
              {makers.length
                ? null
                : (
                  <Button variant="primary" icon="plus" onClick={() => add("connect")}>
                    Connect a computer
                  </Button>
                )}
              {others.length
                ? (
                  <Menu
                    label="Add one of your computers"
                    text="Add one of yours"
                    icon="computer"
                    variant={makers.length ? "ghost" : "outline"}
                    items={others.map((c) => ({
                      label: mineAs(c),
                      icon: kindOf[c._id]?.icon ?? "computer",
                      onSelect: () => share(c, here),
                    }))}
                  />
                )
                : null}
            </div>
          </div>
        )}
      {here && shared && !compact && desks.length
        ? <Whose desks={desks} space={here} me={me} names={names} />
        : null}
      <Adding
        adding={adding}
        here={here}
        go={setAdding}
        {...{ call, mine, kinds, kindOf, elsewhere, share }}
      />
      <ShareDialog
        {...(sharing ? { computer: sharing.computer, space: sharing.to } : {})}
        onClose={() => setSharing(undefined)}
        call={call}
        kept={!!sharing && !!kindOf[sharing.computer._id]}
      />
      <RemoveDialog
        desk={removing}
        space={here ?? spaces.find((s) => s._id === removing?.in)}
        onClose={() => setRemoving(undefined)}
        call={call}
      />
    </div>
  );
}

/** Adding one, in the space picked (the page's own, or one chosen on the org's page). */
function Adding(
  { adding, here, go, call, mine, kinds, kindOf, elsewhere, share }: {
    adding?: { step: AddStep; to: Reached };
    here?: Reached;
    go(next?: { step: AddStep; to: Reached }): void;
    call: Call;
    mine: Computer[];
    kinds: Kind[];
    kindOf: Record<string, Kind>;
    elsewhere(to: Reached): Computer[];
    share(computer: Computer, to: Reached): void;
  },
): ReactNode {
  const to = adding?.to ?? here;
  if (!to) return null;
  return (
    <AddDialog
      {...(adding ? { step: adding.step } : {})}
      go={(step) => go({ step, to })}
      onClose={() => go(undefined)}
      call={call}
      computers={mine}
      space={to._id}
      where={called(to)}
      {...(to.kind === "personal" ? {} : { notice: <ShareWarning space={to} name="it" /> })}
      kinds={kinds}
      kindOf={kindOf}
      others={elsewhere(to)}
      share={(computer) => share(computer, to)}
    />
  );
}

/** Whose machines these are, and what that means: yours run what others do here as you. */
function Whose(
  { desks, space, me, names }: {
    desks: Desk[];
    space: Reached;
    me?: string;
    names: Record<string, string>;
  },
): ReactNode {
  const yours = desks.filter((d) => d.owner === me);
  const theirs = desks.filter((d) => d.owner !== me);
  return (
    <div className="desks-notes">
      {yours.length
        ? (
          <p className="desks-note">
            <Icon name="lock" size={13} />
            <span>
              {yours.length === 1 ? `${nameOf(yours[0])} is yours` : "These are yours"}: what{" "}
              {space.name}'s members and their agents do on it runs as you.{" "}
              {yours.some((d) => d.answers === "owner")
                ? "Their agents ask you first."
                : "Each person answers what their own agents ask."}
            </span>
          </p>
        )
        : null}
      {[...new Set(theirs.map((d) => d.owner))].map((id) => {
        const shown = theirs.filter((d) => d.owner === id);
        const owner = personName(id, names);
        const asks = shown.some((d) => d.answers === "owner");
        return (
          <p key={id} className="desks-note">
            <Icon name="computer" size={13} />
            <span>
              {shown.length === 1 ? `${nameOf(shown[0])} is ${owner}'s` : `These are ${owner}'s`}
              , shared with {space.name}: what you and your agents do there runs on{" "}
              {owner}'s machine, as {owner}. {asks
                ? `${owner} answers what your agents ask there.`
                : "You answer what your agents ask there."}
            </span>
          </p>
        );
      })}
    </div>
  );
}

/** How a computer is now: a kind's, as its View says; else online, or when it was last seen. */
function State(
  { computer, online, seen, status, kind }: {
    computer: string;
    online: boolean;
    seen?: string;
    status?: Desk["status"];
    kind?: Kind;
  },
): ReactNode {
  if (kind) {
    return (
      <LazyView
        kind={kind.view}
        item={{ _id: computer, ...(status ? { status } : {}) }}
        hints={{ mode: "badge" }}
        fallback={<span>{kind.title}</span>}
      />
    );
  }
  if (online) return <span className="desk-online">{say("online")}</span>;
  return seen
    ? (
      <span>
        Seen <Time at={seen} />
      </span>
    )
    : <span>{say("offline")}</span>;
}

/** One of the person's computers that isn't in their Personal space: where it is, and its page. */
function AwayCard(
  { machine, plans, kind, items }: {
    machine: Machine;
    plans: PlansData["plans"];
    kind?: Kind;
    items: MenuItem[];
  },
): ReactNode {
  const { computer, name } = machine;
  const href = `/computer/${encodeURIComponent(computer._id)}`;
  return (
    <Card as="li" padding="none" className="desk">
      <a className="desk-pick" href={href}>
        <ComputerMark online={computer.online} icon={kind?.icon} />
        <span className="desk-text">
          <span className="desk-name">
            <span className="desk-name-text">{name}</span>
          </span>
          <span className="desk-meta">
            <State
              computer={computer._id}
              online={computer.online}
              {...(computer.seen ? { seen: computer.seen } : {})}
              {...(kind ? { kind } : {})}
            />
          </span>
          <Runs machine={machine} plans={plans} />
        </span>
        <Icon name="chevron" size={14} className="desk-open" />
      </a>
      <Menu label={`${name}: more`} items={items} align="end" size="sm" />
    </Card>
  );
}

function DeskCard(
  {
    desk: d,
    space,
    several,
    opens,
    mine,
    owner,
    manage,
    act,
    remove,
    owned,
    move,
    kind,
    seen,
    runs,
  }: {
    desk: Desk;
    space: Reached;
    /** Its space has others: one is the default. */
    several: boolean;
    opens?: boolean;
    mine: boolean;
    /** Whose it is, by name. */
    owner: string;
    manage: boolean;
    act(action: string, input: unknown): Promise<void>;
    remove(): void;
    /** Renaming it, and sharing it with another space (its owner only). */
    owned: MenuItem[];
    /** Moves it to another space (its owner only). */
    move(): void;
    /** Its kind, a cloud computer's: its state shows instead of online or not. */
    kind?: Kind;
    /** Its space, on the org's page. */
    seen?: ReactNode;
    /** What it runs, in its owner's Personal space. */
    runs?: ReactNode;
  },
): ReactNode {
  const name = nameOf(d);
  const shared = space.kind !== "personal";
  const items: (MenuItem | "separator")[] = [
    ...(several && !d.default && (mine || manage)
      ? [{
        label: "Make it the default",
        icon: "star" as const,
        onSelect: () => void act("computer.default", { desk: d._id }),
      }]
      : []),
    ...(mine && shared
      ? [{
        label: d.answers === "owner"
          ? "Let each asker answer their agents"
          : "Ask me before others' agents act",
        icon: "lock" as const,
        onSelect: () =>
          void act("computer.share", {
            computer: d.computer,
            in: space._id,
            answers: d.answers === "owner" ? "asker" : "owner",
          }),
      }]
      : []),
    ...(mine
      ? [
        {
          label: kind ? "Open it" : "Open its page",
          icon: "external" as const,
          href: `/computer/${encodeURIComponent(d.computer)}?in=${encodeURIComponent(space._id)}`,
        },
        ...owned,
        { label: "Move to another space…", icon: "move" as const, onSelect: move },
      ]
      : []),
    ...(mine || manage
      ? [
        "separator" as const,
        {
          label: `Take it out of ${called(space)}`,
          icon: "close" as const,
          tone: "destructive" as const,
          onSelect: remove,
        },
      ]
      : []),
  ];
  const facts = (
    <span className="desk-meta">
      <span>{mine ? "Yours" : `${owner}'s`}</span>
      <span aria-hidden="true">·</span>
      <State
        computer={d.computer}
        online={d.online}
        {...(d.seen ? { seen: d.seen } : {})}
        {...(d.status ? { status: d.status } : {})}
        {...(kind ? { kind } : {})}
      />
      {shared && d.answers === "owner"
        ? (
          <>
            <span aria-hidden="true">·</span>
            <span>Asks {mine ? "you" : owner} first</span>
          </>
        )
        : null}
      {seen}
    </span>
  );
  const inside = (
    <>
      <ComputerMark online={d.online} icon={kind?.icon} />
      <span className="desk-text">
        <span className="desk-name">
          <span className="desk-name-text">{name}</span>
          {several && d.default
            ? (
              <span title="Agents use it unless they name another computer">
                <Badge tone="primary">Default</Badge>
              </span>
            )
            : null}
        </span>
        {facts}
        {runs}
      </span>
    </>
  );
  return (
    <Card as="li" padding="none" className="desk">
      {opens
        ? (
          // Each opens as an item of the tab (its terminal, jobs and files), at an address of its own.
          <ItemLink
            item={d._id}
            className="desk-pick"
            label={`${name}: ${folderPath(d, d.folder) ?? d.folder}`}
          >
            {inside}
            <Icon name="chevron" size={14} className="desk-open" />
          </ItemLink>
        )
        : <span className="desk-pick">{inside}</span>}
      {items.length ? <Menu label={`${name}: more`} items={items} align="end" size="sm" /> : null}
    </Card>
  );
}

/** Putting one of yours into a shared space, once you've read what it means. */
function ShareDialog(
  { computer, space, onClose, call, kept }: {
    computer?: Computer;
    space?: Reached;
    onClose(): void;
    call: Call;
    /** Whether it's one the app keeps (a cloud computer), not the person's machine. */
    kept?: boolean;
  },
): ReactNode {
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const name = computer ? nameOf(computer) : "";
  // A cloud computer signed in to a plan is shared with others' agents only once it's signed out.
  const signed = computer?.status && !ask ? signedPlan(computer) : undefined;
  const close = () => {
    setAsk(false);
    setError(undefined);
    onClose();
  };
  if (!space) return null;
  return (
    <Dialog
      open={!!computer}
      onClose={close}
      title={`Share ${name} with ${space.name}?`}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="primary"
            icon="share"
            loading={busy}
            disabled={!!signed}
            onClick={async () => {
              if (!computer) return;
              setBusy(true);
              try {
                await call("computer.share", {
                  computer: computer._id,
                  in: space._id,
                  answers: ask ? "owner" : "asker",
                });
                close();
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Share it
          </Button>
        </>
      }
    >
      <div className="desks-dialog">
        <ShareWarning space={space} name={name} kept={kept} />
        <Checkbox
          checked={ask}
          onChange={(event) => setAsk(event.target.checked)}
          label={`Ask me before their agents run commands or change files on ${name}`}
        />
        <p className="desks-dialog-hint">
          Otherwise each person answers what their own agents ask. You can change this later, or
          take {name} out of {space.name}, from its menu here.
        </p>
        {signed ? <SignedInNotice computer={name} plan={signed} /> : null}
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}

/** Taking a computer out of the space, once they've said so. */
function RemoveDialog(
  { desk, space, onClose, call }: {
    desk?: Desk;
    space?: Reached;
    onClose(): void;
    call: Call;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const name = desk ? nameOf(desk) : "";
  const close = () => {
    setError(undefined);
    onClose();
  };
  if (!space) return null;
  return (
    <Dialog
      open={!!desk}
      onClose={close}
      size="sm"
      title={`Take ${name} out of ${called(space)}?`}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button
            variant="destructive"
            loading={busy}
            onClick={async () => {
              if (!desk) return;
              setBusy(true);
              try {
                await call("computer.unshare", { desk: desk._id });
                close();
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            Take it out
          </Button>
        </>
      }
    >
      <p className="desks-dialog-text">
        Agents here stop using it, and what they waited on or were let do here goes with it. Its
        folder{desk?.folder
          ? (
            <>
              (<code>{desk.folder}</code>)
            </>
          )
          : null} stays on the machine.
      </p>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}
