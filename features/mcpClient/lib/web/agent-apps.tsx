/**
 * Which integrations an agent may use, on its page (kind `mcp.agent`, drawn by
 * the team feature's `agentPanels`): all those its person has connected, the
 * ones it lists, or none; for who may change the agent, a box for each. Given
 * the agent (`item`: `{ _id }`; hints `{ agent, edits, save }`: what it is,
 * whether the person changes it, and how a change is kept: a list of ids, or
 * null for all). One from outside has no "all": it uses only what it lists.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Button,
  Card,
  Checkbox,
  Icon,
  Notice,
  Radio,
  Skeleton,
} from "../../../../hosts/web/mod.ts";
import type { Agent } from "../../../chat/contract.ts";
import { only, ORG } from "../../../spaces/contract.ts";
import type { McpIntegration } from "../../contract.ts";
import { type Call, problemOf, useHere } from "./here.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

/** An integration's id, as an agent lists it (lib/usable.ts's `appOf`). */
const idOf = (row: McpIntegration) => row.server ?? row.connection!;

export const agentView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const { agent, edits, save } = ctx.hints as {
    agent?: Agent;
    edits?: boolean;
    save?: (integrations: string[] | null) => Promise<unknown>;
  };
  if (!agent) return null;
  // Where it works says what there is to use: a space's, or, in several, all the person sees.
  const space = only([agent.in ?? ORG].flat()) ?? ORG;
  return (
    <>
      <style href="mcp-client-web" precedence="pairz">{STYLE}</style>
      <AgentApps agent={agent} space={space} call={ctx.call} save={edits ? save : undefined} />
    </>
  );
};

export function AgentApps(
  { agent, space, call, save }: {
    agent: Pick<Agent, "integrations" | "outside">;
    space: string;
    call: Call;
    /** Keeps what's chosen; none, and it only shows. */
    save?: (integrations: string[] | null) => Promise<unknown>;
  },
): ReactNode {
  const { here, failed } = useHere(call, space);
  const [draft, setDraft] = useState<string[] | null>();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  if (failed) return <Notice tone="warning">{failed}</Notice>;
  if (!here) return <Skeleton height={48} radius="xl" />;
  const rows = here.integrations;
  const now = agent.integrations ?? (agent.outside ? [] : null);
  const editing = draft !== undefined;
  const chosen = editing ? draft : now;
  const listed = rows.filter((row) => chosen?.includes(idOf(row)));
  // Installed elsewhere, or someone's own: kept as they are, counted.
  const others = (chosen?.length ?? 0) - listed.length;
  const keep = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      await save!(draft!);
      setDraft(undefined);
    } catch (error) {
      setProblem(problemOf(error, say("failedAction")));
    } finally {
      setBusy(false);
    }
  };
  const toggle = (id: string, on: boolean) =>
    setDraft((was) => on ? [...(was ?? []), id] : (was ?? []).filter((one) => one !== id));
  return (
    <section className="mcp-agent" aria-label={say("agentApps")}>
      <div className="mcp-head">
        <h2 className="mcp-section-title">{say("agentApps")}</h2>
        {save && !editing
          ? (
            <Button size="sm" variant="ghost" icon="pencil" onClick={() => setDraft(now)}>
              {say("agentAppsChange")}
            </Button>
          )
          : null}
      </div>
      <Card className="mcp-agent-card">
        {editing && !agent.outside
          ? (
            <div className="mcp-mode" role="radiogroup" aria-label={say("agentApps")}>
              <Radio
                name="mcp-agent-apps"
                label={say("agentAppsAll")}
                checked={draft === null}
                disabled={busy}
                onChange={() => setDraft(null)}
              />
              <Radio
                name="mcp-agent-apps"
                label={say("agentAppsListed")}
                checked={draft !== null}
                disabled={busy}
                onChange={() => setDraft(agent.integrations ?? [])}
              />
            </div>
          )
          : null}
        {chosen === null
          ? editing ? null : <p className="mcp-intro">{say("agentAppsAll")}</p>
          : editing
          ? rows.length
            ? (
              <ul className="mcp-can">
                {rows.map((row) => (
                  <li key={idOf(row)}>
                    <Checkbox
                      label={row.name}
                      checked={chosen.includes(idOf(row))}
                      disabled={busy}
                      onChange={(event) => toggle(idOf(row), event.currentTarget.checked)}
                    />
                  </li>
                ))}
              </ul>
            )
            : <p className="mcp-intro">{say("agentAppsNothing")}</p>
          : listed.length || others > 0
          ? (
            <ul className="mcp-can">
              {listed.map((row) => (
                <li key={idOf(row)} className="mcp-can-item">
                  <Icon name="server" size={15} />
                  <span className="mcp-can-text">{row.name}</span>
                </li>
              ))}
            </ul>
          )
          : <p className="mcp-intro">{say("agentAppsNone")}</p>}
        {others > 0
          ? <p className="mcp-intro">{say("agentAppsElsewhere", { count: others })}</p>
          : null}
        {agent.outside ? <p className="mcp-intro">{say("agentOutside")}</p> : null}
        {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
        {editing
          ? (
            <div className="mcp-form-foot">
              <Button disabled={busy} onClick={() => setDraft(undefined)}>{say("cancel")}</Button>
              <Button variant="primary" loading={busy} onClick={() => void keep()}>
                {say("save")}
              </Button>
            </div>
          )
          : null}
      </Card>
    </section>
  );
}
