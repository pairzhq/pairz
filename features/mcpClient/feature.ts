/**
 * MCP client: people connect outside MCP servers at runtime, and agents in
 * that space use their tools. The app is the client: tokens stay here, never
 * on a computer, and every engine gets the tools through chat's one tool path.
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
