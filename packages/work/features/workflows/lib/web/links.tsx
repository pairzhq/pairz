/**
 * What a card points to, and what points to it. In its sheet, a card field has
 * the cards it points to, each opening, and "Find a card": every card the
 * person sees, in any workflow, found by the words of its title, the latest
 * first. Under what the card says, the cards that point to it. One they can't
 * see is there, and nothing more is said of it. Both are Views of their own
 * (kinds `card.links` and `card.find`), read as a sheet shows them.
 */
import { type ReactNode, useDeferredValue, useState } from "react";
import type { ViewContext } from "pairz";
import { Button, Icon, IconButton, Input, message, Popover, Spinner, useOutputs } from "pairz/web";
import { ALL, sees } from "pairz/features/spaces/contract";
import { SeenTag } from "pairz/features/spaces/web";
import type { LinkedCard, Links, WorkflowField } from "../../contract.ts";
import { workflowPath } from "../../contract.ts";
import { LATEST_LINKS } from "../linked.ts";
import { StageMark } from "./glyphs.tsx";
import { down } from "./pickers.tsx";
import { say } from "./words.ts";

export const cardLinksView = (
  item: { _id?: string },
  ctx: ViewContext<ReactNode>,
): Links | undefined =>
  ctx.db.collection("card").query<Links>("links", {
    card: item._id ?? "",
    ...(ctx.hints.latest ? { latest: ctx.hints.latest } : {}),
  }).value;

export const cardFindView = (
  _: unknown,
  ctx: ViewContext<ReactNode>,
): LinkedCard[] | undefined => {
  const { typed, workflow, not } = ctx.hints as Record<string, string | undefined>;
  return ctx.db.collection("card").query<LinkedCard[]>("find", {
    ...(typed ? { typed } : {}),
    ...(workflow ? { workflow } : {}),
    ...(not ? { not } : {}),
  }).value;
};

/** A card's links, read while its sheet is open; none for one being made. */
export function useLinks(card: string | undefined, latest?: number): Links | undefined {
  const { values: [links] } = useOutputs(
    card
      ? [{ kind: "card.links", item: { _id: card }, hints: { ...(latest ? { latest } : {}) } }]
      : [],
  );
  return links as Links | undefined;
}

/** Where a linked card opens: on its board, as the person's space sees it, when it does. */
const pathOf = (card: LinkedCard, place: string) =>
  workflowPath(
    card.workflow._id,
    place !== ALL && sees(card.own, place) ? place : undefined,
    card._id,
  );

/** A card pointed to: its title, which opens it, and where it stands; or that there's one. */
function Linked(
  { card, place, end }: { card?: LinkedCard; place: string; end?: ReactNode },
): ReactNode {
  return (
    <span className="card-linked" data-unseen={card ? undefined : ""}>
      {card
        ? (
          <>
            <StageMark stage={card.column.stage} size={13} />
            <a href={pathOf(card, place)}>{card.title}</a>
            <span className="card-linked-at">{card.workflow.name} · {card.column.name}</span>
          </>
        )
        : <span>{say("unseenCard")}</span>}
      {end}
    </span>
  );
}

/** A card field in a card's sheet: what it points to, and, for who may change it, others to find. */
export function CardsField(
  { field, links, place, card, editable, save }: {
    field: WorkflowField;
    /** What it points to now, in order. */
    links: Links["to"];
    place: string;
    /** The card it's on, once made: never one it could point to. */
    card?: string;
    editable: boolean;
    /** The whole list it's to point to: cards, or the links there already, by their ids. */
    save(ids: string[], added?: LinkedCard): Promise<void>;
  },
): ReactNode {
  const [wrong, setWrong] = useState<string>();
  const change = async (ids: string[], added?: LinkedCard) => {
    setWrong(undefined);
    await save(ids, added).catch((e) => setWrong(message(e)));
  };
  const kept = links.map((link) => link._id);
  if (!links.length && !editable) return <span className="card-due-said">{say("noValue")}</span>;
  return (
    <span className="card-links">
      {links.map((link) => (
        <Linked
          key={link._id}
          card={link.card}
          place={place}
          end={editable
            ? (
              <IconButton
                icon="close"
                size="sm"
                label={say("takeOff", { name: link.card?.title ?? say("unseenCard") })}
                onClick={() => void change(kept.filter((id) => id !== link._id))}
              />
            )
            : undefined}
        />
      ))}
      {editable && (field.many || !links.length)
        ? (
          <FindCard
            field={field}
            not={card}
            taken={links.flatMap((link) => link.card?._id ?? [])}
            onPick={(found) => void change([...kept, found._id], found)}
          />
        )
        : null}
      {wrong ? <span role="alert" className="card-field-wrong">{wrong}</span> : null}
    </span>
  );
}

