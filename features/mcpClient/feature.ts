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
