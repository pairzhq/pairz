/**
 * An agent's places: the spaces it works in, and it joining or leaving one,
 * or every one in use (Personal ones too), as an agent of the org's team
 * does. Through this feature's Actions (`member.set`, `member.remove`), as
 * the caller, so the rules hold: who runs the org manages every space.
 * Nothing in an app without this feature.
 */
import type { Context } from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";

/** The spaces an agent works in. */
export const seatsOf = async (ctx: Context, agent: string): Promise<string[]> =>
  (await ctx.db.collection<Member>("member").find({ member: `agent:${agent}` }))
    .filter((seat) => !seat.on).map((seat) => seat.space);

/** The agent joins a space, as an editor. */
export const joinSpace = (ctx: Context, space: string, agent: string): Promise<unknown> =>
  ctx.call("member.set", { space, member: { kind: "agent", id: agent }, role: "editor" })
    .catch((error: { code?: string }) => {
      // Someone else gave it a place there at the same moment.
      if (error.code !== "duplicate_key") throw error;
    });

/** The agent joins every space in use it isn't in. */
export async function joinEverywhere(ctx: Context, agent: string): Promise<void> {
  if (!ctx.resources.roster) return;
  const seated = await seatsOf(ctx, agent);
  const spaces = await ctx.db.collection("space").find({ archived: { $exists: false } });
  for (const { _id } of spaces) if (!seated.includes(_id)) await joinSpace(ctx, _id, agent);
}

/** The agent leaves every space it works in, but those in `stays`. */
export async function leaveEverywhere(
  ctx: Context,
  agent: string,
  stays: readonly string[] = [],
): Promise<void> {
  if (!ctx.resources.roster) return;
  for (const space of await seatsOf(ctx, agent)) {
    if (stays.includes(space)) continue;
    await ctx.call("member.remove", { space, member: { kind: "agent", id: agent } });
  }
}
