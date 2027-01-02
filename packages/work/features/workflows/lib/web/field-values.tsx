/**
 * A card's values for its workflow's own fields, in its sheet: a row each,
 * named, with what that field takes (a line to write in, a number, a day, a
 * choice, a box to tick, a link and the way to open it). Chosen, a value is
 * saved at once; typed, once you leave it or press Enter, and Escape puts it
 * back. What doesn't fit stays there, saying why. A choice taken off since
 * shows on the card that has it, as an old one.
 */
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import {
  Checkbox,
  Icon,
  IconButton,
  type IconName,
  Input,
  message,
  Select,
  Textarea,
} from "pairz/web";
import type { FieldType, FieldValue, WorkflowField } from "../../contract.ts";
import { isLink, kept, optionOf } from "../workflow-fields.ts";
import { Glyph } from "./glyphs.tsx";
import { valueShown } from "./shown.ts";
import { say } from "./words.ts";

/** Each type's mark. */
const MARKS: Record<Exclude<FieldType, "date">, IconName> = {
  text: "note",
  number: "hash",
  choice: "tags",
  checkbox: "check-circle",
  link: "globe",
  card: "file",
};

/** Saves a value (null clears it): rejects, in words, with what's wrong. */
type Save = (value: FieldValue | null) => Promise<void>;

type Of = { field: WorkflowField; value?: FieldValue; save: Save };

/** The rows, for the sheet's list of what a card holds (`<dl class="card-props">`). */
export function FieldValues(
  { fields, values, today, editable, first, onChange, cards }: {
    fields: WorkflowField[];
    values: Record<string, FieldValue>;
    today: string;
    editable: boolean;
    /** The workflow's first column: what's required is needed to leave it. */
    first: string;
    onChange(field: string, value: FieldValue | null): Promise<void>;
    /** What a card field shows and takes: cards it points to. */
    cards(field: WorkflowField): ReactNode;
  },
): ReactNode {
  return fields.map((field) => (
    <div key={field.id} className="card-field">
      <dt>
        {field.type === "date"
          ? <Glyph name="calendar" size={15} />
          : <Icon name={MARKS[field.type]} size={15} />}
        <span>
          {field.name}
          {field.required
            ? (
              <span className="card-field-needed" title={say("needed", { column: first })}>
                <span aria-hidden="true">*</span>
                <span className="board-sr">, {say("needed", { column: first })}</span>
              </span>
            )
            : null}
        </span>
      </dt>
      <dd>
        {field.type === "card" ? cards(field) : editable
          ? (
            <Control
              field={field}
              value={values[field.id]}
              save={(value) => onChange(field.id, value)}
            />
          )
          : <Read field={field} value={values[field.id]} today={today} />}
      </dd>
    </div>
  ));
}

/** A value for someone who can't change it: a link opens. */
function Read({ field, value, today }: Omit<Of, "save"> & { today: string }): ReactNode {
  if (value === undefined) return <span className="card-due-said">{say("noValue")}</span>;
  const shown = valueShown(field, value, today);
  return field.type === "link" && isLink(String(value))
    ? (
      <a className="card-field-link" href={String(value)} target="_blank" rel="noopener noreferrer">
        {shown}
      </a>
    )
    : <span className="card-field-read">{shown}</span>;
}

function Control(of: Of): ReactNode {
  switch (of.field.type) {
    case "choice":
    case "checkbox":
    case "date":
      return <Chosen {...of} />;
    default:
      return <Typed {...of} />;
  }
}

/** What's wrong with a value, under its control. */
const Wrong = ({ id, children }: { id: string; children?: string }) =>
  children ? <p id={id} role="alert" className="card-field-wrong">{children}</p> : null;

