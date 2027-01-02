/**
 * A card's details, over the board: a dialog, or a sheet from the bottom on
 * a phone. Its title (changed in place), its column, whose it is (where several
 * spaces see the workflow), owner (the people and agents of the spaces that see
 * it), labels, due date and the workflow's own fields (field-values.tsx), the
 * cards it points to among them (links.tsx), each saved as it's chosen; its
 * description, Markdown, written and previewed; the cards that point to it; who made it and who changed it last; deleting it,
 * after a question. Live: what others change shows at once, and what you're
 * writing stays yours until you save it.
 *
 * Making a card is the same sheet with nothing saved until "Create card".
 */
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ViewContext } from "pairz";
import { GUESTS, only, type Seen } from "pairz/features/spaces/contract";
import { SeenBy } from "pairz/features/spaces/web";
import {
  Button,
  Dialog,
  Drawer,
  Icon,
  IconButton,
  Input,
  Kbd,
  Markdown,
  Menu,
  type MenuItem,
  message,
  Tabs,
  Textarea,
  Time,
} from "pairz/web";
import type {
  Card,
  Column,
  FieldValue,
  LinkedCard,
  Links,
  NamedSpace,
  Workflow,
  WorkflowField,
} from "../../contract.ts";
import { workflowPath } from "../../contract.ts";
import { onWorkflow } from "../workflow-fields.ts";
import { FieldValues } from "./field-values.tsx";
import { Glyph, StageMark } from "./glyphs.tsx";
import { LATEST_LINKS } from "../linked.ts";
import { CardsField, LinkedFrom, useLinks } from "./links.tsx";
import { AssigneePicker, Face, LabelPicker } from "./pickers.tsx";
import { dayOf, dueShown, hueOf, type Names, type Someone, someoneOf, type Team } from "./shown.ts";
import { among } from "../among.ts";
import { startsAs, type Whose, WhosePicker } from "./whose.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** The key that sends with Enter: ⌘ on Apple's, Ctrl elsewhere. */
export const MOD = /Mac|iP(hone|ad|od)/.test(globalThis.navigator?.platform ?? "") ? "⌘" : "Ctrl";

const PHONE = "(max-width: 640px)";
const phone = {
  subscribe(changed: () => void) {
    const query = matchMedia(PHONE);
    query.addEventListener("change", changed);
    return () => query.removeEventListener("change", changed);
  },
  matches: () => matchMedia(PHONE).matches,
};

/** Whether the screen is a phone's: sheets come from the bottom there. */
export const usePhone = () => useSyncExternalStore(phone.subscribe, phone.matches, () => false);

/** A dialog, or on a phone a sheet from the bottom. */
export function Sheet(
  { open, onClose, label, children }: {
    open: boolean;
    onClose(): void;
    label: string;
    children: ReactNode;
  },
): ReactNode {
  const narrow = usePhone();
  return narrow
    ? (
      <Drawer open={open} onClose={onClose} side="bottom" label={label}>
        {children}
      </Drawer>
    )
    : (
      <Dialog open={open} onClose={onClose} label={label} size="lg" bare>
        {children}
      </Dialog>
    );
}

/** What a card's sheet edits: its fields, as a new card's draft or a card's. */
/** A sheet's head: what it's about, and closing it, after what `more` there is to do. */
export const SheetHead = (
  { close, more, children }: { close(): void; more?: ReactNode; children: ReactNode },
): ReactNode => (
  <header className="card-sheet-head">
    <span className="card-sheet-where">{children}</span>
    <span className="card-sheet-head-end">
      {more}
      <IconButton icon="close" label={say("close")} size="sm" onClick={close} />
    </span>
  </header>
);

type Draft = {
  title: string;
  column: string;
  description: string;
  assignee?: string;
  labels: string[];
  due?: string;
  fields: Record<string, FieldValue>;
  /** Whose it is, once said. */
  own?: Seen;
  /** What a new card is to point to, by its fields. */
  links: Links["to"];
};

