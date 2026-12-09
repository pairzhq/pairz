/**
 * `invitation.send`: how people join a shared space. Its managers invite an
 * email, with a role; whoever signs in with that email sees it, and joins by
 * accepting (`invitation.accept`) or turns it down (`invitation.decline`).
 * Sending answers the same whether the address has an account or not.
 */
import { type Context, defineAction, inPerson } from "../../../runtime/mod.ts";
import { joinable } from "../lib/personal.ts";
import { must } from "../lib/can.ts";
import { memberKey, orgRoleOf, rolesOf } from "../lib/reach.ts";
import type { DirectoryPort } from "../lib/org.ts";
import { namesFor } from "../lib/names.ts";
import { refused } from "../lib/invitations.ts";

/** An email address, as invitations hold it. */
const EMAIL = /^[^\s@]+@[^\s@]+$/;

export default defineAction({
  description:
    "Invites someone into a shared space by email, with a role; they join once they accept",
  allow: inPerson,
  run: async (ctx, input: {
    space: string;
    /** @maxLength 254 */
    email: string;
    role?: string;
  }) => {
    const email = input.email.trim().toLowerCase();
    if (!EMAIL.test(email)) throw refused("invalid", "That isn't an email address.");
    const role = input.role ?? "editor";
    if (!(role in rolesOf(ctx))) {
      throw refused("invalid", `No role "${role}".`);
    }
    await must(ctx, "manage", input.space, `You don't manage "${input.space}".`);
    const space = await ctx.as().db.collection("space").findOne({ _id: input.space });
    joinable(space, "person:");
    const invitation = `${input.space}|${email}`;
    await ctx.db.collection("invitation").replaceOne({ _id: invitation }, {
      space: input.space,
      name: String(space?.name ?? input.space),
      email,
      role,
      by: memberKey(ctx.actor!),
      at: new Date().toISOString(),
    }, { upsert: true });
    await joinsTheOrg(ctx, email);
    return { invitation };
  },
});

/**
 * In an app serving many orgs, someone not in this org yet gets there by an
 * invitation to it too: as a guest, who reaches only the spaces they're let
 * into (an invitation of the org's own, waiting already, stays as it is).
 */
async function joinsTheOrg(ctx: Context, email: string) {
  const directory = ctx.resources.directory as DirectoryPort | undefined;
  if (!directory?.invite) return;
  const known = await ctx.as().db.collection("person").findOne({ email });
  if (known && await orgRoleOf({ kind: "person", id: String(known._id) }, ctx.as())) return;
  if ((await directory.invites()).some((waiting) => waiting.email === email)) return;
  // Who invited them, by name: what the org's invitation says.
  const [from] = Object.values(await namesFor(ctx, [ctx.actor!.id]));
  await directory.invite({ email, role: "guest", by: ctx.actor!.id, ...(from ? { from } : {}) });
}
