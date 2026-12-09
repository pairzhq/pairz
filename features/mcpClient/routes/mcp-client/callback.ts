/**
 * The callback every authorization server sends people back to
 * (`/mcp-client/callback`): it finishes the sign-in as the person
 * (`mcp.callback`), then sends them home saying how it went.
 */
import type { Route } from "../../../../runtime/mod.ts";
import type { McpConnected } from "../../contract.ts";

const back = (said: Record<string, string>) =>
  new Response(null, {
    status: 302,
    headers: {
      location: `/?${new URLSearchParams(said)}`,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });

const callbackRoute: Route = async (request, { runtime, actor }) => {
  if (request.method !== "GET") return new Response("Only GET", { status: 405 });
  if (actor.kind !== "person") return back({ mcp_failed: "signed_out" });
  const query = new URL(request.url).searchParams;
  const asked = Object.fromEntries(
    ["state", "code", "iss", "error"].flatMap((name) => {
      const value = query.get(name);
      return value === null ? [] : [[name, value.slice(0, name === "error" ? 200 : 2000)]];
    }),
  );
  try {
    const done = await runtime.call<McpConnected>("mcp.callback", asked, { actor });
    return back({ mcp_connected: done.connection });
  } catch (error) {
    return back({ mcp_failed: String((error as { code?: unknown }).code ?? "failed") });
  }
};

export default callbackRoute;
