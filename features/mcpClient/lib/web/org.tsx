/**
 * The org's page, for its owners and admins, under what's installed for
 * everyone: whether its spaces install their own integrations (the org's
 * policy: freely, once an admin says yes, or not at all), and what waits for
 * their yes, each with Approve and Decline (`mcp.pending`, `mcp.approve`).
 */
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Badge, Button, Card, Field, Icon, Notice, Select } from "../../../../hosts/web/mod.ts";
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Seen } from "../../../spaces/contract.ts";
import { SeenTag } from "../../../spaces/contract.web.ts";
import type { McpSpacesPolicy } from "../../contract.ts";
import { type Call, problemOf } from "./here.ts";
import { say } from "./words.ts";

type Waiting = {
  server?: string;
  connection?: string;
  status: "pending" | "existing";
  name: string;
  url: string;
  /** Who'd see it. */
  in: Seen;
  byName: string;
};

const POLICIES: McpSpacesPolicy[] = ["approval", "allowed", "off"];

export function OrgPolicy({ ctx }: { ctx: ViewContext<ReactNode> }): ReactNode {
  const call: Call = ctx.call;
  const [policy, setPolicy] = useState<McpSpacesPolicy>();
  const [waiting, setWaiting] = useState<Waiting[]>();
  const [busy, setBusy] = useState<string>();
  const [problem, setProblem] = useState<string>();
  const load = useCallback(
    () =>
      Promise.all([
        call<{ spaces: McpSpacesPolicy }>("mcp.policy", {}),
        call<Waiting[]>("mcp.pending", {}),
      ]).then(([p, w]) => (setPolicy(p.spaces), setWaiting(w)), (error) =>
        setProblem(problemOf(error, say("loadFailed")))),
    [call],
  );
  useEffect(() => void load(), [load]);
  const run = async (what: string, work: () => Promise<unknown>) => {
    setBusy(what);
    setProblem(undefined);
    try {
      await work();
      await load();
    } catch (error) {
      setProblem(problemOf(error, say("failedAction")));
    } finally {
      setBusy(undefined);
    }
  };
  if (!policy || !waiting) return problem ? <Notice tone="warning">{problem}</Notice> : null;
  const label = (p: McpSpacesPolicy) =>
    p === "allowed" ? say("policyAllowed") : p === "off" ? say("policyOff") : say("policyApproval");
  return (
    <section className="mcp-section" aria-label={say("policyTitle")}>
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
      <Field label={say("policyTitle")} hint={say("policyHint")}>
        {(control) => (
          <Select
            {...control}
            value={policy}
            disabled={busy === "policy"}
            onChange={(event) => {
              const spaces = event.currentTarget.value as McpSpacesPolicy;
              void run("policy", () => call("mcp.policy", { spaces }));
            }}
          >
            {POLICIES.map((p) => <option key={p} value={p}>{label(p)}</option>)}
          </Select>
        )}
      </Field>
      {waiting.length
        ? (
          <>
            <h3 className="mcp-section-title">
              {say("waitingYes")} <Badge tone="warning">{waiting.length}</Badge>
            </h3>
            <Card as="div" padding="none">
              <ul className="mcp-list">
                {waiting.map((row) => {
                  const key = row.server ?? row.connection!;
                  const answer = (yes: boolean) =>
                    run(`${key}:${yes}`, () =>
                      call("mcp.approve", {
                        ...(row.server ? { server: row.server } : { connection: row.connection }),
                        yes,
                      }));
                  return (
                    <li key={key} className="mcp-row">
                      <div className="mcp-row-main">
                        <span className="mcp-mark" aria-hidden="true">
                          <Icon name="server" size={18} />
                        </span>
                        <div className="mcp-row-text">
                          <span className="mcp-row-name">{row.name}</span>
                          <span className="mcp-row-meta">
                            <span>
                              {say("askedBy", { name: row.byName })}
                            </span>
                            <SeenTag ctx={ctx} value={row.in} />
                            <span className="mcp-facts-url">{row.url}</span>
                          </span>
                        </div>
                        <div className="mcp-row-actions">
                          <Button
                            size="sm"
                            variant="ghost"
                            loading={busy === `${key}:false`}
                            onClick={() => void answer(false)}
                          >
                            {say("decline")}
                          </Button>
                          <Button
                            size="sm"
                            variant="primary"
                            loading={busy === `${key}:true`}
                            onClick={() => void answer(true)}
                          >
                            {say("approve")}
                          </Button>
                        </div>
                      </div>
                      {row.status === "existing"
                        ? <p className="mcp-row-note">{say("existingNote")}</p>
                        : null}
                    </li>
                  );
                })}
              </ul>
            </Card>
          </>
        )
        : null}
    </section>
  );
}
