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
import { defineFeature, failure, type Feature, type Guard } from "../../../runtime/mod.ts";
import { useAction } from "./actions/use.ts";
import {
  authorizeAction,
  callbackAction,
  connectAction,
  disconnectAction,
  refreshAction,
  setAction,
} from "./actions/connections.ts";
import { mcpConnection, mcpFlow, mcpRegistration } from "./collections/connection.ts";
import { connectionTools } from "./resources/source.ts";
import { callbackRoute, metadataRoute } from "./routes/oauth.ts";
import { CALLBACK_PATH, METADATA_PATH } from "./shared/settings.ts";

export * from "./contract.ts";

const NOBODY = { _id: { $in: [] } };

/** People read their own connections; sign-ins and registrations are the feature's alone. */
const rules: Guard = (actor, { collection, access, direct }) => {
  if (collection === "mcpFlow" || collection === "mcpRegistration") return NOBODY;
  if (collection !== "mcpConnection") return undefined;
  if (direct && access === "write") {
    throw failure("forbidden", "Connections change through their Actions.", { public: true });
  }
  return actor.kind === "person" ? { person: actor.id } : NOBODY;
};

export const mcpClient: Feature = defineFeature({
  name: "mcpClient",
  requires: ["chat", "spaces", "accounts", "webTools"],
  collections: { mcpConnection, mcpFlow, mcpRegistration },
  actions: {
    "mcp.connect": connectAction,
    "mcp.authorize": authorizeAction,
    "mcp.callback": callbackAction,
    "mcp.refresh": refreshAction,
    "mcp.set": setAction,
    "mcp.disconnect": disconnectAction,
    "mcp.use": useAction,
  },
  guard: rules,
  routes: { [CALLBACK_PATH]: callbackRoute, [METADATA_PATH]: metadataRoute },
  resources: { mcpClient: {}, toolSources: { mcp: connectionTools } },
});

export default mcpClient;