/** A choice, a box or a day: saved as it's chosen. */
function Chosen({ field, value, save }: Of): ReactNode {
  const id = useId();
  const [wrong, setWrong] = useState<string>();
  const choose = async (next: FieldValue | null) => {
    if (next === (value ?? null)) return;
    setWrong(undefined);
    await save(next).catch((e) => setWrong(message(e)));
  };
  const said = {
    "aria-label": field.name,
    ...(wrong ? { "aria-describedby": id, "aria-invalid": true as const } : {}),
  };
  if (field.type === "checkbox") {
    return (
      <>
        <Checkbox
          {...said}
          checked={value === true}
          onChange={(event) => void choose(event.target.checked)}
        />
        <Wrong id={id}>{wrong}</Wrong>
      </>
    );
  }
  if (field.type === "date") {
    return (
      <>
        <Input
          {...said}
          type="date"
          size="sm"
          className="card-field-day"
          value={value === undefined ? "" : String(value)}
          onChange={(event) => void choose(event.target.value || null)}
          end={value === undefined ? undefined : (
            <IconButton
              icon="close"
              label={say("clearValue", { name: field.name })}
              size="sm"
              onClick={() => void choose(null)}
            />
          )}
        />
        <Wrong id={id}>{wrong}</Wrong>
      </>
    );
  }
  const options = kept(field.options);
  const old = value !== undefined && !options.some((o) => o.id === value)
    ? optionOf(field, value)
    : undefined;
  return (
    <>
      <Select
        {...said}
        size="sm"
        placeholder={say("noValue")}
        value={value === undefined ? "" : String(value)}
        onChange={(event) => void choose(event.target.value || null)}
      >
        {options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        {old ? <option value={old.id}>{say("oldChoice", { name: old.name })}</option> : null}
      </Select>
      <Wrong id={id}>{wrong}</Wrong>
    </>
  );
}

/** A web address as people type one: `example.com` is `https://example.com`. */
const linkTyped = (text: string) => /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;

/** Text, a number or a link: saved when it's left, or with Enter. */
function Typed({ field, value, save }: Of): ReactNode {
  const id = useId();
  // What's typed and not saved yet; none, what the card has.
  const [typed, setTyped] = useState<string>();
  const [wrong, setWrong] = useState<string>();
  const saved = value === undefined ? "" : String(value);
  const back = () => {
    setTyped(undefined);
    setWrong(undefined);
  };
  const leave = async (control: HTMLInputElement | HTMLTextAreaElement) => {
    // Text that isn't a number reads as none at all in a number's field.
    if (control.validity?.badInput) return setWrong(say("notNumber"));
    if (typed === undefined) return setWrong(undefined);
    const text = typed.trim();
    const next = !text
      ? null
      : field.type === "number"
      ? Number(text)
      : field.type === "link"
      ? linkTyped(text)
      : text;
    if (next === (value ?? null)) return back();
    if (field.type === "link" && next !== null && !isLink(String(next))) {
      return setWrong(say("notLink"));
    }
    try {
      await save(next);
      back();
    } catch (e) {
      setWrong(message(e));
    }
  };
  const control = {
    "aria-label": field.name,
    ...(wrong ? { "aria-describedby": id, "aria-invalid": true as const } : {}),
    value: typed ?? saved,
    maxLength: 2000,
    onChange: (event: { target: { value: string } }) => setTyped(event.target.value),
    onBlur: (event: { currentTarget: HTMLInputElement | HTMLTextAreaElement }) =>
      void leave(event.currentTarget),
    onKeyDown: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (event.key === "Enter" && (field.type !== "text" || event.metaKey || event.ctrlKey)) {
        event.preventDefault();
        void leave(event.currentTarget);
      } else if (event.key === "Escape" && typed !== undefined) {
        event.preventDefault();
        event.stopPropagation();
        back();
      }
    },
  };
  return (
    <>
      {field.type === "text"
        ? <Textarea {...control} autoGrow rows={1} maxHeight={200} className="card-field-text" />
        : (
          <Input
            {...control}
            size="sm"
            className="card-field-input"
            {...(field.type === "number"
              ? { type: "number", step: "any" }
              : { type: "url", inputMode: "url", placeholder: "https://" })}
            end={field.type === "link" && typed === undefined && isLink(saved)
              ? (
                <IconButton
                  icon="external"
                  label={say("openLink", { name: field.name })}
                  size="sm"
                  href={saved}
                  target="_blank"
                  rel="noopener noreferrer"
                />
              )
              : undefined}
          />
        )}
      <Wrong id={id}>{wrong}</Wrong>
    </>
  );
}
