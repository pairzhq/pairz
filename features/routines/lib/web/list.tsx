/**
 * The routines that run in a space, or all the org's (kind `routines`: the
 * Routines tab, item `{ _id }`, the space or `"*"`; the page's filter,
 * `hints.space`): each one who it asks, when, who sees it when that's more
 * than the place shown, when it runs next ("in 3 hours",
 * "Mon, 9:00 AM") and how its last run there went, opening its page; "Run
 * now" (in the space shown), pausing, resuming, changing and deleting it
 * from its row, for its maker and who manages where it runs. Those who may
 * write there make one (from scratch or an example); on the org's page, for the
 * spaces they say. With none yet, it says what a routine is with
 * examples to start from. In a side panel, the same, compact.
 */
import { type ReactNode, useEffect, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Avatar,
  Badge,
  Button,
  Dialog,
  EmptyState,
  Icon,
  IconButton,
  Menu,
  type MenuItem,
  message,
  Notice,
  Skeleton,
  Time,
} from "../../../../hosts/web/mod.ts";
import type { Team } from "../../../chat/contract.ts";
import { threadPath } from "../../../chat/contract.ts";
import type { Listed, Starts } from "../../collections/routine.ts";
import { localZone, soon } from "../schedule.ts";
import { DeleteRoutine } from "./delete.tsx";
import { NewRoutine } from "./new.tsx";
import {
  type Example,
  EXAMPLES,
  type Place,
  placeName,
  routinePath,
  standingOf,
  whenSaid,
  WRONG,
} from "./routines.ts";
import { say } from "./words.ts";
import STYLE from "./style.css.ts";
import { ALL } from "../../../spaces/contract.ts";
import { mayMake, SeenTag } from "../../../spaces/contract.web.ts";

/** Now, again every half minute: what "in 3 hours" is said from. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** How a last run went, in a word. */
const lastSaid = (outcome: NonNullable<Listed["last"]>["outcome"]) =>
  outcome === "waiting" ? say("waiting") : WRONG.includes(outcome) ? "Failed" : "Ran";

export const routinesView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const place = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  // What the org's page is filtered to, when it is.
  const from = place === ALL && typeof ctx.hints.space === "string" ? ctx.hints.space : place;
  const routines = ctx.db.collection("routine").query<Listed[]>("list", { in: from }).value;
  const asked = [...new Set((routines ?? []).flatMap((r) => r.agent ?? []))].sort();
  const team = ctx.db.collection("thread").query<Team>("agents", { in: place, names: asked }).value;
  const places = ctx.db.collection("space").query<Place[]>("reached", {}).value;
  const makes = mayMake(ctx, "routine");
  const starts = ctx.db.collection("routine").query<Starts[]>("starts", {}).value;
  const compact = ctx.hints.mode === "panel";
  const style = <style href="routines-web" precedence="pairz">{STYLE}</style>;
  if (!routines || !team || !places || !starts) {
    return (
      <div className="routines" aria-busy="true">
        {style}
        {[0, 1, 2].map((i) => <Skeleton key={i} height={compact ? 56 : 68} radius="lg" />)}
      </div>
    );
  }
  const at = places.find((p) => p._id === place);
  return (
    <>
      {style}
      <Routines
        ctx={ctx}
        place={place}
        from={from}
        where={at ? placeName(at) : "this space"}
        writes={place === ALL ? makes : !!at?.can?.includes("write") && !at.archived}
        routines={routines}
        team={team}
        starts={starts}
        compact={compact}
      />
    </>
  );
};

