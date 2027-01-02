/**
 * A workflow's board: its filters, then its columns side by side (stacked in a
 * side panel), each with its cards in order. Cards drag within and across
 * columns (drag.ts): the others glide aside, a slot shows where it lands,
 * and the move shows at once while it's on its way. With the keyboard, the
 * arrows go from card to card; Space picks one up, the arrows carry it,
 * Space puts it down and Escape puts it back, each step said aloud. A card
 * opens its details; "New card" makes one in full; a column's foot adds one
 * by its title. In the org, where every space's cards show, each says whose it is,
 * and a new one asks. Everything follows the workflow live, as others change it.
 */
import {
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ViewContext } from "pairz";
import { Button, type MenuItem, message, Notice, openPalette, type PaletteStep } from "pairz/web";
import { ALL, only, type Seen, sees } from "pairz/features/spaces/contract";
import { SeenTag } from "pairz/features/spaces/web";
import type { Card, Column, NamedSpace, Place, Pointing, Workflow } from "../../contract.ts";
import { setupPath } from "../../contract.ts";
import { onWorkflow } from "../workflow-fields.ts";
import { todayOf } from "../dates.ts";
import { byOrder, indexOf, orderAt, placeIn, usual } from "../order.ts";
import { CardSheet, Sheet } from "./card-sheet.tsx";
import { CardTile } from "./card-tile.tsx";
import { type ColumnItem, ColumnView, NewColumn } from "./column.tsx";
import { type Preview, useCardDrag } from "./drag.ts";
import { type AllRights, rightsOn } from "./load.ts";
import {
  byColumn,
  type Filters,
  isDone,
  kept,
  labelsOn,
  type Names,
  NO_FILTERS,
  type Pending,
  type Someone,
  someoneOf,
  standing,
  type Team,
} from "./shown.ts";
import { Toolbar } from "./toolbar.tsx";
import { useWorkflowUpdate } from "./update-workflow.tsx";
import { startsAs, type Whose, WhosePicker } from "./whose.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** How long a move may show where it's going before the workflow must say it's there. */
const PENDING_MS = 6000;

export type BoardProps = {
  ctx: ViewContext<ReactNode>;
  workflow: Workflow;
  cards: Card[];
  /** The columns with older cards than those. */
  older?: string[];
  /** More of them are asked for. */
  onOlder?(): void;
  /** Someone is at the filters, which go through every card. */
  onLook?(): void;
  /** The space's people and agents (and anyone cards already have). */
  people: Someone[];
  /** The spaces the viewer knows by name. */
  spaces: NamedSpace[];
  /** Those they're told of, as who sees its every card. */
  told?: NamedSpace[];
  team?: Team;
  /** People's names by id (their profiles'), for those cards name. */
  names?: Names;
  me?: string;
  /** Whether the viewer may add cards to it, here. */
  can: boolean;
  /** Whether they may set it up: its columns too. */
  setUp: boolean;
  /** What they may do with each card. */
  rights?: AllRights;
  /** What its cards point to. */
  pointing?: Pointing;
  /** Whose a card made here may be. */
  whose: Whose;
  /** On its page, inline in a space's tab, or compact beside a chat. */
  mode: "page" | "inline" | "panel";
  /** Where it's seen from: a space, whose cards these are, or the org (`*`). */
  place: string;
  call: Call;
  /** A card the address asks to open (`?card=`). */
  opened?: string;
  /** The workflow's own column to add (its menu's "Add a column"). */
  addingColumn?: boolean;
  onAddingColumn?(open: boolean): void;
  /** What other features set for its columns (`workflowColumnItems`). */
  columnItems?: ColumnItem[];
  /** What goes over the filters: the workflow's name, inline. */
  head?: ReactNode;
};

