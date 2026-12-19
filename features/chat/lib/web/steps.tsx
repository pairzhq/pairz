/**
 * An agent's step: what it said first, if anything, then the tools it
 * called. A call whose tool has a View of its own (`shown`, from the
 * `toolViews` resource) shows as that View, in order; the others fold to a
 * line ("Used clock, roll_dice"), and open, each with what it was given and
 * what it returned.
 */
import type { ReactNode } from "react";
import { Card, Chip, Icon, Markdown, Spinner } from "../../../../hosts/web/mod.ts";
import type { Step } from "../types.ts";
import { say } from "./words.ts";
import { took, type Work } from "./work.ts";

type Call = { name: string; input?: Record<string, unknown> };

/** Whom a call sent a message to, if it sent one: one, or several. */
const sentTo = (c: Call): string[] | undefined => {
  if (c.name !== "send_message") return undefined;
  const to = c.input?.to;
  const names = (Array.isArray(to) ? to : [to]).filter((n): n is string =>
    typeof n === "string" && !!n
  );
  return names.length ? names : undefined;
};

/**
 * What calls did, in a few words: "Messaged Maya · Used clock, roll_dice";
 * running, "Using…". The viewer (`me`) is "you"; agents, as they're
 * `named`.
 */
export function did(
  calls: Call[],
  running = false,
  me?: string,
  named: (id: string) => string = (id) => id,
): ReactNode {
  const to = [...new Set(calls.flatMap((c) => sentTo(c) ?? []))]
    .map((name) => name === me ? say("you") : named(name));
  const used = [...new Set(calls.filter((c) => !sentTo(c)).map((c) => c.name))];
  return (
    <>
      {to.length
        ? (
          say.nodes(running ? "messaging" : "messaged", {
            names: <b className="step-who">{to.join(", ")}</b>,
          })
        )
        : null}
      {to.length && used.length ? " · " : null}
      {used.length
        ? (
          say.nodes(running ? "using" : "used", { names: <b>{used.join(", ")}</b> })
        )
        : null}
    </>
  );
}

const pretty = (value: unknown) => {
  if (typeof value !== "string") return JSON.stringify(value ?? {}, null, 2);
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
};

export function Steps(
  { calls, text, me, named, shown = [] }: {
    calls: Step[];
    text?: string;
    me?: string;
    /** How an agent messaged is named. */
    named?(id: string): string;
    /** Each call as its tool's View shows it, where it has one. */
    shown?: (ReactNode | undefined)[];
  },
): ReactNode {
  const own = calls.flatMap((c, i) => shown[i] === undefined ? [] : [{ c, view: shown[i] }]);
  const rest = calls.filter((_, i) => shown[i] === undefined);
  return (
    <div className="msg-step">
      {text ? <Markdown text={text} /> : null}
      {own.length
        ? <div className="step-shown">{own.map(({ c, view }) => <div key={c.id}>{view}</div>)}</div>
        : null}
      {rest.length ? <Calls calls={rest} me={me} named={named} /> : null}
    </div>
  );
}

/** Calls as data, folded to a line. */
function Calls(
  { calls, me, named }: { calls: Step[]; me?: string; named?(id: string): string },
): ReactNode {
  return (
    <details className="step">
      <Chip as="summary" variant="outline" icon="tool" className="step-summary">
        <span className="step-what">{did(calls, false, me, named)}</span>
        <span className="step-chevron">
          <Icon name="chevron" size={14} />
        </span>
      </Chip>
      <div className="step-calls">
        {calls.flatMap((c) => [c, ...(c.calls ?? []).map((i) => ({ ...i, via: c.name }))]).map((
          c: Step & { via?: string },
        ) => (
          <Card key={c.id} as="section" padding="none" className="step-call" aria-label={c.name}>
            <header>{c.via ? `${c.via} › ${c.name}` : c.name}</header>
            {c.input && Object.keys(c.input).length
              ? (
                <div className="step-io">
                  <span>{say("input")}</span>
                  <pre>{pretty(c.input)}</pre>
                </div>
              )
              : null}
            <div className="step-io">
              <span>{say("result")}</span>
              <pre>{pretty(c.output)}</pre>
            </div>
          </Card>
        ))}
      </div>
    </details>
  );
}

/**
 * A turn's steps, folded to one line: "Show work (6 steps, 40 s)" over its
 * answer; while it goes on, "Working… (step 4)"; stopped or failed before
 * answering, "Work (4 steps, 1 min)". Opened, each step as it always showed.
 */
export function WorkFold(
  { work, me, named, shown }: {
    work: Work;
    me?: string;
    named?(id: string): string;
    /**
     * Each step's calls as their tools' Views show them, where they have one, by step (as
     * `work.steps`): shown by the message's View in its body, not here.
     */
    shown: (ReactNode | undefined)[][];
  },
): ReactNode {
  const count = work.steps.length;
  const said = work.running
    ? say("workingStep", { count })
    : say(work.answered ? "showWork" : "workSteps", { count, took: took(work.ms) });
  return (
    <details className="work" data-running={work.running || undefined}>
      <Chip as="summary" variant="outline" icon="tool" className="step-summary work-summary">
        {work.running ? <Spinner size={13} className="live-spinner" /> : null}
        <span className="step-what">{said}</span>
        <span className="step-chevron">
          <Icon name="chevron" size={14} />
        </span>
      </Chip>
      <div className="work-steps">
        {work.steps.map((m, i) => (
          <Steps
            key={m._id}
            calls={m.toolCalls as Step[]}
            text={m.text}
            me={me}
            named={named}
            shown={shown[i]}
          />
        ))}
      </div>
    </details>
  );
}