const draftOf = (card: Card): Draft => ({
  title: card.title,
  column: card.column,
  description: card.description ?? "",
  ...(card.assignee ? { assignee: card.assignee } : {}),
  labels: card.labels ?? [],
  ...(card.due ? { due: card.due } : {}),
  fields: card.fields ?? {},
  own: card.own,
  links: [],
});

export function CardSheet(
  {
    ctx,
    workflow,
    card,
    whose,
    column: startIn,
    people,
    team,
    names,
    me,
    labels,
    today,
    can,
    whole,
    place,
    told,
    call,
    onClose,
    onMove,
  }: {
    ctx: ViewContext<ReactNode>;
    workflow: Workflow;
    /** The card, live; none to make one. */
    card?: Card;
    /** Whose a new one may be. */
    whose: Whose;
    /** Where a new card starts. */
    column?: string;
    people: Someone[];
    team?: Team;
    /** People's names by id (their profiles'): who made and changed it, too. */
    names?: Names;
    me?: string;
    /** The workflow's labels, to choose from. */
    labels: string[];
    today: string;
    can: boolean;
    /** Whether they may take it away: who may in every space it's for. */
    whole: boolean;
    /** Where it's seen from: a space, or the org (`*`). */
    place: string;
    /** The workflow's spaces, by name, for who sees its every card. */
    told?: NamedSpace[];
    call: Call;
    onClose(): void;
    /** Moves the card to a column, the way the workflow does it (where its cards go, unless given). */
    onMove(card: Card, column: string, at?: "top" | "bottom"): Promise<void>;
  },
): ReactNode {
  const making = !card;
  const [draft, setDraft] = useState<Draft>(() =>
    card ? draftOf(card) : {
      title: "",
      column: startIn ?? workflow.columns[0]?.id ?? "",
      description: "",
      labels: [],
      fields: {},
      links: [],
      own: startsAs(place, whose),
    }
  );
  const [writing, setWriting] = useState(false);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [latest, setLatest] = useState(LATEST_LINKS);
  const links = useLinks(card?._id, latest);
  // Someone in no space left on it owns it no more: said, as it happens with what was chosen here.
  const had = useRef(card);
  const [left, setLeft] = useState<string>();
  useEffect(() => {
    const was = had.current;
    had.current = card;
    if (card?.assignee) setLeft(undefined);
    else if (card && was?.assignee && was.own.join() !== card.own.join()) setLeft(was.assignee);
  }, [card]);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const props = useRef<HTMLDListElement>(null);
  /** Escape in the title puts it back: the blur that follows saves nothing. */
  const reverting = useRef(false);

  // Others' changes show at once, except in what's being written here.
  const live = card ? draftOf(card) : undefined;
  const shown: Draft = live
    ? {
      ...live,
      title: titleRef.current === document.activeElement ? draft.title : live.title,
      description: writing ? draft.description : live.description,
    }
    : draft;
  useEffect(() => {
    if (live && titleRef.current !== document.activeElement) {
      setDraft((d) => ({ ...d, title: live.title }));
    }
  }, [live?.title]);
  useEffect(() => {
    // Drawn before its dialog opened, the title measured nothing: it grows to its text once shown.
    requestAnimationFrame(() => {
      const field = titleRef.current;
      if (!field) return;
      field.style.height = "auto";
      field.style.height = `${field.scrollHeight}px`;
      if (making) field.focus();
    });
  }, []);

  const column = workflow.columns.find((c) => c.id === shown.column) ?? workflow.columns[0];
  const shared = !only(workflow.in);
  const seenBy = card?.in ?? [...shown.own ?? [], ...workflow.watch ?? []];
  const mayOwn = people.filter((p) =>
    p.key === shown.assignee || (p.where && among(seenBy, p.where))
  );
  const owner = shown.assignee
    ? people.find((p) => p.key === shown.assignee) ??
      someoneOf(shown.assignee, team, me, names)
    : undefined;

  /** Saves a change to a card at once; a new card keeps it in its draft. */
  const save = async (change: Partial<Record<keyof Draft, unknown>>) => {
    setError(undefined);
    if (making) return setDraft((d) => ({ ...d, ...change }) as Draft);
    try {
      await call("card.update", { card: card!._id, ...change });
    } catch (e) {
      setError(message(e));
      throw e;
    }
  };
  const set = (change: Partial<Record<keyof Draft, unknown>>) => void save(change).catch(() => {});

  /** A value of the workflow's own fields: refused, it says why by its control. */
  const saveField = async (field: string, value: FieldValue | null) => {
    if (card) return void await call("card.update", { card: card._id, fields: { [field]: value } });
    setDraft(({ fields: { [field]: _, ...others }, ...d }) => ({
      ...d,
      fields: value === null ? others : { ...others, [field]: value },
    }));
  };

  /** What a card field points to, chosen. */
  const saveCards = async (field: string, ids: string[], added?: LinkedCard) => {
    if (card) {
      return void await call("card.update", { card: card._id, fields: { [field]: ids } });
    }
    setDraft(({ links: all, ...d }) => ({
      ...d,
      links: [
        ...all.filter((link) => link.field !== field || ids.includes(link._id)),
        ...(added ? [{ _id: added._id, field, card: added }] : []),
      ],
    }));
  };
  const cardsField = (field: WorkflowField) => (
    <CardsField
      field={field}
      links={(card ? links?.to ?? [] : draft.links).filter((link) => link.field === field.id)}
      place={place}
      card={card?._id}
      editable={can && (!card || !!links)}
      save={(ids, added) => saveCards(field.id, ids, added)}
    />
  );

  const saveTitle = async () => {
    const title = draft.title.trim();
    if (reverting.current) {
      reverting.current = false;
      return;
    }
    if (making || !card) return;
    if (!title) return setDraft((d) => ({ ...d, title: card.title }));
    if (title !== card.title) await save({ title }).catch(() => {});
  };

  const create = async () => {
    const title = draft.title.trim();
    if (!title || busy) {
      titleRef.current?.focus();
      return;
    }
    // A value that doesn't fit isn't in the draft: never made without it, unsaid.
    const amiss = props.current?.querySelector<HTMLElement>("[aria-invalid=true]");
    if (amiss) return amiss.focus();
    if (!draft.own) return setError(say("whoseFirst"));
    const fields: Record<string, FieldValue | string[]> = { ...draft.fields };
    for (const { field, _id } of draft.links) {
      fields[field] = [...fields[field] as string[] ?? [], _id];
    }
    setBusy(true);
    setError(undefined);
    try {
      await call("card.create", {
        workflow: workflow._id,
        title,
        in: draft.own,
        column: draft.column,
        ...(draft.description.trim() ? { description: draft.description } : {}),
        ...(draft.assignee ? { assignee: draft.assignee } : {}),
        ...(draft.labels.length ? { labels: draft.labels } : {}),
        ...(draft.due ? { due: draft.due } : {}),
        ...(Object.keys(fields).length ? { fields } : {}),
      });
      onClose();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };

  const saveDescription = async () => {
    if (making) return setWriting(false);
    setBusy(true);
    try {
      await save({ description: draft.description.trim() ? draft.description : null });
      setWriting(false);
    } catch {
      // Said already.
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!card) return;
    setBusy(true);
    try {
      await call("card.delete", { card: card._id });
      onClose();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };

  const moveTo = (to: Column) => {
    if (making) return setDraft((d) => ({ ...d, column: to.id }));
    if (to.id === card!.column) return;
    void onMove(card!, to.id).catch((e) => setError(message(e)));
  };

  const columnItems: (MenuItem | "separator")[] = workflow.columns.map((c) => ({
    label: c.name,
    ...(c.id === shown.column ? { icon: "check" as const } : {}),
    onSelect: () => moveTo(c),
  }));
  const more: (MenuItem | "separator")[] = card
    ? [
      {
        label: say("copyLink"),
        icon: "copy",
        onSelect: () =>
          void navigator.clipboard?.writeText(
            new URL(workflowPath(workflow._id, place, card._id), location.href).href,
          ),
      },
      ...(can
        ? [
          {
            label: say("toTop"),
            icon: "send" as const,
            onSelect: () => void onMove(card, card.column, "top"),
          },
          {
            label: say("toBottom"),
            icon: "down" as const,
            onSelect: () => void onMove(card, card.column, "bottom"),
          },
        ]
        : []),
      ...(whole
        ? [
          "separator" as const,
          {
            label: say("deleteCard"),
            icon: "trash" as const,
            tone: "destructive" as const,
            onSelect: () => setDeleting(true),
          },
        ]
        : []),
    ]
    : [];

  const due = shown.due ? dueShown(shown.due, today, column.stage === "done") : undefined;
  const editable = can;

  return (
    <div className="card-sheet">
      <SheetHead
        close={onClose}
        more={card ? <Menu label={say("cardMore")} align="end" size="sm" items={more} /> : null}
      >
        <Glyph name="board" size={15} />
        <a href={workflowPath(workflow._id, place)}>{workflow.name}</a>
        {making ? <span>· {say("newCard")}</span> : null}
      </SheetHead>
      <div className="card-sheet-body">
        <Textarea
          ref={titleRef}
          bare
          autoGrow
          rows={1}
          maxLength={300}
          className="card-sheet-title"
          aria-label={say("cardTitle")}
          placeholder={say(making ? "outcome" : "title")}
          readOnly={!editable}
          value={shown.title}
          onChange={(event) =>
            setDraft((d) => ({ ...d, title: event.target.value.replace(/\n/g, " ") }))}
          onBlur={() => void saveTitle()}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (making && (event.metaKey || event.ctrlKey)) void create();
              else if (making) {
                document.querySelector<HTMLElement>(".card-props .card-prop")?.focus();
              } else event.currentTarget.blur();
            }
            if (event.key === "Escape" && !making && card && draft.title !== card.title) {
              event.preventDefault();
              event.stopPropagation();
              reverting.current = true;
              setDraft((d) => ({ ...d, title: card.title }));
              event.currentTarget.blur();
            }
          }}
        />
        <dl className="card-props" ref={props}>
          <dt>
            <StageMark stage={column.stage} size={14} />
            {say("column")}
          </dt>
          <dd>
            {editable
              ? (
                <Menu
                  label={say("column")}
                  items={columnItems}
                  trigger={(props) => (
                    <button type="button" className="card-prop" {...props}>
                      <span>{column?.name}</span>
                      <Icon name="chevron-down" size={14} />
                    </button>
                  )}
                />
              )
              : <span>{column?.name}</span>}
          </dd>
          {shared
            ? (
              <>
                <dt>
                  <Icon name="users" size={15} />
                  {say(making ? "whose" : "seenBy")}
                </dt>
                <dd>
                  {card
                    ? (
                      <SeenBy
                        ctx={ctx}
                        on="card"
                        id={card._id}
                        name={card.title}
                        value={card.own}
                        guests={workflow.in.includes(GUESTS)}
                        told={told}
                      />
                    )
                    : (
                      <WhosePicker
                        workflow={workflow}
                        whose={whose}
                        value={draft.own}
                        onChange={(own) => {
                          setError(undefined);
                          setDraft((d) => ({ ...d, own }));
                        }}
                      />
                    )}
                </dd>
              </>
            )
            : null}
          <dt>
            <Icon name="person" size={15} />
            {say("owner")}
          </dt>
          <dd>
            {editable
              ? (
                <AssigneePicker
                  people={mayOwn}
                  value={shown.assignee}
                  onChange={(key) => set({ assignee: key })}
                  trigger={(props) => (
                    <button
                      type="button"
                      className="card-prop"
                      data-empty={!owner || undefined}
                      {...props}
                    >
                      <Face someone={owner} size={22} />
                      <span>{owner?.name ?? say("nobody")}</span>
                    </button>
                  )}
                />
              )
              : (
                <span className="card-prop">
                  <Face someone={owner} size={22} />
                  <span>{owner?.name ?? say("nobody")}</span>
                </span>
              )}
            {left
              ? (
                <span role="status" className="card-due-said">
                  {say("ownerLeft", { name: someoneOf(left, team, me, names).name })}
                </span>
              )
              : null}
          </dd>
          <dt>
            <Glyph name="label" size={15} />
            {say("labels")}
          </dt>
          <dd>
            <span className="card-prop-labels">
              {shown.labels.map((label) => (
                <span key={label} className="board-label" data-hue={hueOf(label)}>
                  <span>{label}</span>
                  {editable
                    ? (
                      <button
                        type="button"
                        className="card-label-x"
                        aria-label={say("takeOff", { name: `“${label}”` })}
                        onClick={() =>
                          set({
                            labels: shown.labels.filter((l) => l !== label).length
                              ? shown.labels.filter((l) =>
                                l !== label
                              )
                              : making
                              ? []
                              : null,
                          })}
                      >
                        <Icon name="close" size={11} />
                      </button>
                    )
                    : null}
                </span>
              ))}
              {editable
                ? (
                  <LabelPicker
                    known={labels}
                    value={shown.labels}
                    onChange={(next) => set({ labels: next.length ? next : making ? [] : null })}
                    trigger={(props) => (
                      <button
                        type="button"
                        className="card-prop"
                        data-empty={!shown.labels.length || undefined}
                        aria-label={say(shown.labels.length ? "changeLabels" : "addLabels")}
                        {...props}
                      >
                        <Icon name="plus" size={14} />
                        {shown.labels.length ? null : <span>{say("addLabels")}</span>}
                      </button>
                    )}
                  />
                )
                : shown.labels.length
                ? null
                : <span className="card-due-said">{say("noValue")}</span>}
            </span>
          </dd>
          <dt>
            <Glyph name="calendar" size={15} />
            {say("due")}
          </dt>
          <dd className="card-due">
            {editable
              ? (
                <Input
                  type="date"
                  size="sm"
                  aria-label={say("dueDate")}
                  value={shown.due ?? ""}
                  onChange={(event) =>
                    set({ due: event.target.value || (making ? undefined : null) })}
                  end={shown.due
                    ? (
                      <IconButton
                        icon="close"
                        label={say("clearDue")}
                        size="sm"
                        onClick={() => set({ due: making ? undefined : null })}
                      />
                    )
                    : undefined}
                />
              )
              : <span>{shown.due ? dayOf(shown.due, today) : say("noValue")}</span>}
            {due ? <span className="card-due-said" data-tone={due.tone}>{due.title}</span> : null}
          </dd>
          <FieldValues
            fields={onWorkflow(workflow)}
            values={shown.fields}
            today={today}
            editable={editable}
            first={workflow.columns[0]?.name ?? ""}
            onChange={saveField}
            cards={cardsField}
          />
        </dl>
        <section className="card-desc" aria-labelledby="card-desc-title">
          <div className="card-desc-head">
            <h3 id="card-desc-title">{say("description")}</h3>
            {writing
              ? (
                <Tabs
                  label={say("writeOrPreview")}
                  value={tab}
                  onChange={setTab}
                  tabs={[{ value: "write", label: say("write") }, {
                    value: "preview",
                    label: say("preview"),
                  }]}
                />
              )
              : null}
          </div>
          {writing || (making && editable)
            ? (
              <>
                {tab === "write" || !writing
                  ? (
                    <Textarea
                      autoGrow
                      maxHeight={420}
                      rows={making ? 3 : 6}
                      maxLength={20000}
                      aria-label={say("cardDescription")}
                      placeholder={say("descriptionHint")}
                      value={draft.description}
                      autoFocus={!making}
                      onFocus={() => making && setWriting(true)}
                      onChange={(event) => {
                        const description = event.target.value;
                        setDraft((d) => ({ ...d, description }));
                      }}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                          event.preventDefault();
                          if (making) void create();
                          else void saveDescription();
                        }
                        if (event.key === "Escape" && !making) {
                          event.preventDefault();
                          event.stopPropagation();
                          setDraft((d) => ({ ...d, description: card?.description ?? "" }));
                          setWriting(false);
                        }
                      }}
                    />
                  )
                  : (
                    <div className="card-desc-preview">
                      {draft.description.trim()
                        ? <Markdown text={draft.description} />
                        : <p className="card-due-said">{say("nothingToPreview")}</p>}
                    </div>
                  )}
                {!making
                  ? (
                    <div className="card-desc-end">
                      <span className="board-quick-hint">
                        {say.nodes("savesMarkdown", {
                          keys: (
                            <>
                              <Kbd>{MOD}</Kbd>
                              <Kbd>Enter</Kbd>
                            </>
                          ),
                        })}
                      </span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setDraft((d) => ({ ...d, description: card?.description ?? "" }));
                          setWriting(false);
                        }}
                      >
                        {say("cancel")}
                      </Button>
                      <Button
                        size="sm"
                        variant="primary"
                        loading={busy}
                        onClick={() => void saveDescription()}
                      >
                        {say("save")}
                      </Button>
                    </div>
                  )
                  : null}
              </>
            )
            : (
              <button
                type="button"
                className="card-desc-view"
                data-empty={!shown.description.trim() || undefined}
                disabled={!editable}
                onClick={() => {
                  setDraft((d) => ({ ...d, description: card?.description ?? "" }));
                  setTab("write");
                  setWriting(true);
                }}
              >
                {shown.description.trim()
                  ? <Markdown text={shown.description} />
                  : editable
                  ? say("addCardDescription")
                  : say("noDescription")}
              </button>
            )}
        </section>
        {links
          ? (
            <LinkedFrom
              links={links}
              place={place}
              onOlder={() => setLatest(latest + LATEST_LINKS)}
            />
          )
          : null}
        {error ? <p role="alert" className="card-sheet-error">{error}</p> : null}
      </div>
      <footer className="card-sheet-foot">
        {making
          ? (
            <>
              <span className="card-sheet-meta">
                <span className="board-quick-hint">
                  {say.nodes("createsIt", {
                    keys: (
                      <>
                        <Kbd>{MOD}</Kbd>
                        <Kbd>Enter</Kbd>
                      </>
                    ),
                  })}
                </span>
              </span>
              <span className="card-sheet-end">
                <Button variant="ghost" onClick={onClose}>{say("cancel")}</Button>
                <Button
                  variant="primary"
                  loading={busy}
                  disabled={!draft.title.trim()}
                  onClick={() => void create()}
                >
                  {say("createCard")}
                </Button>
              </span>
            </>
          )
          : deleting
          ? (
            <>
              <span className="card-sheet-meta">
                {say("deleteCardAsk", { title: card!.title })}
              </span>
              <span className="card-sheet-end">
                <Button size="sm" variant="ghost" onClick={() => setDeleting(false)}>
                  {say("inUseKeep")}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  icon="trash"
                  loading={busy}
                  onClick={() => void remove()}
                >
                  {say("setupDelete")}
                </Button>
              </span>
            </>
          )
          : (
            <>
              <span className="card-sheet-meta">
                <span>
                  {say.nodes("madeBy", {
                    who: who(card!.by, team, me, names),
                    time: <Time at={card!.at} />,
                  })}
                </span>
                {card!.updated && card!.updatedBy
                  ? (
                    <span>
                      {say.nodes("changedBy", {
                        who: who(card!.updatedBy, team, me, names),
                        time: <Time at={card!.updated} />,
                      })}
                    </span>
                  )
                  : null}
              </span>
              {whole
                ? (
                  <span className="card-sheet-end">
                    <Button
                      size="sm"
                      variant="ghost"
                      icon="trash"
                      onClick={() => setDeleting(true)}
                    >
                      {say("setupDelete")}
                    </Button>
                  </span>
                )
                : null}
            </>
          )}
      </footer>
    </div>
  );
}

/** Who did something, as a sentence says it: "you", "North", "bob". */
function who(key: string | undefined, team: Team | undefined, me?: string, names?: Names): string {
  if (!key || key === "system") return say("theApp");
  if (key === `person:${me}`) return say("you");
  return someoneOf(key, team, undefined, names).name;
}
