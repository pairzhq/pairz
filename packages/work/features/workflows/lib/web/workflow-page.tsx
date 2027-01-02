/**
 * A workflow's page (kind `workflow`, at `/workflow/<id>`; `?card=<id>` opens a
 * card, `?setup=` its Setup): its name (renamed in place), what it's for, its menu,
 * then its board, filling the page and scrolling sideways, or its Setup
 * (setup.tsx). Opened from a space (`?in=<space>`), it shows the cards that
 * space sees; from the org, all its viewer sees, each saying whose it is. And a
 * workflow shown inside something else (kind `workflow.inline`, item `{ _id }`,
 * hints `{ in, mode }`): a tab with one workflow (`inline`), or the
 * side panel beside a chat (`panel`, compact), its name a link to its page.
 * A finished column shows its latest cards. Its older ones are read on demand
 * (kind `workflow.cards`): more of them with "Show older", and all of them once
 * someone searches or filters, so what they look for is found however old.
 * Live: what others and agents change shows at once.
 */
import { type ReactNode, useEffect, useState } from "react";
import type { ViewContext } from "pairz";
import {
  Badge,
  Button,
  EmptyState,
  go,
  Menu,
  message,
  Notice,
  Page,
  Skeleton,
  Tabs,
  Title,
  useOutputs,
} from "pairz/web";
import { ALL, only } from "pairz/features/spaces/contract";
import { mayMake } from "pairz/features/spaces/web";
import type { Workflow } from "../../contract.ts";
import { setupPath, workflowPath, workflowsTab } from "../../contract.ts";
import { countSaid, LATEST } from "../cards.ts";
import {
  DeleteWorkflow,
  NewWorkflow,
  WorkflowAbout,
  workflowMenu,
  WorkflowName,
} from "./workflow-head.tsx";
import { BoardView } from "./board-view.tsx";
import { type ColumnItem, columnItems } from "./column.tsx";
import { Glyph } from "./glyphs.tsx";
import {
  type Loaded,
  type Place,
  placeName,
  placeOn,
  placesOf,
  rightsOn,
  workflowData,
  writes,
} from "./load.ts";
import { SetupView } from "./setup.tsx";
import STYLE from "./style.css.ts";
import { whoseOn } from "./whose.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

const style = <style href="workflows-web" precedence="pairz">{STYLE}</style>;

export const workflowPageView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const id = item._id ?? "";
  const workflow = ctx.db.collection<Workflow>("workflow").findOne({ _id: id }).value;
  const places = placesOf(ctx);
  const query = (ctx.hints.query ?? {}) as Record<string, string>;
  const place = workflow ? placeOn(workflow, ctx.hints.in) : ALL;
  const data = workflowData(ctx, workflow, place, { opened: query.card });
  // Those a card field may be kept to, where that's set.
  const others = query.setup === undefined
    ? []
    : ctx.db.collection<Pick<Workflow, "_id" | "name">>("workflow").find(
      { archived: { $exists: false } },
      { projection: { name: 1 }, sort: { name: 1 } },
    ).value;
  if (workflow === undefined || !places || !others) return <Loading page />;
  if (!workflow) {
    return (
      <div className="board-missing">
        {style}
        <Title text="No such workflow" />
        <EmptyState
          icon="search"
          heading="h1"
          title="No workflow here"
          action={<Button variant="primary" icon="home" href="/">Go home</Button>}
        >
          It may have been deleted, or it's in a space you're not in.
        </EmptyState>
      </div>
    );
  }
  return (
    <>
      {style}
      <WorkflowScreen
        // Elsewhere, other cards: nothing chosen there stays.
        key={`${workflow._id} ${place}`}
        ctx={ctx}
        workflow={workflow}
        data={data}
        place={place}
        places={places}
        mode="page"
        opened={query.card}
        setup={query.setup}
        others={others}
        columnItems={columnItems(ctx.resources.workflowColumnItems, workflow, ctx, place)}
      />
    </>
  );
};

export const workflowInlineView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const workflow = ctx.db.collection<Workflow>("workflow").findOne({ _id: item._id ?? "" }).value;
  const places = placesOf(ctx);
  const place = workflow ? placeOn(workflow, ctx.hints.in) : ALL;
  const data = workflowData(ctx, workflow, place);
  const mode = ctx.hints.mode === "panel" ? "panel" : "inline";
  if (workflow === undefined || !places) return <Loading />;
  if (!workflow) return null;
  return (
    <>
      {style}
      <WorkflowScreen
        key={`${workflow._id} ${place}`}
        ctx={ctx}
        workflow={workflow}
        data={data}
        place={place}
        places={places}
        mode={mode}
        adds={place === ALL
          ? mayMake(ctx, "workflow")
          : writes(places.find((p) => p._id === place))}
        adding={ctx.hints.adding === true}
        columnItems={columnItems(ctx.resources.workflowColumnItems, workflow, ctx, place)}
      />
    </>
  );
};

