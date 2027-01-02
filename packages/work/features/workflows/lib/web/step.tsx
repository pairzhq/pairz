/**
 * An agent's call to a workflow's tool, in a conversation (kind `workflow.step`,
 * chat's `toolViews` for its tools): one compact line, what happened
 * ("Created “Ship pricing page” in To do", "Moved “Ship pricing page” from
 * To do to Doing"), and the workflow as a link (to the card, when there's
 * one); "Moving a card…" while it runs; what went wrong, plainly, when it
 * did. It reads the tool's answer back (shared/said.ts), so it says what
 * changed then, whatever the workflow says now.
 */
import type { ReactNode } from "react";
import type { ViewContext } from "pairz";
import type { ShownCall } from "pairz/features/chat/contract";
import { Icon, Spinner } from "pairz/web";
import { workflowPath } from "../../contract.ts";
import { heard } from "../said.ts";
import { Glyph } from "./glyphs.tsx";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

/** What each tool says while it runs. */
const RUNNING = {
  list_workflows: "lookingAtWorkflows",
  read_workflow: "readingWorkflow",
  create_workflow: "makingWorkflow",
  update_workflow: "changingWorkflow",
  create_card: "addingCard",
  update_card: "changingCard",
  move_card: "movingCard",
} as const;

/** A line with what's in quotes in bold: the titles and names it mentions. */
function said(text: string): ReactNode[] {
  return text.split(/(“[^”]*”)/).map((part, i) =>
    part.startsWith("“") ? <b key={i}>{part}</b> : part
  );
}

export const workflowStepView = (call: ShownCall, ctx: ViewContext<ReactNode>): ReactNode => {
  // One made before workflows had their name shows as its tool is called now.
  const tool = call.name.replace("_board", "_workflow");
  const style = <style href="workflows-web" precedence="pairz">{STYLE}</style>;
  const space = typeof ctx.hints.in === "string" ? ctx.hints.in : undefined;
  if (ctx.hints.running === true) {
    return (
      <span className="board-step">
        {style}
        <Spinner size={14} />
        <span>{say(RUNNING[tool as keyof typeof RUNNING] ?? "workingOnWorkflow")}</span>
      </span>
    );
  }
  const answer = heard(call.output);
  const link = (workflow: { id: string; name: string }, card?: string) => (
    <a key={workflow.id} className="board-step-link" href={workflowPath(workflow.id, space, card)}>
      <Glyph name="board" size={13} />
      <span>{workflow.name}</span>
    </a>
  );
  if (!answer.ok) {
    const quiet = tool === "list_workflows" && /^No /.test(answer.head);
    return (
      <span className="board-step">
        {style}
        <span className="board-step-mark" data-failed={quiet ? undefined : ""}>
          {quiet ? <Glyph name="board" size={13} /> : <Icon name="alert" size={13} />}
        </span>
        <span className="board-step-head" data-failed>
          {answer.head || say("noAnswer")}
        </span>
      </span>
    );
  }
  const cards = /: \d+ columns, (\d+\+?) cards?/.exec(call.output ?? "")?.[1];
  const head = tool === "read_workflow"
    ? <>{say("readWorkflow")}</>
    : tool === "list_workflows"
    ? (
      <>
        {answer.workflows.length === 1
          ? say("lookedAt")
          : say("lookedAtMany", { count: answer.workflows.length })}
      </>
    )
    : <>{said(tool === "create_workflow" ? say("madeWorkflow") : answer.head)}</>;
  return (
    <span className="board-step">
      {style}
      <span className="board-step-mark">
        <Glyph name="board" size={13} />
      </span>
      <span className="board-step-head">
        {head} {answer.workflows.slice(0, 3).map((b) => link(b, answer.card))}
        {cards && tool === "read_workflow"
          ? (
            <span className="board-step-note">
              ·{" "}
              {cards === "1" ? say("cardsCount", { count: 1 }) : say("cardsMany", { count: cards })}
            </span>
          )
          : null}
      </span>
    </span>
  );
};
