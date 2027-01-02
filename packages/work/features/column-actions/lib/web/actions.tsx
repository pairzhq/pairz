/**
 * What a column does when a card enters it (kind `column.actions`, item
 * `{ workflow, column }`, hints `{ in }`), in a sheet over the board: its
 * actions, each a routine with what it does, whether it's on (turned on and
 * off here), how its last run went, its page (its runs), and "Run now" about
 * a card of the workflow (kind `column.run`: its cards are read once it's
 * pressed); and routines' own form (`routine.form`) to add one or
 * change one, which starts at this column and offers the card's parts, the
 * workflow's own fields too. Live. Who may only look sees what the column does.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "pairz";
import {
  Badge,
  Button,
  LazyView,
  message,
  Notice,
  Picker,
  Skeleton,
  Switch,
  Time,
} from "pairz/web";
import {
  type ListedRoutine,
  type RoutineFormHints,
  routinePath,
} from "pairz/features/routines/contract";
import { nameOf, namesIn } from "pairz/features/spaces/contract";
import { type Card, shownIn, type Workflow } from "../../../workflows/contract.ts";
import { columnsOf, entering, onWorkflow } from "../entering.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;
type Team = { agents: Record<string, { name?: string }> };

/** What may be filled in of a card: its own parts, then the workflow's fields. */
export const partsOf = (workflow: Pick<Workflow, "fields">): RoutineFormHints["parts"] => [
  { name: say("cardTitle"), part: "{card.title}" },
  { name: say("cardDescription"), part: "{card.description}" },
  { name: say("cardAssignee"), part: "{card.assignee}" },
  { name: say("cardDue"), part: "{card.due}" },
  { name: say("cardLabels"), part: "{card.labels}" },
  ...(workflow.fields ?? []).filter((f) => !f.removed)
    .map((f) => ({ name: f.name, part: `{card.fields.${f.id}}` })),
];

