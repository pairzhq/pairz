/**
 * An agent's page (kind `agent`, at `/agent/<id>`): who it is (its emoji,
 * its name and what it's called by, what it does), where it works (its list:
 * spaces' `SeenBy`, and where it's the default responder), and what it's told:
 * its instructions, model and tools. "Ask" starts a chat where it works,
 * `@name` ready. Those who manage every space it works in change it in place
 * (`?edit=1` opens it so) and delete it, after a question that says it leaves
 * them all. The app's agents, and those of all spaces, are the org's owners'
 * and admins': one of the app's becomes the org's version of it, its model
 * still the tier's, and as the app has it again on a press; anyone else
 * reads it, and a space's manager starts a new agent from one. Its menu adds
 * it to another space they manage, and makes it the default responder where
 * the person is. Other front ends show more of it under what it's told
 * (`agentPanels`: the integrations it may use).
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "pairz";
import {
  Avatar,
  Badge,
  Button,
  Card,
  DetailList,
  Dialog,
  EmptyState,
  go,
  Icon,
  IconButton,
  LazyView,
  LongText,
  Menu,
  type MenuItem,
  message,
  Notice,
  openPalette,
  Page,
  Skeleton,
  Title,
} from "pairz/web";
import type { Agent, Team } from "pairz/features/chat/contract";
import { joining, ORG, type Seen } from "pairz/features/spaces/contract";
import { SeenBy } from "pairz/features/spaces/web";
import { AgentFields, type Draft } from "./agent-fields.tsx";
import type { AgentPanel } from "../../contract.ts";
import { KindField, type KindOption } from "./agent-describe.tsx";
import { spaceStep } from "./agent-steps.tsx";
import { agentPath, listed, type Options, shownAs } from "./agents.ts";
import {
  changes as mayChange,
  type Everywhere,
  joins,
  managed,
  manages,
  type Place,
  placeName,
  worksIn,
} from "./places.ts";
import { placePath } from "pairz/features/spaces/contract";
import STYLE from "./style.css.ts";
import { sayText } from "pairz/web/words";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export const agentView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = item._id ?? "";
  const here = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  const roster = ctx.db.collection("thread").query<Team>("agents", {
    ...(here ? { in: here } : {}),
    names: [id],
  }).value;
  const places = ctx.db.collection("space").query<Place[]>("reached", {}).value;
  const options = ctx.db.collection("agent").query<Options>("options", {}).value;
  const seeing = ctx.db.collection("space").query<Everywhere>("seeing", {}).value;
  // Kinds of work, where tiers give agents their models (their front end says so: `agentKinds`).
  const kindsAsked = !!(ctx.resources.agentKinds as { query?: string } | undefined)?.query;
  const tiers = kindsAsked
    ? ctx.db.collection("modelChoice").query<
      { kinds: { kind: string; title: string; agents: { name: string }[] }[] }
    >("offered", {}).value
    : undefined;
  const style = <style href="team-web" precedence="pairz">{STYLE}</style>;
  if (!roster || !places || !options || !seeing || (kindsAsked && !tiers)) {
    return (
      <Page
        title={<Skeleton width={200} height={30} />}
        leading={<Skeleton width={52} height={52} />}
      >
        {style}
        <div className="agent-page" aria-busy="true">
          <Skeleton height={64} radius="xl" />
          <Skeleton height={160} radius="xl" />
        </div>
      </Page>
    );
  }
  const agent = roster.agents[id];
  if (!agent) {
    return (
      <div className="agent-missing">
        {style}
        <Title text={say("noSuchAgentTitle")} />
        <EmptyState
          icon="bot"
          heading="h1"
          title={say("noSuchAgent")}
          action={<Button variant="primary" icon="compose" href="/">{say("goHome")}</Button>}
        >
          {say("noSuchAgentBody")}
        </EmptyState>
      </div>
    );
  }
  const query = (ctx.hints.query ?? {}) as Record<string, string>;
  return (
    <>
      {style}
      <AgentPage
        key={id}
        id={id}
        agent={agent}
        here={places.find((p) => p._id === here)}
        answers={!!here && roster.here.includes(id) && roster.default.includes(id)}
        places={places}
        all={seeing.all}
        options={options}
        kinds={tiers?.kinds.map((k) => ({
          kind: k.kind,
          title: sayText(k.title),
          agents: k.agents.map((a) => a.name),
        }))}
        editing={query.edit === "1"}
        panels={panelsOf(ctx.resources.agentPanels)}
        ctx={ctx}
      />
    </>
  );
};

/** The Views an `agentPanels` resource draws on an agent's page, in order. */
const panelsOf = (given: unknown) =>
  Object.entries((given ?? {}) as Record<string, AgentPanel | null>)
    .flatMap(([key, panel]) => panel?.view ? [{ ...panel, key }] : [])
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key));