/** "Find a card": a popover with what's typed, and the cards whose titles have it. */
function FindCard(
  { field, not, taken, onPick }: {
    field: WorkflowField;
    not?: string;
    taken: string[];
    onPick(card: LinkedCard): void;
  },
): ReactNode {
  return (
    <Popover
      label={say("findCardFor", { name: field.name })}
      width={380}
      trigger={(props) => (
        <button type="button" className="card-prop" data-empty {...props}>
          <Icon name="plus" size={14} />
          <span>{say("findCard")}</span>
        </button>
      )}
    >
      {(close, open) =>
        open
          ? (
            <Found
              field={field}
              not={not}
              taken={taken}
              onPick={(card) => {
                onPick(card);
                close();
              }}
            />
          )
          : null}
    </Popover>
  );
}

function Found(
  { field, not, taken, onPick }: {
    field: WorkflowField;
    not?: string;
    taken: string[];
    onPick(card: LinkedCard): void;
  },
): ReactNode {
  const [typed, setTyped] = useState("");
  const asked = useDeferredValue(typed.trim());
  const { values: [cards] } = useOutputs([{
    kind: "card.find",
    hints: {
      ...(asked ? { typed: asked } : {}),
      ...(field.workflow ? { workflow: field.workflow } : {}),
      ...(not ? { not } : {}),
    },
  }]) as { values: (LinkedCard[] | undefined)[] };
  const shown = cards?.filter((card) => !taken.includes(card._id));
  return (
    <div className="card-find">
      <div className="board-options-search">
        <Input
          size="sm"
          icon="search"
          placeholder={say("findCard")}
          aria-label={say("findCard")}
          autoFocus
          value={typed}
          data-popover-item
          autoComplete="off"
          onChange={(event) => setTyped(event.target.value)}
          onKeyDown={down}
        />
      </div>
      <div className="board-options" role="group" aria-label={say("findCard")}>
        {shown?.map((card) => (
          <button
            key={card._id}
            type="button"
            className="board-option"
            data-popover-item
            onClick={() => onPick(card)}
          >
            <StageMark stage={card.column.stage} />
            <span className="board-option-text">
              <span>{card.title}</span>
              <span className="board-option-note">{card.workflow.name} · {card.column.name}</span>
            </span>
          </button>
        ))}
        {shown && !shown.length
          ? <p className="board-option-none">{say(asked ? "foundNone" : "noCards")}</p>
          : null}
        {shown ? null : (
          <p className="board-option-none">
            <Spinner size={14} />
          </p>
        )}
      </div>
    </div>
  );
}

/** The cards that point to this one, the latest first; older ones as asked. Nothing when none does. */
export function LinkedFrom(
  { ctx, links, place, onOlder }: {
    ctx: ViewContext<ReactNode>;
    links: Links;
    place: string;
    onOlder(): void;
  },
): ReactNode {
  if (!links.from.length) return null;
  const unseen = links.from.filter((link) => !link.card).length;
  return (
    <section className="card-from" aria-labelledby="card-from-title">
      <h3 id="card-from-title">{say("linkedFrom")}</h3>
      <ul>
        {links.from.map((link) =>
          link.card
            ? (
              <li key={link._id}>
                <Linked
                  card={link.card}
                  place={place}
                  end={
                    <>
                      {link.field
                        ? (
                          <span className="card-linked-at">
                            {say("asTheir", { field: link.field })}
                          </span>
                        )
                        : null}
                      <SeenTag
                        ctx={ctx}
                        value={link.card.own}
                        here={place}
                        told={link.card.workflow.spaces}
                      />
                    </>
                  }
                />
              </li>
            )
            : null
        )}
        {unseen
          ? (
            <li>
              <span className="card-linked" data-unseen="">
                {say("unseenCards", { count: unseen })}
              </span>
            </li>
          )
          : null}
      </ul>
      {links.more
        ? <Button size="sm" variant="ghost" onClick={onOlder}>{say("showOlder")}</Button>
        : null}
    </section>
  );
}

/** How many more of what points to a card are shown each time older ones are asked for. */
export const MORE_LINKS = LATEST_LINKS;
