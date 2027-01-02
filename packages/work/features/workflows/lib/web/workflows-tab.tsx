/**
 * The workflows a space sees, or the org's (kind `workflows.tab`: spaces'
 * Workflows tab, item `{ _id }`, hints `{ in, mode }`; the org's page says the space
 * it's filtered by, `space`), each with who else sees it. With none, what a workflow is for, and one made in a
 * click; with one, its board, inline; with several, each with how
 * its work stands (a bar of its columns), opening its page, and those
 * archived apart. Beside a chat (`mode: "panel"`), compact: the workflow, or a
 * choice of workflows and the one chosen.
 */
import { type ReactNode, useEffect, useState } from "react";
import type { ViewContext } from "pairz";
import { Button, EmptyState, LazyView, message, Notice, Select, Skeleton, Time } from "pairz/web";
import { ALL, isPersonal, listedAt } from "pairz/features/spaces/contract";
import { mayMake, SeenTag } from "pairz/features/spaces/web";
import type { NamedSpace, Workflow } from "../../contract.ts";
import { workflowPath } from "../../contract.ts";
import { type Cards, countSaid } from "../cards.ts";
import { DEFAULT_COLUMNS } from "../columns.ts";
import { NewWorkflow } from "./workflow-head.tsx";
import { Glyph, StageMark } from "./glyphs.tsx";
import { cardsOn, type Place, placeName, placesOf, toldOf, writes } from "./load.ts";
import { counted } from "./shown.ts";
import STYLE from "./style.css.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

const style = <style href="workflows-web" precedence="pairz">{STYLE}</style>;

const byMade = (workflows: Workflow[]) => [...workflows].sort((a, b) => a.at.localeCompare(b.at));

/** What the empty tab says about agents: the app's `workflowsText.agentHint`, else this. */
const hintOf = (ctx: ViewContext<ReactNode>): string =>
  (ctx.resources.workflowsText as { agentHint?: string } | undefined)?.agentHint ??
    "Agents read workflows too: ask one to set it up, or to move a card for you.";

export const workflowsTabView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const page = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  // The org's page, filtered by a space: what that space sees, as it sees it.
  const space = page === ALL && typeof ctx.hints.space === "string" ? ctx.hints.space : page;
  const compact = ctx.hints.mode === "panel";
  const adding = (ctx.hints.query as Record<string, string> | undefined)?.new === "1";
  // A Personal space has its own: what all spaces see is for working on with others, in theirs.
  const workflows = ctx.db.collection<Workflow>("workflow")
    .find(isPersonal(space) ? { in: space } : listedAt(space)).value;
  const places = placesOf(ctx);
  if (!workflows || !places) {
    return (
      <div className="workflows" aria-busy="true">
        {style}
        <Skeleton height={compact ? 40 : 34} width="50%" />
        <div className="board-loading-columns">
          {[0, 1, 2].map((i) => <Skeleton key={i} height={compact ? 120 : 260} radius="xl" />)}
        </div>
      </div>
    );
  }
  const place = places.find((p) => p._id === space);
  const told = toldOf(ctx, workflows);
  const active = byMade(workflows.filter((w) => !w.archived));
  const archived = byMade(workflows.filter((w) => w.archived));
  if (active.length === 1) {
    const workflow = ctx.show("workflow.inline", { _id: active[0]._id }, {
      in: space,
      mode: compact ? "panel" : "inline",
      adding,
    });
    if (!archived.length || compact) return workflow;
    // Its archived workflows stay within reach, folded under it.
    return (
      <div className="workflows">
        {style}
        {workflow}
        <Archived ctx={ctx} workflows={archived} space={space} told={told} />
      </div>
    );
  }
  // The cards of several workflows, for how each stands (only when there are several to list).
  const cards = active.length > 1 && !compact
    ? Object.fromEntries(active.map((w) => [w._id, cardsOn(ctx, w, space)]))
    : {};
  return (
    <div className={`workflows${compact ? " workflows-compact" : ""}`}>
      {style}
      <Workflows
        ctx={ctx}
        page={page}
        space={space}
        place={place}
        can={page === ALL ? mayMake(ctx, "workflow") : writes(place)}
        adding={adding}
        active={active}
        archived={archived}
        cards={cards}
        compact={compact}
        told={told}
        hint={hintOf(ctx)}
      />
    </div>
  );
};

