/**
 * A workflow's Setup, on its page: the process, in one place. Its columns in
 * order, each with its name, the stage of work it stands for, and what other
 * features set there (`workflowColumnItems`: what starts when a card enters
 * it); its cards' own fields; who sees it, and who sees every card of it,
 * whoever's the card is; and deleting it. Each column's change is saved as it's
 * made. It's the same for every space that sees the workflow, so who may write
 * in each of them sets it up, and anyone else reads it.
 */
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { ViewContext } from "pairz";
import {
  Button,
  Icon,
  IconButton,
  InlineEdit,
  LazyView,
  message,
  Notice,
  Select,
  Skeleton,
  Spinner,
} from "pairz/web";
import { only, sees } from "pairz/features/spaces/contract";
import { SeenBy, useAlone } from "pairz/features/spaces/web";
import { type Column, type NamedSpace, type Stage, STAGES, type Workflow } from "../../contract.ts";
import { type ColumnItem, NewColumn, RemoveColumn } from "./column.tsx";
import { FieldsSetup } from "./fields-editor.tsx";
import { StageMark } from "./glyphs.tsx";
import type { Place } from "./load.ts";
import { ManyPicker } from "./pickers.tsx";
import { useWorkflowUpdate } from "./update-workflow.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export function SetupView(
  { ctx, workflow, workflows, place, places, told, can, items, counts, at, onDelete }: {
    ctx: ViewContext<ReactNode>;
    workflow: Workflow;
    /** Those a card field may be kept to: all they see. */
    workflows: Pick<Workflow, "_id" | "name">[];
    /** Where the person is: a space, or `*`. */
    place: string;
    places: Place[];
    /** Its spaces, by name, for who sees its every card. */
    told?: NamedSpace[];
    /** Whether they may set it up. */
    can: boolean;
    items: ColumnItem[];
    /** How many cards each column has, as they see it. */
    counts: Record<string, string>;
    /** The column its address asks for. */
    at?: string;
    onDelete(): void;
  },
): ReactNode {
  const call: Call = ctx.call;
  const [asking, update] = useWorkflowUpdate(workflow._id, call);
  const [adding, setAdding] = useState(false);
  const { columns } = workflow;
  const shared = !only(workflow.in);
  const alone = useAlone(workflow.in);
  return (
    <div className="board-setup">
      {can ? null : <Notice tone="neutral">{say(shared ? "setupOthers" : "setupRead")}</Notice>}
      <section aria-labelledby="setup-columns">
        <h2 id="setup-columns">{say("setupColumns")}</h2>
        <p>{say("setupColumnsAbout")} {shared ? say("setupColumnsShared") : ""}</p>
        <ol className="board-setup-columns">
          {columns.map((column, i) => (
            <ColumnSetup
              key={column.id}
              {...{ workflow, column, place, items, can, update }}
              index={i}
              count={counts[column.id] ?? "0"}
              open={at === column.id}
            />
          ))}
        </ol>
        {can
          ? (
            <NewColumn
              open={adding}
              onOpen={setAdding}
              onAdd={(name) => update({ columns: [...columns, { name }] })}
            />
          )
          : null}
      </section>
      <section aria-labelledby="setup-fields">
        <h2 id="setup-fields">{say("fields")}</h2>
        <p>{say("fieldsAbout")}</p>
        <FieldsSetup
          workflow={workflow}
          workflows={workflows}
          can={can}
          call={call}
        />
      </section>
      {alone ? null : (
        <section aria-labelledby="setup-seen">
          <h2 id="setup-seen">{say("setupSeen")}</h2>
          <p>{say("setupSeenAbout")}</p>
          <div className="board-setup-seen">
            <SeenBy
              ctx={ctx}
              on="workflow"
              id={workflow._id}
              name={workflow.name}
              value={workflow.in}
              told={told}
            />
          </div>
        </section>
      )}
      {shared ? <Watchers {...{ workflow, places: told ?? places, can, update }} /> : null}
      {can
        ? (
          <section aria-labelledby="setup-delete">
            <h2 id="setup-delete">{say("setupDelete")}</h2>
            <p>{say("setupDeleteAbout")}</p>
            <div>
              <Button icon="trash" variant="destructive" onClick={onDelete}>
                {say("setupDeleteButton")}
              </Button>
            </div>
          </section>
        )
        : null}
      {asking}
    </div>
  );
}

type Update = (change: Record<string, unknown>) => Promise<boolean>;

