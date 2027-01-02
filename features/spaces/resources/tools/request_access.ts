/**
 * `request_access`, for agents: asks the managers of a space the agent (or
 * its person) can't reach to let them in, with a reason. They decide; it
 * doesn't wait. Not for an agent working for a contact: a contact is let
 * into its chat alone.
 */
import { principalOf } from "../../../../runtime/mod.ts";
import type { Tool, ToolContext } from "../../../chat/contract.ts";
import { PERSONAL } from "../../lib/personal.ts";
import { memberKey } from "../../lib/reach.ts";
import { nameOf, namesFor } from "../../lib/names.ts";

// What it's asked with: `pairz gen` writes its input from this type (a `//` comment, so the input
// has no description). Open, as its schema always was: chat closes every tool's input it offers,
// so a field more is refused all the same.
type Asking = { space: string; reason: string; [field: string]: unknown };

export default {
  // Nor for an agent from outside: it's told of no other space.
  outside: false,
  offer: (_agent, _thread, ctx) => principalOf(ctx.actor)?.kind !== "contact",
  description: "Ask the managers of a space you can't see to let the person you work for in, " +
    "saying why. Use it when what you need is somewhere you aren't allowed.",
  run: async ({ space, reason }: Asking, ctx: ToolContext) => {
    const who = (ctx.actor?.for ?? ctx.actor) as { kind: string; id: string } | undefined;
    if (!who) return "Nobody to ask for.";
    if (principalOf(ctx.actor)?.kind === "contact") {
      return "Not here: someone outside the org is let into this conversation alone.";
    }
    // Found by name, whoever can see it: the person named it. Nobody asks into a Personal space.
    const system = ctx.as();
    const found = (await system.db.collection<{ _id: string; name: string }>("space")
      .find({ kind: { $ne: PERSONAL } }))
      .find((s) => s.name.toLowerCase() === space.toLowerCase() || s._id === space);
    if (!found) return `No space called "${space}".`;
    await system.db.collection("request").updateOne(
      { _id: `${found._id}|${memberKey(who)}` },
      {
        $set: {
          space: found._id,
          member: memberKey(who),
          by: ctx.agent,
          reason,
          at: new Date().toISOString(),
        },
      },
      { upsert: true },
    );
    const named = who.kind === "person" ? nameOf(who.id, await namesFor(ctx, [who.id])) : who.id;
    // As it was named: found by its id, its name isn't theirs to learn.
    return `Asked ${space}'s managers to let ${named} in. They'll decide; nothing ` +
      "changes until they do.";
  },
} satisfies Tool<Asking>;
