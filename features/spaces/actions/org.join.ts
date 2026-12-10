/**
 * `org.join`: someone let into the org, by the host (as the system), once the
 * directory says they belong, or by an import: with a role the first time
 * (member by default); coming back keeps the role they have (`org.role`
 * changes it). Atomic: an import calls it in its transaction.
 */
import { defineAction } from "../../../runtime/mod.ts";
import { type OrgRole, orgRoleOf } from "../lib/reach.ts";
import { keepProfileOf } from "../lib/profile.ts";
import { join } from "../lib/org.ts";

export default defineAction({
  description:
    "Lets someone into the org, with a role the first time (member by default): the host's",
  atomic: true,
  // No `allow`: only the system calls it, once the directory says they belong.
  run: async (ctx, input: { person: string; role?: OrgRole }) => {
    const held = await orgRoleOf({ kind: "person", id: input.person }, ctx.as());
    // The role given is for joining: coming back keeps the role they have (`org.role` changes it).
    // How they show, kept (people from before profiles, too).
    await keepProfileOf(ctx, input.person);
    if (held) return { role: held };
    await join(ctx, input.person, input.role ?? "member");
    return { role: input.role ?? "member" };
  },
});
