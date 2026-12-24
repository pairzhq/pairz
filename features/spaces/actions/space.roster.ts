/**
 * `space.roster`: who answers in a space, for chat (its `roster` resource):
 * the agents that are editors there, and the one answering its new chats
 * (`space.agent`). As the asker: a space they don't reach has nobody for
 * them, unless they're present there through a document of it (a contact,
 * in its chat): who answers isn't content, and only agents are listed, so
 * it's read for them as the system.
 */
import { type Context, defineAction } from "../../../runtime/mod.ts";
import { rosterIn } from "../lib/agents.ts";
import { present } from "../lib/can.ts";

export default defineAction({
  description: "Who works in a space: its agents, and the one answering its new chats",
  record: false,
  atomic: true,
  run: async (ctx, input: { space: string }) => {
    let reader: Context = ctx;
    const find = () =>
      reader.db.collection<{ agent?: string }>("space").findOne({ _id: input.space });
    let space = await find();
    if (!space && await present(ctx, input.space)) {
      reader = ctx.as();
      space = await find();
    }
    if (!space) return { agents: [] };
    const agents = await rosterIn(reader, input.space);
    const answers = space.agent && agents.includes(space.agent) ? space.agent : agents[0];
    return { agents, ...(answers ? { default: answers } : {}) };
  },
});
