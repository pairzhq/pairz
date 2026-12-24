/**
 * The fields a board's cards have, as its editors set them: each one's name,
 * what it holds, whether a card needs it to leave the first column, and a
 * choice's options; added, moved, taken off and brought back. A list of what
 * will be (`FieldsEditor`), part of making a board, and a sheet of its own
 * for one there is (`FieldsSheet`), which changes nothing until it's saved.
 */
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Icon,
  IconButton,
  Input,
  message,
  Notice,
  RowsEditor,
  Select,
} from "pairz/web";
import type { Board, BoardField, FieldType } from "../../contract.ts";
import { kept, MOST_FIELDS, MOST_OPTIONS, onBoard } from "../board-fields.ts";
import { Sheet } from "./card-sheet.tsx";
import { Glyph } from "./glyphs.tsx";
import { useBoardUpdate } from "./update-board.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** A field, or a choice's option, while it's edited: with an id once the board has it. */
type OptionDraft = { key: string; id?: string; name: string };
export type FieldDraft = OptionDraft & {
  type: FieldType;
  required: boolean;
  options: OptionDraft[];
};

const newKey = () => crypto.randomUUID();
const newOption = (): OptionDraft => ({ key: newKey(), name: "" });

const draftOf = (field: BoardField): FieldDraft => ({
  key: field.id,
  id: field.id,
  name: field.name,
  type: field.type,
  required: !!field.required,
  options: kept(field.options).map((o) => ({ key: o.id, id: o.id, name: o.name })),
});

/** Those written in: a row left as it was added isn't a field, nor an empty line an option. */
const written = (drafts: FieldDraft[]) =>
  drafts.filter((d) => d.id || d.name.trim() || named(d.options).length)
    .map((d) => ({ ...d, options: named(d.options) }));
const named = (options: OptionDraft[]) => options.filter((o) => o.name.trim());

/** What a field still lacks, in words. */
const lacks = (draft: FieldDraft) =>
  !draft.name.trim()
    ? say("nameNeeded")
    : draft.type === "choice" && !named(draft.options).length
    ? say("optionNeeded")
    : undefined;

/** Whether what's written can be saved. */
export const complete = (drafts: FieldDraft[]) => !written(drafts).some(lacks);

/** The fields of a board that's being made, as `board.create` takes them. */
export const toCreate = (drafts: FieldDraft[]) =>
  written(drafts).map(({ name, type, required, options }) => ({
    name,
    type,
    ...(required ? { required } : {}),
    ...(type === "choice" ? { options: options.map((o) => o.name) } : {}),
  }));

/** …and of one there is, as `board.update` does. */
const toUpdate = (drafts: FieldDraft[]) =>
  written(drafts).map(({ id, name, type, required, options }) => ({
    ...(id ? { id } : {}),
    name,
    type,
    required,
    ...(type === "choice"
      ? { options: options.map((o) => ({ ...(o.id ? { id: o.id } : {}), name: o.name })) }
      : {}),
  }));

const TYPES: FieldType[] = ["text", "number", "date", "choice", "checkbox", "link"];

/** The list: a row for each field, and one more to add. `tried`: say what each still lacks. */
export function FieldsEditor(
  { fields, onChange, column, tried }: {
    fields: FieldDraft[];
    onChange(fields: FieldDraft[]): void;
    /** The board's first column, once it has one: what's required is needed to leave it. */
    column?: string;
    tried?: boolean;
  },
): ReactNode {
  const swap = (index: number, by: number) => {
    const next = [...fields];
    const [moved] = next.splice(index, 1);
    next.splice(index + by, 0, moved);
    onChange(next);
  };
  return (
    <RowsEditor
      className="board-fields"
      label={say("fields")}
      rows={fields}
      onChange={onChange}
      make={(): FieldDraft => ({
        key: newKey(),
        name: "",
        type: "text",
        required: false,
        options: [newOption()],
      })}
      max={MOST_FIELDS}
      addLabel={say("addField")}
      rowKey={(field) => field.key}
      rowLabel={(_, i) => say("fieldNumber", { n: i + 1 })}
      removeLabel={(field) => say("takeOff", { name: field.name.trim() || say("thisField") })}
      error={(field) => tried && written([field]).length ? lacks(field) : undefined}
      render={(field, i, set) => {
        const name = field.name.trim() || say("thisField");
        return (
          <div className="board-field">
            <div className="board-field-head">
              <Input
                size="sm"
                className="board-field-name"
                aria-label={say("fieldName")}
                placeholder={say("fieldNamePlaceholder")}
                maxLength={60}
                value={field.name}
                onChange={(event) => set({ ...field, name: event.target.value })}
                // Enter here isn't yet a yes to the whole form.
                onKeyDown={(event) => event.key === "Enter" && event.preventDefault()}
              />
              <Select
                size="sm"
                aria-label={say("fieldHolds")}
                value={field.type}
                onChange={(event) => set({ ...field, type: event.target.value as FieldType })}
              >
                {TYPES.map((type) => <option key={type} value={type}>{say(type)}</option>)}
              </Select>
              <span className="board-field-moves">
                <IconButton
                  icon={<Icon name="chevron-down" size={15} className="board-field-up" />}
                  label={say("moveUp", { name })}
                  size="sm"
                  disabled={i === 0}
                  onClick={() => swap(i, -1)}
                />
                <IconButton
                  icon="chevron-down"
                  label={say("moveDown", { name })}
                  size="sm"
                  disabled={i === fields.length - 1}
                  onClick={() => swap(i, 1)}
                />
              </span>
            </div>
            {field.type === "choice"
              ? (
                <Options
                  options={field.options}
                  onChange={(options) => set({ ...field, options })}
                />
              )
              : null}
            <Checkbox
              label={column ? say("fieldRequired", { column }) : say("fieldRequiredFirst")}
              checked={field.required}
              onChange={(event) => set({ ...field, required: event.target.checked })}
            />
          </div>
        );
      }}
    />
  );
}