function AgentPage(
  { id, agent, here, answers, places, all, options, kinds, editing: asked, panels, ctx }: {
    id: string;
    agent: Agent;
    /** The space the person is in. */
    here?: Place;
    /** Whether it's the default responder there. */
    answers: boolean;
    places: Place[];
    /** Whether the person says what all spaces see: who runs the org. */
    all: boolean;
    options: Options;
    /** Kinds of work, where tiers give agents their models. */
    kinds?: KindOption[];
    /** The address asks for it changed (`?edit=1`). */
    editing: boolean;
    /** What other front ends show of it (`agentPanels`). */
    panels: (AgentPanel & { key: string })[];
    ctx: ViewContext<ReactNode>;
  },
): ReactNode {
  const { name, icon } = shownAs(id, agent);
  const call: Call = ctx.call;
  const list: Seen = agent.in ?? [];
  // One of the app's, as it is or as the org changed it: its model is the tier's.
  const app = !!agent.from;
  // The org's: the app's agents, and those of all spaces.
  const team = app || list.includes(ORG);
  const edits = mayChange(agent, places, all);
  const [editing, setEditing] = useState(asked && edits);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string>();
  const working = places.filter((p) => worksIn(agent, p));
  // Where it was chosen to answer by default, and does.
  const responds = working.filter((place) => place.agent === id && !place.archived);
  const mine = managed(places);
  const elsewhere = joins(agent, places, all) ? mine.filter((p) => !worksIn(agent, p)) : [];
  const worksHere = !!here && worksIn(agent, here);
  // Back to the space the person is in, if it works there; else to one it works in, or the org.
  const back = worksHere ? here : team ? undefined : working[0];
  const backTo = back
    ? { href: placePath(back._id, "members"), label: placeName(back) }
    : team
    ? { href: placePath(ORG, "members"), label: say("orgsAgents") }
    : undefined;
  // Where asking it starts a chat: here if it works here, else where it does.
  const ask = worksHere && !here.archived ? here : working.find((place) => !place.archived);
  const askAt = (place: Place) =>
    `/?in=${encodeURIComponent(place._id)}&to=${encodeURIComponent(id)}`;
  const done = () => {
    setEditing(false);
    if (asked) go(agentPath(id));
  };
  const addStep = () =>
    openPalette(spaceStep({
      title: say("addToTitle", { name }),
      note: say("addToNote"),
      places: elsewhere,
      pick: (place) => call("seen.set", { on: "agent", id, in: joining(list, place._id) }),
    }));
  const fromStep = () =>
    openPalette(spaceStep({
      title: say("newLikeTitle", { name }),
      note: say("newLikeNote"),
      places: mine,
      pick: (place, palette) =>
        palette.dialog({
          title: say("newAgentIn", { place: placeName(place) }),
          description: say("startingFrom", { name }),
          view: "agent.add",
          item: { _id: place._id },
          hints: { in: place._id, mode: "new", from: id },
        }),
    }));
  const more: (MenuItem | "separator")[] = [
    ...(worksHere && !answers && manages(here)
      ? [{
        label: say("makeAnswerIn", { place: placeName(here) }),
        icon: "chat" as const,
        onSelect: () =>
          void call("space.agent", { space: here._id, agent: id }).catch((e) =>
            setError(message(e))
          ),
      }]
      : []),
    ...(elsewhere.length
      ? [{ label: say("addToSpaceMenu"), icon: "plus" as const, onSelect: addStep }]
      : []),
    ...(app && mine.length
      ? [{ label: say("startFromIt"), icon: "sparkles" as const, onSelect: fromStep }]
      : []),
    ...(edits && agent.from === "changed"
      ? [{
        label: say("backToApps"),
        icon: "restore" as const,
        onSelect: () => void call("agent.reset", { agent: id }).catch((e) => setError(message(e))),
      }]
      : []),
    ...(edits && (!app || list.length)
      ? [
        "separator" as const,
        {
          label: app ? say("takeOutMenu") : say("deleteMenu", { name }),
          icon: "trash" as const,
          tone: "destructive" as const,
          onSelect: () => setDeleting(true),
        },
      ]
      : []),
  ];
  return (
    <Page
      className="agent-page-frame"
      leading={<Avatar name={name} kind="agent" icon={icon} size={52} className="agent-mark" />}
      title={name}
      back={backTo}
      badges={
        <>
          <Badge variant="outline" className="agent-page-handle">@{id}</Badge>
          {app ? <Badge>{say("partOfApp")}</Badge> : null}
          {agent.from === "changed" ? <Badge tone="primary">{say("changedForOrg")}</Badge> : null}
          {agent.outside ? <Badge tone="warning">{say("fromOutside")}</Badge> : null}
          {answers && here ? <Badge tone="success">{say("responderHere")}</Badge> : null}
        </>
      }
      description={agent.description && sayText(agent.description)}
      actions={editing ? null : (
        <>
          {ask
            ? (
              <>
                <Button variant="primary" icon="chat" href={askAt(ask)} className="agent-wide">
                  {say("askAgent", { name })}
                </Button>
                <IconButton
                  icon="chat"
                  label={say("askAgent", { name })}
                  variant="primary"
                  href={askAt(ask)}
                  className="agent-narrow"
                />
              </>
            )
            : null}
          {edits
            ? (
              <>
                <Button icon="pencil" className="agent-wide" onClick={() => setEditing(true)}>
                  {say("edit")}
                </Button>
                <IconButton
                  icon="pencil"
                  label={say("editAgent", { name })}
                  variant="outline"
                  className="agent-narrow"
                  onClick={() => setEditing(true)}
                />
              </>
            )
            : null}
          {more.length ? <Menu label={say("moreMenu", { name })} align="end" items={more} /> : null}
        </>
      )}
    >
      <Title text={name} />
      {error
        ? <Notice tone="destructive" role="alert" className="agent-page-error">{error}</Notice>
        : null}
      {editing
        ? (
          <Edit
            id={id}
            agent={agent}
            options={options}
            call={call}
            done={done}
            tierModel={app}
            kinds={kinds}
          />
        )
        : (
          <div className="agent-page">
            {app && !all
              ? (
                <Notice
                  tone="neutral"
                  icon="lock"
                  action={mine.length
                    ? (
                      <Button size="sm" icon="sparkles" onClick={fromStep}>
                        {say("startFromShort")}
                      </Button>
                    )
                    : null}
                >
                  {say("appAgentNotice")}
                </Notice>
              )
              : !edits
              ? (
                <p className="agent-page-note">
                  <Icon name="lock" size={14} />
                  {say("managersChangeIt")}
                </p>
              )
              : null}
            <section className="agent-section" aria-labelledby="agent-works">
              <div className="agent-section-head">
                <h2 id="agent-works" className="agent-section-title">{say("worksIn")}</h2>
                {elsewhere.length
                  ? (
                    <Button size="sm" variant="ghost" icon="plus" onClick={addStep}>
                      {say("addToSpace")}
                    </Button>
                  )
                  : null}
              </div>
              <SeenBy
                ctx={ctx}
                on="agent"
                id={id}
                name={name}
                value={list}
                guests={say("guestsAsk")}
                always
              />
              {responds.length
                ? (
                  <p className="agent-none">
                    {say("responderIn", { places: listed(responds.map(placeName)) })}
                  </p>
                )
                : null}
            </section>
            <section className="agent-section" aria-labelledby="agent-told">
              <h2 id="agent-told" className="agent-section-title">{say("instructions")}</h2>
              <Card className="agent-instructions-read">
                <LongText text={agent.instructions} lines={12} />
              </Card>
            </section>
            <section className="agent-section" aria-labelledby="agent-uses">
              <h2 id="agent-uses" className="agent-section-title">{say("modelAndTools")}</h2>
              <DetailList
                item={{}}
                fields={[
                  {
                    field: "model",
                    label: say("model"),
                    value: <code>{modelName(agent.model)}</code>,
                  },
                  ...(agent.effort
                    ? [{
                      field: "effort",
                      label: say("thinks"),
                      value: say("effort", { effort: agent.effort }),
                    }]
                    : []),
                  {
                    field: "tools",
                    label: say("tools"),
                    value: agent.tools?.length
                      ? <ToolList tools={agent.tools} options={options} />
                      : say("noTools"),
                  },
                ]}
              />
            </section>
            {panels.map((p) => (
              <LazyView
                key={p.key}
                kind={p.view}
                item={{ _id: id }}
                hints={{
                  agent,
                  edits,
                  save: (integrations: string[] | null) =>
                    call("agent.update", { agent: id, integrations }),
                }}
                fallback={null}
              />
            ))}
          </div>
        )}
      {edits
        ? (
          <Delete
            open={deleting}
            onClose={() => setDeleting(false)}
            id={id}
            name={name}
            app={app}
            spaces={list.includes(ORG) ? [] : working.map(placeName)}
            after={app ? agentPath(id) : backTo?.href ?? "/"}
            call={call}
          />
        )
        : null}
    </Page>
  );
}

