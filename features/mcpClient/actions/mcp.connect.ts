/**
 * Connects with the person's own account. An address without a space is
 * personal. An address with a space adds to that catalog. Either way the
 * org's policy can require approval before any request reaches the server.
 * `shared`: a space's managers lend this sign-in to everyone in that space (a
 * service account); never the org's servers or a personal one. The entry's
 * mode can decide it: one account for the space (`space`) is its managers'
 * to connect, shared; one nobody signs in to (`none`) is turned on by who may
 * change it, for everyone it's installed for, and refused if it asks for a
 * sign-in. An entry whose sign-in server registers no clients by itself is
 * marked as needing its setup (`mcp_setup`): a client given in `mcp.edit`.
 * Unrecorded: a pasted token or an OAuth link goes through.
 */
import { type Context, defineAction, failure, forbidden, inPerson } from "../../../runtime/mod.ts";
import { digest, seal } from "../../accounts/contract.ts";
import { must } from "../../spaces/contract.ts";
import type { McpConnected, McpPending } from "../contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import { add, mayChange, modeOf, open, servers, visible } from "../lib/catalog.ts";
import { reachable } from "../lib/http.ts";
import { ORG, SELF } from "../lib/policy.ts";
import { open as session, type Unauthorized } from "../lib/rpc.ts";
import { clientSecretOf, connections, listed, notLoadedOf } from "../lib/session.ts";
import { settingsOf } from "../lib/settings.ts";
import { guarded } from "../lib/http.ts";
import { begin } from "../lib/signin.ts";
import { discover } from "../lib/auth.ts";

/** @maxLength 500 */
type ToolName = string;

/** One installed with no sign-in that asks for one: it's installed for each person instead. */
const signsInAfterAll = (name: string) =>
  failure(
    "mcp_signs_in",
    `${name} asks for a sign-in: install it so each person signs in, or with one account for the space`,
    { public: true },
  );

/** Whether a server says how to sign in to it (its metadata, RFC 9728 or 8414). */
const signsIn = (ctx: Context, url: string) =>
  discover(guarded(ctx, settingsOf(ctx)), url, "").then(() => true, () => false);

export default defineAction({
  description:
    "Connects an MCP server with the person's own account, so their agents can use its tools",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    // One of the catalog's, by its id.
    /** @maxLength 64 */
    server?: string;
    // Or one by its address. Omit space for a personal server ("*": the org's).
    /** @maxLength 2000 */
    url?: string;
    /** @pattern ^[a-z][a-z0-9-]{0,23}$ */
    name?: string;
    /** @maxLength 200 */
    space?: string;
    // Of one by its address: the tools it may offer ("*": all; all, unless said).
    /** @maxItems 500 */
    tools?: ToolName[];
    // Anyone's in its space, on this sign-in (a service account): its managers only.
    shared?: boolean;
    // For a server without OAuth: a token pasted in.
    /** @maxLength 8000 */
    token?: string;
    // For an authorization server that registers no clients by itself.
    /** @maxLength 500 */
    clientId?: string;
    /** @maxLength 2000 */
    clientSecret?: string;
  }): Promise<McpConnected | McpPending> => {
    const person = ctx.actor!.id;
    let entry = input.server ? await servers(ctx).findOne({ _id: input.server }) : undefined;
    if (input.server) {
      if (!entry || !await visible(ctx, entry)) {
        throw failure("not_found", "No such server here", { public: true });
      }
    } else {
      const { url, name, space, tools, clientId, clientSecret } = input;
      if (!url || !name || space === "") {
        throw failure("invalid", "Give a server, or its address and a name", {
          public: true,
        });
      }
      entry = await add(ctx, { url, name, space, tools, clientId, clientSecret });
    }
    if (!entry) throw failure("not_found", "No such server here", { public: true });
    if (entry.status === "pending") return { server: entry._id, status: "pending" };
    if (!await open(ctx, entry)) {
      throw forbidden("This org's spaces have no servers: only the org's own.");
    }
    const _id = (await digest(`${person}\n${entry.in}\n${entry.name}`)).slice(0, 32);
    const before = await connections(ctx).findOne({ _id });
    const mode = modeOf(entry);
    if (mode === "none" && input.token) {
      throw failure("invalid", "Nobody signs in to this integration: it takes no key", {
        public: true,
      });
    }
    if (mode === "none" && !await mayChange(ctx, entry)) {
      throw forbidden("Who installed it, or manages there, turns it on for everyone.");
    }
    // One account for the space, or none at all: everyone's it's installed for.
    const shared = mode === "each" ? input.shared ?? before?.shared : entry.in !== SELF;
    if (mode === "space") {
      await must(ctx, "manage", entry.in, "A manager of this space connects its one account.");
    } else if (entry.in === ORG || entry.in === SELF) {
      if (shared && mode === "each") {
        throw forbidden("Only a space's servers are shared: each person connects their own.");
      }
    } else {
      await must(ctx, shared ? "manage" : "write", entry.in, "You can't connect servers there.");
    }
    const settings = settingsOf(ctx);
    const doc: Connection = {
      _id,
      person,
      in: entry.in,
      name: entry.name,
      url: entry.url,
      server: entry._id,
      status: "signing_in",
      ...(shared ? { shared: true } : {}),
      off: before?.off ?? [],
      ...(before?.toolsOff ? { toolsOff: before.toolsOff } : {}),
      rev: 0,
    };
    // The whole check, lookup and all: the org's yes was for a server, not wherever its name leads.
    await reachable(new URL(doc.url), settings);
    const { token } = input;
    if (token) {
      doc.tokens = await seal(settings.key, _id, { access: token, account: "pasted" });
    }
    // Where the person signs in. A sign-in server that registers no clients by
    // itself leaves the entry needing its setup (a client of its own, mcp.edit).
    const chosen = entry;
    const signIn = async () =>
      await begin(ctx, doc, {
        clientId: chosen.clientId,
        clientSecret: await clientSecretOf(ctx, chosen._id, chosen.secret),
      }).catch(async (error) => {
        if ((error as { code?: string }).code === "mcp_setup") {
          await servers(ctx).updateOne({ _id: chosen._id }, { $set: { setup: true } });
        }
        throw error;
      });
    try {
      const opened = await session({
        url: doc.url,
        fetch: guarded(ctx, settings),
        token,
        maxBytes: settings.maxBytes,
      });
      const found = await listed(ctx, entry.name, opened).finally(() => opened.close());
      // It answered without a sign-in, but signs people in (Gmail's lists its
      // tools to anyone, and runs none): it's signed in to, not "connected".
      if (!token && (entry.clientId || await signsIn(ctx, doc.url))) {
        if (mode === "none") throw signsInAfterAll(entry.name);
        const started = await signIn();
        const { status: _, ...tools } = found;
        await connections(ctx).replaceOne({ _id }, { ...doc, ...tools }, { upsert: true });
        return { ...started, server: entry._id };
      }
      await connections(ctx).replaceOne({ _id }, { ...doc, ...found }, { upsert: true });
      return {
        connection: _id,
        server: entry._id,
        status: "connected",
        version: found.version,
        tools: found.tools.map((t) => t.as),
        ...notLoadedOf(found.notLoaded),
      };
    } catch (error) {
      if ((error as Unauthorized).code !== "mcp_unauthorized") throw error;
      if (token) throw failure("mcp_auth", "The server refused that token", { public: true });
      if (mode === "none") throw signsInAfterAll(entry.name);
      const started = await signIn();
      await connections(ctx).replaceOne({ _id }, doc, { upsert: true });
      return { ...started, server: entry._id };
    }
  },
});