export const columnActionsView = (
  item: { workflow?: string; column?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const { workflow: id = "", column = "" } = item;
  const workflow = ctx.db.collection<Workflow>("workflow").findOne({ _id: id }).value;
  const space = workflow?.in ?? "";
  const all = ctx.db.collection("routine").query<ListedRoutine[]>("list", { in: space }).value;
  const team = ctx.db.collection("thread").query<Team>("agents", { in: space }).value;
  const places = ctx.db.collection("space")
    .query<{ _id: string; can?: string[]; archived?: string }[]>("reached", {}).value;
  if (workflow === null) return null;
  if (!workflow || !all || !team || !places) return <Skeleton height={160} radius="lg" />;
  const place = places.find((p) => p._id === space);
  const routines = all.filter((r) => onWorkflow(r, id) && columnsOf(r).includes(column));
  const names = namesIn(ctx, routines.map((r) => r.by));
  return (
    <>
      <style href="column-actions-web" precedence="pairz">{STYLE}</style>
      <ColumnActions
        workflow={workflow}
        column={column}
        routines={routines}
        titles={Object.fromEntries(all.map((r) => [r._id, r.name]))}
        agents={Object.fromEntries(
          Object.entries(team.agents).map(([key, a]) => [key, a.name || key]),
        )}
        names={names}
        can={!!place?.can?.includes("write") && !place.archived}
        call={ctx.call}
      />
    </>
  );
};

export function ColumnActions(
  { workflow, column, routines, titles, agents, names, can, call }: {
    workflow: Workflow;
    /** Its id. */
    column: string;
    /** Those that start at this column. */
    routines: ListedRoutine[];
    /** The space's routines, by name: one may run another. */
    titles: Record<string, string>;
    /** Its agents, by name. */
    agents: Record<string, string>;
    /** Who set them up, by name. */
    names: Record<string, string>;
    /** Whether the person may set one up. */
    can: boolean;
    call: Call;
  },
): ReactNode {
  // The form: a new action's, or that of the routine being changed.
  const [forming, setForming] = useState<{ routine?: string }>();
  if (forming) {
    const back = () => setForming(undefined);
    return (
      <LazyView
        kind="routine.form"
        item={forming.routine ? { _id: forming.routine } : {}}
        hints={{
          in: workflow.in,
          schedule: entering(workflow._id, column),
          parts: partsOf(workflow),
          done: back,
          cancel: back,
        } satisfies RoutineFormHints}
      />
    );
  }
  return (
    <div className="column-actions">
      <p className="column-actions-about">{say("about")}</p>
      {routines.length
        ? (
          <ul className="column-actions-list">
            {routines.map((r) => (
              <Action
                key={r._id}
                routine={r}
                does={r.tool
                  ? say("uses", { tool: r.tool.name })
                  : r.routine
                  ? titles[r.routine] ? say("runs", { name: titles[r.routine] }) : say("runsGone")
                  : say("asks", { agent: agents[r.agent!] ?? r.agent!, text: r.text! })}
                by={nameOf(r.by, names)}
                workflow={workflow}
                column={column}
                call={call}
                onChange={() => setForming({ routine: r._id })}
              />
            ))}
          </ul>
        )
        : <p className="column-actions-none">{say(can ? "none" : "noneYours")}</p>}
      {can
        ? (
          <Button
            icon="plus"
            variant={routines.length ? "outline" : "primary"}
            onClick={() => setForming({})}
          >
            {say(routines.length ? "another" : "add")}
          </Button>
        )
        : null}
    </div>
  );
}

/** How a run went, in a word or two. */
const HOW = {
  sent: "sent",
  done: "done",
  running: "running",
  waiting: "waiting",
  failed: "failed",
  forbidden: "failed",
  refused: "failed",
} as const;

/** One action: what it does and how it goes; for who may change it, on or off, and run now. */
function Action(
  { routine: r, does, by, workflow, column, call, onChange }: {
    routine: ListedRoutine;
    does: string;
    by: string;
    workflow: Workflow;
    column: string;
    call: Call;
    onChange(): void;
  },
): ReactNode {
  const [running, setRunning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const turn = async (on: boolean) => {
    setBusy(true);
    setError(undefined);
    try {
      await call(on ? "routine.resume" : "routine.pause", { routine: r._id });
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  const last = r.last;
  return (
    <li className="column-action">
      <div className="column-action-head">
        <a className="column-action-name" href={routinePath(r._id)}>{r.name}</a>
        {r.editable
          ? (
            <Switch
              label={say("onFor", { name: r.name })}
              checked={!r.paused}
              disabled={busy}
              onChange={(on: boolean) => void turn(on)}
            />
          )
          : r.paused
          ? null
          : <Badge tone="success">{say("on")}</Badge>}
      </div>
      <p className="column-action-does">{does}</p>
      <p className="column-action-note">
        {say("as", { name: by })} · {last
          ? say.nodes("ran", { when: <Time at={last.at} />, how: say(HOW[last.outcome]) })
          : say("neverRan")}
      </p>
      {r.left
        ? <Notice tone="destructive">{say("left", { name: by })}</Notice>
        : r.paused
        ? (
          <Notice tone="neutral" icon="pause">
            {r.pausedFor ? say("pausedFor", { why: r.pausedFor }) : say("paused")}
          </Notice>
        )
        : null}
      {last?.error && !r.left ? <Notice tone="warning">{last.error}</Notice> : null}
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      <div className="column-action-ways">
        {r.editable
          ? (
            <>
              <Button
                size="sm"
                icon="play"
                aria-expanded={running}
                onClick={() => setRunning(!running)}
              >
                {say("runNow")}
              </Button>
              <Button size="sm" icon="pencil" onClick={onChange}>{say("change")}</Button>
            </>
          )
          : null}
        <Button size="sm" variant="ghost" iconEnd="chevron" href={routinePath(r._id)}>
          {say("itsRuns")}
        </Button>
      </div>
      {running
        ? (
          <LazyView
            kind="column.run"
            item={{ routine: r._id, workflow: workflow._id, column }}
            hints={{ in: workflow.in }}
          />
        )
        : null}
    </li>
  );
}

export const columnRunView = (
  { routine = "", workflow: id = "", column = "" }: {
    routine?: string;
    workflow?: string;
    column?: string;
  },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const workflow = ctx.db.collection<Workflow>("workflow").findOne({ _id: id }).value;
  const cards =
    ctx.db.collection<Card>("card").find({ in: workflow?.in ?? "", workflow: id }).value;
  if (workflow === null) return null;
  if (!workflow || !cards) return <Skeleton height={40} radius="lg" />;
  return (
    <RunNow routine={routine} workflow={workflow} column={column} cards={cards} call={ctx.call} />
  );
};

/** Runs it about a card they pick: this column's first, then the workflow's others. */
function RunNow(
  { routine, workflow, column, cards, call }: {
    routine: string;
    workflow: Workflow;
    column: string;
    cards: Card[];
    call: Call;
  },
): ReactNode {
  const placed = workflow.columns.flatMap((c) =>
    shownIn(c, cards.filter((card) => card.column === c.id)).map((card) => ({
      value: card._id,
      here: c.id === column,
      label: c.id === column ? card.title : say("cardIn", { title: card.title, column: c.name }),
    }))
  );
  const options = [...placed.filter((c) => c.here), ...placed.filter((c) => !c.here)];
  const [picked, setPicked] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ error?: string; thread?: string }>();
  // One that's gone meanwhile isn't one to run it about.
  const card = options.some((o) => o.value === picked) ? picked : options[0]?.value;
  if (!card) return <p className="column-action-note">{say("noCards")}</p>;
  const run = async () => {
    setBusy(true);
    setSaid(undefined);
    try {
      setSaid(
        await call<{ error?: string; thread?: string }>("routine.run", {
          routine,
          about: { collection: "card", id: card },
        }),
      );
    } catch (e) {
      setSaid({ error: message(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="column-action-run">
      <div className="column-action-about">
        <Picker
          label={say("card")}
          options={options}
          value={card}
          onChange={setPicked}
          search={options.length > 8}
        />
        <Button variant="primary" icon="play" loading={busy} onClick={() => void run()}>
          {say("runNow")}
        </Button>
      </div>
      {said
        ? (
          <Notice
            tone={said.error ? "warning" : "success"}
            role="status"
            action={said.thread
              ? (
                <Button
                  size="sm"
                  icon="chat"
                  href={`/thread/${encodeURIComponent(said.thread)}?in=${
                    encodeURIComponent(workflow.in)
                  }`}
                >
                  {say("openChat")}
                </Button>
              )
              : null}
          >
            {said.error ?? say("started")}
          </Notice>
        )
        : null}
    </div>
  );
}
