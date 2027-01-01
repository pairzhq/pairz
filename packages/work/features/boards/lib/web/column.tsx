/**
 * A board's column: its stage mark, its name (renamed in place by editors),
 * how many cards it has (and how many show, when filtered), its menu (add a
 * card, rename, move it left or right, what other features add to it
 * (`boardColumnItems`, each opening its View in a sheet, and marked by its
 * name where it has something of it), remove it: at once
 * when it's empty, or saying where its cards go), its cards (with "Show
 * older" over a finished column's latest), and a quick add at its foot. In
 * a side panel it folds. And the board's last column: one to add.
 */
import { type FormEvent, type ReactNode, useEffect, useRef, useState } from "react";
import type { ViewContext } from "pairz";
import {
  Button,
  Icon,
  IconButton,
  InlineEdit,
  Input,
  Kbd,
  LazyView,
  Menu,
  type MenuItem,
  message,
  Select,
  Textarea,
} from "pairz/web";
import {
  type Board,
  type BoardColumnItem,
  type Column,
  type Stage,
  STAGES,
} from "../../contract.ts";
import { countSaid } from "../cards.ts";
import { Sheet, SheetHead } from "./card-sheet.tsx";
import { StageMark } from "./glyphs.tsx";
import { say } from "./words.ts";

/** What another feature adds to a column's menu, and what each column has of it (`marks`), by id. */
export type ColumnItem = Omit<BoardColumnItem, "marks"> & { marks: Record<string, string> };

