/**
 * Who answers first where a plugin is: the agent it says to talk to first
 * (`answers`). And who's installing, as records keep it.
 */
import type { Context } from "pairz";
import { ALL, ORG } from "pairz/features/spaces/contract";
import type { Install } from "../contract.ts";
import type { Plugin } from "./plugin.ts";

type Place = { _id: string; agent?: string | null };

/** Who's installing, as records keep it: `person:ana`, or `system`, an org's first plugin. */
export const byOf = ({ actor }: Pick<Context, "actor">): string =>
  actor && actor.kind !== "system" ? `${actor.kind}:${actor.id}` : "system";

/**
 * The agent the plugin says to talk to first is the default responder of its
 * spaces (for all of them, the org's) where nobody was chosen (an agent, or
 * none) and it's one of the plugin's that would be, and, with `always`,
 * whoever was before.
 */
export async function answersIn(
  ctx: Context,
  { manifest }: Plugin,
  { in: list, parts }: Pick<Install, "in" | "parts">,
  always: boolean,
): Promise<void> {
  const its = { ...parts.uses, ...parts.agents };
  const first = manifest.answers === undefined ? undefined : its[manifest.answers];
  if (first === undefined) return;
  const places: Place[] = list.includes(ALL)
    ? [{ _id: ORG, ...await ctx.db.collection<Place>("org").findOne({ _id: ORG }) }]
    : await ctx.db.collection<Place>("space").find({ _id: { $in: list } });
  for (const { _id, agent } of places) {
    if (agent === first || agent !== undefined && !always) continue;
    const roster = await ctx.call<{ agents: string[]; default?: string }>("space.roster", {
      space: _id,
    });
    if (!roster.agents.includes(first)) continue;
    if (always || Object.values(its).includes(roster.default!)) {
      await ctx.call("space.agent", { space: _id, agent: first });
    }
  }
}
