/**
 * The form a routine is made and changed with: what it does (sends a
 * message, as the person, each time, to one of the agents answering in the
 * space; calls a tool one of them has; or runs another routine there), when
 * (the schedule picker, with what it says and its next runs, or what starts
 * it), where it posts (always the same chat, a new one each run: what those
 * are called, and how many that'd be, when it's a lot; or one for each
 * document that starts it), what it's called (from what
 * it sends, unless they say), and whether a new one that events start is on
 * at once. Where another feature says what starts it (`fixed`: a workflow's
 * column), the form doesn't ask, and offers what may be filled in (`parts`). Save sends only what changed; what's wrong is
 * said where it is.
 */
import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from "react";
import {
  Avatar,
  Button,
  Checkbox,
  Input,
  message,
  Select,
  Skeleton,
  Textarea,
} from "../../../../hosts/web/mod.ts";
import type { Routine, Starts } from "../../collections/routine.ts";
import { chatTitle, defaultChatName, nameFrom } from "../routines.ts";
import { oftenPerDay, type Schedule } from "../schedule.ts";
import { scheduleOf, SchedulePicker } from "./picker.tsx";
import { type Draft, givenOf, jsonOf, type Picking } from "./routines.ts";
import { say } from "./words.ts";
import type { Seen } from "../../../spaces/contract.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** An agent to pick: what it's called by, shown as, with its emoji. */
export type Pickable = { id: string; name: string; icon?: string };

/** A tool to pick, as `routine.tools` answers it. */
type Usable = {
  name: string;
  title?: string;
  description: string;
  input?: { properties?: Record<string, unknown>; required?: string[] };
};

/** A part of what starts a routine, as it's offered, and as it's written: `{card.title}`. */
export type Part = { name: string; part: string };

