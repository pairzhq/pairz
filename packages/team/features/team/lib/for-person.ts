/**
 * What the person an agent works for could do with agents themselves: what
 * their agents' tools ask them to allow (`propose_agent`, `change_agent`),
 * and nothing more. Asked of their own reach, not of the agent's work, which
 * manages nothing.
 */
import type { Context } from "pairz";
import type { Agent } from "pairz/features/chat/contract";
import { ORG, reachOf } from "pairz/features/spaces/contract";

/** What someone manages: a space, or the org (`*`). */
export type Theirs = { manages(place: string): boolean };

export async function theirs(ctx: Context, person: string): Promise<Theirs> {
  const reach = await reachOf({ kind: "person", id: person }, ctx.as());
  return { manages: (place) => !!reach.get(place)?.can.has("manage") };
}

/** Whether they may change this agent: every space it works in is theirs to manage, or the org. */
export const mayChange = ({ manages }: Theirs, agent: Pick<Agent, "in" | "from">): boolean =>
  manages(ORG) || (!agent.from && !!agent.in?.length && agent.in.every(manages));

/** Whether they may have it work in one more space they manage, or one less. */
export const mayPlace = (
  they: Theirs,
  agent: Pick<Agent, "in" | "from">,
  space: string,
): boolean =>
  they.manages(space) && (!!agent.from || !!agent.in?.includes(ORG) || mayChange(they, agent));
