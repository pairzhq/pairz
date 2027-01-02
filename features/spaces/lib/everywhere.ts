/**
 * An agent's places: the spaces it works in, and it joining or leaving one,
 * or every one in use (Personal ones too), as an agent of the org's team
 * does. As the caller, so the rules hold: who runs the org manages every
 * space. Nothing in an app without this feature.
 */
import type { Context } from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import { mustFit, takenOff, unseat } from "./agents.ts";
import { must } from "./can.ts";
import { appsOwn, endAt } from "./members.ts";
import { PERSONAL } from "./personal.ts";
import { ORG } from "./reach.ts";

/** The spaces an agent works in. */
export const seatsOf = async (ctx: Pick<Context, "db">, agent: string): Promise<string[]> =>
  (await ctx.db.collection<Member>("member").find({ member: `agent:${agent}` }))
    .filter((seat) => !seat.on).map((seat) => seat.space);

/** The agent joins a space, as an editor. */
export const joinSpace = (ctx: Context, space: string, agent: string): Promise<unknown> =>
  ctx.call("member.set", { space, member: { kind: "agent", id: agent }, role: "editor" })
    .catch((error: { code?: string }) => {
      // Someone else gave it a place there at the same moment.
      if (error.code !== "duplicate_key") throw error;
    });

/**
 * The agent joins every space in use it isn't in, in one write, but one the
 * org took off its team: whether they run the org, and so manage each, is
 * asked once.
 */
export async function joinEverywhere(ctx: Context, agent: string): Promise<void> {
  if (!ctx.resources.roster) return;
  await must(ctx, "manage", ORG, "Only the org's owners and admins change its team.");
  if (await takenOff(ctx, agent)) return;
  const spaces = await ctx.db.collection("space").find({
    _id: { $ne: ORG },
    archived: { $exists: false },
  });
  await mustFit(ctx, agent, spaces.find(({ kind }) => kind === PERSONAL));
  const member = `agent:${agent}`;
  await ctx.as().transaction(async ({ db }) => {
    const seated = await seatsOf({ db }, agent);
    await db.collection("member").insertMany(
      spaces.filter(({ _id }) => !seated.includes(_id)).map(({ _id: space }) => ({
        _id: `${space}|${member}`,
        member,
        space,
        role: "editor",
      })),
    );
  });
}

/** The agent leaves every space it works in, but those in `stays`, in one write as well. */
export async function leaveEverywhere(
  ctx: Context,
  agent: string,
  stays: readonly string[] = [],
): Promise<void> {
  if (!ctx.resources.roster) return;
  await must(ctx, "manage", ORG, "Only the org's owners and admins change its team.");
  const system = ctx.as();
  const member = `agent:${agent}`;
  const seats = (await system.db.collection<Member>("member").find({ member }))
    .filter((seat) => !seat.on && !stays.includes(seat.space));
  for (const { space } of seats) appsOwn(ctx, space, { kind: "agent", id: agent });
  await system.db.collection("member").deleteMany({ _id: { $in: seats.map(({ _id }) => _id) } });
  for (const seat of seats) await endAt(ctx, seat.space, member, undefined, seat);
  await unseat(system, agent, seats.map(({ space }) => space));
}
