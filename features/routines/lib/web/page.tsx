/**
 * A routine's page (kind `routine`, at `/routine/<id>`): what it does (what
 * it asks and whom, the tool it uses, or the routine it runs; when, with its
 * next runs, or what starts it; where it posts, who made it), how
 * it stands (paused, and why when something else did; done, waiting on a yes, failing, or unable to run because its maker left
 * the space: then those who manage it take it over), and its runs, newest
 * first, each with what started it, how it went and its chat, and a way to
 * run one that something started again, about the same thing. What other features say about it
 * shows between (`routinePanels`: a computer's, what it may do on its own). Its maker and those who manage
 * the space run it now, pause or resume it, change it in place (`?edit=1`)
 * and delete it.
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
  IconButton,
  type IconName,
  LazyView,
  Menu,
  type MenuItem,
  message,
  Notice,
  Page,
  Skeleton,
  Time,
  Title,
} from "../../../../hosts/web/mod.ts";
import type { Team, Thread } from "../../../chat/contract.ts";
import { threadPath } from "../../../chat/contract.ts";
import type { Listed, Routine, Starts } from "../../collections/routine.ts";
import type { RoutineRun } from "../../collections/routineRun.ts";
import { chatTitle } from "../routines.ts";
import type { RoutinePanel } from "../../contract.ts";
import { localZone, moment, nextRuns, soon } from "../schedule.ts";
import { DeleteRoutine } from "./delete.tsx";
import { RoutineForm } from "./form.tsx";
import { useNow } from "./list.tsx";
import { pickable } from "./new.tsx";
import {
  draftOf,
  eventSaid,
  picking,
  type Place,
  placeFor,
  placeName,
  ranIn,
  routinePath,
  routinesTab,
  standingOf,
  typed,
  whenSaid,
  WRONG,
} from "./routines.ts";
import { say } from "./words.ts";
import STYLE from "./style.css.ts";
import { ALL, nameOf, namesIn } from "../../../spaces/contract.ts";
import { SeenBy, SeenTag } from "../../../spaces/contract.web.ts";
import { covers, placeIn } from "../places.ts";

export const routineView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = item._id ?? "";
  const found = ctx.db.collection<Routine>("routine").findOne({ _id: id }).value;
  const query = (ctx.hints.query ?? {}) as Record<string, string>;
  const editing = query.edit === "1";
  const places = ctx.db.collection("space").query<Place[]>("reached", {}).value;
  const at = found && places
    ? placeFor(found.in, query.in ?? ctx.hints.in, places) ?? ALL
    : undefined;
  const listed = at
    ? ctx.db.collection("routine").query<Listed[]>("list", { in: at, routine: id }).value
    : undefined;
  // The others it may run, wherever it does; and the one it runs.
  const others = at && editing
    ? ctx.db.collection("routine").query<Listed[]>("list", { in: at }).value
      ?.filter((r) => r._id !== id && covers(found!.in, r.in))
    : [];
  const other = found?.routine
    ? ctx.db.collection<Routine>("routine").findOne({ _id: found.routine }).value
    : null;
  const runsIn = found && found.in.length > 1 || found?.in.includes(ALL)
    ? ctx.db.collection("routine").query<string[]>("places", { routine: id }).value
    : [];
  const runs = found
    ? ctx.db.collection("routine").query<RoutineRun[]>("runs", { routine: id, limit: 30 }).value
    : undefined;
  const team = found
    ? ctx.db.collection("thread").query<Team>("agents", {
      in: placeIn(found),
      names: found.agent ? [found.agent] : [],
    }).value
    : undefined;
  const starts = ctx.db.collection("routine").query<Starts[]>("starts", {}).value;
  const style = <style href="routines-web" precedence="pairz">{STYLE}</style>;
  if (found === null) {
    return (
      <div className="routine-missing">
        {style}
        <Title text="No such routine" />
        <EmptyState
          icon="refresh"
          heading="h1"
          title="No routine here"
          action={<Button variant="primary" icon="home" href="/">Go home</Button>}
        >
          It may have been deleted, or you can't see it.
        </EmptyState>
      </div>
    );
  }
  const routine = listed?.find((r) => r._id === id);
  if (
    !found || !listed || !routine || !runs || !team || !places || !starts || !others || !runsIn ||
    other === undefined
  ) {
    return (
      <Page title={<Skeleton width={240} height={30} />} icon="refresh">
        {style}
        <div className="routine-loading" aria-busy="true">
          <Skeleton height={190} radius="xl" />
          <Skeleton height={120} radius="xl" />
        </div>
      </Page>
    );
  }
  // Who made it, and who started its runs, by name.
  const names = namesIn(ctx, [
    routine.by,
    ...routine.changedBy ? [routine.changedBy] : [],
    ...runs.flatMap((run) => run.by ? [run.by] : []),
  ]);
  // What each run's own chat is called now: its agent may have named it for what it found.
  const chats = routine.post !== "same"
    ? runs.flatMap((run) => run.thread ? [run.thread] : [])
    : [];
  const named = chats.length
    ? ctx.db.collection<Thread>("thread").find({ _id: { $in: chats } }).value ?? []
    : [];
  const titles = Object.fromEntries(named.flatMap((t) => t.title ? [[t._id, t.title]] : []));
  return (
    <>
      {style}
      <RoutinePage
        key={id}
        ctx={ctx}
        routine={routine}
        runs={runs}
        titles={titles}
        team={team}
        others={others}
        other={other}
        starts={starts}
        at={at!}
        places={places}
        runsIn={runsIn}
        me={ctx.viewer?.name}
        editing={editing && routine.editable}
        names={names}
        panels={panelsOf(ctx.resources.routinePanels)}
      />
    </>
  );
};

/** Each run's mark, by how it went. */
const MARKS: Record<RoutineRun["outcome"], IconName> = {
  running: "activity",
  sent: "check",
  done: "check",
  waiting: "pause",
  failed: "alert",
  forbidden: "lock",
  refused: "stop",
};

