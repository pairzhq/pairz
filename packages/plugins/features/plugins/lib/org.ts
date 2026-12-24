/**
 * A plugin installed for the whole org: the app's agents it uses work in
 * every space, and join new ones. Its record's `team` says which, in order,
 * and those the org took off; spaces reads it as it makes a space (its
 * `orgTeams` resource), so an install only brings the spaces there are up to
 * it (kinds/uses.ts). And, wherever a plugin is, who answers new chats.
 */
import type { Context } from "pairz";
import { ORG, type Teammate } from "pairz/features/spaces/contract";
import type { Install } from "../contract.ts";
import type { Plugin } from "./plugin.ts";

type Space = { _id: string; agent?: string; archived?: string };

/** Who's installing, as records keep it: `person:ana`, or `system`, an org's first plugin. */
export const byOf = ({ actor }: Pick<Context, "actor">): string =>
  actor && actor.kind !== "system" ? `${actor.kind}:${actor.id}` : "system";

/** Whether a plugin is installed for the whole org, or being so: known to whoever asks. */
export const everywhere = async (ctx: Context, plugin: string): Promise<boolean> =>
  !!await ctx.as().db.collection<Install>("pluginInstall").findOne({ plugin, space: ORG });

/** The agents it brings to every space, the one to talk to first first. */
export function teamFrom({ manifest: { uses = [], answers } }: Plugin): Teammate[] {
  const first = uses.filter((agent) => agent === answers);
  return [...first, ...uses.filter((agent) => agent !== answers)].map((agent) => ({ agent }));
}

/**
 * The agent the plugin says to talk to first (`answers`) answers new chats
 * where nobody was chosen to and it's one of the plugin's that would, and,
 * with `always`, whoever did before.
 */
export async function answersIn(
  ctx: Context,
  { manifest }: Plugin,
  { space, parts }: Install,
  always: boolean,
): Promise<void> {
  const its = { ...parts.uses, ...parts.agents };
  const first = manifest.answers === undefined ? undefined : its[manifest.answers];
  if (first === undefined) return;
  const spaces = await ctx.db.collection<Space>("space").find(
    space === ORG ? { archived: { $exists: false } } : { _id: space },
  );
  for (const { _id, agent } of spaces) {
    if (agent === first || agent && !always) continue;
    const roster = await ctx.call<{ agents: string[]; default?: string }>("space.roster", {
      space: _id,
    });
    if (!roster.agents.includes(first)) continue;
    if (always || Object.values(its).includes(roster.default!)) {
      await ctx.call("space.agent", { space: _id, agent: first });
    }
  }
}
