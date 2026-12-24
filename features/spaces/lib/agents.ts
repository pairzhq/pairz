/**
 * Agents as members (with the chat feature): each one a member of its own,
 * `agent:<name>`, with a role (never manager): an editor answers there, a
 * viewer only reads it (for chats elsewhere). A new space starts with the
 * org's team, the first answering its new chats (the space's `agent`): the
 * app's default agents (its `agents` resource's), those something installed
 * for the whole org brings (the `orgTeams` resource: a plugin), but the ones
 * the org took off, then the org's own agents (`in: "*"`). Which are off is
 * kept with what brings them: for a default agent, on the org's document of
 * that name (`in: "*"`, `off`); for a plugin's, on its install record.
 * Agents people make are documents (the `shared` resource marks their
 * collection `member: "agent"`): a manager adds one they've met (where it
 * belongs, or works in a space they reach), or one the app declares.
 */
import {
  type Context,
  forbidden,
  type ReadContext,
  type TransactionScope,
} from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import { PERSONAL } from "./personal.ts";
import { ORG, rolesOf } from "./reach.ts";
import type { Shared } from "./rules.ts";

type Declared = Record<string, { default?: boolean; outside?: boolean }>;

/**
 * An `orgTeams` resource: who else brings agents to the org's team, by name.
 * `collection` keeps a document for each thing that does, the whole org's
 * (`space: "*"`), whose `team` lists its agents, the one to answer new chats
 * first. `set` is the Action that takes one off or puts it back
 * (`{ agent, off }`), for who runs the org: it writes that list and nothing
 * else.
 */
export type OrgTeam = { collection: string; set: string };

/** An agent on the org's team, as what brings it says; `off`, the org took it off. */
export type Teammate = { agent: string; off?: boolean };

/**
 * One of the agents brought to the org's team: whether it's off it, and what
 * says so, everything that brings it: the org's own document of an app's
 * default agent (`document`), and the `set` Actions of the rest.
 */
export type Brought = { agent: string; off: boolean; document?: true; set: string[] };

/**
 * The app's agents that join new spaces by themselves: its defaults, or the
 * first it declares that doesn't say `default: false`; none from outside.
 */
export function startingAgents(ctx: Pick<Context, "resources">): string[] {
  const declared = Object.entries((ctx.resources.agents ?? {}) as Declared)
    .filter(([, a]) => !a.outside);
  const chosen = declared.filter(([, a]) => a.default);
  return (chosen.length ? chosen : declared.filter(([, a]) => a.default !== false).slice(0, 1))
    .map(([name]) => name);
}

/** An agent document the org keeps for itself (`in: "*"`): one of its own, or its version of the app's. */
type OrgAgent = {
  _id: string;
  in?: string;
  off?: boolean;
  outside?: boolean;
  at?: string;
};

/**
 * The agents the app and what's installed for the whole org bring to its
 * team, in order, those it took off among them. One that several bring is on
 * the team while any of them has it there. `db` reads as the system.
 */
export async function broughtTo(
  db: Pick<TransactionScope["db"], "collection">,
  ctx: Pick<Context, "resources">,
): Promise<Brought[]> {
  const team = new Map<string, Brought>();
  const bring = ({ agent, off = false }: Teammate, set?: string) => {
    const before = team.get(agent);
    const sets = [...before?.set ?? [], ...(set ? [set] : [])];
    team.set(agent, {
      agent,
      off: off && (before?.off ?? true),
      ...(before?.document || !set ? { document: true as const } : {}),
      set: [...new Set(sets)],
    });
  };
  const starting = startingAgents(ctx);
  const documents = backing(ctx, "agent");
  const off = starting.length && documents
    ? (await db.collection<OrgAgent>(documents).find({ in: ORG, off: true })).map((a) => a._id)
    : [];
  for (const agent of starting) bring({ agent, off: off.includes(agent) });
  const others = (ctx.resources.orgTeams ?? {}) as Record<string, OrgTeam | null>;
  for (const other of Object.values(others).filter((one) => one !== null)) {
    const kept = await db.collection<{ team?: Teammate[] }>(other.collection)
      .find({ space: ORG }, { sort: { at: 1 } });
    for (const one of kept.flatMap((doc) => doc.team ?? [])) bring(one, other.set);
  }
  return [...team.values()];
}

