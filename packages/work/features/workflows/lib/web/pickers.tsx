/**
 * Choosing on a board, in popovers: whom a card goes to (the space's people
 * and agents, found as you type), its labels (the workflow's, or a new one),
 * and what the workflow is filtered by (owners, labels: several at once). Each
 * list is a popover's items: arrows move, Enter chooses, Escape closes.
 */
import { Fragment, type ReactNode, useState } from "react";
import { Avatar, Icon, Input, Popover, type PopoverTrigger } from "pairz/web";
import { fold } from "../columns.ts";
import { hueOf, type Someone } from "./shown.ts";
import { say } from "./words.ts";

/** An option's face: a person's initial, an agent's emoji, or nobody's dashed ring. */
export function Face({ someone, size = 24 }: { someone?: Someone; size?: number }): ReactNode {
  if (!someone) {
    return (
      <span className="board-unassigned" style={{ width: size, height: size }} aria-hidden="true">
        <Icon name="person" size={Math.round(size * 0.55)} />
      </span>
    );
  }
  const { name, tint, kind, icon } = someone;
  return <Avatar name={name} tint={tint} kind={kind} icon={icon} size={size} />;
}

/** What's typed to find an option of a popover's: the arrow down goes to the first; Enter does `enter`, if given. */
export function Search(
  { label, typed, type, enter, ...rest }: {
    label: string;
    typed: string;
    type(text: string): void;
    enter?: () => void;
    autoFocus?: boolean;
    maxLength?: number;
  },
): ReactNode {
  return (
    <div className="board-options-search">
      <Input
        size="sm"
        icon="search"
        placeholder={label}
        aria-label={label}
        value={typed}
        data-popover-item
        autoComplete="off"
        onChange={(event) => type(event.target.value)}
        onKeyDown={(event) => {
          const act = event.key === "Enter"
            ? enter
            : event.key === "ArrowDown"
            ? () =>
              event.currentTarget.closest("[popover]")?.querySelector<HTMLElement>(
                "[data-popover-item]:not(input)",
              )?.focus()
            : undefined;
          if (!act) return;
          event.preventDefault();
          act();
        }}
        {...rest}
      />
    </div>
  );
}

/** Whether someone fits what's typed: their name, their note (an email), their key. */
const fits = (someone: Someone, typed: string) =>
  fold(`${someone.name} ${someone.note ?? ""} ${someone.key}`).includes(fold(typed));

/** Whom a card goes to: one of the space's people or agents, or nobody. */
export function AssigneePicker(
  { people, value, onChange, trigger, label = say("owner") }: {
    people: Someone[];
    value?: string;
    onChange(key: string | null): void;
    trigger(props: PopoverTrigger): ReactNode;
    label?: string;
  },
): ReactNode {
  const [typed, setTyped] = useState("");
  const shown = people.filter((p) => fits(p, typed));
  const humans = shown.filter((p) => p.kind === "person");
  const agents = shown.filter((p) => p.kind === "agent");
  const option = (someone: Someone | undefined, close: () => void) => (
    <button
      key={someone?.key ?? "nobody"}
      type="button"
      role="menuitemradio"
      aria-checked={(someone?.key ?? undefined) === value}
      className="board-option"
      data-popover-item
      onClick={() => {
        onChange(someone?.key ?? null);
        close();
      }}
    >
      <Face someone={someone} />
      <span className="board-option-text">
        <span>{someone?.name ?? say("nobody")}</span>
        {someone?.note && someone.note !== someone.name
          ? <span className="board-option-note">{someone.note}</span>
          : null}
      </span>
      <Icon name="check" size={16} className="board-option-check" />
    </button>
  );
  return (
    <Popover label={label} trigger={trigger} width={300}>
      {(close) => (
        <div role="menu" aria-label={label}>
          <Search label={say("findHere")} typed={typed} type={setTyped} />
          <div className="board-options">
            {typed ? null : option(undefined, close)}
            {humans.length ? <p className="board-options-head">{say("people")}</p> : null}
            {humans.map((p) => option(p, close))}
            {agents.length ? <p className="board-options-head">{say("agents")}</p> : null}
            {agents.map((p) => option(p, close))}
            {!shown.length
              ? <p className="board-option-none">{say("nobodyCalled", { name: typed })}</p>
              : null}
          </div>
        </div>
      )}
    </Popover>
  );
}