/** How many tools show before "Show all". */
const TOOLS = 8;

/** The tools it uses, each with what it does; past a few, the rest on a press. */
function ToolList({ tools, options }: { tools: string[]; options: Options }): ReactNode {
  const [all, setAll] = useState(false);
  const shown = all ? tools : tools.slice(0, TOOLS);
  return (
    <div className="agent-tools-read">
      <ul className="agent-tool-list">
        {shown.map((tool) => {
          const about = options.tools.find((t) => t.name === tool)?.description;
          return (
            <li key={tool} title={about}>
              <code>{tool}</code>
              <span>{about ?? ""}</span>
            </li>
          );
        })}
      </ul>
      {tools.length > TOOLS
        ? (
          <Button
            variant="link"
            size="sm"
            iconEnd={all ? undefined : "chevron-down"}
            onClick={() => setAll(!all)}
          >
            {all ? say("showFewer") : say("showAll", { count: tools.length })}
          </Button>
        )
        : null}
    </div>
  );
}

/** A model, as it's named: `"provider/model"`, an alias, or a list tried in order. */
const modelName = (model: Agent["model"]): string =>
  typeof model === "string"
    ? model
    : Array.isArray(model)
    ? model.map(modelName).join(say("modelsThenJoin"))
    : modelName(model.model);

