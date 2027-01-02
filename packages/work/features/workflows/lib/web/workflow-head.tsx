/**
 * A workflow's head, as its page and a space's tab show it: its name, renamed
 * in place by who sets it up; its description, written in place; its menu (rename,
 * describe, Setup, add a column, archive or restore, delete, after a question that says its cards go too). And a new workflow, in a
 * small form: its name, what it's for, any fields of its own, and, made on the org's page, which
 * spaces use it.
 */
import { type ReactNode, useEffect, useRef, useState } from "react";
import type { ViewContext } from "pairz";
import { Button, go, InlineEdit, Input, Kbd, type MenuItem, message, Textarea } from "pairz/web";
import { ALL, type Seen } from "pairz/features/spaces/contract";
import { SeenPick } from "pairz/features/spaces/web";
import type { Workflow } from "../../contract.ts";
import { setupPath, workflowPath, workflowsTab } from "../../contract.ts";
import { MOD, Sheet, SheetHead } from "./card-sheet.tsx";
import { complete, type FieldDraft, FieldsEditor, toCreate } from "./fields-editor.tsx";
import { Glyph } from "./glyphs.tsx";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** A workflow's name: a button that turns into a field, for editors. */
export function WorkflowName(
  { workflow, can, renaming, onRenaming, call }: {
    workflow: Workflow;
    can: boolean;
    renaming: boolean;
    onRenaming(on: boolean): void;
    call: Call;
  },
): ReactNode {
  if (renaming) {
    return (
      <InlineEdit
        label="The workflow's name"
        value={workflow.name}
        maxLength={80}
        save={(name) => call("workflow.update", { workflow: workflow._id, name })}
        done={() => onRenaming(false)}
      />
    );
  }
  if (!can) return <>{workflow.name}</>;
  return (
    <button
      type="button"
      className="board-name"
      title="Rename"
      onClick={() => onRenaming(true)}
    >
      {workflow.name}
    </button>
  );
}

/** What a workflow is for: a line or two, written in place by editors. */
export function WorkflowAbout(
  { workflow, can, writing, onWriting, call }: {
    workflow: Workflow;
    can: boolean;
    writing: boolean;
    onWriting(on: boolean): void;
    call: Call;
  },
): ReactNode {
  const [text, setText] = useState(workflow.description ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const field = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (writing) {
      setText(workflow.description ?? "");
      requestAnimationFrame(() => field.current?.focus());
    }
  }, [writing]);
  if (writing) {
    const save = async () => {
      setBusy(true);
      setError(undefined);
      try {
        await call("workflow.update", { workflow: workflow._id, description: text.trim() || null });
        onWriting(false);
      } catch (e) {
        setError(message(e));
      } finally {
        setBusy(false);
      }
    };
    return (
      <span className="board-about-edit">
        <Textarea
          ref={field}
          autoGrow
          rows={2}
          maxLength={2000}
          aria-label="What the workflow is for"
          placeholder="What this workflow is for, and what done looks like"
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              void save();
            } else if (event.key === "Escape") {
              event.preventDefault();
              onWriting(false);
            }
          }}
        />
        {error ? <span role="alert" className="board-error">{error}</span> : null}
        <span className="board-about-edit-end">
          <span className="board-quick-hint board-grow">
            <Kbd>{MOD}</Kbd>
            <Kbd>Enter</Kbd> saves
          </span>
          <Button size="sm" variant="ghost" onClick={() => onWriting(false)}>Cancel</Button>
          <Button size="sm" variant="primary" loading={busy} onClick={() => void save()}>
            Save
          </Button>
        </span>
      </span>
    );
  }
  if (!workflow.description && !can) return null;
  if (!can) return <span className="board-about">{workflow.description}</span>;
  return (
    <button
      type="button"
      className="board-about"
      data-empty={!workflow.description || undefined}
      onClick={() => onWriting(true)}
    >
      {workflow.description || "Add a description: what this workflow is for"}
    </button>
  );
}

/** A workflow's menu: what an editor does with it, and opening its page from elsewhere. */
export function workflowMenu(
  {
    workflow,
    can,
    inline,
    onRename,
    onDescribe,
    place,
    onAddColumn,
    onDelete,
    onNewWorkflow,
    call,
  }: {
    workflow: Workflow;
    /** Whether they may set it up. */
    can: boolean;
    /** Shown in a tab or a side panel: it offers the workflow's page, and may make another. */
    inline?: boolean;
    onRename(): void;
    onDescribe(): void;
    /** Where it's seen from: a space, or the org (`*`). */
    place: string;
    onAddColumn(): void;
    onDelete(): void;
    onNewWorkflow?(): void;
    call: Call;
  },
): (MenuItem | "separator")[] {
  return [
    ...(inline
      ? [{
        label: "Open its page",
        icon: "external" as const,
        href: workflowPath(workflow._id, place),
      }]
      : []),
    { label: say("setup"), icon: "settings" as const, href: setupPath(workflow._id, place) },
    ...(onNewWorkflow
      ? [{ label: "New workflow…", icon: "plus" as const, onSelect: onNewWorkflow }]
      : []),
    ...(can
      ? [
        { label: "Rename", icon: "pencil" as const, onSelect: onRename },
        {
          label: workflow.description ? "Edit the description" : "Add a description",
          icon: "note" as const,
          onSelect: onDescribe,
        },
        { label: "Add a column", icon: "plus" as const, onSelect: onAddColumn },
        "separator" as const,
        workflow.archived
          ? {
            label: "Restore",
            icon: "restore" as const,
            onSelect: () =>
              void call("workflow.update", { workflow: workflow._id, archived: false }),
          }
          : {
            label: "Archive",
            icon: "archive" as const,
            onSelect: () =>
              void call("workflow.update", { workflow: workflow._id, archived: true }),
          },
        {
          label: "Delete workflow…",
          icon: "trash" as const,
          tone: "destructive" as const,
          onSelect: onDelete,
        },
      ]
      : []),
  ];
}

