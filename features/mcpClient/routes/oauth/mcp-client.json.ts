/**
 * The app's client metadata document as an MCP client
 * (`/oauth/mcp-client.json`, whose address is its client id).
 */
import type { Route } from "../../../../runtime/mod.ts";
import { appAddress, CALLBACK_PATH, METADATA_PATH, settingsOf } from "../../lib/settings.ts";

const metadataRoute: Route = (request, { runtime }) => {
  if (request.method !== "GET") return new Response("Only GET", { status: 405 });
  const settings = settingsOf({ resources: runtime.describe().resources });
  const id = appAddress(settings, METADATA_PATH);
  if (!id) return new Response("Not found", { status: 404 });
  return Response.json({
    client_id: id,
    client_name: settings.clientName,
    client_uri: new URL(id).origin,
    redirect_uris: [appAddress(settings, CALLBACK_PATH)],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    application_type: "web",
  });
};

export default metadataRoute;
