/**
 * The callback every authorization server sends people back to
 * (`/mcp-client/callback`): it finishes the sign-in as the person
 * (`mcp.callback`), then sends them to their own integrations, which say how
 * it went (`?mcp=connected`, `failed`).
 */
import type { Route } from "../../../../runtime/mod.ts";
import { personalOf, placePath } from "../../../spaces/contract.ts";

const back = (location: string) =>
  new Response(null, {
    status: 302,
    headers: {
      location,
      "cache-control": "no-store",
      "referrer-policy": "no-referrer",
    },
  });

const callbackRoute: Route = async (request, { runtime, actor }) => {
  if (request.method !== "GET") return new Response("Only GET", { status: 405 });
  if (actor.kind !== "person") return back("/");
  const yours = (how: "connected" | "failed") =>
    back(`${placePath(personalOf(actor.id), "tools")}&mcp=${how}`);
  const query = new URL(request.url).searchParams;
  const asked = Object.fromEntries(
    ["state", "code", "iss", "error"].flatMap((name) => {
      const value = query.get(name);
      return value === null ? [] : [[name, value.slice(0, name === "error" ? 200 : 2000)]];
    }),
  );
  try {
    await runtime.call("mcp.callback", asked, { actor });
    return yours("connected");
  } catch {
    return yours("failed");
  }
};

export default callbackRoute;