/** How a run went, in a word: a chat of its own says what's in it (`title`). */
function wentSaid(run: RoutineRun, title?: string): string {
  switch (run.outcome) {
    case "sent":
      return title || "Sent";
    case "done":
      return title || say("runDone");
    case "running":
      return say("runRunning");
    case "waiting":
      return say("waiting");
    case "refused":
      return run.times ? say("runRefusedTimes", { count: run.times }) : say("runRefused");
    case "failed":
      return "Failed";
    default:
      return "Couldn't run";
  }
}

/** Data as it is: a tool's input, a filter. */
const Json = ({ value }: { value?: Record<string, unknown> }): ReactNode =>
  value && Object.keys(value).length ? <pre className="routine-data">{typed(value)}</pre> : null;

/** The Views a `routinePanels` resource draws on a routine's page, in order. */
const panelsOf = (given: unknown) =>
  Object.entries((given ?? {}) as Record<string, RoutinePanel | null>)
    .flatMap(([key, panel]) => panel?.view ? [{ ...panel, key }] : [])
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key));

function RoutinePage(
  {
    ctx,
    routine: r,
    runs,
    titles,
    team,
    others,
    other,
    starts,
    at,
    places,
    runsIn,
    me,
    editing,
    names,
    panels,
  }: {
    ctx: ViewContext<ReactNode>;
    routine: Listed;
    runs: RoutineRun[];
    /** The names of its runs' own chats, by chat. */
    titles: Record<string, string>;
    team: Team;
    /** The others it may run, while it's changed. */
    others: Listed[];
    /** The one it runs, if it does. */
    other: Routine | null;
    starts: Starts[];
    /** Where its page goes back to: a space, or `"*"`, the org. */
    at: string;
    places: Place[];
    /** Where it runs when it does, when that's more than one space. */
    runsIn: string[];
    me?: string;
    editing: boolean;
    names: Record<string, string>;
    panels: (RoutinePanel & { key: string })[];
  },
): ReactNode {
  const [busy, setBusy] = useState<string>();
  const [said, setSaid] = useState<
    { tone: "success" | "warning"; text: string; thread?: string }
  >();
  const [deleting, setDeleting] = useState(false);
  const now = useNow();
  const here = localZone();
  const zone = "timezone" in r.schedule ? r.schedule.timezone : here;
  const { call } = ctx;
  const place = places.find((p) => p._id === at);
  const where = place ? placeName(place) : at === ALL ? "The org" : "its space";
  // It runs in several spaces, or all: each run says where.
  const several = r.in.length > 1 || r.in.includes(ALL);
  const shared = runsIn.some((one) => !places.some((p) => p._id === one));
  // A chat opened from here is in the space its run was.
  const chatIn = (place?: string) =>
    place === ALL || places.some((p) => p._id === place) ? place : undefined;
  const standing = standingOf(r);
  const agent = r.agent ? team.agents[r.agent] : undefined;
  const agentName = agent?.name || r.agent;
  // What an event starts runs about something: there's no "now" without it.
  const byEvent = r.schedule.kind === "event";
  const when = whenSaid(r.schedule, starts, { here });
  const next = r.paused ? [] : nextRuns(r.schedule, { from: now, count: 3, since: r.since });
  // Whether the person may take it over: they may change it, and it isn't theirs.
  const manages = r.editable && r.by !== me;
  // The one chat it posts in, here: the one it was made for, or its runs'.
  const chat = r.thread ?? (several ? undefined : r.last?.thread);
  const maker = r.by === me ? "you" : nameOf(r.by, names);
  const act = async (what: string, action: string, input: Record<string, unknown>) => {
    setBusy(what);
    setSaid(undefined);
    try {
      const done = await call<
        { outcome?: string; thread?: string; error?: string; places?: number }
      >(action, input);
      if (action === "routine.run" && done.places) {
        setSaid({ tone: "success", text: say("ranPlaces", { count: done.places }) });
      } else if (action === "routine.run") {
        setSaid(
          done.error ? { tone: "warning", text: done.error } : {
            tone: done.outcome === "waiting" ? "warning" : "success",
            text: done.outcome === "waiting"
              ? say("ranWaiting")
              : r.tool
              ? say("ranTool")
              : r.routine
              ? say("ranRoutine")
              : `Sent to ${agentName}: the answer comes in its chat.`,
            ...(done.thread ? { thread: done.thread } : {}),
          },
        );
      }
    } catch (e) {
      setSaid({ tone: "warning", text: message(e) });
    } finally {
      setBusy(undefined);
    }
  };
  const more: (MenuItem | "separator")[] = r.editable
    ? [
      r.paused
        ? {
          label: "Resume",
          icon: "play",
          onSelect: () => void act("resume", "routine.resume", { routine: r._id }),
        }
        : {
          label: "Pause",
          icon: "pause",
          onSelect: () => void act("pause", "routine.pause", { routine: r._id }),
        },
      ...(r.left && manages
        ? [{
          label: "Take it over",
          icon: "person" as const,
          onSelect: () => void act("adopt", "routine.update", { routine: r._id, adopt: true }),
        }]
        : []),
      "separator",
      {
        label: "Delete…",
        icon: "trash",
        tone: "destructive",
        onSelect: () => setDeleting(true),
      },
    ]
    : [];
  return (
    <Page
      icon="refresh"
      title={r.name}
      back={{ href: routinesTab(at), label: `${where} · Routines` }}
      badges={standing.key !== "set" ? <Badge tone={standing.tone}>{standing.label}</Badge> : null}
      description={when}
      actions={editing || !r.editable ? null : (
        <>
          <SeenBy ctx={ctx} on="routine" id={r._id} name={r.name} value={r.in} />
          {byEvent ? null : runsIn.length > 1
            ? (
              <Menu
                label={say("runIn")}
                text="Run now"
                align="end"
                items={[
                  {
                    label: say("runEverywhere"),
                    icon: "play",
                    onSelect: () => void act("run", "routine.run", { routine: r._id }),
                  },
                  "separator",
                  ...runsIn.flatMap((one) => {
                    const space = places.find((p) => p._id === one);
                    return space
                      ? [{
                        label: placeName(space),
                        onSelect: () => void act("run", "routine.run", { routine: r._id, in: one }),
                      }]
                      : [];
                  }),
                ]}
              />
            )
            : (
              <>
                <Button
                  variant="primary"
                  icon="play"
                  className="routine-wide"
                  loading={busy === "run"}
                  onClick={() => void act("run", "routine.run", { routine: r._id })}
                >
                  Run now
                </Button>
                <IconButton
                  icon="play"
                  label="Run now"
                  variant="primary"
                  className="routine-narrow"
                  loading={busy === "run"}
                  onClick={() => void act("run", "routine.run", { routine: r._id })}
                />
              </>
            )}
          <Button icon="pencil" className="routine-wide" href={routinePath(r._id, true)}>
            Edit
          </Button>
          <IconButton
            icon="pencil"
            label="Edit"
            variant="outline"
            className="routine-narrow"
            href={routinePath(r._id, true)}
          />
          <Menu label={`${r.name}: more`} align="end" items={more} />
        </>
      )}
    >
      <Title text={r.name} />
      {editing
        ? (
          <Card className="routine-edit-card routine-page">
            <RoutineForm
              space={placeIn(r)}
              routine={r._id}
              several={several}
              was={draftOf(r)}
              when={picking(zone, r.schedule)}
              agents={pickable(team)}
              others={others}
              starts={starts}
              call={call}
              done={() => go(routinePath(r._id))}
              cancel={() => go(routinePath(r._id))}
            />
          </Card>
        )
        : (
          <div className="routine-page">
            {said
              ? (
                <Notice
                  tone={said.tone}
                  role="status"
                  action={said.thread
                    ? (
                      <Button size="sm" icon="chat" href={threadPath(said.thread, chatIn(at))}>
                        Open the chat
                      </Button>
                    )
                    : null}
                >
                  {said.text}
                </Notice>
              )
              : null}
            {r.left
              ? (
                <Notice
                  tone="destructive"
                  title={at === ALL
                    ? `${maker === "you" ? "You" : maker} left`
                    : `${maker === "you" ? "You" : maker} left ${where}`}
                  action={manages
                    ? (
                      <Button
                        size="sm"
                        loading={busy === "adopt"}
                        onClick={() =>
                          void act("adopt", "routine.update", { routine: r._id, adopt: true })}
                      >
                        Take it over
                      </Button>
                    )
                    : null}
                >
                  A routine sends as whoever made it, so this one can't run. {manages
                    ? "Take it over to run it as you, or delete it."
                    : "Someone who manages where it runs can take it over."}
                </Notice>
              )
              : r.last?.outcome === "waiting"
              ? (
                <Notice
                  tone="warning"
                  title={say("waiting")}
                  action={r.last.thread
                    ? (
                      <Button size="sm" icon="chat" href={threadPath(r.last.thread, chatIn(at))}>
                        Open the chat
                      </Button>
                    )
                    : null}
                >
                  {say("waitingNote")}
                </Notice>
              )
              : r.last && WRONG.includes(r.last.outcome)
              ? (
                <Notice tone="warning" title="Its last run didn't go">
                  {r.last.error ?? "It couldn't send its message."}
                </Notice>
              )
              : null}
            {r.changedBy && !r.left
              ? (
                <Notice
                  tone="info"
                  action={r.by === me
                    ? (
                      <Button
                        size="sm"
                        loading={busy === "keep"}
                        onClick={() => void act("keep", "routine.update", { routine: r._id })}
                      >
                        {say("changedKeep")}
                      </Button>
                    )
                    : null}
                >
                  {r.by === me
                    ? say("changedYours", { name: nameOf(r.changedBy, names) })
                    : say("changedTheirs", { name: maker })}
                </Notice>
              )
              : null}
            {r.paused
              ? (
                <Notice
                  tone="neutral"
                  icon="pause"
                  action={r.editable
                    ? (
                      <Button
                        size="sm"
                        icon="play"
                        loading={busy === "resume"}
                        onClick={() => void act("resume", "routine.resume", { routine: r._id })}
                      >
                        Resume
                      </Button>
                    )
                    : null}
                >
                  {r.pausedFor
                    ? say.nodes("pausedFor", {
                      when: <Time at={r.paused} long />,
                      why: r.pausedFor,
                    })
                    : (
                      <>
                        Paused <Time at={r.paused} long />: it won't run until it's resumed.
                      </>
                    )}
                </Notice>
              )
              : null}
            <Card padding="none">
              <dl className="routine-facts">
                {r.agent && agentName
                  ? (
                    <>
                      <dt>Asks</dt>
                      <dd>
                        <p className="routine-said">{r.text}</p>
                      </dd>
                      <dt>Whom</dt>
                      <dd>
                        <a className="routine-who" href={`/agent/${encodeURIComponent(r.agent)}`}>
                          <Avatar name={agentName} kind="agent" icon={agent?.icon} size={26} />
                          <span>{agentName}</span>
                          {agentName !== r.agent ? <small>@{r.agent}</small> : null}
                        </a>
                      </dd>
                    </>
                  )
                  : r.tool
                  ? (
                    <>
                      <dt>{say("uses")}</dt>
                      <dd>
                        <span>{r.tool.name}</span>
                        <Json value={r.tool.input} />
                      </dd>
                    </>
                  )
                  : (
                    <>
                      <dt>{say("runs")}</dt>
                      <dd>
                        {other
                          ? <a href={routinePath(other._id)}>{other.name}</a>
                          : <span>{say("runsGone")}</span>}
                      </dd>
                    </>
                  )}
                <dt>When</dt>
                <dd>
                  <span>{when}</span>
                  {r.schedule.kind === "event" && r.schedule.where
                    ? <Json value={r.schedule.where} />
                    : null}
                  {next.length
                    ? (
                      <ul className="routine-next" aria-label="Its next runs">
                        {next.map((at, i) => (
                          <li key={i} title={moment(at, zone)}>
                            {i === 0 ? `Next ${soon(at, zone, { now })}` : moment(at, zone)}
                          </li>
                        ))}
                      </ul>
                    )
                    : (
                      <span className="routine-note">
                        {r.paused
                          ? "Paused."
                          : byEvent
                          ? say("waitsForEvent")
                          : "Nothing more to run: give it a new time to run again."}
                      </span>
                    )}
                </dd>
                {several
                  ? (
                    <>
                      <dt>{say("where")}</dt>
                      <dd>
                        <SeenTag ctx={ctx} value={r.in} />
                        <span className="routine-note">
                          {say(byEvent ? "whereEvent" : shared ? "whereShared" : "whereEach")}
                        </span>
                      </dd>
                    </>
                  )
                  : null}
                <dt>Posts</dt>
                <dd>
                  {r.routine ? <span>{say("postsRoutine")}</span> : r.post === "same"
                    ? (
                      <span>
                        Always in the same chat
                        {chat
                          ? (
                            <>
                              {" · "}
                              <a href={threadPath(chat, chatIn(at))}>open it</a>
                            </>
                          )
                          : ", made on its first run"}
                      </span>
                    )
                    : r.post === "card"
                    ? <span>{say("postsCard", { name: chatTitle(r) })}</span>
                    : <span>In a new chat each run, like “{chatTitle(r)}”</span>}
                </dd>
                <dt>Made by</dt>
                <dd>
                  <span>
                    {maker}, <Time at={r.at} long />; it runs as {maker === "you" ? "you" : "them"}
                  </span>
                </dd>
              </dl>
            </Card>
            {panels.map((p) => <LazyView key={p.key} kind={p.view} item={r} fallback={null} />)}
            <section className="routine-runs" aria-labelledby="routine-runs">
              <h2 id="routine-runs">
                Runs <span className="routine-runs-count">{r.runs ?? runs.length}</span>
              </h2>
              {runs.length
                ? (
                  <ul className="routine-run-list">
                    {runs.map((run) => (
                      <li key={run._id} className="routine-run">
                        <span className="routine-run-mark" data-outcome={run.outcome}>
                          <Icon name={MARKS[run.outcome]} size={14} />
                        </span>
                        <span className="routine-run-text">
                          <b>
                            {wentSaid(run, run.thread ? titles[run.thread] : undefined)}
                          </b>
                          <span>
                            {several && ranIn(run.in, places) ? `${ranIn(run.in, places)} · ` : ""}
                            <Time at={run.at} long />
                            {run.by
                              ? ` · started by ${run.by === me ? "you" : nameOf(run.by, names)}`
                              : run.event
                              ? ` · ${say("startedBy", { event: eventSaid(run.event, starts) })}`
                              : run.due
                              ? " · on schedule"
                              : run.outcome === "refused"
                              ? ""
                              : ` · ${say("startedByRoutine")}`}
                            {run.error ? ` · ${run.error}` : ""}
                            {run.note ? ` · ${run.note}` : ""}
                            {run.outcome === "done" && run.output ? ` · ${run.output}` : ""}
                          </span>
                        </span>
                        <span className="routine-run-ways">
                          {run.about && r.editable
                            ? (
                              <IconButton
                                size="sm"
                                icon="retry"
                                label={say("runAgain")}
                                loading={busy === run._id}
                                onClick={() =>
                                  void act(run._id, "routine.run", {
                                    routine: r._id,
                                    about: run.about,
                                  })}
                              />
                            )
                            : null}
                          {run.thread
                            ? (
                              <Button
                                size="sm"
                                variant="ghost"
                                iconEnd="chevron"
                                href={threadPath(run.thread, chatIn(run.in))}
                              >
                                Chat
                              </Button>
                            )
                            : null}
                        </span>
                      </li>
                    ))}
                  </ul>
                )
                : (
                  <p className="routine-note">
                    It hasn't run yet.{" "}
                    {next[0] ? `Its first run is ${soon(next[0], zone, { now })}.` : ""}
                  </p>
                )}
            </section>
          </div>
        )}
      {r.editable
        ? (
          <DeleteRoutine
            open={deleting}
            onClose={() => setDeleting(false)}
            routine={r._id}
            name={r.name}
            call={call}
            deleted={() => go(routinesTab(at))}
          />
        )
        : null}
    </Page>
  );
}
