/**
 * The fields a workflow's cards have, as its editors set them: each one's name,
 * what it holds, whether a card needs it to leave the first column, a
 * choice's options, and which cards a card field points to; added, moved, taken
 * off and brought back. A list of what will be (`FieldsEditor`), part of making
 * a workflow, and of the Setup of one there is (`FieldsSetup`), which changes
 * nothing until it's saved.
 */
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  Chip,
  Icon,
  IconButton,
  Input,
  message,
  Notice,
  RowsEditor,
  Select,
} from "pairz/web";
import type { FieldType, Workflow, WorkflowField } from "../../contract.ts";
import { kept, onWorkflow } from "../workflow-fields.ts";
import { useWorkflowUpdate } from "./update-workflow.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** A field, or a choice's option, while it's edited: with an id once the workflow has it. */
type OptionDraft = { key: string; id?: string; name: string };
export type FieldDraft = OptionDraft & {
  type: FieldType;
  required: boolean;
  options: OptionDraft[];
  /** A card field's: whether it points to several, and the only workflow it does, when one is said. */
  many: boolean;
  workflow: string;
};

const newKey = () => crypto.randomUUID();
const newOption = (): OptionDraft => ({ key: newKey(), name: "" });

const draftOf = (field: WorkflowField): FieldDraft => ({
  key: field.id,
  id: field.id,
  name: field.name,
  type: field.type,
  required: !!field.required,
  options: kept(field.options).map((o) => ({ key: o.id, id: o.id, name: o.name })),
  many: !!field.many,
  workflow: field.workflow ?? "",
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

/** The fields of a workflow that's being made, as `workflow.create` takes them. */
export const toCreate = (drafts: FieldDraft[]) =>
  written(drafts).map(({ name, type, required, options, many, workflow }) => ({
    name,
    type,
    ...(required ? { required } : {}),
    ...(type === "choice" ? { options: options.map((o) => o.name) } : {}),
    ...(type === "card" && many ? { many } : {}),
    ...(type === "card" && workflow ? { workflow } : {}),
  }));

/** …and of one there is, as `workflow.update` does. */
const toUpdate = (drafts: FieldDraft[]) =>
  written(drafts).map(({ id, name, type, required, options, many, workflow }) => ({
    ...(id ? { id } : {}),
    name,
    type,
    required,
    ...(type === "choice"
      ? { options: options.map((o) => ({ ...(o.id ? { id: o.id } : {}), name: o.name })) }
      : {}),
    ...(type === "card" ? { many, workflow: workflow || null } : {}),
  }));

const TYPES: FieldType[] = ["text", "number", "date", "choice", "checkbox", "link", "card"];

/** The list: a row for each field, and one more to add. `tried`: say what each still lacks. */
export function FieldsEditor(
  { fields, onChange, column, workflows = [], tried }: {
    fields: FieldDraft[];
    onChange(fields: FieldDraft[]): void;
    /** The workflow's first column, once it has one: what's required is needed to leave it. */
    column?: string;
    /** The workflows a card field may be kept to. */
    workflows?: Pick<Workflow, "_id" | "name">[];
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
        many: false,
        workflow: "",
      })}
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
            {field.type === "card"
              ? (
                <div className="board-field-cards">
                  <Select
                    size="sm"
                    aria-label={say("cardsOf")}
                    value={field.workflow}
                    onChange={(event) => set({ ...field, workflow: event.target.value })}
                  >
                    <option value="">{say("cardsOfAny")}</option>
                    {workflows.map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
                    {field.workflow && !workflows.some((w) => w._id === field.workflow)
                      ? <option value={field.workflow}>{say("unseenWorkflow")}</option>
                      : null}
                  </Select>
                  <Checkbox
                    label={say("fieldMany")}
                    checked={field.many}
                    onChange={(event) => set({ ...field, many: event.target.checked })}
                  />
                </div>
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
          onChange={(event) => onChange(options.with(i, { ...option, name: event.target.value }))}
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
      <Button size="sm" variant="ghost" icon="plus" onClick={() => add(options.length)}>
        {say("addOption")}
      </Button>
    </div>
  );
}

/** A workflow's fields, in its Setup: saved together, or not at all; `can`: who may change them. */
export function FieldsSetup(
  { workflow, workflows, can, call }: {
    workflow: Workflow;
    workflows: Pick<Workflow, "_id" | "name">[];
    can: boolean;
    call: Call;
  },
): ReactNode {
  const kinds = JSON.stringify(workflow.fields ?? []);
  const [draft, setDraft] = useState<{ of: string; fields: FieldDraft[] }>();
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [asking, update] = useWorkflowUpdate(workflow._id, call);
  const now = onWorkflow(workflow);
  const fields = draft?.fields ?? now.map(draftOf);
  // As they were when it was begun: what someone else adds meanwhile is kept.
  const before = new Set(
    (draft ? JSON.parse(draft.of) as WorkflowField[] : workflow.fields ?? []).map((f) => f.id),
  );
  const change = (next: FieldDraft[]) => setDraft({ of: draft?.of ?? kinds, fields: next });
  const clear = () => {
    setDraft(undefined);
    setTried(false);
    setError(undefined);
  };
  if (!can) {
    return now.length
      ? (
        <ul className="board-setup-fields">
          {now.map((field) => (
            <li key={field.id}>
              <Chip>{field.name}: {say(field.many ? "cards" : field.type)}</Chip>
            </li>
          ))}
        </ul>
      )
      : <p className="board-setup-quiet">{say("noFields")}</p>;
  }
  const off = (workflow.fields ?? []).filter((f) =>
    before.has(f.id) && !fields.some((d) => d.id === f.id)
  );
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (busy || !complete(fields)) return;
    setBusy(true);
    setError(undefined);
    const since = now.filter((f) => !before.has(f.id)).map(draftOf);
    try {
      if (await update({ fields: toUpdate([...fields, ...since]) })) clear();
    } catch (e) {
      setError(message(e));
    }
    setBusy(false);
  };
  return (
    <form onSubmit={(event) => void save(event)} className="board-setup-form">
      <FieldsEditor
        fields={fields}
        onChange={change}
        column={workflow.columns[0]?.name}
        workflows={workflows}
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
                    onClick={() => change([...fields, draftOf(field)])}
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
      {draft
        ? (
          <div className="board-setup-save">
            <Button variant="ghost" size="sm" onClick={clear}>{say("cancel")}</Button>
            <Button type="submit" variant="primary" size="sm" loading={busy}>{say("save")}</Button>
          </div>
        )
        : null}
      {asking}
    </form>
  );
}