function Routines(
  { ctx, place, from, where, writes, routines, team, starts, compact }: {
    ctx: ViewContext<ReactNode>;
    /** Whose page it is: a space, or `"*"`, the org. */
    place: string;
    /** What's listed: that, or the space the org's page is filtered to. */
    from: string;
    where: string;
    /** Whether the person may make routines here. */
    writes: boolean;
    routines: Listed[];
    team: Team;
    starts: Starts[];
    compact: boolean;
  },
): ReactNode {
  const { call } = ctx;
  const org = place === ALL;
  // Where a chat opened from here is.
  const chatIn = from === ALL ? undefined : from;
  const [making, setMaking] = useState<{ example?: Example }>();
  const [fresh, setFresh] = useState<string>();
  const [deleting, setDeleting] = useState<Listed>();
  const [ran, setRan] = useState<
    { name: string; thread?: string; error?: string; places?: number }
  >();
  const now = useNow();
  const here = localZone();
  const named = (id: string) => team.agents[id]?.name || id;
  // In the org, who answers is asked once it's said whose it is.
  const makes = writes && (org || !!team.here.length);
  const make = (example?: Example) => setMaking({ ...(example ? { example } : {}) });
  // Those that go on by themselves first: on time, by when; then those events start.
  const over = (r: Listed) => !!r.paused || (!r.next && r.schedule.kind !== "event");
  const sorted = [...routines].sort((a, b) =>
    Number(over(a)) - Number(over(b)) || Number(!a.next) - Number(!b.next) ||
    (a.next ?? "").localeCompare(b.next ?? "") || a.name.localeCompare(b.name)
  );

  const dialog = (
    <Dialog
      open={!!making}
      onClose={() => setMaking(undefined)}
      size="lg"
      title={org ? say("newRoutine") : say("newFor", { place: where })}
      description="It asks an agent here on a schedule, as you."
    >
      {making
        ? (
          <NewRoutine
            ctx={ctx}
            space={place}
            {...(making.example ? { example: making.example } : {})}
            done={(routine) => {
              setMaking(undefined);
              setFresh(routine);
            }}
          />
        )
        : null}
    </Dialog>
  );

  if (!routines.length) {
    return (
      <div className={`routines${compact ? " routines-compact" : ""}`}>
        <EmptyState
          icon="refresh"
          tone="primary"
          title="Ask agents things on a schedule"
          className="routines-empty"
          action={makes
            ? (
              <Button variant="primary" icon="plus" onClick={() => make()}>
                {say("newRoutine")}
              </Button>
            )
            : null}
        >
          A routine sends a message to an agent on a schedule: every weekday at 9:00, ask{" "}
          {team.here[0] ? `@${team.here[0]}` : "an agent"} for the news. It runs as whoever made it.
          {" "}
          {org ? writes ? say("orgNone") : null : (
            <>
              Each run's answer lands in {where}'s chats.
              {!writes ? ` Those who may write in ${where} make them.` : ""}
            </>
          )}
        </EmptyState>
        {makes
          ? (
            <ul className="routines-examples" aria-label="Start from an example">
              {EXAMPLES.map((example) => (
                <li key={example.name}>
                  <button type="button" className="routines-example" onClick={() => make(example)}>
                    <span className="routines-example-when">
                      <Icon name="refresh" size={13} />
                      {example.said}
                    </span>
                    <b>{example.name}</b>
                    <span>{example.text}</span>
                  </button>
                </li>
              ))}
            </ul>
          )
          : null}
        {dialog}
      </div>
    );
  }

  const row = (r: Listed) => {
    const standing = standingOf(r);
    const zone = "timezone" in r.schedule ? r.schedule.timezone : here;
    const next = r.next && !r.paused ? new Date(r.next) : undefined;
    const byEvent = r.schedule.kind === "event";
    const quiet = standing.key === "paused" || standing.key === "done";
    const items: (MenuItem | "separator")[] = [
      { label: "Open", icon: "external", href: routinePath(r._id) },
      ...(r.last?.thread
        ? [{
          label: "Open its last chat",
          icon: "chat" as const,
          href: threadPath(r.last.thread, chatIn),
        }]
        : []),
      ...(r.editable
        ? [
          // What an event starts runs about something: again, from its page.
          ...(byEvent ? [] : [{
            label: "Run now",
            icon: "play" as const,
            onSelect: () => void runNow(r),
          }]),
          { label: "Edit", icon: "pencil" as const, href: routinePath(r._id, true) },
          r.paused
            ? {
              label: "Resume",
              icon: "play" as const,
              onSelect: () =>
                void call("routine.resume", { routine: r._id }).catch((e) =>
                  setRan({ name: r.name, error: message(e) })
                ),
            }
            : {
              label: "Pause",
              icon: "pause" as const,
              onSelect: () =>
                void call("routine.pause", { routine: r._id }).catch((e) =>
                  setRan({ name: r.name, error: message(e) })
                ),
            },
          "separator" as const,
          {
            label: "Delete…",
            icon: "trash" as const,
            tone: "destructive" as const,
            onSelect: () => setDeleting(r),
          },
        ]
        : []),
    ];
    return (
      <li key={r._id} className="routines-item" data-fresh={fresh === r._id || undefined}>
        <div className="routines-row" data-quiet={quiet || undefined}>
          {r.agent
            ? (
              <Avatar
                name={named(r.agent)}
                kind="agent"
                icon={team.agents[r.agent]?.icon}
                size={compact ? 28 : 34}
              />
            )
            : (
              <span className="routines-row-mark">
                <Icon name={r.tool ? "tool" : "refresh"} size={17} />
              </span>
            )}
          <span className="routines-row-text">
            <span className="routines-row-name">
              {/* The whole row opens it; what's linked inside, its chat. */}
              <a className="routines-row-link" href={routinePath(r._id)}>{r.name}</a>
              {standing.key !== "set" ? <Badge tone={standing.tone}>{standing.label}</Badge> : null}
            </span>
            <span className="routines-row-when">
              <SeenTag ctx={ctx} value={r.in} here={from} />
              {whenSaid(r.schedule, starts, { here })} ·{" "}
              {r.tool ? say("usesTool", { tool: r.tool.name }) : r.routine ? say("runsRoutine") : (
                <>
                  asks <b>{named(r.agent!)}</b>
                </>
              )}
            </span>
            {next
              ? <span className="routines-row-soon">Next {soon(next, zone, { now })}</span>
              : null}
          </span>
          <span className="routines-row-next">
            {next
              ? (
                <>
                  <span>Next</span>
                  <strong title={next.toLocaleString()}>{soon(next, zone, { now })}</strong>
                </>
              )
              : byEvent && !r.paused
              ? null
              : <span title={r.pausedFor}>{r.paused ? "Paused" : "Not set to run"}</span>}
            {r.last
              ? r.last.thread
                ? (
                  <a
                    className="routines-row-last"
                    data-tone={r.last.outcome}
                    href={threadPath(r.last.thread, chatIn)}
                    title="Open the chat it posted in"
                  >
                    {lastSaid(r.last.outcome)} <Time at={r.last.at} long />
                    <Icon name="chat" size={12} />
                  </a>
                )
                : (
                  <span className="routines-row-last" data-tone={r.last.outcome}>
                    {lastSaid(r.last.outcome)} <Time at={r.last.at} long />
                  </span>
                )
              : null}
          </span>
        </div>
        <span className="routines-row-actions">
          {r.editable && !compact && !byEvent
            ? (
              <IconButton
                icon="play"
                label={`Run “${r.name}” now`}
                size="sm"
                onClick={() => void runNow(r)}
              />
            )
            : null}
          <Menu label={`${r.name}: more`} align="end" size="sm" items={items} />
        </span>
      </li>
    );
  };

  async function runNow(r: Listed) {
    setRan(undefined);
    try {
      const done = await call<
        { outcome: string; thread?: string; error?: string; places?: number }
      >("routine.run", {
        routine: r._id,
        // From a space's page, in that space.
        ...(r.in.length > 1 || r.in.includes(ALL) ? from === ALL ? {} : { in: from } : {}),
      });
      setRan({
        name: r.name,
        ...(done.places ? { places: done.places } : {}),
        ...(done.thread ? { thread: done.thread } : {}),
        ...(done.error ? { error: done.error } : {}),
      });
    } catch (e) {
      setRan({ name: r.name, error: message(e) });
    }
  }

  return (
    <div className={`routines${compact ? " routines-compact" : ""}`}>
      {compact ? null : (
        <div className="routines-head">
          <p className="routines-intro">
            {org
              ? `${say("orgIntro")}${writes ? ` ${say("orgNone")}` : ""}`
              : "Messages sent to agents here on a schedule, each as whoever " +
                "made it. Each run's chat is in Chats."}
          </p>
          {makes
            ? (
              <Button variant="primary" icon="plus" onClick={() => make()}>
                {say("newRoutine")}
              </Button>
            )
            : null}
        </div>
      )}
      {ran
        ? (
          <Notice
            tone={ran.error ? "warning" : "success"}
            role="status"
            title={ran.error ? `“${ran.name}” didn't run` : `“${ran.name}” ran`}
            action={
              <>
                {ran.thread
                  ? (
                    <Button size="sm" icon="chat" href={threadPath(ran.thread, chatIn)}>
                      Open the chat
                    </Button>
                  )
                  : null}
                <IconButton
                  icon="close"
                  label="Dismiss"
                  size="sm"
                  onClick={() => setRan(undefined)}
                />
              </>
            }
          >
            {ran.error ?? (ran.places
              ? say("ranPlaces", { count: ran.places })
              : "Its message went to the agent; the answer comes in its chat.")}
          </Notice>
        )
        : null}
      <ul className="routines-list">{sorted.map(row)}</ul>
      {compact && makes
        ? (
          <Button size="sm" variant="ghost" icon="plus" onClick={() => make()}>
            {say("newRoutine")}
          </Button>
        )
        : null}
      {dialog}
      {deleting
        ? (
          <DeleteRoutine
            open
            onClose={() => setDeleting(undefined)}
            routine={deleting._id}
            name={deleting.name}
            call={call}
          />
        )
        : null}
    </div>
  );
}