/** A choice's options: a line each; Enter goes on to the next. */
function Options(
  { options, onChange }: { options: OptionDraft[]; onChange(options: OptionDraft[]): void },
): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const focus = (index: number) =>
    requestAnimationFrame(() => box.current?.querySelectorAll("input")[index]?.focus());
  const add = (index: number) => {
    if (options.length >= MOST_OPTIONS) return;
    onChange(options.toSpliced(index, 0, newOption()));
    focus(index);
  };
  return (
    <div className="board-field-options" role="group" aria-label={say("options")} ref={box}>
      {options.map((option, i) => (
        <Input
          key={option.key}
          size="sm"
          aria-label={say("optionNumber", { n: i + 1 })}
          placeholder={say("optionNumber", { n: i + 1 })}
          maxLength={60}
          value={option.name}
          onChange={(event) =>
            onChange(options.with(i, { ...option, name: event.target.value }))}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault();
            add(i + 1);
          }}
          end={
            <IconButton
              icon="close"
              size="sm"
              label={say("takeOff", { name: option.name.trim() || say("thisOption") })}
              onClick={() => {
                onChange(options.toSpliced(i, 1));
                focus(Math.max(0, i - 1));
              }}
            />
          }
        />
      ))}
      <Button
        size="sm"
        variant="ghost"
        icon="plus"
        disabled={options.length >= MOST_OPTIONS}
        onClick={() => add(options.length)}
      >
        {say("addOption")}
      </Button>
    </div>
  );
}

/** A board's fields, set in a sheet: saved together, or not at all. */
export function FieldsSheet(
  { board, onClose, call }: { board: Board; onClose(): void; call: Call },
): ReactNode {
  // As they were when it opened: what someone else adds meanwhile is kept.
  const [before] = useState(() => new Set((board.fields ?? []).map((f) => f.id)));
  const [fields, setFields] = useState(() => onBoard(board).map(draftOf));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [asking, update] = useBoardUpdate(board._id, call);
  const off = (board.fields ?? []).filter((f) =>
    before.has(f.id) && !fields.some((d) => d.id === f.id)
  );
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (busy || !complete(fields)) return;
    setBusy(true);
    setError(undefined);
    const since = onBoard(board).filter((f) => !before.has(f.id)).map(draftOf);
    try {
      if (await update({ fields: toUpdate([...fields, ...since]) })) return onClose();
    } catch (e) {
      setError(message(e));
    }
    setBusy(false);
  };
  return (
    <Sheet open onClose={onClose} label={say("fieldsOf", { board: board.name })}>
      <form className="card-sheet" onSubmit={(event) => void save(event)}>
        <header className="card-sheet-head">
          <span className="card-sheet-where">
            <Glyph name="board" size={15} />
            {say("fieldsOf", { board: board.name })}
          </span>
          <span className="card-sheet-head-end">
            <IconButton icon="close" label={say("close")} size="sm" onClick={onClose} />
          </span>
        </header>
        <div className="card-sheet-body">
          <p className="card-sheet-say">{say("fieldsAbout")}</p>
          <FieldsEditor
            fields={fields}
            onChange={setFields}
            column={board.columns[0]?.name}
            tried={tried}
          />
          {off.length
            ? (
              <section className="board-fields-off" aria-label={say("takenOff")}>
                <h3>{say("takenOff")}</h3>
                <p>{say("takenOffAbout")}</p>
                <ul>
                  {off.map((field) => (
                    <li key={field.id}>
                      <Button
                        size="sm"
                        icon="restore"
                        onClick={() => setFields([...fields, draftOf(field)])}
                      >
                        {say("bringBack", { name: field.name })}
                      </Button>
                    </li>
                  ))}
                </ul>
              </section>
            )
            : null}
          {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
        </div>
        <footer className="card-sheet-foot">
          <span className="card-sheet-end">
            <Button variant="ghost" onClick={onClose}>{say("cancel")}</Button>
            <Button type="submit" variant="primary" loading={busy}>{say("save")}</Button>
          </span>
        </footer>
      </form>
      {asking}
    </Sheet>
  );
}