function Workflows(
  { ctx, page, space, place, can, adding, active, archived, cards, told, compact, hint }: {
    ctx: ViewContext<ReactNode>;
    hint: string;
    /** The page it's on: a space's, or the org's (`*`), where one is made for whom they say. */
    page: string;
    /** Whose workflows, and cards, these are: a space's, or the org's. */
    space: string;
    place?: Place;
    /** Whether they may make one on that page, and were sent to (`?new=1`). */
    can: boolean;
    adding: boolean;
    active: Workflow[];
    archived: Workflow[];
    /** What's read of each one's cards, by its id. */
    cards: Record<string, Cards | undefined>;
    /** The spaces that see each, by name, of those whose every card they see. */
    told: Record<string, NamedSpace[]>;
    compact: boolean;
  },
): ReactNode {
  const call: Call = ctx.call;
  const [making, setMaking] = useState(false);
  useEffect(() => {
    if (adding && can) setMaking(true);
  }, [adding]);
  const [chosen, setChosen] = useState<string>();
  const where = placeName(place, space);
  const form = making
    ? (
      <NewWorkflow
        ctx={ctx}
        space={page}
        where={placeName(place, page)}
        onClose={() => setMaking(false)}
        call={call}
        open={!compact && active.length > 0}
      />
    )
    : null;
  if (!active.length) {
    return (
      <>
        <Empty
          space={page}
          where={where}
          can={can}
          compact={compact}
          call={call}
          onNew={page === ALL ? () => setMaking(true) : undefined}
          hint={hint}
        />
        {archived.length
          ? <Archived ctx={ctx} workflows={archived} space={space} told={told} />
          : null}
        {form}
      </>
    );
  }
  if (compact) {
    const shown = active.find((w) => w._id === chosen) ?? active[0];
    return (
      <>
        {active.length > 1
          ? (
            <div className="workflows-head">
              <Select
                size="sm"
                aria-label="Which workflow"
                value={shown._id}
                onChange={(event) => setChosen(event.target.value)}
              >
                {active.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
              </Select>
            </div>
          )
          : null}
        <LazyView
          kind="workflow.inline"
          item={{ _id: shown._id }}
          hints={{ in: space, mode: "panel" }}
          fallback={<Skeleton height={160} radius="xl" />}
        />
        {form}
      </>
    );
  }
  return (
    <>
      <div className="workflows-head">
        <p className="workflows-intro">
          Where the work in {where}{" "}
          stands: one real outcome per card, with its owner and an honest column. Agents read and
          keep these too.
        </p>
        {can
          ? (
            <Button variant="primary" icon="plus" onClick={() => setMaking(true)}>
              New workflow
            </Button>
          )
          : null}
      </div>
      <ul className="workflows-list">
        {active.map((w) => (
          <WorkflowItem
            key={w._id}
            ctx={ctx}
            workflow={w}
            space={space}
            on={cards[w._id]}
            told={told[w._id]}
          />
        ))}
      </ul>
      {archived.length
        ? <Archived ctx={ctx} workflows={archived} space={space} told={told} />
        : null}
      {form}
    </>
  );
}

/** A workflow in a space's list: its name, what it's for, how its work stands, when it last changed. */
function WorkflowItem(
  { ctx, workflow, space, on, told }: {
    ctx: ViewContext<ReactNode>;
    workflow: Workflow;
    space: string;
    on?: Cards;
    told?: NamedSpace[];
  },
): ReactNode {
  const { cards: mine, older } = on ?? { cards: [], older: [] };
  const latest = [workflow.updated ?? workflow.at, ...mine.map((c) => c.updated ?? c.at)].sort().at(
    -1,
  )!;
  const stages = workflow.columns.map((c) => ({
    column: c,
    n: mine.filter((card) => card.column === c.id).length,
    older: older.includes(c.id),
  })).filter((s) => s.n);
  const done = stages.filter((s) => s.column.stage === "done").reduce((n, s) => n + s.n, 0);
  return (
    <li>
      <a className="workflows-item" href={workflowPath(workflow._id, space)}>
        <span className="workflows-item-name">
          <Glyph name="board" size={17} />
          <span>{workflow.name}</span>
        </span>
        {workflow.description
          ? <p className="workflows-item-about">{workflow.description}</p>
          : null}
        {mine.length
          ? (
            <span
              className="workflows-bar"
              role="img"
              aria-label={stages.map((s) => `${s.column.name} ${countSaid(s.n, s.older)}`).join(
                ", ",
              )}
            >
              {stages.map((s) => (
                <span key={s.column.id} data-stage={s.column.stage} style={{ flex: s.n }} />
              ))}
            </span>
          )
          : null}
        <span className="workflows-item-meta">
          <span>{mine.length ? counted(mine.length, older.length > 0) : "No cards yet"}</span>
          {mine.length ? <span>· {countSaid(done, older.length > 0)} done</span> : null}
          <span>
            · <Time at={latest} />
          </span>
          <SeenTag ctx={ctx} value={workflow.in} here={space} told={told} />
        </span>
      </a>
    </li>
  );
}

function Archived(
  { ctx, workflows, space, told }: {
    ctx: ViewContext<ReactNode>;
    workflows: Workflow[];
    space: string;
    told: Record<string, NamedSpace[]>;
  },
): ReactNode {
  return (
    <details className="workflows-archived">
      <summary>Archived ({workflows.length})</summary>
      <ul className="workflows-list">
        {workflows.map((w) => (
          <WorkflowItem key={w._id} ctx={ctx} workflow={w} space={space} told={told[w._id]} />
        ))}
      </ul>
    </details>
  );
}

/** No workflow yet: what one is for, and one made in a click (renamed in place after). */
function Empty(
  { space, where, can, compact, call, onNew, hint }: {
    hint: string;
    /** In the org, where one says which spaces use it first. */
    onNew?(): void;
    space: string;
    where: string;
    can: boolean;
    compact: boolean;
    call: Call;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const make = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await call("workflow.create", {
        in: space,
        name: where === "Personal" ? "My workflow" : `${where} workflow`,
      });
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return (
    <div className="workflows-empty">
      <EmptyState
        icon="check-circle"
        tone="primary"
        title="Keep the work in a workflow"
        action={can
          ? (
            <Button
              variant="primary"
              icon="plus"
              loading={busy}
              onClick={onNew ?? (() => void make())}
            >
              Make a workflow
            </Button>
          )
          : null}
      >
        Columns that cards go through: one real outcome per card, with its owner, an honest column,
        and any blocker. Agents here read it before they act and move cards as the work moves.{" "}
        {can ? "" : `Editors of ${where} make workflows here.`}
      </EmptyState>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      {compact ? null : (
        <>
          <div className="workflows-preview" aria-hidden="true">
            {DEFAULT_COLUMNS.map((c, i) => (
              <div key={c.id} className="workflows-preview-column">
                <b>
                  <StageMark stage={c.stage} size={12} />
                  {c.name}
                </b>
                {Array.from(
                  { length: [2, 3, 2, 1, 1, 2][i] },
                  (_, n) => <span key={n} className="workflows-preview-card" />,
                )}
              </div>
            ))}
          </div>
          <ol className="workflows-teach" aria-label="How a workflow works">
            <li>
              <b>One outcome per card</b>
              <span>Something real that will be done, not a process step.</span>
            </li>
            <li>
              <b>An owner, an honest column</b>
              <span>A person or an agent; moved when the state changes.</span>
            </li>
            <li>
              <b>Read by agents too</b>
              <span>{hint}</span>
            </li>
          </ol>
        </>
      )}
    </div>
  );
}