/** Changing it, in place: its fields, then Save (what changed only) or Cancel. */
function Edit(
  { id, agent, options, call, done, tierModel, kinds }: {
    id: string;
    agent: Agent;
    options: Options;
    call: Call;
    done(): void;
    /** One of the app's (or the org's version): its model is the org's tier's, not chosen here. */
    tierModel?: boolean;
    /** Kinds of work, where tiers give agents their models: its own in place of a model. */
    kinds?: KindOption[];
  },
): ReactNode {
  const wasLike = agent.like && kinds?.some((k) => k.kind === agent.like)
    ? agent.like
    : kinds?.[0]?.kind ?? "";
  const [like, setLike] = useState(wasLike);
  const was: Draft = {
    name: shownAs(id, agent).name,
    icon: agent.icon ?? "",
    description: agent.description ?? "",
    instructions: agent.instructions,
    model: typeof agent.model === "string" ? agent.model : options.models[0] ?? "",
    tools: agent.tools ?? [],
  };
  const [draft, setDraft] = useState(was);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const changed: Record<string, unknown> = {
    ...changes(was, draft),
    ...(kinds?.length && !tierModel && like !== wasLike ? { like } : {}),
  };
  // Where tiers give it its model, nothing's chosen here: the model isn't sent.
  if (kinds?.length || tierModel) delete changed.model;
  const ready = !!draft.name.trim() && (!!kinds?.length || !!tierModel || !!draft.model);
  return (
    <form
      className="agent-edit"
      aria-label={say("changeAgent", { name: was.name })}
      onSubmit={async (event) => {
        event.preventDefault();
        if (!ready || busy) return;
        if (!Object.keys(changed).length) return done();
        setBusy(true);
        setError(undefined);
        try {
          await call("agent.update", { agent: id, ...changed });
          done();
        } catch (e) {
          setError(message(e));
          setBusy(false);
        }
      }}
    >
      <Card className="agent-edit-card">
        <AgentFields
          value={draft}
          onChange={(patch) => setDraft((now) => ({ ...now, ...patch }))}
          options={options}
          handle={id}
          call={call}
          autoFocus
          disabled={busy}
          model={tierModel
            ? (
              <Notice tone="neutral" icon="sparkles">
                {say.nodes("tierModel", {
                  place: <a href="/org?tab=models">{say("tierModelPlace")}</a>,
                })}
              </Notice>
            )
            : kinds?.length
            ? <KindField kinds={kinds} value={like} onChange={setLike} disabled={busy} />
            : undefined}
        />
      </Card>
      <div className="agent-edit-end">
        <p className="agent-form-note" aria-live="polite">
          {error
            ? <span className="agent-error" role="alert">{error}</span>
            : say("keepsHandle", { handle: id })}
        </p>
        <Button onClick={done} disabled={busy}>{say("cancel")}</Button>
        <Button
          type="submit"
          variant="primary"
          icon="check"
          loading={busy}
          disabled={!ready || !Object.keys(changed).length}
        >
          {say("saveChanges")}
        </Button>
      </div>
    </form>
  );
}