/** A workflow's data with more of its finished cards: the latest `latest` of a column, or all. */
export const workflowCardsView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): Loaded => {
  const { latest, opened, place = ALL } = ctx.hints as {
    latest?: number;
    opened?: string;
    place?: string;
  };
  const workflow = ctx.db.collection<Workflow>("workflow").findOne({ _id: item._id ?? "" }).value;
  return workflowData(ctx, workflow, place, { latest: latest ?? Infinity, opened });
};

/** While a board loads: its shape, quietly. */
function Loading({ page }: { page?: boolean }): ReactNode {
  const columns = (
    <div className="board-loading-columns" aria-busy="true">
      {[0, 1, 2, 3].map((i) => <Skeleton key={i} height={page ? 420 : 260} radius="xl" />)}
    </div>
  );
  if (!page) return <div className="board-loading">{style}{columns}</div>;
  return (
    <Page title={<Skeleton width={240} height={30} />} width="full" className="board-page">
      {style}
      <div className="board-loading">
        <Skeleton height={34} width={420} />
        {columns}
      </div>
    </Page>
  );
}

function WorkflowScreen(
  {
    ctx,
    workflow,
    data: first,
    place,
    places,
    mode,
    opened,
    adds,
    adding,
    setup,
    others = [],
    columnItems,
  }: {
    ctx: ViewContext<ReactNode>;
    workflow: Workflow;
    data: Loaded;
    /** Where it's seen from: a space, whose cards show, or the org (`*`). */
    place: string;
    places: Place[];
    mode: "page" | "inline" | "panel";
    opened?: string;
    /** Inline: whether they may make another workflow beside it, and were sent to (`?new=1`). */
    adds?: boolean;
    adding?: boolean;
    /** Its Setup shows, at this column when it says one. */
    setup?: string;
    /** The workflows a card field may be kept to. */
    others?: Pick<Workflow, "_id" | "name">[];
    columnItems: ColumnItem[];
  },
): ReactNode {
  const call: Call = ctx.call;
  const me = ctx.viewer?.name;
  const [renaming, setRenaming] = useState(false);
  const [describing, setDescribing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [addingColumn, setAddingColumn] = useState(false);
  const [making, setMaking] = useState(false);
  useEffect(() => {
    if (adding && adds) setMaking(true);
  }, [adding]);
  const [error, setError] = useState<string>();
  // How many of a finished column's latest cards are shown: all (none said), to search or filter.
  const [many, setMany] = useState(LATEST);
  const [looking, setLooking] = useState(false);
  const latest = looking && first.older?.length ? undefined : many;
  const { values: [more] } = useOutputs(
    latest === LATEST
      ? []
      : [{ kind: "workflow.cards", item: { _id: workflow._id }, hints: { latest, opened, place } }],
  ) as { values: (Loaded | undefined)[] };
  const data = more?.cards ? more : first;
  const at = places.find((p) => p._id === place);
  const where = placeName(at, place);
  // Who may set it up, the same for every space that sees it; and who adds cards, here.
  const setUp = rightsOn(data.rights, workflow.in).whole;
  const whose = whoseOn(workflow, places, data.rights);
  const can = place === ALL ? whose.all || whose.spaces.length > 0 : writes(at);
  const menu = workflowMenu({
    workflow,
    can: setUp,
    place,
    inline: mode !== "page",
    onRename: () => setRenaming(true),
    onDescribe: () => setDescribing(true),
    onAddColumn: () => setAddingColumn(true),
    onDelete: () => setDeleting(true),
    ...(mode !== "page" && adds ? { onNewWorkflow: () => setMaking(true) } : {}),
    call: <R,>(action: string, input?: unknown) =>
      call<R>(action, input).catch((e): never => {
        setError(message(e));
        throw e;
      }),
  });
  const archived = workflow.archived
    ? (
      <Notice
        tone="neutral"
        icon="archive"
        title="This workflow is archived"
        action={setUp
          ? (
            <Button
              size="sm"
              icon="restore"
              onClick={() =>
                void call("workflow.update", { workflow: workflow._id, archived: false }).catch((
                  e,
                ) => setError(message(e)))}
            >
              Restore
            </Button>
          )
          : undefined}
      >
        It's kept apart from the workflows in use; its cards still change.
      </Notice>
    )
    : null;
  const failed = error ? <Notice tone="destructive" role="alert">{error}</Notice> : null;
  const board$ = data.cards && data.people
    ? (
      <BoardView
        ctx={ctx}
        workflow={workflow}
        cards={data.cards}
        older={data.older}
        onOlder={() => setMany(many + LATEST)}
        onLook={() => setLooking(true)}
        rights={data.rights}
        pointing={data.pointing}
        whose={whose}
        people={data.people}
        spaces={data.told ?? places.filter((p) => p.kind !== "personal").map((p) => ({
          _id: p._id,
          name: placeName(p),
        }))}
        told={data.told}
        team={data.team}
        names={data.names}
        me={me}
        can={can}
        setUp={setUp}
        mode={mode}
        place={place}
        call={call}
        opened={opened}
        columnItems={columnItems}
        addingColumn={addingColumn}
        onAddingColumn={setAddingColumn}
        head={mode === "page" ? undefined : (
          <div className="board-head">
            <div className="board-head-row">
              <h2 className="board-head-title">
                <Glyph name="board" size={18} />
                {renaming
                  ? (
                    <WorkflowName
                      workflow={workflow}
                      can={setUp}
                      renaming
                      onRenaming={setRenaming}
                      call={call}
                    />
                  )
                  : <a href={workflowPath(workflow._id, place)}>{workflow.name}</a>}
                {workflow.archived ? <Badge>Archived</Badge> : null}
              </h2>
              <div className="board-head-actions">
                <Menu label={`${workflow.name}: more`} align="end" size="sm" items={menu} />
              </div>
            </div>
            {mode === "inline" || describing
              ? (
                <WorkflowAbout
                  workflow={workflow}
                  can={setUp}
                  writing={describing}
                  onWriting={setDescribing}
                  call={call}
                />
              )
              : null}
            {archived}
            {failed}
          </div>
        )}
      />
    )
    : (
      <div className="board-loading-columns" aria-busy="true">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} height={mode === "page" ? 420 : 240} radius="xl" />
        ))}
      </div>
    );
  const extras = (
    <>
      {deleting
        ? (
          <DeleteWorkflow
            workflow={workflow}
            cards={countSaid(data.cards?.length ?? 0, !!data.older?.length)}
            others={place !== ALL && !only(workflow.in)}
            onClose={() => setDeleting(false)}
            call={call}
            after={mode === "page" ? workflowsTab(place) : undefined}
          />
        )
        : null}
      {making
        ? (
          <NewWorkflow
            ctx={ctx}
            space={place}
            where={where}
            onClose={() => setMaking(false)}
            call={call}
          />
        )
        : null}
    </>
  );
  if (mode !== "page") {
    return (
      <>
        {board$}
        {extras}
      </>
    );
  }
  return (
    <Page
      title={
        <WorkflowName
          workflow={workflow}
          can={setUp}
          renaming={renaming}
          onRenaming={setRenaming}
          call={call}
        />
      }
      leading={
        <span className="pairz-page-icon">
          <Glyph name="board" size={20} />
        </span>
      }
      back={{
        href: workflowsTab(place),
        label: `${place === ALL ? "Org" : where} · ${say("tab")}`,
      }}
      badges={workflow.archived ? <Badge>Archived</Badge> : null}
      description={
        <WorkflowAbout
          workflow={workflow}
          can={setUp}
          writing={describing}
          onWriting={setDescribing}
          call={call}
        />
      }
      actions={menu.length
        ? <Menu label={`${workflow.name}: more`} align="end" items={menu} />
        : null}
      width="full"
      className="board-page"
    >
      <Title text={workflow.name} />
      {archived}
      {failed}
      <Tabs
        label={workflow.name}
        value={setup === undefined ? "board" : "setup"}
        onChange={(tab) =>
          go(tab === "setup" ? setupPath(workflow._id, place) : workflowPath(workflow._id, place))}
        tabs={[
          { value: "board", label: say("board"), href: workflowPath(workflow._id, place) },
          { value: "setup", label: say("setup"), href: setupPath(workflow._id, place) },
        ]}
      />
      {setup === undefined ? board$ : data.cards
        ? (
          <SetupView
            ctx={ctx}
            workflow={workflow}
            workflows={others}
            place={place}
            places={places}
            told={data.told}
            can={setUp}
            items={columnItems}
            counts={Object.fromEntries(workflow.columns.map((c) => [
              c.id,
              countSaid(
                data.cards!.filter((card) => card.column === c.id).length,
                !!data.older?.includes(c.id),
              ),
            ]))}
            at={setup || undefined}
            onDelete={() => setDeleting(true)}
          />
        )
        : <Skeleton height={420} radius="xl" />}
      {extras}
    </Page>
  );
}
