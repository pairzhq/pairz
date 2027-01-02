/**
 * Where each integration stands for one person, in one place: the one rule
 * the Integrations lists, Settings' and the composer's "Can use" all
 * read (through `mcp.here`). An integration is a catalog entry; the caller's
 * own connection to it, or the one lent to everyone (a space's one account,
 * or one nobody signs in to), says whether it's ready, and as whom. What
 * isn't ready says who it waits on: the caller (`needs_you`, `needs_setup`),
 * a space's manager, or the org's owners and admins.
 */
import { type Context, matches, personOf } from "../../../runtime/mod.ts";
import { namesFor, only, ORG, personalOf, type Seen, seenIn } from "../../spaces/contract.ts";
import type { Connection } from "../collections/mcpConnection.ts";
import type { Server } from "../collections/mcpServer.ts";
import type { McpIntegration, McpIntegrationState, McpWaitingOn } from "../contract.ts";
import { listedIn, mayChange, modeOf, open, usedAt, verbsFor } from "./catalog.ts";
import { policyOf } from "./policy.ts";
import { connections } from "./session.ts";
import { lentAt } from "./usable.ts";

/** The integrations a list shows (the place's, catalog.ts's `listedIn`), and the connections behind them. */
export type Found = { entries: Server[]; connections: Connection[] };

/** What there is for the caller at a place, or in the org (`*`): theirs, and those lent them. */
export async function foundAt(ctx: Context, place: string): Promise<Found> {
  const me = personOf(ctx.actor)!;
  const entries = await listedIn(ctx, place);
  const ids = new Set(entries.map((entry) => entry._id));
  // One from before the catalog, with no entry, says itself where it's used.
  const here = place === ORG ? { in: seenIn(ORG) } : await usedAt(ctx, place);
  const there = (doc: Connection) => doc.server ? ids.has(doc.server) : matches(doc, here);
  const own = (await connections(ctx).find({ person: me })).filter(there);
  const lent: Connection[] = [];
  for (const doc of await connections(ctx).find({ shared: true })) {
    if (doc.person === me || !there(doc)) continue;
    if (place === ORG || await lentAt(ctx, doc, place)) lent.push(doc);
  }
  return { entries, connections: [...own, ...lent] };
}

/**
 * The spaces whose one account the caller may sign in for: those that see it, and they manage. None
 * for their own, in their Personal space: nobody else is there to lend it to.
 */
export async function lends(
  ctx: Context,
  entry: Pick<Server, "in" | "mode">,
): Promise<Seen> {
  const own = only(entry.in) === personalOf(personOf(ctx.actor)!) && modeOf(entry) === "each";
  if (own || entry.in.includes(ORG)) return [];
  const each = await Promise.all(
    entry.in.map(async (space) => (await verbsFor(ctx, [space])).has("manage") ? [space] : []),
  );
  return each.flat();
}

/** What needs the caller first, then what's ready, then what waits on someone else. */
const ORDER: Record<McpIntegrationState, number> = {
  needs_you: 0,
  needs_setup: 1,
  ready: 2,
  waiting: 3,
};

/**
 * Each integration for the caller, of those found at a place, and where it
 * stands for them. Never a token, nor a secret: a client id only for who may
 * change it.
 */
export async function integrations(
  ctx: Context,
  { entries, connections: found }: Found,
): Promise<McpIntegration[]> {
  const me = personOf(ctx.actor)!;
  const off = await policyOf(ctx) === "off";
  const names = await namesFor(ctx, [...new Set(found.map((doc) => doc.person))])
    .catch(() => ({} as Record<string, string>));
  const asOf = (doc: Connection) => ({
    id: doc.person,
    name: names[doc.person] ?? doc.person,
    mine: doc.person === me,
  });
  const rows: McpIntegration[] = [];
  for (const entry of entries) {
    const theirs = found.filter((doc) => doc.server === entry._id);
    const org = entry.in.includes(ORG);
    if (!org && off) continue;
    const mode = modeOf(entry);
    const manage = await mayChange(ctx, entry);
    const waitingOn: McpWaitingOn = org ? "admin" : "manager";
    const mine = theirs.find((doc) => doc.person === me);
    const lent = theirs.find((doc) => doc.person !== me);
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
      const mayConnect = (await lends(ctx, entry)).length > 0;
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
