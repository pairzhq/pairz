/**
 * "Can change things · asks first": a tool of an integration that may change
 * something (its server doesn't say it only reads) runs once the person the
 * work is for says yes, asked as chat asks for every feature (its `ask`: once,
 * for this conversation, for the routine that set it going, always, or no).
 *
 * A yes is for one tool of one integration, at the address it had: moved or
 * uninstalled, what was let goes (`forget`). Whether a tool only reads is its
 * server's word, as the label beside it is.
 *
 * Who calls it in person isn't asked: they just did it. Anyone else working
 * for them is, an outside assistant with their key too: with no turn to wait,
 * it's told what it waits for, and tries again once they've answered.
 */
import { type Context, inPerson, personOf } from "../../../runtime/mod.ts";
import { digest } from "../../accounts/contract.ts";
import {
  agentsNamed,
  ask,
  type Asking,
  type Grant,
  originOf,
  type ToolContext,
  withdraw,
} from "../../chat/contract.ts";
import type { McpAllowed, McpTool } from "../contract.ts";

/** What an ask about an integration's tool is (`approval.work`). */
export const APP = "app";

/** An integration, as an ask names it: its entry's id (a connection's own, with none), its name. */
export type App = { id: string; name: string };

/** The most of a call's arguments its ask spells out; the rest is told apart by a digest. */
const SHOWN = 500;

/** A call, exactly: a yes this once is for these arguments, however long. */
async function exactly(tool: string, args: Record<string, unknown>): Promise<string> {
  const given = JSON.stringify(args);
  if (given.length <= SHOWN) return `${tool} ${given}`;
  return `${tool} ${given.slice(0, SHOWN)}… (${(await digest(given)).slice(0, 16)})`;
}

/** True: go ahead. A string: what the agent is told instead (chat's `ask`). */
export async function allowed(
  ctx: ToolContext,
  app: App,
  tool: McpTool,
  args: Record<string, unknown>,
): Promise<true | string> {
  if (tool.annotations?.readOnly === true || inPerson(ctx.actor!)) return true;
  // Whoever has no person has no integration either (lib/usable.ts).
  const person = personOf(ctx.actor)!;
  const use = `use ${tool.name} in ${app.name}`;
  // What it asks about, and what this feature keeps of its own: for its card, and to forget it by.
  const about: Asking & { integration: string; tool: string } = {
    owner: person,
    for: person,
    agent: ctx.agent,
    thread: ctx.thread,
    ...(ctx.in ? { in: ctx.in } : {}),
    work: APP,
    on: `${app.id}/${tool.name}`,
    integration: app.id,
    tool: tool.name,
    name: app.name,
    detail: await exactly(tool.name, args),
    text: use,
    covers: use,
    ...(Object.keys(args).length
      ? { preview: JSON.stringify(args, undefined, 2).slice(0, 1_200) }
      : {}),
    answers: [
      "once",
      "thread",
      ...(originOf(ctx.actor) ? ["origin" as const] : []),
      "always",
      "deny",
    ],
  };
  return await ask(ctx, { ...about, doing: use, question: `May I ${use}?` });
}

/** What the caller lets agents do without asking, by integration, the newest first. */
export async function letBy(ctx: Context): Promise<Map<string, McpAllowed[]>> {
  const grants = await ctx.as().db.collection<Grant>("grant").find(
    { owner: personOf(ctx.actor), work: APP, once: { $exists: false } },
    { sort: { at: -1 } },
  );
  const agents = await agentsNamed(ctx, grants.map((g) => g.agent));
  const found = new Map<string, McpAllowed[]>();
  for (const g of grants) {
    const app = String(g.integration);
    found.set(app, [...found.get(app) ?? [], {
      grant: g._id,
      tool: String(g.tool),
      agent: g.agent,
      name: agents[g.agent]?.name ?? g.agent,
      for: g.origin ? "origin" : g.thread ? "thread" : "always",
      at: g.at,
    }]);
  }
  return found;
}

/** What was let of an integration, and what waits on it, gone: it moved, or it's uninstalled. */
export async function forget(ctx: Context, integration: string): Promise<void> {
  await ctx.as().db.collection("grant").deleteMany({ integration });
  await withdraw(ctx, { integration, work: APP });
}
