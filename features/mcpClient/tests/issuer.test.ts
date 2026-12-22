/**
 * An authorization server's issuer, as the resource names it and as its own
 * metadata does: the same URL written two ways is one issuer (Google Workspace's
 * MCP servers name "https://accounts.google.com/"; Google's metadata says
 * "https://accounts.google.com"), and another one is still refused.
 */
import { assertEquals, assertRejects } from "@std/assert";
import { test } from "../../../testing/mod.ts";
import { discover } from "../lib/auth.ts";

const MCP = "https://gmailmcp.example.test/mcp/v1";

function fakeFetch(named: string, says: string): typeof globalThis.fetch {
  return (input: RequestInfo | URL) => {
    const url = String(input instanceof Request ? input.url : input);
    if (url === "https://gmailmcp.example.test/.well-known/oauth-protected-resource/mcp/v1") {
      return Promise.resolve(Response.json({ resource: MCP, authorization_servers: [named] }));
    }
    if (url === "https://accounts.example.test/.well-known/openid-configuration") {
      return Promise.resolve(Response.json({
        issuer: says,
        authorization_endpoint: "https://accounts.example.test/o/oauth2/v2/auth",
        token_endpoint: "https://oauth2.example.test/token",
        code_challenge_methods_supported: ["plain", "S256"],
      }));
    }
    return Promise.resolve(new Response("not found", { status: 404 }));
  };
}

test("an issuer named with a trailing slash is the one its metadata names without", async () => {
  const found = await discover(
    fakeFetch("https://accounts.example.test/", "https://accounts.example.test"),
    MCP,
    "",
  );
  assertEquals(found.server.token_endpoint, "https://oauth2.example.test/token");
  assertEquals(found.resource, MCP);
});

test("metadata naming another issuer is still refused", async () => {
  await assertRejects(
    () =>
      discover(
        fakeFetch("https://accounts.example.test/", "https://evil.example.test"),
        MCP,
        "",
      ),
    Error,
    "names another",
  );
});
