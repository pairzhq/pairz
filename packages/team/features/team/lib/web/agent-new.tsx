/**
 * Making an agent in a space, for those who manage it, or on the org's page, where who it works
 * for is said too: first what it should do, and the rest is drafted
 * (`Describe`); then one calm form (its fields: `AgentFields`), with what it
 * may start from (one of the app's agents, `from`: its words, model and tools
 * filled in). Made (`agent.create`), it works there, and says so, with
 * what's next: make it the default responder, open its page, or make another.
 */
import { type MouseEvent, type ReactNode, useId, useState } from "react";
import type { ViewContext } from "pairz";
import { Avatar, Button, Icon, message, Select } from "pairz/web";
import type { Agent } from "pairz/features/chat/contract";
import { AgentFields, type Draft } from "./agent-fields.tsx";
import { Describe, KindField, type KindOption } from "./agent-describe.tsx";
import { agentPath, handleOf, type Options, shownAs, usualTools } from "./agents.ts";
import { type Place, placeName } from "./places.ts";
import { ALL, GUESTS, ORG, type Seen } from "pairz/features/spaces/contract";
import { SeenPick, SeenTag } from "pairz/features/spaces/web";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What was made: its id, and how it shows. */
type MadeAgent = { id: string; name: string; icon?: string; seen: Seen };

/** A link in a dialog closes it as it's followed: the page it opens is behind. */
const leaving = (event: MouseEvent<HTMLElement>) => event.currentTarget.closest("dialog")?.close();

export function NewAgent(
  { space, known, options, ctx, from: first, onBack, kinds }: {
    space: Place;
    /** Kinds of work, where tiers give agents their models: one in place of a model. */
    kinds?: KindOption[];
    /** Every agent the person has met: the app's, to start from; and names taken. */
    known: Record<string, Agent>;
    options: Options;
    ctx: ViewContext<ReactNode>;
    /** One of the app's agents to start from. */
    from?: string;
    /** Back to the agents they know, when there are some to add. */
    onBack?(): void;
  },
): ReactNode {
  const id = useId();
  const call: Call = ctx.call;
  const org = space._id === ORG;
  const [seen, setSeen] = useState<Seen | undefined>(org ? undefined : [space._id]);
  const offered = options.tools.map((t) => t.name);
  const app = Object.entries(known).filter(([, agent]) => agent.from);
  const blank = (): Draft => ({
    name: "",
    icon: "",
    description: "",
    instructions: "",
    model: options.models[0] ?? "",
    tools: usualTools(known, offered),
  });
  const like = (base: string): Draft => {
    const agent = known[base];
    const model = typeof agent.model === "string" ? agent.model : undefined;
    return {
      name: "",
      icon: agent.icon ?? "",
      description: agent.description ?? "",
      instructions: agent.instructions,
      model: model && options.models.includes(model) ? model : options.models[0] ?? "",
      tools: (agent.tools ?? []).filter((tool) => offered.includes(tool)),
    };
  };
  const [from, setFrom] = useState(first && known[first]?.from ? first : "");
  const [draft, setDraft] = useState<Draft>(() => from ? like(from) : blank());
  const [kind, setKind] = useState(kinds?.[0]?.kind ?? "");
  // Described first, unless it starts from one of the app's agents.
  const [step, setStep] = useState<"describe" | "form">(from ? "form" : "describe");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [made, setMade] = useState<MadeAgent>();
  const name = draft.name.trim();
  const handle = name ? handleOf(name, (taken) => taken in known) : "";
  const where = placeName(space);

  if (step === "describe" && !made) {
    return (
      <Describe
        kinds={kinds}
        call={call}
        onSkip={() => setStep("form")}
        onDraft={(sketch) => {
          setDraft((now) => ({
            ...now,
            name: sketch.name,
            icon: sketch.icon,
            description: sketch.description,
            instructions: sketch.instructions,
          }));
          if (sketch.like) setKind(sketch.like);
          setStep("form");
        }}
      />
    );
  }

  if (made) {
    return (
      <Done
        made={made}
        space={space}
        ctx={ctx}
        again={() => {
          setMade(undefined);
          setFrom("");
          setDraft(blank());
          setSeen(org ? undefined : [space._id]);
          setStep("describe");
        }}
      />
    );
  }

  return (
    <form
      className="agent-new"
      aria-label={say("newAgentForm")}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!name || !seen || (!kinds?.length && !draft.model) || busy) return;
        setBusy(true);
        setError(undefined);
        try {
          const { agent } = await call<{ agent: string }>("agent.create", {
            in: seen,
            name,
            ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
            ...(draft.instructions.trim() ? { instructions: draft.instructions.trim() } : {}),
            ...(kinds?.length ? (kind ? { like: kind } : {}) : { model: draft.model }),
            tools: draft.tools,
            ...(draft.icon ? { icon: draft.icon } : {}),
            ...(from ? { from } : {}),
          });
          setMade({ id: agent, seen, ...shownAs(agent, { name, icon: draft.icon || undefined }) });
        } catch (e) {
          setError(message(e));
        } finally {
          setBusy(false);
        }
      }}
    >
      {onBack || app.length
        ? (
          <div className="agent-new-top">
            {onBack
              ? (
                <Button size="sm" variant="ghost" icon="chevron-left" onClick={onBack}>
                  {say("agentsYouKnow")}
                </Button>
              )
              : <span />}
            {app.length
              ? (
                <label className="agent-new-from">
                  <span>{say("startFrom")}</span>
                  <Select
                    size="sm"
                    value={from}
                    onChange={(event) => {
                      const next = event.target.value;
                      setFrom(next);
                      setDraft((now) => ({ ...(next ? like(next) : blank()), name: now.name }));
                    }}
                  >
                    <option value="">{say("startBlank")}</option>
                    {app.map(([key, agent]) => (
                      <option key={key} value={key}>{shownAs(key, agent).name}</option>
                    ))}
                  </Select>
                </label>
              )
              : null}
          </div>
        )
        : null}
      <AgentFields
        value={draft}
        onChange={(patch) => setDraft((now) => ({ ...now, ...patch }))}
        options={options}
        handle={handle}
        call={call}
        autoFocus
        model={kinds?.length
          ? <KindField kinds={kinds} value={kind} onChange={setKind} disabled={busy} />
          : undefined}
      />
      {org
        ? (
          <SeenPick
            ctx={ctx}
            on="agent"
            value={seen}
            start={[ALL, GUESTS]}
            guests={say("guestsAsk")}
            onChange={setSeen}
          />
        )
        : null}
      <div className="agent-new-end">
        <p id={`${id}-said`} className="agent-form-note" aria-live="polite">
          {error
            ? <span className="agent-error" role="alert">{error}</span>
            : org
            ? null
            : say("belongsHint", { place: where })}
        </p>
        <Button
          type="submit"
          variant="primary"
          icon="plus"
          loading={busy}
          disabled={!name || !seen || (!kinds?.length && !draft.model)}
          aria-describedby={`${id}-said`}
        >
          {name ? say("createNamed", { name }) : say("createAgent")}
        </Button>
      </div>
    </form>
  );
}