/** The org's team: the agents that join its new spaces, those brought first, then the org's own, oldest first. */
export async function teamOf(
  db: TransactionScope["db"],
  ctx: Pick<Context, "resources">,
): Promise<string[]> {
  const declared = (ctx.resources.agents ?? {}) as Declared;
  const collection = backing(ctx, "agent");
  const made = collection ? await db.collection<OrgAgent>(collection).find({ in: ORG }) : [];
  const own = made.filter((a) => !declared[a._id])
    .sort((a, b) => (a.at ?? "").localeCompare(b.at ?? "") || a._id.localeCompare(b._id))
    .map((a) => a._id);
  const brought = (await broughtTo(db, ctx)).filter((one) => !one.off).map((one) => one.agent)
    .filter((agent) => declared[agent] || own.includes(agent));
  return [...new Set([...brought, ...own])];
}

/** A new space's agents, as members (editors), and its `agent` field: who answers its new chats. */
export async function seat(tx: TransactionScope, ctx: Pick<Context, "resources">, space: string) {
  const agents = await teamOf(tx.db, ctx);
  for (const agent of agents) {
    await tx.db.collection("member").insertOne({
      _id: `${space}|agent:${agent}`,
      member: `agent:${agent}`,
      space,
      role: "editor",
    });
  }
  return agents[0] ? { agent: agents[0] } : {};
}

/** The collection whose documents are members of kind `kind` (`agent`), if one is. */
export function backing(ctx: Pick<ReadContext, "resources">, kind: string): string | undefined {
  const shared = (ctx.resources.shared ?? {}) as Shared;
  return Object.keys(shared).find((name) => shared[name].member === kind);
}

/** The ids of `kind` members of `spaces` (the agents working there). */
export async function membersOf(
  ctx: Pick<ReadContext, "db">,
  spaces: string[],
  kind: string,
): Promise<string[]> {
  if (!spaces.length) return [];
  const found = await ctx.db.collection<Member>("member").find({ space: { $in: spaces } });
  const prefix = `${kind}:`;
  return [
    ...new Set(
      found.filter((m) => !m.on && m.member.startsWith(prefix))
        .map((m) => m.member.slice(prefix.length)),
    ),
  ];
}

/**
 * Throws unless the caller may add agent `id`: one the app declares, or one
 * people made that they read (the rules: where it belongs, or works in a
 * space they reach). An app with neither (no chat) adds any.
 */
export async function mustKnow(ctx: Context, id: string) {
  const declared = (ctx.resources.agents ?? {}) as Declared;
  if (declared[id]) return;
  const collection = backing(ctx, "agent");
  if (!collection && !Object.keys(declared).length) return;
  if (collection && await ctx.db.collection(collection).findOne({ _id: id })) return;
  throw Object.assign(new Error(`No agent "${id}" that you know of.`), { code: "invalid" });
}

/**
 * Throws where an agent from outside would join a Personal space: it reaches
 * nothing there (lib/outside.ts), so it couldn't even read what it's asked.
 */
export async function mustFit(
  ctx: Context,
  id: string,
  space: Record<string, unknown> | null | undefined,
) {
  if (space?.kind !== PERSONAL) return;
  const collection = backing(ctx, "agent");
  const made = collection &&
    await ctx.as().db.collection<OrgAgent>(collection).findOne({ _id: id });
  const declared = ((ctx.resources.agents ?? {}) as Declared)[id];
  if (!declared?.outside && !(made && made.outside)) return;
  throw forbidden("An agent from outside doesn't work in a Personal space.");
}

/**
 * After agent `id` left `spaces` (or answers there no more): where it
 * answered new chats, the next agent answering there does (the app's
 * defaults first), or none.
 */
export async function unseat(system: Context, id: string, spaces: string[]) {
  const answered = await system.db.collection<{ _id: string; agent?: string }>("space").find({
    _id: { $in: spaces },
    agent: id,
  });
  for (const space of answered) {
    const roster = await rosterIn(system, space._id);
    if (roster.includes(id)) continue;
    const [next] = roster;
    await system.db.collection("space").updateOne(
      { _id: space._id },
      next ? { $set: { agent: next } } : { $unset: { agent: "" } },
    );
  }
}

/**
 * The agents that answer in `space`: those whose role there lets them
 * write (editors); a viewer reads it for chats elsewhere. The app's
 * defaults first, then its others, then those people made; each by name.
 */
export async function rosterIn(ctx: Pick<ReadContext, "db" | "resources">, space: string) {
  const roles = rolesOf(ctx);
  const starting = startingAgents(ctx);
  const declared = (ctx.resources.agents ?? {}) as Declared;
  const rank = (agent: string) => starting.includes(agent) ? 0 : declared[agent] ? 1 : 2;
  const members = await ctx.db.collection<Member>("member").find({ space });
  return members
    .filter((m) => !m.on && m.member.startsWith("agent:") && roles[m.role]?.includes("write"))
    .map((m) => m.member.slice("agent:".length))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b));
}
