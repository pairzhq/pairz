/**
 * A plugin installed for the whole org. What's kept once is on its record:
 * its skills, its agents, its integrations, and the app's agents it uses.
 * What each space has of its own (a board, routines, prices) comes as someone
 * who manages the space turns the plugin on there, on a record of the
 * space's that hangs from the org's (`under`).
 *
 * The agents it brings work in every space, and join new ones. Its record's
 * `team` says which of the app's, in order, and those the org took off;
 * spaces reads it as it makes a space (its `orgTeams` resource), so an
 * install only brings the spaces there are up to it (kinds/uses.ts). And,
 * wherever a plugin is, who answers new chats.
 */
import type { Context } from "pairz";
import { ORG, type Teammate } from "pairz/features/spaces/contract";
import type { Install } from "../contract.ts";
import { KINDS } from "./kinds.ts";
import type { Plugin } from "./plugin.ts";
import { installsOf } from "./record.ts";

type Space = { _id: string; agent?: string; archived?: string };

/** Who's installing, as records keep it: `person:ana`, or `system`, an org's first plugin. */
export const byOf = ({ actor }: Pick<Context, "actor">): string =>
  actor && actor.kind !== "system" ? `${actor.kind}:${actor.id}` : "system";

/** A plugin's install for the whole org, whole or on its way: known to whoever asks. */
export async function orgWide(ctx: Context, plugin: string): Promise<Install | null> {
  const found = await installsOf(ctx.as()).findOne({ plugin, space: ORG }) as Install | null;
  return found?.state === "removed" ? null : found;
}

/** Whether a plugin has parts each space has its own of, once it's the whole org's. */
export const inSpaces = (plugin: Plugin): boolean =>
  KINDS.some((kind) => !kind.org && kind.parts(plugin).length > 0);

/** The installs of the spaces that use one of the whole org's. */
export const spacesOf = async (ctx: Context, org: string): Promise<Install[]> =>
  (await installsOf(ctx).find({ under: org }) as Install[])
    .filter((one) => one.state !== "removed");

/** Those of `spaces` that are put away: nothing is written there until they're brought back. */
export async function putAway(ctx: Context, spaces: string[]): Promise<Set<string>> {
  const found = await ctx.db.collection<Space>("space").find({ _id: { $in: spaces } });
  return new Set(found.filter((space) => space.archived).map((space) => space._id));
}

/** The app's agents it brings to every space, the one to talk to first first; `before`: as the org had them. */
export function teamFrom(
  { manifest: { uses = [], answers } }: Plugin,
  before: Teammate[] = [],
): Teammate[] {
  const first = uses.filter((agent) => agent === answers);
  return [...first, ...uses.filter((agent) => agent !== answers)]
    .map((agent) => before.find((one) => one.agent === agent) ?? { agent });
}

/**
 * The agent the plugin says to talk to first (`answers`) answers new chats
 * where nobody was chosen to and it's one of the plugin's that would, and,
 * with `always`, whoever did before.
 */
export async function answersIn(
  ctx: Context,
  { manifest }: Plugin,
  { space, parts }: Pick<Install, "space" | "parts">,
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
