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
import { ALL, aroundOf, makesAt, mayIn, only, type Place } from "pairz/features/spaces/contract";
import { placeName } from "pairz/features/spaces/web";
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
import { type Loaded, placeOn, placeSaid, placesOf, rightsOn, workflowData } from "./load.ts";
import { SetupView } from "./setup.tsx";
import STYLE from "./style.css.ts";
import { whoseOn } from "./whose.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

const style = <style href="workflows-web" precedence="pairz">{STYLE}</style>;

/** A workflow as it's seen from where it's looked at: `undefined` as it loads; `null`, it isn't there. */
function seenAt(
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
  from: unknown,
  opened?: string,
) {
  const workflow = ctx.db.collection<Workflow>("workflow").findOne({ _id: item._id ?? "" }).value;
  const places = placesOf(ctx);
  const place = workflow ? placeOn(workflow, from) : ALL;
  const data = workflowData(ctx, workflow, place, { opened });
  if (workflow === undefined || !places) return undefined;
  return workflow && {
    ...{ ctx, workflow, data, place, places, opened },
    columnItems: columnItems(ctx.resources.workflowColumnItems, workflow, ctx, place),
  };
}

/** Elsewhere, other cards: nothing chosen there stays. */
const keyOf = ({ workflow, place }: { workflow: Workflow; place: string }) =>
  `${workflow._id} ${place}`;

export const workflowPageView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const query = (ctx.hints.query ?? {}) as Record<string, string>;
  // Where its address says, never where they last worked: a card made here is for those who see it.
  const seen = seenAt(item, ctx, query.in, query.card);
  // Those a card field may be kept to, where that's set.
  const others = query.setup === undefined
    ? []
    : ctx.db.collection<Pick<Workflow, "_id" | "name">>("workflow").find(
      { archived: { $exists: false } },
      { projection: { name: 1 }, sort: { name: 1 } },
    ).value;
  if (seen === undefined || !others) return <Loading page />;
  if (!seen) {
    return (
      <div className="board-missing">
        {style}
        <Title text={say("noSuch")} />
        <EmptyState
          icon="search"
          heading="h1"
          title={say("notHere")}
          action={<Button variant="primary" icon="home" href="/">{say("goHome")}</Button>}
        >
          {say("notHereAbout")}
        </EmptyState>
      </div>
    );
  }
  return (
    <>
      {style}
      <WorkflowScreen key={keyOf(seen)} {...seen} mode="page" setup={query.setup} others={others} />
    </>
  );
};

export const workflowInlineView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const seen = seenAt(item, ctx, ctx.hints.in);
  const around = aroundOf(ctx);
  if (seen === undefined) return <Loading />;
  return seen && (
    <>
      {style}
      <WorkflowScreen
        key={keyOf(seen)}
        {...seen}
        mode={ctx.hints.mode === "panel" ? "panel" : "inline"}
        adds={!!around && makesAt(around, seen.place)}
        adding={ctx.hints.adding === true}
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
  const where = placeSaid(at, place);
  // Who may set it up, the same for every space that sees it; and who adds cards, here.
  const setUp = rightsOn(data.rights, workflow.in).whole;
  const whose = whoseOn(workflow, places, data.rights);
  const can = place === ALL ? whose.all || whose.spaces.length > 0 : mayIn(at, "write");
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
        title={say("isArchived")}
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
              {say("restore")}
            </Button>
          )
          : undefined}
      >
        {say("archivedAbout")}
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
                {workflow.archived ? <Badge>{say("archived")}</Badge> : null}
              </h2>
              <div className="board-head-actions">
                <Menu
                  label={say("more", { name: workflow.name })}
                  align="end"
                  size="sm"
                  items={menu}
                />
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
        label: `${place === ALL ? say("org") : where} · ${say("tab")}`,
      }}
      badges={workflow.archived ? <Badge>{say("archived")}</Badge> : null}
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
        ? <Menu label={say("more", { name: workflow.name })} align="end" items={menu} />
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
