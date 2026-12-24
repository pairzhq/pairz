/**
 * Where each integration stands for one person, in one place: the one rule
 * the Integrations lists, Profile's Toolbox and the composer's "Can use" all
 * read (through `mcp.here`). An integration is a catalog entry; the caller's
 * own connection to it, or the one lent to everyone (a space's one account,
 * or one nobody signs in to), says whether it's ready, and as whom. What
 * isn't ready says who it waits on: the caller (`needs_you`, `needs_setup`),
 * a space's manager, or the org's owners and admins.
 */
import { type Context, personOf } from "../../../runtime/mod.ts";
import { may, namesFor } from "../../spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import type { Server } from "../collections/mcpServer.ts";
import type { McpIntegration, McpIntegrationState, McpWaitingOn } from "../contract.ts";
import { mayChange, modeOf, open, servers, visible } from "./catalog.ts";
import { ORG, policyOf, SELF } from "./policy.ts";
import { connections } from "./session.ts";

/**
 * The connections an integration list reads: with a space, the caller's own
 * (there, personal and the org's) and those lent there (the space's shared
 * ones, and the org's nobody signs in to); without, all the caller's own, and
 * the org's lent ones.
 */
export async function connectionsFor(ctx: Context, space?: string): Promise<Connection[]> {
  const me = personOf(ctx.actor)!;
  const own = await connections(ctx).find(
    space ? { person: me, in: { $in: [space, SELF, ORG] } } : { person: me },
  );
  const lent = (await connections(ctx).find({
    in: { $in: space ? [space, ORG] : [ORG] },
    shared: true,
  })).filter((doc) => doc.person !== me);
  return [...own, ...lent];
}

/** The catalog entries a list shows: the org's and the caller's personal ones, and the space's (with one). */
async function entriesFor(ctx: Context, found: Connection[], space?: string) {
  const ids = [...new Set(found.flatMap((doc) => doc.server ? [doc.server] : []))];
  const places = space ? [space, ORG, SELF] : [ORG, SELF];
  const seen: Server[] = [];
  for (
    const entry of await servers(ctx).find(
      { $or: [{ in: { $in: places } }, { _id: { $in: ids } }] },
      { sort: { name: 1 } },
    )
  ) {
    if (await visible(ctx, entry)) seen.push(entry);
  }
  return seen;
}

/** What needs the caller first, then what's ready, then what waits on someone else. */
const ORDER: Record<McpIntegrationState, number> = {
  needs_you: 0,
  needs_setup: 1,
  ready: 2,
  waiting: 3,
};

/**
 * Each integration for the caller: with a space, the ones that work there
 * (the space's, the org's, and their personal ones); without, the org's,
 * their personal ones, and the spaces' they connected. Never a token, nor a
 * secret: a client id only for who may change it.
 */
export async function integrations(
  ctx: Context,
  space?: string,
  found?: Connection[],
): Promise<McpIntegration[]> {
  const me = personOf(ctx.actor)!;
  found ??= await connectionsFor(ctx, space);
  const entries = await entriesFor(ctx, found, space);
  const off = await policyOf(ctx) === "off";
  const names = await namesFor(ctx, [...new Set(found.map((doc) => doc.person))])
    .catch(() => ({} as Record<string, string>));
  const asOf = (doc: Connection) => ({
    id: doc.person,
    name: names[doc.person] ?? doc.person,
    mine: doc.person === me,
  });
  const manages = new Map<string, boolean>();
  const managesSpace = async (id: string) => {
    if (!manages.has(id)) manages.set(id, await may(ctx, "manage", id));
    return manages.get(id)!;
  };
  const rows: McpIntegration[] = [];
  for (const entry of entries) {
    // Their spaces' that they didn't connect aren't theirs to see from Profile.
    const theirs = found.filter((doc) => doc.server === entry._id);
    if (!space && entry.in !== ORG && entry.in !== SELF && !theirs.some((d) => d.person === me)) {
      continue;
    }
    if (entry.in !== ORG && off) continue;
    const mode = modeOf(entry);
    const manage = await mayChange(ctx, entry);
    const waitingOn: McpWaitingOn = entry.in === ORG ? "admin" : "manager";
    const mine = theirs.find((doc) => doc.person === me);
    const lent = theirs.find((doc) => doc.person !== me && doc.shared && doc.in === space);
    const base = {
      server: entry._id,
      name: entry.name,
      url: entry.url,
      in: entry.in,
      mode,
      manage,
      ...(entry.header ? { header: entry.header } : {}),
      ...(manage && entry.clientId ? { clientId: entry.clientId } : {}),
      ...(manage && entry.secret ? { hasSecret: true } : {}),
    };
    const row = (
      state: McpIntegrationState,
      more: Partial<McpIntegration> = {},
    ): McpIntegration => ({ ...base, state, ...more });
    if (entry.status === "pending" || !await open(ctx, entry)) {
      rows.push(row("waiting", { waitingOn: "admin" }));
    } else if (entry.setup && !entry.clientId) {
      rows.push(manage ? row("needs_setup") : row("waiting", { waitingOn }));
    } else if (mode === "none") {
      // Nobody's connection: ready once checked; asking for a sign-in, it needs who installed it.
      rows.push(
        entry.listed && !entry.problem
          ? row("ready")
          : manage
          ? row("needs_you")
          : row("waiting", { waitingOn }),
      );
    } else if (mode === "space") {
      const one = [mine, lent].find((doc) => doc?.shared);
      const mayConnect = entry.in !== ORG && entry.in !== SELF && await managesSpace(entry.in);
      rows.push(
        one?.status === "connected"
          ? row("ready", { connection: one._id, as: asOf(one) })
          : mayConnect
          ? row("needs_you", one && one.person === me ? { connection: one._id } : {})
          : row("waiting", { waitingOn: "manager" }),
      );
    } else if (mine?.status === "connected") {
      rows.push(row("ready", { connection: mine._id, as: asOf(mine) }));
    } else if (lent?.status === "connected") {
      rows.push(row("ready", { connection: lent._id, as: asOf(lent) }));
    } else {
      rows.push(row("needs_you", mine ? { connection: mine._id } : {}));
    }
  }
  // Connections from before the catalog: each one the caller's own, as it stands.
  for (const doc of found) {
    if (doc.server || doc.person !== me) continue;
    rows.push({
      name: doc.name,
      url: doc.url,
      in: doc.in,
      mode: "each",
      manage: false,
      connection: doc._id,
      ...(doc.status === "connected"
        ? { state: "ready" as const, as: asOf(doc) }
        : { state: "needs_you" as const }),
    });
  }
  rows.sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name));
  return rows;
}