export function RoutineForm(
  { space, routine, several, was, when, fixed, parts, agents, others, starts, call, done, cancel }:
    {
      /** Where it's made, or its own place: a space; or the list of who sees it. */
      space: string | Seen;
      /** The routine being changed; none when it's new. */
      routine?: string;
      /** It runs in several spaces. */
      several?: boolean;
      was: Draft;
      when: Picking;
      /** What starts it is said already: it isn't asked. */
      fixed?: boolean;
      /** What may be filled in of what starts it, by name: put where they're writing. */
      parts?: Part[];
      /** The agents answering in the space. */
      agents: Pickable[];
      /** The space's other routines, which it may run. */
      others: Pick<Routine, "_id" | "name">[];
      /** The events that may start it. */
      starts: Starts[];
      call: Call;
      done(routine: string): void;
      cancel?(): void;
    },
): ReactNode {
  const id = useId();
  const [draft, setDraft] = useState(was);
  const [picking, setPicking] = useState(when);
  const [on, setOn] = useState(true);
  const asking = useRef<HTMLTextAreaElement>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const set = (patch: Partial<Draft>) => setDraft((now) => ({ ...now, ...patch }));
  const fresh = !routine;
  const schedule = scheduleOf(picking);
  const byEvent = picking.kind === "event";
  const tools = useTools(space, draft.does === "tool", byEvent, call);
  const given = inputOf(draft.input);
  const problems: Record<string, string> = {
    ...(draft.does === "ask"
      ? {
        ...(!draft.text.trim() ? { text: "Say what it should ask, each time." } : {}),
        ...(!(fresh ? agents.some((a) => a.id === draft.agent) : draft.agent)
          ? { agent: "Pick who it asks." }
          : {}),
      }
      : draft.does === "tool"
      ? {
        ...(!(fresh && tools ? tools.some((t) => t.name === draft.tool) : draft.tool)
          ? { tool: say("toolPick") }
          : {}),
        ...("problem" in given ? { input: given.problem } : {}),
      }
      : !(fresh ? others.some((r) => r._id === draft.routine) : draft.routine)
      ? { routine: say("routinePick") }
      : {}),
    ...("problem" in schedule ? { schedule: schedule.problem } : {}),
  };
  const shown = (field: string) => tried ? problems[field] : undefined;
  const valid = "problem" in schedule ? undefined : schedule as Schedule;
  // What a new chat each run comes to.
  const often = draft.post === "new" && valid ? oftenPerDay(valid) : undefined;
  // One chat for each document is for what starts it: on time, it's one chat again.
  const post = draft.post === "card" && !byEvent ? "same" : draft.post;
  const suggested = draft.does === "ask"
    ? draft.text
    : draft.does === "tool"
    ? tools?.find((t) => t.name === draft.tool)?.title ?? draft.tool
    : others.find((r) => r._id === draft.routine)?.name ?? "";
  const named = draft.name.trim() || nameFrom(suggested);
  const scheduleChanged = JSON.stringify(givenOf(picking)) !== JSON.stringify(givenOf(when));
  const changed: Record<string, unknown> = {
    ...(draft.name.trim() !== was.name.trim() && draft.name.trim()
      ? { name: draft.name.trim() }
      : {}),
    ...workChanged(draft, was, given),
    ...(post !== was.post ? { post } : {}),
    ...((draft.chatName ?? "").trim() !== (was.chatName ?? "").trim()
      ? { chatName: (draft.chatName ?? "").trim() }
      : {}),
    ...(scheduleChanged ? { schedule: givenOf(picking) } : {}),
  };

  const save = async () => {
    setTried(true);
    if (busy || Object.keys(problems).length) return;
    if (routine && !Object.keys(changed).length) return done(routine);
    setBusy(true);
    setError(undefined);
    try {
      const made = routine
        ? await call<{ routine: string }>("routine.update", { routine, ...changed })
        : await call<{ routine: string }>("routine.create", {
          in: space,
          ...(draft.name.trim() ? { name: draft.name.trim() } : draft.does === "ask" ? {} : {
            name: named,
          }),
          ...(draft.does === "routine" ? { routine: draft.routine } : workOf(draft, given)),
          schedule: givenOf(picking),
          post,
          ...(post !== "same" && draft.chatName?.trim() ? { chatName: draft.chatName.trim() } : {}),
          ...(byEvent && !on ? { paused: true } : {}),
        });
      done(made.routine);
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };

  return (
    <form
      className="routine-form"
      aria-label={fresh ? "A new routine" : `Change ${was.name}`}
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="routine-field">
        <span className="routine-label" id={`${id}-does`}>{say("does")}</span>
        <div className="picker-kinds" role="radiogroup" aria-labelledby={`${id}-does`}>
          {([["ask", "doesAsk"], ["tool", "doesTool"], ["routine", "doesRoutine"]] as const).map((
            [does, word],
          ) => (
            <button
              key={does}
              type="button"
              role="radio"
              className="picker-kind"
              aria-checked={draft.does === does}
              disabled={busy}
              onClick={() => set({ does })}
            >
              {say(word)}
            </button>
          ))}
        </div>
      </div>

      {draft.does === "ask"
        ? (
          <>
            <div className="routine-field">
              <label className="routine-label" htmlFor={`${id}-text`}>What it asks</label>
              <Textarea
                ref={asking}
                id={`${id}-text`}
                autoGrow
                autoFocus={fresh}
                rows={2}
                maxLength={8000}
                value={draft.text}
                disabled={busy}
                placeholder="What's new in our market today? Three short bullets, with sources."
                aria-describedby={`${id}-text-note`}
                aria-invalid={shown("text") ? true : undefined}
                onChange={(event) => set({ text: event.target.value })}
              />
              <p
                id={`${id}-text-note`}
                className={shown("text") ? "routine-error" : "routine-note"}
              >
                {shown("text") ?? "Sent as you, each time it runs, to the agent you pick."}
                {byEvent && !parts ? ` ${say("fills", { example: FILLS })}` : ""}
              </p>
              {parts
                ? <Parts parts={parts} into={asking} busy={busy} put={(text) => set({ text })} />
                : null}
            </div>

            <div className="routine-field">
              <span className="routine-label" id={`${id}-agent`}>Who it asks</span>
              {agents.length
                ? (
                  <div className="routine-agents" role="radiogroup" aria-labelledby={`${id}-agent`}>
                    {agents.map((a) => (
                      <button
                        key={a.id}
                        type="button"
                        role="radio"
                        className="routine-agent"
                        aria-checked={draft.agent === a.id}
                        disabled={busy}
                        onClick={() => set({ agent: a.id })}
                      >
                        <Avatar name={a.name} kind="agent" icon={a.icon} size={28} />
                        {a.name}
                        {a.name !== a.id ? <small>@{a.id}</small> : null}
                      </button>
                    ))}
                  </div>
                )
                : (
                  <p className="routine-note">
                    No agent answers in this space yet: add one first.
                  </p>
                )}
              {shown("agent") ? <p className="routine-error">{shown("agent")}</p> : null}
            </div>
          </>
        )
        : draft.does === "tool"
        ? (
          <ToolFields
            id={id}
            draft={draft}
            tools={tools}
            busy={busy}
            byEvent={byEvent}
            parts={parts}
            shown={shown}
            set={set}
          />
        )
        : (
          <div className="routine-field">
            <label className="routine-label" htmlFor={`${id}-routine`}>{say("routineLabel")}</label>
            {others.length
              ? (
                <Select
                  id={`${id}-routine`}
                  value={draft.routine}
                  disabled={busy}
                  onChange={(event) => set({ routine: event.target.value })}
                >
                  <option value="" disabled>{say("routinePick")}</option>
                  {others.map((r) => <option key={r._id} value={r._id}>{r.name}</option>)}
                </Select>
              )
              : <p className="routine-note">{say("routineNone")}</p>}
            {shown("routine") ? <p className="routine-error">{shown("routine")}</p> : null}
          </div>
        )}

      {fixed ? null : (
        <SchedulePicker
          value={picking}
          starts={starts}
          several={several}
          disabled={busy}
          onChange={(patch) => setPicking((now) => ({ ...now, ...patch }))}
        />
      )}

      {draft.does === "routine" ? null : (
        <div className="routine-field">
          <span className="routine-label" id={`${id}-post`}>Where it posts</span>
          <div className="routine-posts" role="radiogroup" aria-labelledby={`${id}-post`}>
            {([
              ["same", "Always the same chat", "Runs add to one chat, so it reads like a log."],
              [
                "new",
                "A new chat each run",
                "Each run is its own chat, to open and follow up later.",
              ],
              ...(byEvent ? [["card", say("postCard"), say("postCardNote")] as const] : []),
            ] as const).map(([value, title, note]) => (
              <label key={value} className="routine-post">
                <input
                  type="radio"
                  name={`${id}-post`}
                  value={value}
                  checked={post === value}
                  disabled={busy}
                  onChange={() => set({ post: value })}
                />
                <span>
                  <b>{title}</b>
                  <span>{note}</span>
                </span>
              </label>
            ))}
          </div>
          {often
            ? (
              <p className="routine-warning" role="status">
                That's about {often}{" "}
                new chats a day. For something this frequent, the same chat usually reads better.
              </p>
            )
            : null}
        </div>
      )}

      {post !== "same" && draft.does !== "routine"
        ? (
          <div className="routine-field">
            <label className="routine-label" htmlFor={`${id}-chat`}>What each chat is called</label>
            <Input
              id={`${id}-chat`}
              value={draft.chatName ?? ""}
              maxLength={120}
              disabled={busy}
              placeholder={valid ? defaultChatName(valid, post) : "{name} · {date}"}
              aria-describedby={`${id}-chat-note`}
              onChange={(event) => set({ chatName: event.target.value })}
            />
            <p id={`${id}-chat-note`} className="routine-note">
              {"{date}, {time}, {run} and {name} are filled in each run"}
              {valid
                ? (
                  <>
                    : “{chatTitle({
                      name: named,
                      chatName: draft.chatName,
                      schedule: valid,
                      post,
                    })}”.
                  </>
                )
                : "."} The agent can rename it for what it found.
            </p>
          </div>
        )
        : null}

      <div className="routine-field">
        <label className="routine-label" htmlFor={`${id}-name`}>Name</label>
        <Input
          id={`${id}-name`}
          value={draft.name}
          maxLength={80}
          disabled={busy}
          placeholder={suggested.trim() ? nameFrom(suggested) : "Morning briefing"}
          onChange={(event) => set({ name: event.target.value })}
        />
        <p className="routine-note">How it's listed, and how its messages are marked.</p>
      </div>

      {fresh && byEvent
        ? (
          <div className="routine-field">
            <Checkbox
              checked={on}
              disabled={busy}
              onChange={(event) => setOn(event.target.checked)}
              label={say("on")}
            />
            <p className="routine-note">{say(on ? "onNote" : "offNote")}</p>
          </div>
        )
        : null}

      <div className="routine-form-end">
        {error
          ? <p className="routine-error" role="alert">{error}</p>
          : tried && Object.keys(problems).length
          ? <p className="routine-error" role="alert">{Object.values(problems)[0]}</p>
          : <p className="routine-note" aria-live="polite" />}
        {cancel ? <Button onClick={cancel} disabled={busy}>Cancel</Button> : null}
        <Button
          type="submit"
          variant="primary"
          icon={fresh ? "plus" : "check"}
          loading={busy}
          disabled={!fresh && !Object.keys(changed).length}
        >
          {fresh ? "Create routine" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

/** A part of what starts a routine, as an example shows it. */
const FILLS = "{doc.title}";

/** What may be filled in, each put where they're writing (at the end, before they've begun). */
function Parts(
  { parts, into, busy, put }: {
    parts: Part[];
    into: RefObject<HTMLTextAreaElement | null>;
    busy: boolean;
    put(text: string): void;
  },
): ReactNode {
  return (
    <div className="routine-parts" role="group" aria-label={say("parts")}>
      <span className="routine-note">{say("parts")}</span>
      {parts.map(({ name, part }) => (
        <button
          key={part}
          type="button"
          className="picker-kind"
          title={part}
          disabled={busy}
          onClick={() => {
            const field = into.current;
            if (!field) return;
            const { value, selectionStart: from, selectionEnd: to } = field;
            put(`${value.slice(0, from)}${part}${value.slice(to)}`);
            field.focus();
            // Once it's drawn with it: the next words go after it.
            requestAnimationFrame(() =>
              field.setSelectionRange(from + part.length, from + part.length)
            );
          }}
        >
          {name}
        </button>
      ))}
    </div>
  );
}

/** A tool's input as it's typed, or what's wrong with it. */
function inputOf(typed: string): { input: Record<string, unknown> } | { problem: string } {
  try {
    return { input: jsonOf(typed, "toolInputWrong") ?? {} };
  } catch (error) {
    return { problem: (error as Error).message };
  }
}

/** What a message or a tool is, as the Actions take it. */
const workOf = (draft: Draft, given: ReturnType<typeof inputOf>) =>
  draft.does === "ask"
    ? { text: draft.text.trim(), agent: draft.agent }
    : { tool: { name: draft.tool, ...("input" in given ? given : {}) } };

/** What changed of what it does, as `routine.update` takes it. */
function workChanged(draft: Draft, was: Draft, given: ReturnType<typeof inputOf>) {
  const other = draft.does !== was.does;
  if (draft.does === "routine") {
    return other || draft.routine !== was.routine ? { runs: draft.routine } : {};
  }
  if (draft.does === "tool") {
    return other || draft.tool !== was.tool || draft.input.trim() !== was.input.trim()
      ? workOf(draft, given)
      : {};
  }
  return {
    ...(other || draft.text.trim() !== was.text.trim() ? { text: draft.text.trim() } : {}),
    ...(other || draft.agent !== was.agent ? { agent: draft.agent } : {}),
  };
}

/**
 * The tools a routine here may call, asked once they're wanted; undefined meanwhile. What an
 * event starts has fewer: none of the person's own apps.
 */
function useTools(
  space: string | Seen,
  wanted: boolean,
  event: boolean,
  call: Call,
): Usable[] | undefined {
  const [found, setFound] = useState<{ asked: string; tools: Usable[] }>();
  const asked = JSON.stringify([space, event]);
  const tools = found?.asked === asked ? found.tools : undefined;
  useEffect(() => {
    if (!wanted || tools) return;
    let gone = false;
    call<Usable[]>("routine.tools", { in: space, ...(event ? { event } : {}) }).then(
      (tools) => gone || setFound({ asked, tools }),
      () => gone || setFound({ asked, tools: [] }),
    );
    return () => {
      gone = true;
    };
  }, [asked, wanted, tools, call]);
  return tools;
}

/** The tool it calls, and what it's given, as JSON. */
function ToolFields(
  { id, draft, tools, busy, byEvent, parts, shown, set }: {
    id: string;
    draft: Draft;
    tools?: Usable[];
    busy: boolean;
    byEvent: boolean;
    parts?: Part[];
    shown(field: string): string | undefined;
    set(patch: Partial<Draft>): void;
  },
): ReactNode {
  const given = useRef<HTMLTextAreaElement>(null);
  if (!tools) return <Skeleton height={120} radius="lg" />;
  if (!tools.length) return <p className="routine-note">{say("toolNone")}</p>;
  const picked = tools.find((t) => t.name === draft.tool);
  const fields = Object.keys(picked?.input?.properties ?? {});
  return (
    <>
      <div className="routine-field">
        <label className="routine-label" htmlFor={`${id}-tool`}>{say("toolLabel")}</label>
        <Select
          id={`${id}-tool`}
          value={draft.tool}
          disabled={busy}
          onChange={(event) => set({ tool: event.target.value })}
        >
          <option value="" disabled>{say("toolPick")}</option>
          {tools.map((t) => <option key={t.name} value={t.name}>{t.title ?? t.name}</option>)}
        </Select>
        {picked ? <p className="routine-note">{picked.description}</p> : null}
        <p className={shown("tool") ? "routine-error" : "routine-note"}>
          {shown("tool") ?? say("toolNote")}
        </p>
      </div>
      <div className="routine-field">
        <label className="routine-label" htmlFor={`${id}-input`}>{say("toolInput")}</label>
        <Textarea
          ref={given}
          id={`${id}-input`}
          className="routine-json"
          autoGrow
          rows={3}
          spellCheck={false}
          value={draft.input}
          disabled={busy}
          aria-describedby={`${id}-input-note`}
          aria-invalid={shown("input") ? true : undefined}
          onChange={(event) => set({ input: event.target.value })}
        />
        <p id={`${id}-input-note`} className={shown("input") ? "routine-error" : "routine-note"}>
          {shown("input") ??
            (fields.length
              ? say("toolInputNote", { fields: fields.join(", ") })
              : say("toolInputNoFields"))}
          {byEvent && !parts ? ` ${say("fills", { example: FILLS })}` : ""}
        </p>
        {parts
          ? <Parts parts={parts} into={given} busy={busy} put={(input) => set({ input })} />
          : null}
      </div>
    </>
  );
}
