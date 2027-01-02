/**
 * `computer.allowOrigin`: says ahead of time what an agent may do at a desk
 * when what the person set up runs (a routine), or takes that back. What it
 * is, and which version, come from whatever owns it (the `origins` resource),
 * never the caller. Only whoever would be asked there says it.
 */
import { defineAction, forbidden, inPerson, invalid } from "../../../runtime/mod.ts";
import { letOrigin, type Origin, originKey } from "../../chat/contract.ts";
import type { Desk } from "../collections/desk.ts";
import { answererOf } from "../lib/where.ts";
import { type Seen, sees } from "../../spaces/contract.ts";

/** What says what an origin is: `origins: { routine: { action: "routine.origin" } }`. */
type Origins = Record<string, { action: string } | null>;
/** An origin, who it runs as, and the spaces it runs in. */
type Found = { origin: Origin; by: string; in: Seen };

export default defineAction({
  description: "Lets an agent do a kind of work at a desk when a routine runs, or stops letting it",
  allow: inPerson,
  run: async (ctx, input: {
    /** @minLength 1 */
    kind: string;
    /** @minLength 1 */
    id: string;
    /** @minLength 1 */
    desk: string;
    /** @minLength 1 */
    agent: string;
    work: "terminal" | "jobs" | "writes";
    allow: boolean;
  }) => {
    const me = ctx.actor!.id;
    const scope = { owner: me, on: input.desk, agent: input.agent, work: input.work };
    if (!input.allow) {
      await ctx.db.collection("grant").deleteMany({
        ...scope,
        origin: originKey({ kind: input.kind, id: input.id }),
      });
      return { allowed: false };
    }
    const says = (ctx.resources.origins as Origins | undefined)?.[input.kind]?.action;
    const found = says ? await ctx.call<Found | null>(says, { id: input.id }) : null;
    const desk = await ctx.db.collection<Desk>("desk").findOne({ _id: input.desk });
    if (!found || !desk || !sees(found.in, desk.in)) throw invalid("That can't be allowed here.");
    if (answererOf(desk, found.by) !== me) {
      throw forbidden("Whoever answers for this computer says that.");
    }
    await letOrigin(ctx, { ...scope, origin: found.origin, also: { computer: desk.computer } });
    return { allowed: true };
  },
});
