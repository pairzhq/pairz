/**
 * `mcp.connect`: a server by its address, at runtime, for a space. Unrecorded:
 * a pasted token goes through.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import { digest, seal } from "../../access/accounts/contract.ts";
import { must } from "../../access/spaces/contract.ts";
import type { McpConnected } from "../contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import { guarded, reachable } from "../lib/http.ts";
import { open, type Unauthorized } from "../lib/rpc.ts";
import { connections, listed } from "../lib/session.ts";
import { settingsOf } from "../lib/settings.ts";
import { begin } from "../lib/signin.ts";

export default defineAction({
  description: "Connects an MCP server, so agents in a space can use its tools",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 2000 */
    url: string;
    /** @pattern ^[a-z][a-z0-9-]{0,23}$ */
    name: string;
    /** @maxLength 200 */
    space: string;
    shared?: boolean;
    // For a server without OAuth: a token pasted in.
    /** @maxLength 8000 */
    token?: string;
    // For an authorization server that registers no clients by itself.
    /** @maxLength 500 */
    clientId?: string;
    /** @maxLength 2000 */
    clientSecret?: string;
  }): Promise<McpConnected> => {
    const { url, name, space, shared, token, clientId, clientSecret } = input;
    const person = ctx.actor!.id;
    await must(ctx, shared ? "manage" : "write", space, "You can't connect servers there.");
    const settings = settingsOf(ctx);
    if (!URL.canParse(url)) throw failure("invalid", "That isn't an address", { public: true });
    const address = new URL(url);
    address.hash = "";
    await reachable(address, settings);
    const _id = (await digest(`${person}\n${space}\n${name}`)).slice(0, 32);
    const doc: Connection = {
      _id,
      person,
      in: space,
      name,
      url: address.toString(),
      status: "signing_in",
      ...(shared ? { shared: true } : {}),
      off: [],
      rev: 0,
      ...(token
        ? { tokens: await seal(settings.key, _id, { access: token, account: "pasted" }) }
        : {}),
    };
    try {
      const session = await open({
        url: doc.url,
        fetch: guarded(ctx, settings),
        token,
        maxBytes: settings.maxBytes,
      });
      const found = await listed(ctx, name, session).finally(() => session.close());
      await connections(ctx).replaceOne({ _id }, { ...doc, ...found }, { upsert: true });
      return {
        connection: _id,
        status: "connected",
        version: found.version,
        tools: found.tools.map((t) => t.as),
      };
    } catch (error) {
      if ((error as Unauthorized).code !== "mcp_unauthorized") throw error;
      if (token) throw failure("mcp_auth", "The server refused that token", { public: true });
      const started = await begin(ctx, doc, { clientId, clientSecret });
      await connections(ctx).replaceOne({ _id }, doc, { upsert: true });
      return started;
    }
  },
});