export function BoardView(props: BoardProps): ReactNode {
  const {
    ctx,
    workflow,
    cards,
    older = [],
    people,
    team,
    names,
    me,
    can,
    setUp,
    mode,
    place,
    call,
  } = props;
  const mayChange = (card: Card) => rightsOn(props.rights, card.in).write;
  const mayTake = (card: Card) => rightsOn(props.rights, card.own).whole;
  const compact = mode === "panel";
  const root = useRef<HTMLDivElement>(null);
  const fields = onWorkflow(workflow);
  const [chosen, setFilters] = useState<Filters>(NO_FILTERS);
  const filters = standing(chosen, fields, cards);
  const [asking, update] = useWorkflowUpdate(workflow._id, call);
  const [pending, setPending] = useState<Pending & Record<string, { since?: number }>>({});
  const [held, setHeld] = useState<Preview>();
  const [open, setOpen] = useState<string | undefined>(props.opened);
  const [making, setMaking] = useState<string>();
  const [adding, setAdding] = useState<string>();
  const [ownColumn, setOwnColumn] = useState(false);
  const [folded, setFolded] = useState<Record<string, boolean>>(() =>
    compact ? Object.fromEntries(workflow.columns.filter(isDone).map((c) => [c.id, true])) : {}
  );
  const [said, setSaid] = useState("");
  const [error, setError] = useState<string>();
  const today = todayOf();
  // Whose a card added at a column's foot is: this space's, or, in the org, as they last said.
  const [mine, setWhose] = useState<Seen | undefined>(() => startsAs(place, props.whose));
  const shared = !only(workflow.in);
  // Where others' cards show too: in the org, and in a space that sees them all.
  const spaces = shared && (place === ALL || workflow.watch?.includes(place))
    ? props.spaces.filter((space) => cards.some((c) => sees(c.own, space._id)))
    : [];
  const addingColumn = props.addingColumn ?? ownColumn;
  const setAddingColumn = props.onAddingColumn ?? setOwnColumn;

  // A card asked for by the address opens; one deleted meanwhile closes.
  useEffect(() => {
    if (props.opened) setOpen(props.opened);
  }, [props.opened]);
  const openCard = open ? cards.find((c) => c._id === open) : undefined;
  useEffect(() => {
    if (open && !openCard && cards.length) setOpen(undefined);
  }, [open, !!openCard]);

  // Moves on their way end once the workflow says the card is there (or after a while).
  const latest = useRef(cards);
  latest.current = cards;
  const settle = (id: string, at?: { column: string; order: number }) =>
    setPending((all) => {
      const card = latest.current.find((c) => c._id === id);
      const there = !at || !card || (card.column === at.column && card.order === at.order);
      const next = { ...all };
      if (there) delete next[id];
      else next[id] = { ...at, since: Date.now() };
      return next;
    });
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => {
    const now = Date.now();
    const settled = Object.entries(pending).filter(([id, p]) => {
      const card = cards.find((c) => c._id === id);
      return !card || (card.column === p.column && card.order === p.order) ||
        now - (p.since ?? now) > PENDING_MS;
    });
    if (settled.length) {
      setPending((all) => {
        const next = { ...all };
        for (const [id] of settled) delete next[id];
        return next;
      });
    }
  }, [cards]);

  const who = (key: string) => people.find((p) => p.key === key) ?? someoneOf(key, team, me, names);
  const columns = byColumn(workflow, cards, pending);
  const visible = (column: string) =>
    (columns.get(column) ?? []).filter((c) => kept(c, filters, (k) => who(k).name, fields));
  const shownCount = workflow.columns.reduce((n, c) => n + visible(c.id).length, 0);

  /** Where a card dropped at `index` among a column's shown cards goes: next to its neighbours. */
  const placeOf = (card: string, column: string, index: number): Place => {
    const shown = visible(column).filter((c) => c._id !== card);
    if (index < shown.length) return { before: shown[index]._id };
    return shown.length ? { after: shown[shown.length - 1]._id } : { at: "bottom" };
  };

  /**
   * Moves a card (to the column's usual place, unless one's given): shown there at once, then the
   * workflow's move; said aloud.
   */
  const move = async (cardId: string, column: string, given?: Place) => {
    const card = cards.find((c) => c._id === cardId);
    if (!card || !mayChange(card)) return;
    const to = workflow.columns.find((c) => c.id === column);
    if (!to) return;
    const place = given ?? { at: usual(to) };
    const others = byOrder((columns.get(column) ?? []).filter((c) => c._id !== cardId));
    const { order } = orderAt(others, indexOf(others, placeIn(to, place)));
    setPending((all) => ({ ...all, [cardId]: { column, order, since: Date.now() } }));
    try {
      const done = await call<{ column: string; order: number }>("card.move", {
        card: cardId,
        column,
        ...place,
      });
      settle(cardId, { column: done.column, order: done.order });
      timers.current.push(setTimeout(() => settle(cardId), PENDING_MS));
      setSaid(say("moved", { title: card.title, column: to.name }));
    } catch (e) {
      settle(cardId);
      setError(message(e));
    }
  };

  const drop = (cardId: string, column: string, index: number) => {
    const card = cards.find((c) => c._id === cardId);
    if (!card) return;
    const where = visible(column);
    const at = where.findIndex((c) => c._id === cardId);
    // Put back where it was: nothing to do.
    if (at >= 0 && (index === at || (index === Infinity && at === where.length - 1))) return;
    void move(cardId, column, placeOf(cardId, column, index));
  };

  const drag = useCardDrag({ root, enabled: cards.some(mayChange), onDrop: drop });
  const preview = drag.preview ?? held;

  // Cards glide to where they now are, when a slot opens or the workflow changes under them.
  const was = useRef(new Map<string, { list: string; top: number }>());
  useLayoutEffect(() => {
    const box = root.current;
    if (!box) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const now = new Map<string, { list: string; top: number }>();
    const gliding: HTMLElement[] = [];
    for (const el of box.querySelectorAll<HTMLElement>("[data-card]:not([data-lifted])")) {
      const at = { list: el.parentElement?.dataset.list ?? "", top: el.offsetTop };
      now.set(el.dataset.card!, at);
      const before = was.current.get(el.dataset.card!);
      const by = before && before.list === at.list ? before.top - at.top : 0;
      if (!still && by && Math.abs(by) < 1600) {
        el.style.transition = "none";
        el.style.transform = `translateY(${by}px)`;
        gliding.push(el);
      }
    }
    was.current = now;
    if (!gliding.length) return;
    void box.offsetHeight;
    for (const el of gliding) {
      el.style.transition = "transform .2s cubic-bezier(.2, .8, .2, 1)";
      el.style.transform = "";
      el.addEventListener("transitionend", () => (el.style.transition = ""), { once: true });
    }
  });

  // A card carried by the keyboard keeps the focus as it goes.
  useLayoutEffect(() => {
    if (held) document.getElementById(`card-${held.card}`)?.focus();
  }, [held?.column, held?.index]);

  const columnOf = (id: string) => workflow.columns.findIndex((c) => c.id === id);

  const keys = (event: KeyboardEvent<HTMLElement>, card: Card, column: string) => {
    const list = visible(column);
    const at = list.findIndex((c) => c._id === card._id);
    const step = (id: string) => document.getElementById(`card-${id}`)?.focus();
    if (held?.card === card._id) {
      const others = (c: string) => visible(c).filter((x) => x._id !== card._id).length;
      const go = (to: string, index: number) => {
        const name = workflow.columns.find((c) => c.id === to)?.name ?? to;
        setHeld({ ...held, column: to, index });
        setSaid(`${name}, position ${index + 1} of ${others(to) + 1}.`);
      };
      const ci = columnOf(held.column);
      const sideways = (by: number) => {
        const next = workflow.columns[ci + by];
        if (next) go(next.id, Math.min(held.index, others(next.id)));
      };
      const moves: Record<string, () => void> = {
        ArrowUp: () => held.index > 0 && go(held.column, held.index - 1),
        ArrowDown: () => held.index < others(held.column) && go(held.column, held.index + 1),
        ArrowLeft: () => sideways(-1),
        ArrowRight: () => sideways(1),
        " ": () => {
          setHeld(undefined);
          drop(card._id, held.column, held.index);
        },
        Enter: () => {
          setHeld(undefined);
          drop(card._id, held.column, held.index);
        },
        Escape: () => {
          setHeld(undefined);
          setSaid(`“${card.title}” is back where it was.`);
          requestAnimationFrame(() => step(card._id));
        },
      };
      if (event.key === "Tab") {
        setHeld(undefined);
        return;
      }
      if (moves[event.key]) {
        event.preventDefault();
        event.stopPropagation();
        moves[event.key]();
      }
      return;
    }
    if (event.key === " " && mayChange(card)) {
      event.preventDefault();
      const height = (event.currentTarget.parentElement as HTMLElement).offsetHeight;
      setHeld({ card: card._id, column, index: at, height, by: "keyboard" });
      setSaid(
        say("pickedUp", { title: card.title }),
      );
      return;
    }
    const ci = columnOf(column);
    const sideways = (by: number) => {
      for (let i = ci + by; i >= 0 && i < workflow.columns.length; i += by) {
        const there = visible(workflow.columns[i].id);
        if (there.length) return step(there[Math.min(Math.max(at, 0), there.length - 1)]._id);
      }
    };
    const moves: Record<string, () => void> = {
      ArrowUp: () => list[at - 1] && step(list[at - 1]._id),
      ArrowDown: () => list[at + 1] && step(list[at + 1]._id),
      ArrowLeft: () => sideways(-1),
      ArrowRight: () => sideways(1),
    };
    if (moves[event.key]) {
      event.preventDefault();
      moves[event.key]();
    }
  };

  /** "Move to…": the workflow's columns, in the command palette. */
  const moveStep = (card: Card): PaletteStep => ({
    title: say("moveTitle", {
      title: card.title.length > 40 ? `${card.title.slice(0, 39)}…` : card.title,
    }),
    placeholder: say("findColumn"),
    items: () => [{
      title: "",
      items: workflow.columns.map((c) => ({
        key: `workflow:move:${c.id}`,
        label: c.name,
        icon: c.id === card.column ? "check" as const : "chevron" as const,
        description: c.id === card.column ? say("whereItIs") : undefined,
        disabled: c.id === card.column,
        run: () => move(card._id, c.id),
      })),
    }],
  });

  const menuOf = (card: Card): (MenuItem | "separator")[] => [
    { label: say("open"), icon: "external", onSelect: () => setOpen(card._id) },
    ...(mayChange(card)
      ? [
        {
          label: say("moveTo"),
          icon: "move" as const,
          onSelect: () => openPalette(moveStep(card)),
        },
        {
          label: say("toTop"),
          icon: "send" as const,
          onSelect: () => void move(card._id, card.column, { at: "top" }),
        },
        {
          label: say("toBottom"),
          icon: "down" as const,
          onSelect: () => void move(card._id, card.column, { at: "bottom" }),
        },
        ...(me && card.assignee !== `person:${me}`
          ? [{
            label: say("takeIt"),
            icon: "person" as const,
            onSelect: () =>
              void call("card.update", { card: card._id, assignee: `person:${me}` }).catch((e) =>
                setError(message(e))
              ),
          }]
          : []),
      ]
      : []),
    ...(mayTake(card)
      ? [
        "separator" as const,
        {
          label: say("setupDelete"),
          icon: "trash" as const,
          tone: "destructive" as const,
          onSelect: () =>
            void call("card.delete", { card: card._id }).catch((e) => setError(message(e))),
        },
      ]
      : []),
  ];

  const changeColumns = (next: { id?: string; name: string }[], into?: string) =>
    update({ columns: next, ...(into ? { into } : {}) });

  const help = `board-help-${workflow._id}`;

  const list = (column: Column) => {
    const shown = visible(column.id);
    const carried = preview?.by === "keyboard"
      ? cards.find((c) => c._id === preview.card)
      : undefined;
    const items: ReactNode[] = [];
    const tile = (card: Card, extra: { lifted?: boolean; held?: boolean } = {}) => (
      <CardTile
        key={card._id}
        card={card}
        fields={fields}
        links={props.pointing?.[card._id]}
        seen={shared && only(card.own) !== place
          ? <SeenTag value={card.own} here={place} told={props.told} />
          : undefined}
        done={isDone(column)}
        today={today}
        owner={card.assignee ? who(card.assignee) : undefined}
        lifted={extra.lifted}
        held={extra.held}
        busy={!!pending[card._id] && !extra.held}
        menu={menuOf(card)}
        describedBy={mayChange(card) ? help : undefined}
        onOpen={() => {
          if (drag.justDragged() || held) return;
          setOpen(card._id);
        }}
        onPress={(event) => mayChange(card) && drag.press(event, card._id, column.id)}
        onKeys={(event) => keys(event, card, extra.held ? preview!.column : column.id)}
      />
    );
    const landing = () =>
      preview?.by === "pointer"
        ? (
          <li
            key="slot"
            className="board-slot"
            data-slot
            aria-hidden="true"
            style={{ height: preview.height }}
          />
        )
        : carried
        ? tile(carried, { held: true })
        : null;
    let k = 0;
    const here = preview && preview.column === column.id;
    for (const card of shown) {
      if (carried && card._id === carried._id) continue;
      const lifted = preview?.by === "pointer" && card._id === preview.card;
      if (here && !lifted && k === preview.index) items.push(landing());
      items.push(tile(card, { lifted }));
      if (!lifted) k++;
    }
    if (here && k <= preview.index) items.push(landing());
    return (
      <ul
        className="board-list"
        data-list={column.id}
        data-folded={compact && folded[column.id] ? "" : undefined}
        aria-label={`${column.name}'s cards`}
      >
        {items}
        {older.includes(column.id)
          ? (
            <li className="board-column-older">
              <Button size="sm" variant="ghost" onClick={props.onOlder}>{say("showOlder")}</Button>
            </li>
          )
          : null}
      </ul>
    );
  };

  return (
    <div className="board" data-mode={mode} ref={root}>
      {props.head}
      <Toolbar
        cards={cards}
        older={older.length > 0}
        fields={fields}
        people={people}
        spaces={spaces}
        filters={filters}
        onFilters={setFilters}
        onLook={() => props.onLook?.()}
        shown={shownCount}
        can={can}
        compact={compact}
        onNew={() => setMaking(workflow.columns[0]?.id)}
      />
      {error
        ? (
          <Notice
            tone="destructive"
            role="alert"
            title={say("failed")}
            action={
              <Button size="sm" variant="ghost" onClick={() => setError(undefined)}>
                {say("dismiss")}
              </Button>
            }
          >
            {error}
          </Notice>
        )
        : null}
      <div className="board-scroller" data-scroller>
        {workflow.columns.map((column, i) => {
          const total = (columns.get(column.id) ?? []).length;
          return (
            <ColumnView
              key={column.id}
              setup={setupPath(workflow._id, place, column.id)}
              more={props.columnItems ?? []}
              column={column}
              index={i}
              columns={workflow.columns}
              total={total}
              older={older.includes(column.id)}
              shown={visible(column.id).length}
              can={can}
              setUp={setUp}
              compact={compact}
              over={preview?.by === "pointer" && preview.column === column.id}
              folded={compact && !!folded[column.id]}
              onFold={() => setFolded((f) => ({ ...f, [column.id]: !f[column.id] }))}
              adding={adding === column.id}
              onAdding={(on) => {
                setAdding(on ? column.id : undefined);
                if (on) setFolded((f) => ({ ...f, [column.id]: false }));
              }}
              onAdd={async (title) => {
                await call("card.create", {
                  workflow: workflow._id,
                  title,
                  column: column.id,
                  ...(mine ? { in: mine } : {}),
                });
                setSaid(say("added", { title, column: column.name }));
              }}
              {...(place === ALL && !startsAs(place, props.whose)
                ? {
                  whose: {
                    said: !!mine,
                    picker: (
                      <WhosePicker
                        workflow={workflow}
                        whose={props.whose}
                        value={mine}
                        onChange={setWhose}
                      />
                    ),
                  },
                }
                : {})}
              onChange={(next) => changeColumns(next)}
              onRemove={(into) =>
                changeColumns(workflow.columns.filter((c) => c.id !== column.id), into)}
            >
              {list(column)}
            </ColumnView>
          );
        })}
        {setUp
          ? (
            <NewColumn
              open={addingColumn}
              onOpen={setAddingColumn}
              onAdd={async (name) => {
                await changeColumns([...workflow.columns, { name }]);
                setSaid(say("addedColumn", { name }));
              }}
            />
          )
          : null}
      </div>
      <p id={help} hidden>
        {say("keysAbout")}
      </p>
      <p className="board-sr" aria-live="assertive">{said}</p>
      {asking}
      {openCard
        ? (
          <Sheet open onClose={() => setOpen(undefined)} label={openCard.title}>
            <CardSheet
              key={openCard._id}
              ctx={ctx}
              workflow={workflow}
              card={openCard}
              whose={props.whose}
              people={people}
              team={team}
              names={names}
              me={me}
              labels={labelsOn(cards).map((l) => l.label)}
              today={today}
              can={mayChange(openCard)}
              whole={mayTake(openCard)}
              place={place}
              told={props.told}
              call={call}
              onClose={() => setOpen(undefined)}
              onMove={(card, column, at) => move(card._id, column, at && { at })}
            />
          </Sheet>
        )
        : null}
      {making
        ? (
          <Sheet
            open
            onClose={() => setMaking(undefined)}
            label={say("newCardIn", { workflow: workflow.name })}
          >
            <CardSheet
              ctx={ctx}
              workflow={workflow}
              column={making}
              whose={props.whose}
              people={people}
              team={team}
              names={names}
              me={me}
              labels={labelsOn(cards).map((l) => l.label)}
              today={today}
              can={can}
              whole={can}
              place={place}
              told={props.told}
              call={call}
              onClose={() => setMaking(undefined)}
              onMove={async () => {}}
            />
          </Sheet>
        )
        : null}
    </div>
  );
}
