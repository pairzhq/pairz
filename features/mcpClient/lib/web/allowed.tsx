/**
 * What the person lets agents do with an integration without asking, on its
 * own screen, with the way to take each back (`chat.forgetGrant`); nothing
 * when there's nothing.
 */
import { type ReactNode, useState } from "react";
import { Button, Card, Notice, Time } from "../../../../hosts/web/mod.ts";
import type { McpAllowed } from "../../contract.ts";
import { type Call, problemOf } from "./here.ts";
import { say } from "./words.ts";

const FOR = { always: "allowedAlways", thread: "allowedThread", origin: "allowedRoutine" } as const;

export function Allowed(
  { allowed, call, reload }: {
    allowed?: McpAllowed[];
    call: Call;
    reload: () => Promise<unknown>;
  },
): ReactNode {
  const [busy, setBusy] = useState<string>();
  const [problem, setProblem] = useState<string>();
  if (!allowed?.length) return null;
  const forget = async (grant: string) => {
    setBusy(grant);
    setProblem(undefined);
    try {
      await call("chat.forgetGrant", { grant });
      await reload();
    } catch (error) {
      setProblem(problemOf(error, say("failedAction")));
    } finally {
      setBusy(undefined);
    }
  };
  return (
    <Card as="div" padding="none">
      <h3 className="mcp-section-title mcp-tools-title">{say("allowedTitle")}</h3>
      <ul className="mcp-tools" aria-label={say("allowedTitle")}>
        {allowed.map((one) => (
          <li key={one.grant} className="mcp-tool">
            <div className="mcp-tool-text">
              <span className="mcp-tool-name">
                {say.nodes("allowedUse", { agent: <b>{one.name}</b>, tool: one.tool })}
              </span>
              <span className="mcp-tool-kind">
                {say(FOR[one.for])} · <Time at={one.at} long />
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              loading={busy === one.grant}
              disabled={!!busy}
              onClick={() => void forget(one.grant)}
            >
              {say("takeBack")}
            </Button>
          </li>
        ))}
      </ul>
      {problem ? <Notice tone="destructive" role="alert">{problem}</Notice> : null}
    </Card>
  );
}
