/**
 * An agent people made is removed (`agent.deleted`, with the chat feature):
 * it leaves every space it worked in, and where it was the default responder,
 * the next agent there does. One the app declares isn't gone with the org's
 * version of it (`agent.reset`): it works where it did, as the app has it.
 */
import { defineProcessor } from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import { unseat } from "../lib/agents.ts";

export default defineProcessor({
  on: "agent.deleted",
  run: async (ctx, event) => {
    const id = String(event.data._id);
    if (Object.hasOwn(ctx.resources.agents ?? {}, id)) return;
    const system = ctx.as();
    const members = system.db.collection<Member>("member");
    const seats = await members.find({ member: `agent:${id}` });
    for (const seat of seats) await members.deleteOne({ _id: seat._id });
    await unseat(system, id, seats.map((m) => m.space));
  },
});