/** What changed between what an agent was and what's typed, as `agent.update` takes it. */
function changes(was: Draft, now: Draft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const field of ["name", "icon", "description", "instructions", "model"] as const) {
    const value = now[field].trim();
    if (value !== was[field].trim() && (value || field !== "name")) out[field] = value;
  }
  if (now.tools.join() !== was.tools.join()) out.tools = now.tools;
  return out;
}

/** Deleting it (one of the app's: taking it out of every space), once they've read what it means. */
function Delete(
  { open, onClose, id, name, app, spaces, after, call }: {
    open: boolean;
    onClose(): void;
    id: string;
    name: string;
    /** One of the app's, taken out of every space: it can come back. */
    app: boolean;
    /** Where it works, that the person sees, when it's not everywhere. */
    spaces: string[];
    /** Where to go once it's gone. */
    after: string;
    call: Call;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="sm"
      title={app ? say("takeOutTitle", { name }) : say("deleteTitle", { name })}
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="destructive"
            icon="trash"
            loading={busy}
            onClick={async () => {
              setBusy(true);
              setError(undefined);
              try {
                await call("agent.delete", { agent: id });
                onClose();
                go(after);
              } catch (e) {
                setError(message(e));
                setBusy(false);
              }
            }}
          >
            {app ? say("takeOutButton") : say("deleteButton", { name })}
          </Button>
        </>
      }
    >
      {app
        ? (
          <ul className="agent-delete-means">
            <li>{say.nodes("takeOutLeaves", { bold: <b>{say("takeOutLeavesBold")}</b> })}</li>
            <li>{say("takeOutSaid")}</li>
            <li>{say("takeOutBack")}</li>
          </ul>
        )
        : (
          <ul className="agent-delete-means">
            <li>
              {spaces.length
                ? say.nodes("deleteLeavesNamed", {
                  bold: <b>{say("deleteLeavesBold")}</b>,
                  spaces: listed(spaces),
                })
                : say.nodes("deleteLeaves", { bold: <b>{say("deleteLeavesBold")}</b> })}
            </li>
            <li>{say.nodes("deleteGone", { bold: <b>{say("deleteGoneBold")}</b> })}</li>
            <li>{say.nodes("deleteChats", { bold: <b>{say("deleteChatsBold")}</b> })}</li>
          </ul>
        )}
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}