/** A column: its name, its stage, its place, and what other features set there. */
function ColumnSetup(
  { workflow, column, index, place, items, count, can, open, update }: {
    workflow: Workflow;
    column: Column;
    index: number;
    place: string;
    items: ColumnItem[];
    count: string;
    can: boolean;
    /** Its address asked for this one. */
    open: boolean;
    update: Update;
  },
): ReactNode {
  const { columns } = workflow;
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string>();
  const row = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: "center" });
  }, [open]);
  const change = async (next: Partial<Column>[], more = {}) => {
    setError(undefined);
    await update({ columns: next, ...more }).catch((e) => setError(message(e)));
  };
  const set = (one: Partial<Column>) =>
    change(columns.map((c) => c.id === column.id ? { ...c, ...one } : c));
  const swap = (by: number) =>
    change(columns.filter((c) => c !== column).toSpliced(index + by, 0, column));
  return (
    <li className="board-setup-column" data-open={open || undefined} ref={row}>
      <div className="board-setup-column-head">
        <StageMark stage={column.stage} />
        {renaming
          ? (
            <InlineEdit
              label={say("columnName")}
              value={column.name}
              maxLength={40}
              size="sm"
              save={(name) =>
                update({ columns: columns.map((c) => c.id === column.id ? { ...c, name } : c) })}
              done={() => setRenaming(false)}
            />
          )
          : can
          ? (
            <button
              type="button"
              className="board-column-name"
              title={say("rename")}
              onClick={() => setRenaming(true)}
            >
              {column.name}
            </button>
          )
          : <b className="board-column-name">{column.name}</b>}
        {can
          ? (
            <span className="board-setup-column-tools">
              <Select
                size="sm"
                aria-label={say("stageOf", { column: column.name })}
                value={column.stage}
                onChange={(event) => void set({ stage: event.target.value as Stage })}
              >
                {STAGES.map((s) => <option key={s} value={s}>{stageSaid(s)}</option>)}
              </Select>
              <IconButton
                icon={<Icon name="chevron-down" size={15} className="board-field-up" />}
                label={say("moveUp", { name: column.name })}
                size="sm"
                disabled={index === 0}
                onClick={() => void swap(-1)}
              />
              <IconButton
                icon="chevron-down"
                label={say("moveDown", { name: column.name })}
                size="sm"
                disabled={index === columns.length - 1}
                onClick={() => void swap(1)}
              />
              <IconButton
                icon="trash"
                label={say("takeOff", { name: column.name })}
                size="sm"
                disabled={columns.length < 2}
                onClick={() =>
                  count === "0"
                    ? void change(columns.filter((c) => c !== column))
                    : setRemoving(true)}
              />
            </span>
          )
          : <span className="board-setup-quiet">{stageSaid(column.stage)}</span>}
      </div>
      {error ? <p role="alert" className="board-error">{error}</p> : null}
      {items.map((item) => (
        <section
          key={item.view}
          className="board-setup-item"
          aria-label={`${column.name}: ${item.title}`}
        >
          <h3>{item.title}</h3>
          <LazyView
            kind={item.view}
            item={{ workflow: workflow._id, column: column.id }}
            hints={{ in: place }}
            fallback={<Skeleton height={28} radius="lg" />}
          />
        </section>
      ))}
      {removing
        ? (
          <RemoveColumn
            column={column}
            columns={columns}
            total={count}
            onClose={() => setRemoving(false)}
            onRemove={(into) =>
              update({ columns: columns.filter((c) => c !== column), ...(into ? { into } : {}) })}
          />
        )
        : null}
    </li>
  );
}

/** Who sees every card, among the spaces that see the workflow; and, while they come to, how far. */
function Watchers(
  { workflow, places, can, update }: {
    workflow: Workflow;
    places: (NamedSpace & { kind?: string })[];
    can: boolean;
    update: Update;
  },
): ReactNode {
  const [error, setError] = useState<string>();
  const watch = workflow.watch ?? [];
  const known = places.filter((p) => p.kind !== "personal" && sees(workflow.in, p._id));
  const names = known.filter((p) => watch.includes(p._id)).map((p) => p.name);
  const unseen = watch.filter((space) => sees(workflow.in, space)).length - names.length;
  const said = [
    ...names,
    ...(unseen > 0 ? [say("moreSpaces", { count: unseen })] : []),
  ].join(", ") || say("watchNone");
  return (
    <section aria-labelledby="setup-watch">
      <h2 id="setup-watch">{say("watch")}</h2>
      <p>{say("watchAbout")}</p>
      <div className="board-setup-seen">
        {can
          ? (
            <ManyPicker
              label={say("watch")}
              search={known.length > 8 ? say("findSpace") : undefined}
              options={known.map((p) => ({ value: p._id, label: p.name }))}
              value={watch}
              onChange={(next) => {
                setError(undefined);
                void update({ watch: next }).catch((e) => setError(message(e)));
              }}
              trigger={(props) => <Button size="sm" icon="eye" {...props}>{said}</Button>}
            />
          )
          : <span>{said}</span>}
        {workflow.watching === undefined ? null : (
          <span role="status" className="board-setup-quiet">
            <Spinner size={13} /> {say("watching", { count: workflow.watching })}
          </span>
        )}
      </div>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </section>
  );
}

/** A stage, in the app's words. */
const stageSaid = (stage: Stage): string =>
  ({
    backlog: say("stageBacklog"),
    todo: say("stageTodo"),
    doing: say("stageDoing"),
    blocked: say("stageBlocked"),
    review: say("stageReview"),
    done: say("stageDone"),
  })[stage];