/** Made: what it is now, and what's next. */
function Done(
  { made, space, ctx, again }: {
    made: MadeAgent;
    space: Place;
    ctx: ViewContext<ReactNode>;
    again(): void;
  },
): ReactNode {
  const call: Call = ctx.call;
  const [answers, setAnswers] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const org = space._id === ORG;
  return (
    <div className="agent-made" role="status">
      <span className="agent-made-face">
        <Avatar name={made.name} kind="agent" icon={made.icon} size={48} />
        <span className="agent-made-check">
          <Icon name="check" size={12} />
        </span>
      </span>
      <div className="agent-made-text">
        <h3>
          {org
            ? say("isReady", { name: made.name })
            : say("worksNow", { name: made.name, place: placeName(space) })}
        </h3>
        {org ? <SeenTag ctx={ctx} value={made.seen} /> : null}
        <p>
          {error ?? say.nodes("askHandle", {
            handle: <b className="agent-handle">@{made.id}</b>,
          })}
        </p>
        <div className="agent-made-actions">
          {org && !made.seen.includes(ALL) ? null : (
            <Button
              size="sm"
              icon={answers ? "check" : "chat"}
              loading={busy}
              disabled={answers}
              onClick={async () => {
                setBusy(true);
                setError(undefined);
                try {
                  await call("space.agent", { space: space._id, agent: made.id });
                  setAnswers(true);
                } catch (e) {
                  setError(message(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              {answers ? say("responder") : say("makeAnswer")}
            </Button>
          )}
          <Button size="sm" href={agentPath(made.id)} onClick={leaving}>
            {say("openPage")}
          </Button>
          <Button size="sm" variant="ghost" icon="plus" onClick={again}>
            {say("makeAnother")}
          </Button>
        </div>
      </div>
    </div>
  );
}