/** Deleting a workflow, once its editor has read that its cards go too. */
export function DeleteWorkflow(
  { workflow, cards, others, onClose, call, after }: {
    workflow: Workflow;
    /** How many cards it has: "12", or "50+" with older ones not shown. */
    cards: string;
    /** Whether other spaces may have cards in it, not counted. */
    others: boolean;
    onClose(): void;
    call: Call;
    /** Where to go once it's gone. */
    after?: string;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Sheet open onClose={onClose} label={`Delete ${workflow.name}`}>
      <div className="card-sheet">
        <SheetHead close={onClose}>
          <Glyph name="board" size={15} />
          Delete “{workflow.name}”?
        </SheetHead>
        <div className="card-sheet-body">
          <p className="card-sheet-say">
            {others
              ? `Every card in it goes with it: the ${cards} you see here, and other spaces'.`
              : cards !== "0"
              ? `Its ${cards} card${cards === "1" ? "" : "s"} go with it, for everyone who sees it.`
              : "It has no cards."}{" "}
            It can't be brought back. Conversations that mention it keep what they said.
          </p>
          {error ? <p role="alert" className="card-sheet-error">{error}</p> : null}
        </div>
        <footer className="card-sheet-foot">
          <span className="card-sheet-end">
            <Button variant="ghost" onClick={onClose}>Keep it</Button>
            <Button
              variant="destructive"
              icon="trash"
              loading={busy}
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                try {
                  await call("workflow.delete", { workflow: workflow._id });
                  onClose();
                  if (after) go(after);
                } catch (e) {
                  setError(message(e));
                  setBusy(false);
                }
              }}
            >
              Delete workflow
            </Button>
          </span>
        </footer>
      </div>
    </Sheet>
  );
}

/** A new workflow in a space: its name, what it's for, and its cards' own fields; then it opens. */
export function NewWorkflow(
  { ctx, space, where, onClose, call, open = true }: {
    ctx: ViewContext<ReactNode>;
    /** Where it's made: a space, or the org (`*`), where they say which spaces use it. */
    space: string;
    /** The space's name, as it's shown. */
    where: string;
    onClose(): void;
    call: Call;
    /** Whether it goes to the workflow once made (else it shows where it is). */
    open?: boolean;
  },
): ReactNode {
  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const [fields, setFields] = useState<FieldDraft[]>([]);
  const org = space === ALL;
  const [seen, setSeen] = useState<Seen | undefined>(org ? undefined : [space]);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const named = useRef<HTMLInputElement>(null);
  // Past the sheet's own first focus (its close button): the name.
  useEffect(() => void requestAnimationFrame(() => named.current?.focus()), []);
  const make = async () => {
    setTried(true);
    if (!name.trim() || !seen || busy || !complete(fields)) return;
    setBusy(true);
    setError(undefined);
    const own = toCreate(fields);
    try {
      const { workflow } = await call<{ workflow: string }>("workflow.create", {
        in: org ? seen : space,
        name: name.trim(),
        ...(about.trim() ? { description: about.trim() } : {}),
        ...(own.length ? { fields: own } : {}),
      });
      onClose();
      if (open) go(workflowPath(workflow, space));
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  const title = org ? say("newWorkflow") : say("newWorkflowIn", { space: where });
  return (
    <Sheet open onClose={onClose} label={title}>
      <form
        className="card-sheet"
        onSubmit={(event) => {
          event.preventDefault();
          void make();
        }}
      >
        <SheetHead close={onClose}>
          <Glyph name="board" size={15} />
          {title}
        </SheetHead>
        <div className="card-sheet-body">
          <Input
            ref={named}
            maxLength={80}
            placeholder="Launch plan"
            aria-label="The workflow's name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <Textarea
            autoGrow
            rows={2}
            maxLength={2000}
            placeholder="What it's for, and what done looks like (optional)"
            aria-label="What the workflow is for"
            value={about}
            onChange={(event) => setAbout(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                void make();
              }
            }}
          />
          <p className="board-quick-hint card-sheet-say">
            It starts with Backlog, To do, Doing, Blocked, In review and Done; change them anytime.
          </p>
          <section className="board-new-fields" aria-labelledby="board-new-fields">
            <h3 id="board-new-fields">{say("fields")}</h3>
            <p className="board-quick-hint card-sheet-say">{say("fieldsAbout")}</p>
            <FieldsEditor fields={fields} onChange={setFields} tried={tried} />
          </section>
          {org
            ? (
              <SeenPick
                ctx={ctx}
                on="workflow"
                {...(seen ? { value: seen } : {})}
                onChange={setSeen}
                note={say("newSeenAbout")}
              />
            )
            : null}
          {error ? <p role="alert" className="card-sheet-error">{error}</p> : null}
        </div>
        <footer className="card-sheet-foot">
          <span className="card-sheet-end">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button type="submit" variant="primary" loading={busy} disabled={!name.trim() || !seen}>
              Make the workflow
            </Button>
          </span>
        </footer>
      </form>
    </Sheet>
  );
}

export { workflowsTab };
