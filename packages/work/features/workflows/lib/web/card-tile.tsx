/**
 * A card on the board: its labels, its title, up to two of the workflow's own
 * fields, whose it is when that's not where it's seen from, when it's due (an overdue one says so, unless it's done), a mark
 * when it has a description, and who owns it (a person's initial, an
 * agent's emoji). It opens its details; it drags by pointer (a mouse at
 * once, a finger after a short press); with the keyboard, Space picks it up and the arrows move it.
 * Its menu: open it, move it (to a column, the top, the bottom), take it, delete it.
 */
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { Avatar, Icon, Menu, type MenuItem, Tooltip } from "pairz/web";
import type { Card, Links, WorkflowField } from "../../contract.ts";
import { Glyph } from "./glyphs.tsx";
import { dueShown, hueOf, onTile, says, type Someone } from "./shown.ts";
import { say } from "./words.ts";

export function CardTile(
  {
    card,
    fields,
    links,
    seen,
    done,
    today,
    owner,
    lifted,
    held,
    busy,
    menu,
    describedBy,
    onOpen,
    onPress,
    onKeys,
  }: {
    card: Card;
    /** The workflow's own fields. */
    fields: WorkflowField[];
    /** What it points to. */
    links?: Links["to"];
    /** Whose it is, where that's not the place it's seen from. */
    seen?: ReactNode;
    /** In a column of finished work: a past due date isn't overdue there. */
    done: boolean;
    today: string;
    owner?: Someone;
    /** Being dragged: the slot shows where it goes, so it hides here. */
    lifted?: boolean;
    /** Picked up with the keyboard. */
    held?: boolean;
    busy?: boolean;
    menu?: (MenuItem | "separator")[];
    describedBy?: string;
    onOpen(): void;
    onPress?(event: PointerEvent<HTMLElement>): void;
    onKeys?(event: KeyboardEvent<HTMLElement>): void;
  },
): ReactNode {
  const values = onTile(fields, card, today, links);
  const due = card.due ? dueShown(card.due, today, done) : undefined;
  return (
    <li
      className="board-card"
      data-card={card._id}
      data-lifted={lifted || undefined}
      data-held={held || undefined}
      data-busy={busy || undefined}
      onPointerDown={onPress}
    >
      <button
        type="button"
        className="board-card-open"
        id={`card-${card._id}`}
        aria-describedby={describedBy}
        aria-pressed={held ? true : undefined}
        onClick={onOpen}
        onKeyDown={onKeys}
      >
        {card.labels?.length
          ? (
            <span className="board-card-labels">
              {card.labels.map((label) => (
                <span key={label} className="board-label" data-hue={hueOf(label)}>
                  <span>{label}</span>
                </span>
              ))}
            </span>
          )
          : null}
        <span className="board-card-title">{card.title}</span>
        {values.length
          ? (
            <span className="board-card-fields">
              {values.map(({ field, text }) => (
                <span key={field.id} className="board-card-field">
                  <span>{field.name}</span>
                  <span className="board-sr">:</span>
                  {field.type === "checkbox"
                    ? (
                      <>
                        <Icon name="check" size={13} />
                        <span className="board-sr">{text}.</span>
                      </>
                    )
                    : <b>{text}</b>}
                </span>
              ))}
            </span>
          )
          : null}
        {due || says(card) || owner || seen
          ? (
            <span className="board-card-meta">
              {seen}
              {due
                ? (
                  <span className="board-due" data-tone={due.tone} title={due.title}>
                    <Glyph name="calendar" size={12} />
                    {due.text}
                    <span className="board-sr">, {due.title}</span>
                  </span>
                )
                : null}
              {says(card)
                ? (
                  <span className="board-card-mark" title={say("described")}>
                    <Glyph name="lines" size={14} />
                    <span className="board-sr">{say("described")}.</span>
                  </span>
                )
                : null}
              {owner
                ? (
                  <span className="board-card-who">
                    <Tooltip text={owner.name} describe={false}>
                      <Avatar
                        name={owner.name}
                        tint={owner.tint}
                        kind={owner.kind}
                        icon={owner.icon}
                        size={22}
                        title={owner.name}
                      />
                    </Tooltip>
                    <span className="board-sr">{say("ownedBy", { name: owner.name })}</span>
                  </span>
                )
                : null}
            </span>
          )
          : null}
      </button>
      {menu
        ? (
          <span className="board-card-menu" data-no-drag>
            <Menu label={say("more", { name: card.title })} align="end" size="sm" items={menu} />
          </span>
        )
        : null}
    </li>
  );
}