/** What other features add to a column's menu, lowest `order` first, without those taken away. */
export const columnItems = (
  given: unknown,
  board: Board,
  ctx: ViewContext<ReactNode>,
): ColumnItem[] =>
  Object.values((given ?? {}) as Record<string, BoardColumnItem | null>)
    .filter((item) => !!item)
    .map((item): ColumnItem => ({
      // Its title read here: a resource's may be a getter, for its words.
      ...item,
      marks: item.marks?.(board, ctx) ?? {},
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title));

export function ColumnView(
  {
    board,
    space,
    more,
    column,
    index,
    columns,
    total,
    older,
    onOlder,
    shown,
    can,
    compact,
    over,
    folded,
    onFold,
    adding,
    onAdding,
    onAdd,
    onChange,
    onRemove,
    children,
  }: {
    /** Its board, and where the person works: for what `more` opens. */
    board: string;
    space: string;
    /** What other features add to its menu. */
    more: ColumnItem[];
    column: Column;
    index: number;
    columns: Column[];
    /** Its cards, and how many of them the filters show. */
    total: number;
    shown: number;
    /** It has older cards than those: more of them are shown on demand. */
    older: boolean;
    onOlder(): void;
    can: boolean;
    compact: boolean;
    /** A dragged card would land here. */
    over: boolean;
    folded: boolean;
    onFold(): void;
    /** The quick add at its foot is open. */
    adding: boolean;
    onAdding(open: boolean): void;
    onAdd(title: string): Promise<void>;
    /** The board's columns, changed: renamed or moved. */
    onChange(columns: Column[]): Promise<unknown>;
    /** Removes it, its cards going `into` another column. */
    onRemove(into?: string): Promise<unknown>;
    children: ReactNode;
  },
): ReactNode {
  const [renaming, setRenaming] = useState(false);
  const [staging, setStaging] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [opened, setOpened] = useState<ColumnItem>();
  const [error, setError] = useState<string>();
  const all = countSaid(total, older);
  const counted = shown === total ? all : `${shown} of ${all}`;
  const swap = (by: number) => {
    const next = [...columns];
    const [moved] = next.splice(index, 1);
    next.splice(index + by, 0, moved);
    void onChange(next).catch((e) => setError(message(e)));
  };
  const items: (MenuItem | "separator")[] = [
    { label: "Add a card", icon: "plus", onSelect: () => onAdding(true) },
    { label: "Rename", icon: "pencil", onSelect: () => setRenaming(true) },
    {
      label: say("stageMenu", { stage: stageSaid(column.stage) }),
      icon: "check",
      onSelect: () => setStaging(true),
    },
    ...(index > 0
      ? [{
        label: compact ? "Move up" : "Move left",
        icon: "chevron-left" as const,
        onSelect: () => swap(-1),
      }]
      : []),
    ...(index < columns.length - 1
      ? [{
        label: compact ? "Move down" : "Move right",
        icon: "chevron" as const,
        onSelect: () => swap(1),
      }]
      : []),
    ...(more.length
      ? [
        "separator" as const,
        ...more.map((item) => ({
          label: item.title,
          ...(item.icon ? { icon: item.icon } : {}),
          onSelect: () => setOpened(item),
        })),
      ]
      : []),
    ...(columns.length > 1
      ? [
        "separator" as const,
        {
          label: total ? "Remove column…" : "Remove column",
          icon: "trash" as const,
          tone: "destructive" as const,
          onSelect: () =>
            total ? setRemoving(true) : void onRemove().catch((e) => setError(message(e))),
        },
      ]
      : []),
  ];
  return (
    <section
      className="board-column"
      data-column={column.id}
      data-over={over || undefined}
      aria-label={`${column.name}, ${counted} card${total === 1 ? "" : "s"}`}
    >
      <header className="board-column-head">
        {compact
          ? (
            <button
              type="button"
              className="board-fold"
              aria-expanded={!folded}
              aria-label={folded ? `Show ${column.name}` : `Fold ${column.name}`}
              onClick={onFold}
            >
              <Icon name="chevron-down" size={15} />
            </button>
          )
          : null}
        <StageMark stage={column.stage} />
        {renaming
          ? (
            <InlineEdit
              className="board-column-rename"
              label="The column's name"
              value={column.name}
              maxLength={40}
              size="sm"
              save={(name) => onChange(columns.map((c) => c.id === column.id ? { ...c, name } : c))}
              done={() => setRenaming(false)}
            />
          )
          : can
          ? (
            <button
              type="button"
              className="board-column-name"
              title="Rename"
              onClick={() => setRenaming(true)}
            >
              {column.name}
            </button>
          )
          : <h3 className="board-column-name">{column.name}</h3>}
        {renaming ? null : <span className="board-column-count">{counted}</span>}
        {renaming ? null : more.map((item) =>
          item.marks[column.id]
            ? (
              <IconButton
                key={item.view}
                icon={item.icon ?? "play"}
                className="board-column-mark"
                label={`${item.title}: ${item.marks[column.id]}`}
                size="sm"
                onClick={() => setOpened(item)}
              />
            )
            : null
        )}
        {can && !renaming
          ? (
            <span className="board-column-tools">
              <IconButton
                icon="plus"
                label={`Add a card to ${column.name}`}
                size="sm"
                onClick={() => onAdding(true)}
              />
              <Menu label={`${column.name}: more`} align="end" size="sm" items={items} />
            </span>
          )
          : null}
      </header>
      {error ? <p role="alert" className="board-error board-column-error">{error}</p> : null}
      {older && !folded
        ? (
          <div className="board-column-older">
            <Button size="sm" variant="ghost" onClick={onOlder}>{say("showOlder")}</Button>
          </div>
        )
        : null}
      {children}
      {can && !folded
        ? (
          <div className="board-column-foot">
            {adding
              ? <QuickAdd column={column} onAdd={onAdd} onClose={() => onAdding(false)} />
              : (
                <button type="button" className="board-add" onClick={() => onAdding(true)}>
                  <Icon name="plus" size={15} />
                  Add a card
                </button>
              )}
          </div>
        )
        : null}
      {staging
        ? (
          <ColumnStage
            column={column}
            onClose={() => setStaging(false)}
            onSave={(stage) =>
              onChange(columns.map((c) => c.id === column.id ? { ...c, stage } : c))}
          />
        )
        : null}
      {removing
        ? (
          <RemoveColumn
            column={column}
            columns={columns}
            total={all}
            onClose={() => setRemoving(false)}
            onRemove={onRemove}
          />
        )
        : null}
      {opened
        ? (
          <Sheet
            open
            onClose={() => setOpened(undefined)}
            label={`${column.name}: ${opened.title}`}
          >
            <div className="card-sheet">
              <SheetHead close={() => setOpened(undefined)}>
                <StageMark stage={column.stage} />
                {column.name} · {opened.title}
              </SheetHead>
              <div className="card-sheet-body">
                <LazyView
                  kind={opened.view}
                  item={{ board, column: column.id }}
                  hints={{ in: space }}
                />
              </div>
            </div>
          </Sheet>
        )
        : null}
    </section>
  );
}

/** A card's title typed at a column's foot: Enter adds it and keeps the field for the next. */
function QuickAdd(
  { column, onAdd, onClose }: {
    column: Column;
    onAdd(title: string): Promise<void>;
    onClose(): void;
  },
): ReactNode {
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    field.current?.focus();
    field.current?.scrollIntoView({ block: "nearest" });
  }, []);
  const add = async () => {
    const text = title.trim();
    if (!text || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await onAdd(text);
      setTitle("");
      requestAnimationFrame(() => field.current?.scrollIntoView({ block: "nearest" }));
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
      field.current?.focus();
    }
  };
  return (
    <div className="board-quick">
      <Textarea
        ref={field}
        bare
        autoGrow
        rows={2}
        maxLength={300}
        aria-label={`A new card in ${column.name}`}
        placeholder="What's the outcome?"
        value={title}
        onChange={(event) => setTitle(event.target.value.replace(/\n/g, " "))}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            void add();
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
        onBlur={(event) => {
          // Leaving it empty, for somewhere else on the page, closes it.
          const to = event.relatedTarget as HTMLElement | null;
          if (!title.trim() && !event.currentTarget.closest(".board-quick")?.contains(to)) {
            onClose();
          }
        }}
      />
      {error ? <p role="alert" className="board-error">{error}</p> : null}
      <div className="board-quick-end">
        <span className="board-quick-hint">
          <Kbd>Enter</Kbd> adds · <Kbd>Esc</Kbd> closes
        </span>
        <span className="board-quick-buttons">
          <IconButton icon="close" label="Close" size="sm" onClick={onClose} />
          <Button
            size="sm"
            variant="primary"
            loading={busy}
            disabled={!title.trim()}
            onClick={() => void add()}
          >
            Add
          </Button>
        </span>
      </div>
    </div>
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

/** The stage of work a column stands for, whatever its name: chosen, then saved. */
function ColumnStage(
  { column, onClose, onSave }: {
    column: Column;
    onClose(): void;
    onSave(stage: Stage): Promise<unknown>;
  },
): ReactNode {
  const [stage, setStage] = useState(column.stage);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const title = say("stageOf", { column: `“${column.name}”` });
  return (
    <Sheet open onClose={onClose} label={title}>
      <form
        className="card-sheet"
        onSubmit={async (event: FormEvent) => {
          event.preventDefault();
          setBusy(true);
          setError(undefined);
          try {
            await onSave(stage);
            onClose();
          } catch (e) {
            setError(message(e));
            setBusy(false);
          }
        }}
      >
        <SheetHead close={onClose}>
          <StageMark stage={stage} />
          {title}
        </SheetHead>
        <div className="card-sheet-body">
          <p className="card-sheet-say">{say("stageAbout")}</p>
          <Select
            value={stage}
            onChange={(event) => setStage(event.target.value as Stage)}
            aria-label={title}
          >
            {STAGES.map((s) => <option key={s} value={s}>{stageSaid(s)}</option>)}
          </Select>
          {error ? <p role="alert" className="card-sheet-error">{error}</p> : null}
        </div>
        <footer className="card-sheet-foot">
          <span className="card-sheet-end">
            <Button variant="ghost" onClick={onClose}>{say("cancel")}</Button>
            <Button type="submit" variant="primary" loading={busy}>{say("save")}</Button>
          </span>
        </footer>
      </form>
    </Sheet>
  );
}

/** Removing a column that has cards: where they go first. */
function RemoveColumn(
  { column, columns, total, onClose, onRemove }: {
    column: Column;
    columns: Column[];
    /** How many cards it has: "12", or "50+" with older ones not shown. */
    total: string;
    onClose(): void;
    onRemove(into?: string): Promise<unknown>;
  },
): ReactNode {
  const others = columns.filter((c) => c.id !== column.id);
  const [into, setInto] = useState(others[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Sheet open onClose={onClose} label={`Remove ${column.name}`}>
      <form
        className="card-sheet"
        onSubmit={async (event: FormEvent) => {
          event.preventDefault();
          setBusy(true);
          setError(undefined);
          try {
            await onRemove(into);
            onClose();
          } catch (e) {
            setError(message(e));
            setBusy(false);
          }
        }}
      >
        <SheetHead close={onClose}>
          <StageMark stage={column.stage} />
          Remove “{column.name}”
        </SheetHead>
        <div className="card-sheet-body">
          <p className="card-sheet-say">
            It has {total} card{total === "1" ? "" : "s"}. Move {total === "1" ? "it" : "them"} to:
          </p>
          <Select
            value={into}
            onChange={(event) => setInto(event.target.value)}
            aria-label="Where its cards go"
          >
            {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {error ? <p role="alert" className="card-sheet-error">{error}</p> : null}
        </div>
        <footer className="card-sheet-foot">
          <span className="card-sheet-meta">
            {total === "1" ? "It goes" : "They go"} to the bottom, in the order they're in.
          </span>
          <span className="card-sheet-end">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="destructive" loading={busy}>Move and remove</Button>
          </span>
        </footer>
      </form>
    </Sheet>
  );
}

/** The board's last column: a new one, named and added. */
export function NewColumn(
  { open, onOpen, onAdd }: {
    open: boolean;
    onOpen(open: boolean): void;
    onAdd(name: string): Promise<unknown>;
  },
): ReactNode {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) box.current?.scrollIntoView({ inline: "end", block: "nearest", behavior: "smooth" });
  }, [open]);
  return (
    <div className="board-new-column" ref={box}>
      {open
        ? (
          <form
            onSubmit={async (event) => {
              event.preventDefault();
              if (!name.trim() || busy) return;
              setBusy(true);
              setError(undefined);
              try {
                await onAdd(name.trim());
                setName("");
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Input
              size="sm"
              autoFocus
              maxLength={40}
              placeholder="The column's name"
              aria-label="The new column's name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  event.preventDefault();
                  onOpen(false);
                }
              }}
            />
            {error ? <p role="alert" className="board-error">{error}</p> : null}
            <div className="board-new-column-end">
              <Button size="sm" variant="ghost" onClick={() => onOpen(false)}>Cancel</Button>
              <Button
                size="sm"
                variant="primary"
                type="submit"
                loading={busy}
                disabled={!name.trim()}
              >
                Add column
              </Button>
            </div>
          </form>
        )
        : (
          <button type="button" onClick={() => onOpen(true)}>
            <Icon name="plus" size={16} />
            Add a column
          </button>
        )}
    </div>
  );
}
