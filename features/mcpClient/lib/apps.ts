/**
 * Which integrations an agent's work may use: all those its person has here,
 * unless the agent lists the ones it may (its `integrations`: the ids of
 * their catalog entries, lib/usable.ts's `appOf`), or one from outside is
 * behind the work, which uses only those that one lists, whoever it asks.
 * Asked where tools are listed and again where one is called.
 */
import type { Actor, Context } from "../../../runtime/mod.ts";
import { agentsNamed } from "../../chat/contract.ts";
import { outsideOf } from "../../spaces/contract.ts";

/** The agent at work: the caller, or the one its code acts for its person for. */
function agentOf(actor: Actor | undefined): string | undefined {
  const behalf = actor?.behalf as Actor | null | undefined;
  return [actor, behalf].find((who) => who?.kind === "agent")?.id;
}

/** Whether the caller's work may use an integration, by its id. */
export async function appsFor(ctx: Context): Promise<(app: string) => boolean> {
  const name = agentOf(ctx.actor);
  // What it is, whoever asks: the rules might not show it to whom it works for.
  const agent = name ? (await agentsNamed(ctx.as(), [name]))[name] : undefined;
  const lists = [
    outsideOf(ctx.actor)?.integrations,
    agent?.outside ? agent.integrations ?? [] : agent?.integrations,
  ];
  return (app) => lists.every((list) => !list || list.includes(app));
}
