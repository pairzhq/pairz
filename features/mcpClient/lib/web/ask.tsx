/**
 * What an agent asks to do with an integration, on its card in a
 * conversation (kind `mcp.ask`, chat's `askViews`; chat draws the card and
 * its answers): which tool, of which app, and what it would give it. Given
 * the approval, and hints `{ agent, aside }` (lib/ask.ts keeps `tool` on it).
 */
import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { CodeBlock, Time } from "../../../../hosts/web/mod.ts";
import type { Approval } from "../../../chat/contract.ts";
import { say } from "./words.ts";

export const askView = (a: Approval, ctx: ViewContext<ReactNode>): ReactNode => (
  <>
    <p className="ask-head">
      {say.nodes("wantsToUse", {
        agent: <b>{typeof ctx.hints.agent === "string" ? ctx.hints.agent : a.agent}</b>,
        tool: <b>{String(a.tool)}</b>,
        app: a.name ?? "",
      })}
      <span className="ask-where">
        {ctx.hints.aside === true ? <>{say("inSideThread")} ·{" "}</> : null}
        <Time at={a.at} />
      </span>
    </p>
    {a.preview
      ? <CodeBlock className="ask-what" code={a.preview} height={8} label={say("wouldGive")} />
      : null}
  </>
);
