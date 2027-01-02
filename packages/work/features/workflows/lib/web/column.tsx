/**
 * A workflow's column: its stage mark, its name (renamed in place by editors),
 * how many cards it has (and how many show, when filtered), a mark for what
 * other features set there (`workflowColumnItems`: what it starts), which leads to
 * the workflow's Setup, its menu (add a card, rename, move it left or right,
 * Setup for the rest, remove it: at once
 * when it's empty, or saying where its cards go), its cards, and a quick add at its foot. In
 * a side panel it folds. And the workflow's last column: one to add.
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
  Menu,
  type MenuItem,
  message,
  Select,
  Textarea,
} from "pairz/web";
import type { Column, Workflow, WorkflowColumnItem } from "../../contract.ts";
import { countSaid } from "../cards.ts";
import { usual } from "../order.ts";
import { Sheet, SheetHead } from "./card-sheet.tsx";
import { StageMark } from "./glyphs.tsx";
import { counted as cardsSaid } from "./shown.ts";
import { say } from "./words.ts";

/** What another feature sets for a column, and what each column has of it (`marks`), by id. */
export type ColumnItem = Omit<WorkflowColumnItem, "marks"> & { marks: Record<string, string> };

/** What other features set for a column, lowest `order` first, without those taken away. */
export const columnItems = (
  given: unknown,
  workflow: Workflow,
  ctx: ViewContext<ReactNode>,
  place: string,
): ColumnItem[] =>
  Object.values((given ?? {}) as Record<string, WorkflowColumnItem | null>)
    .filter((item) => !!item)
    .map((item): ColumnItem => ({
      // Its title read here: a resource's may be a getter, for its words.
      ...item,
      marks: item.marks?.(workflow, ctx, place) ?? {},
    }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.title.localeCompare(b.title));

export function ColumnView(
  {
    setup,
    more,
    column,
    index,
    columns,
    total,
    older,
    shown,
    can,
    setUp,
    compact,
    over,
    folded,
    onFold,
    adding,
    onAdding,
    onAdd,
    onChange,
    onRemove,
    whose,
    children,
  }: {
    /** Its workflow's Setup, at this column. */
    setup: string;
    /** What other features set for it. */
    more: ColumnItem[];
    column: Column;
    index: number;
    columns: Column[];
    /** Its cards, and how many of them the filters show. */
    total: number;
    shown: number;
    /** It has older cards than those: its count says so. */
    older: boolean;
    /** Whether the person may add a card to it. */
    can: boolean;
    /** Whether they may set the workflow up: rename it, move it, take it off. */
    setUp: boolean;
    compact: boolean;
    /** A dragged card would land here. */
    over: boolean;
    folded: boolean;
    onFold(): void;
    /** The quick add at its foot is open. */
    adding: boolean;
    onAdding(open: boolean): void;
    onAdd(title: string): Promise<void>;
    /** Whose a card added there is, when that's to be said. */
    whose?: { picker: ReactNode; said: boolean };
    /** The workflow's columns, changed: renamed or moved. */
    onChange(columns: Column[]): Promise<unknown>;
    /** Removes it, its cards going `into` another column. */
    onRemove(into?: string): Promise<unknown>;
    children: ReactNode;
  },
): ReactNode {
  const [renaming, setRenaming] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string>();
  const all = countSaid(total, older);
  const counted = shown === total ? all : say("shownOf", { shown, count: all });
  const swap = (by: number) => {
    const next = [...columns];
    const [moved] = next.splice(index, 1);
    next.splice(index + by, 0, moved);
    void onChange(next).catch((e) => setError(message(e)));
  };
  const items: (MenuItem | "separator")[] = [
    ...(can
      ? [{ label: say("addCard"), icon: "plus" as const, onSelect: () => onAdding(true) }]
      : []),
    ...(setUp
      ? [{ label: say("rename"), icon: "pencil" as const, onSelect: () => setRenaming(true) }]
      : []),
    ...(setUp && index > 0
      ? [{
        label: say(compact ? "up" : "left"),
        icon: "chevron-left" as const,
        onSelect: () => swap(-1),
      }]
      : []),
    ...(setUp && index < columns.length - 1
      ? [{
        label: say(compact ? "down" : "right"),
        icon: "chevron" as const,
        onSelect: () => swap(1),
      }]
      : []),
    { label: say("setup"), icon: "settings", href: setup },
    ...(setUp && columns.length > 1
      ? [
        "separator" as const,
        {
          label: say(total ? "removeColumnMenu" : "removeColumn"),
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
      aria-label={say("columnSaid", {
        column: column.name,
        cards: shown === total ? cardsSaid(total, older) : say("cardsPart", { shown, count: all }),
      })}
    >
      <header className="board-column-head">
        {compact
          ? (
            <button
              type="button"
              className="board-fold"
              aria-expanded={!folded}
              aria-label={say(folded ? "show" : "fold", { name: column.name })}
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
              label={say("columnName")}
              value={column.name}
              maxLength={40}
              size="sm"
              save={(name) => onChange(columns.map((c) => c.id === column.id ? { ...c, name } : c))}
              done={() => setRenaming(false)}
            />
          )
          : setUp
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
                href={setup}
              />
            )
            : null
        )}
        {!renaming
          ? (
            <span className="board-column-tools">
              {can
                ? (
                  <IconButton
                    icon="plus"
                    label={say("addCardTo", { column: column.name })}
                    size="sm"
                    onClick={() => onAdding(true)}
                  />
                )
                : null}
              <Menu
                label={say("more", { name: column.name })}
                align="end"
                size="sm"
                items={items}
              />
            </span>
          )
          : null}
      </header>
      {error ? <p role="alert" className="board-error board-column-error">{error}</p> : null}
      {children}
      {can && !folded
        ? (
          <div className="board-column-foot">
            {adding
              ? (
                <QuickAdd
                  column={column}
                  whose={whose}
                  onAdd={onAdd}
                  onClose={() => onAdding(false)}
                />
              )
              : (
                <button type="button" className="board-add" onClick={() => onAdding(true)}>
                  <Icon name="plus" size={15} />
                  {say("addCard")}
                </button>
              )}
          </div>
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
    </section>
  );
}

/** A card's title typed at a column's foot: Enter adds it and keeps the field for the next. */
function QuickAdd(
  { column, whose, onAdd, onClose }: {
    column: Column;
    whose?: { picker: ReactNode; said: boolean };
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
    if (whose && !whose.said) return setError(say("whoseFirst"));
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
        aria-label={say("newCardIn", { workflow: column.name })}
        placeholder={say("outcome")}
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
      {whose
        ? (
          <div className="board-quick-whose">
            <span>{say("whose")}</span>
            {whose.picker}
          </div>
        )
        : null}
      {error ? <p role="alert" className="board-error">{error}</p> : null}
      <div className="board-quick-end">
        <span className="board-quick-hint">
          {say.nodes("quickKeys", { enter: <Kbd>Enter</Kbd>, esc: <Kbd>Esc</Kbd> })}
        </span>
        <span className="board-quick-buttons">
          <IconButton icon="close" label={say("close")} size="sm" onClick={onClose} />
          <Button
            size="sm"
            variant="primary"
            loading={busy}
            disabled={!title.trim()}
            onClick={() => void add()}
          >
            {say("add")}
          </Button>
        </span>
      </div>
    </div>
  );
}

/** Removing a column that has cards: where they go first. */
export function RemoveColumn(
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
  const end = usual(others.find((c) => c.id === into) ?? column);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Sheet open onClose={onClose} label={say("removeNamed", { name: column.name })}>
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
          {say("removeNamed", { name: column.name })}
        </SheetHead>
        <div className="card-sheet-body">
          <p className="card-sheet-say">
            {say("removeCards", { count: total })}
          </p>
          <Select
            value={into}
            onChange={(event) => setInto(event.target.value)}
            aria-label={say("whereCards")}
          >
            {others.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </Select>
          {error ? <p role="alert" className="card-sheet-error">{error}</p> : null}
        </div>
        <footer className="card-sheet-foot">
          <span className="card-sheet-meta">
            {say(end === "top" ? "goTop" : "goBottom")}
          </span>
          <span className="card-sheet-end">
            <Button variant="ghost" onClick={onClose}>{say("cancel")}</Button>
            <Button type="submit" variant="destructive" loading={busy}>
              {say("moveAndRemove")}
            </Button>
          </span>
        </footer>
      </form>
    </Sheet>
  );
}

/** The workflow's last column: a new one, named and added. */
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
              placeholder={say("columnName")}
              aria-label={say("newColumnName")}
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
              <Button size="sm" variant="ghost" onClick={() => onOpen(false)}>
                {say("cancel")}
              </Button>
              <Button
                size="sm"
                variant="primary"
                type="submit"
                loading={busy}
                disabled={!name.trim()}
              >
                {say("addThisColumn")}
              </Button>
            </div>
          </form>
        )
        : (
          <button type="button" onClick={() => onOpen(true)}>
            <Icon name="plus" size={16} />
            {say("addColumn")}
          </button>
        )}
    </div>
  );
}
