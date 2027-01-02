/**
 * Agents someone has met, to have work in a space, or in all of them: those
 * that don't yet and that they may (the app's, and those people made where
 * the person manages), each by its emoji and names, what it does and where
 * it works; found as they're typed; each added at once (`seen.set`), which
 * says so. First in the list, making a new one instead.
 */
import { type ReactNode, useId, useState } from "react";
import type { ViewContext } from "pairz";
import { Avatar, Button, Icon, Input, message } from "pairz/web";
import { ALL, GUESTS, joining } from "pairz/features/spaces/contract";
import { SeenTag } from "pairz/features/spaces/web";
import type { Agent } from "pairz/features/chat/contract";
import { found, listed, shownAs } from "./agents.ts";
import { type Place, placeName } from "./places.ts";
import { sayText } from "pairz/web/words";
import { say } from "./words.ts";

/** Past this many, there's a field to find one. */
const FIND = 5;

export function KnownAgents(
  { space, agents, ctx, onNew }: {
    /** The space, or all of them. */
    space: Place;
    /** The agents they've met that don't work here, by id. */
    agents: [string, Agent][];
    ctx: ViewContext<ReactNode>;
    onNew(): void;
  },
): ReactNode {
  const id = useId();
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string>();
  const [error, setError] = useState<string>();
  const [added, setAdded] = useState<string[]>([]);
  const all = agents.map(([key, agent]) => ({ id: key, ...shownAs(key, agent), agent }));
  const shown = found(all, search);
  const where = placeName(space);
  const add = async (agent: string, name: string, list: string[] = []) => {
    setBusy(agent);
    setError(undefined);
    try {
      // In all spaces it's for their guests too, as the org's agents are.
      await ctx.call("seen.set", {
        on: "agent",
        id: agent,
        in: space._id === ALL ? [ALL, GUESTS] : joining(list, space._id),
      });
      setAdded((now) => [...now, name]);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <div className="agent-known">
      {/* Adding is at once: what it does is said before, not only after. */}
      <p className="agent-known-intro">
        {say(space._id === ALL ? "knownIntroAll" : "knownIntro")}
      </p>
      {agents.length > FIND
        ? (
          <div className="agent-known-tools">
            <label className="pairz-sr" htmlFor={`${id}-find`}>{say("findAgent")}</label>
            <Input
              id={`${id}-find`}
              type="search"
              icon="search"
              size="sm"
              className="agent-known-find"
              placeholder={say("findAgentKnown")}
              autoComplete="off"
              autoFocus
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        )
        : null}
      <ul className="agent-known-list">
        <li>
          <button type="button" className="agent-known-row agent-known-new" onClick={onNew}>
            <span className="agent-known-plus">
              <Icon name="plus" size={18} />
            </span>
            <span className="agent-known-text">
              <span className="agent-known-name">{say("createNewAgent")}</span>
              <span className="agent-known-what">
                {say("createNewAgentBody")}
              </span>
            </span>
            <Icon name="chevron" size={16} />
          </button>
        </li>
        {shown.map((a) => (
          <li key={a.id} className="agent-known-row">
            <Avatar name={a.name} kind="agent" icon={a.icon} size={34} />
            <span className="agent-known-text">
              <span className="agent-known-name">
                {a.name} <span className="agent-handle">@{a.id}</span>
                {a.agent.from
                  ? <span className="agent-known-from">{say("oneOfApps")}</span>
                  : <SeenTag value={a.agent.in ?? []} />}
              </span>
              {a.agent.description
                ? <span className="agent-known-what">{sayText(a.agent.description)}</span>
                : null}
            </span>
            <Button
              size="sm"
              icon="plus"
              loading={busy === a.id}
              disabled={!!busy && busy !== a.id}
              aria-label={say("addAgentTo", { name: a.name, place: where })}
              onClick={() => void add(a.id, a.name, a.agent.in)}
            >
              {say("add")}
            </Button>
          </li>
        ))}
      </ul>
      {!shown.length
        ? (
          <p className="agent-known-none">
            {agents.length
              ? say("noneCalled", { search: search.trim() })
              : say("allWorkHere", { place: where })}
          </p>
        )
        : null}
      <p className="agent-form-note" aria-live="polite">
        {error
          ? <span className="agent-error" role="alert">{error}</span>
          : added.length
          ? (
            <span className="agent-done">
              <Icon name="check" size={14} />
              {say("worksNowNames", { names: listed(added), place: where, count: added.length })}
            </span>
          )
          : null}
      </p>
    </div>
  );
}
