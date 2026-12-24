/**
 * MCP client: integrations, outside MCP servers people install and connect at
 * runtime, whose tools agents use. Installed for the whole org (its owners
 * and admins), for a space (its managers, under the org's policy) or for one
 * person, each is used one way (`mode`): each person signs in with their own
 * account, a space's manager signs in once for everyone there, or nobody
 * signs in. Where one stands for each person (ready, as whom; needs them;
 * needs its setup; waits on a manager or an admin) is one rule, `mcp.here`'s.
 * The app is the client: tokens stay here, never on a computer, and every
 * engine gets the tools through chat's one tool path.
 *
 * A tool its server doesn't say only reads asks its person first (lib/ask.ts).
 * An agent uses the integrations its settings list (`integrations`; all, when
 * absent; none, for one from outside that lists none), checked where tools are
 * listed and where they're called (lib/apps.ts). Work an event started uses no
 * person's own sign-in, only what's the space's or the org's (lib/usable.ts).
 * An entry may say what its
 * tools use that's paid for (`mcp.add`'s `usage`): each call that did has it
 * on its event, as `ctx.use` puts it there (lib/usage.ts), and never at a
 * price its server names.
 *
 *   features: [models, chat, ...access, accounts, webTools, mcpClient, defineFeature({
 *     name: "app",
 *     resources: { mcpClient: { url: "https://app.example", key: secrets.mcpKey } },
 *   })]
 */
import { failure, type Feature, type Guard } from "../../runtime/mod.ts";

const NOBODY = { _id: { $in: [] } };

/** People read their own connections; sign-ins, registrations, the catalog and its policy are the feature's alone (read through its Actions). */
const rules: Guard = (actor, { collection, access, direct }) => {
  if (collection === "mcpFlow" || collection === "mcpRegistration") return NOBODY;
  if (collection === "mcpServer" || collection === "mcpPolicy") {
    if (direct && access === "write") {
      throw failure("forbidden", "The catalog and its policy change through their Actions.", {
        public: true,
      });
    }
    return NOBODY;
  }
  if (collection !== "mcpConnection") return undefined;
  if (direct && access === "write") {
    throw failure("forbidden", "Connections change through their Actions.", { public: true });
  }
  return actor.kind === "person" ? { person: actor.id } : NOBODY;
};

export default {
  requires: ["chat", "spaces", "accounts", "webTools"],
  guard: rules,
} satisfies Partial<Feature>;
