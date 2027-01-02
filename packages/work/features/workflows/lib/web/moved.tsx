/**
 * Where a workflow's page was before it had its name (`/board/<id>`, kind
 * `board`): messages and notes link it there, and agents wrote many. It
 * leads to the workflow's page, with the card and the space it asked for,
 * and Back skips it.
 */
import { type ReactNode, useEffect } from "react";
import type { ViewContext } from "pairz";
import { go } from "pairz/web";
import { workflowPath } from "../../contract.ts";

function Moved({ to }: { to: string }): ReactNode {
  useEffect(() => go(to, { replace: true }), [to]);
  return null;
}

export const movedView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const query = (ctx.hints.query ?? {}) as Record<string, string>;
  return <Moved to={workflowPath(item._id ?? "", query.in, query.card)} />;
};