/** A card's labels: the workflow's to choose from, or a new one typed. */
export function LabelPicker(
  { known, value, onChange, trigger }: {
    /** The workflow's labels, most used first. */
    known: string[];
    value: string[];
    onChange(labels: string[]): void;
    trigger(props: PopoverTrigger): ReactNode;
  },
): ReactNode {
  const [typed, setTyped] = useState("");
  const has = (label: string) => value.some((v) => fold(v) === fold(label));
  const toggle = (label: string) =>
    onChange(has(label) ? value.filter((v) => fold(v) !== fold(label)) : [...value, label]);
  const all = [...value, ...known.filter((k) => !value.some((v) => fold(v) === fold(k)))];
  const shown = all.filter((l) => fold(l).includes(fold(typed)));
  const fresh = typed.trim() && !all.some((l) => fold(l) === fold(typed.trim()))
    ? typed.trim().slice(0, 32)
    : undefined;
  const make = (label: string) => {
    toggle(label);
    setTyped("");
  };
  return (
    <Popover label={say("labels")} trigger={trigger} width={280}>
      <div role="menu" aria-label={say("labels")}>
        <Search
          label={say("findOrMake")}
          typed={typed}
          type={setTyped}
          maxLength={32}
          enter={fresh || shown[0] ? () => make(fresh ?? shown[0]) : undefined}
        />
        <div className="board-options">
          {shown.map((label) => (
            <button
              key={label}
              type="button"
              role="menuitemcheckbox"
              aria-checked={has(label)}
              className="board-option"
              data-popover-item
              onClick={() => toggle(label)}
            >
              <span className="board-label" data-hue={hueOf(label)}>
                <span>{label}</span>
              </span>
              <span className="board-option-text" />
              <Icon name="check" size={16} className="board-option-check" />
            </button>
          ))}
          {fresh
            ? (
              <button
                type="button"
                role="menuitem"
                className="board-option"
                data-popover-item
                onClick={() => make(fresh)}
              >
                <Icon name="plus" size={16} />
                <span className="board-option-text">
                  <span>{say("makeLabel", { name: fresh })}</span>
                </span>
              </button>
            )
            : null}
          {!shown.length && !fresh ? <p className="board-option-none">{say("typeLabel")}</p> : null}
        </div>
      </div>
    </Popover>
  );
}

/**
 * Several of a list at once (a filter's owners or labels), each with how many cards have it; under
 * their groups' names, when they have them (the options of each of the workflow's fields).
 */
export function ManyPicker<T extends string>(
  { label, options, value, onChange, trigger, search }: {
    label: string;
    options: { value: T; label: string; leading?: ReactNode; count?: number; group?: string }[];
    value: T[];
    onChange(value: T[]): void;
    trigger(props: PopoverTrigger): ReactNode;
    /** A field to narrow a long list. */
    search?: string;
  },
): ReactNode {
  const [typed, setTyped] = useState("");
  const shown = options.filter((o) => fold(`${o.group ?? ""} ${o.label}`).includes(fold(typed)));
  return (
    <Popover label={label} trigger={trigger} width={280}>
      <div role="menu" aria-label={label}>
        {search ? <Search label={search} typed={typed} type={setTyped} /> : null}
        <div className="board-options">
          {shown.map((o, i) => {
            const on = value.includes(o.value);
            const item = (
              <button
                key={o.value}
                type="button"
                role="menuitemcheckbox"
                aria-checked={on}
                aria-label={o.group ? `${o.group}: ${o.label}` : undefined}
                className="board-option"
                data-popover-item
                onClick={() =>
                  onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
              >
                {o.leading}
                <span className="board-option-text">
                  <span>{o.label}</span>
                </span>
                {o.count !== undefined
                  ? <span className="board-option-count">{o.count}</span>
                  : null}
                <Icon name="check" size={16} className="board-option-check" />
              </button>
            );
            if (!o.group || o.group === shown[i - 1]?.group) return item;
            return (
              <Fragment key={o.value}>
                <p className="board-options-head">{o.group}</p>
                {item}
              </Fragment>
            );
          })}
          {!shown.length ? <p className="board-option-none">{say("noMatches")}</p> : null}
        </div>
      </div>
    </Popover>
  );
}
