/**
 * Where agents work (with the chat feature). Each says so in its own list
 * (`in`, seen.ts), like anything else the org has: it works in the spaces
 * that see it, and what it's used for is theirs. One people made is a
 * document (the `agent` collection, `works` in the `shared` resource). One
 * the app declares (its `agents` resource) needs none: its defaults work
 * everywhere, guests' chats too, the rest nowhere, until the org or a space
 * says otherwise, which its document then does. So a new space has the org's
 * agents at once, and nothing is copied into it.
 *
 * The app's own spaces (declared.ts) have the agents it declares there, and
 * of the others only those that name them.
 */
import { type Context, forbidden, invalid, type ReadContext } from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import type { Space } from "../collections/space.ts";
import { readersOf } from "./audience.ts";
import { declaredOf } from "./declared.ts";
import { PERSONAL } from "./personal.ts";
import { live, narrows, ORG, reachOf, verbsOn } from "./reach.ts";
import type { Shared } from "./rules.ts";
import {
  ALL,
  GUESTS,
  isPersonal,
  listOf,
  only,
  OUT,
  type Seen,
  sees,
  spacesOn,
  tidy,
} from "./seen.ts";

/** The collection of agents people made, and what the org says of the app's. */
export const AGENT = "agent";

type Declared = Record<string, { default?: boolean; outside?: boolean; name?: string }>;
type Reads = Pick<ReadContext, "db" | "resources">;

/** An agent and the list of who it works for. */
export type Placed = { id: string; in: Seen };
/** What's kept of one that says where it works. */
type Kept = { _id: string; in: Seen; name?: string; outside?: boolean };

const declaredBy = (ctx: Pick<ReadContext, "resources">) =>
  (ctx.resources.agents ?? {}) as Declared;

/** Whether this app keeps agents (the team feature does): with none, they work where it declares. */
export const keepsAgents = (ctx: Pick<ReadContext, "resources">): boolean =>
  !!(ctx.resources.shared as Shared | undefined)?.[AGENT]?.works;

/**
 * The app's agents that work everywhere unless someone says otherwise, in order: its defaults, or
 * the first it declares that doesn't say `default: false`; none from outside.
 */
export function startingAgents(ctx: Pick<ReadContext, "resources">): string[] {
  const declared = Object.entries(declaredBy(ctx)).filter(([, a]) => !a.outside);
  const chosen = declared.filter(([, a]) => a.default);
  return (chosen.length ? chosen : declared.filter(([, a]) => a.default !== false).slice(0, 1))
    .map(([name]) => name);
}

/** The app's own spaces that have this agent, as it declares. */
const appsPlaces = (ctx: Pick<ReadContext, "resources">, agent: string): string[] =>
  Object.keys(ctx.resources.spaces ?? {}).filter((space) =>
    declaredOf(ctx, space)?.agents?.includes(agent)
  );

/**
 * An agent's list: what its document says, else as the app has it while nobody said otherwise
 * (its default agents everywhere, the rest nowhere); and the app's own spaces that have it.
 */
export function listedFor(
  ctx: Pick<ReadContext, "resources">,
  agent: string,
  said?: Seen,
): Seen {
  const list = said ?? (startingAgents(ctx).includes(agent) ? [ALL, GUESTS] : []);
  const its = appsPlaces(ctx, agent);
  return its.length ? tidy([...list, ...its])! : list;
}

/** Where an agent works, by its list (none: nowhere). `ctx` reads as the system. */
export async function placesOf(ctx: Reads, agent: string): Promise<Seen> {
  const kept = keepsAgents(ctx)
    ? await ctx.db.collection<Kept>(AGENT).findOne({ _id: agent })
    : null;
  return listedFor(ctx, agent, kept?.in);
}

/** Every agent there is, each with its list, in the order people see them. As the system. */
export async function everyAgent(ctx: Reads): Promise<Placed[]> {
  const declared = declaredBy(ctx);
  const first = startingAgents(ctx);
  const kept = keepsAgents(ctx)
    ? await ctx.db.collection<Kept>(AGENT).find({}, { projection: { in: 1, name: 1 } })
    : [];
  const lists = new Map<string, Seen>([
    ...Object.keys(declared).map((id): [string, Seen] => [id, listedFor(ctx, id)]),
    // What only says where one of the app's works is no agent once the app has it no more.
    ...kept.filter((a) => declared[a._id] || a.name)
      .map((a): [string, Seen] => [a._id, listedFor(ctx, a._id, a.in)]),
  ]);
  const rank = (id: string) =>
    first.includes(id) ? first.indexOf(id) : first.length + (declared[id] ? 0 : 1);
  return [...lists].map(([id, list]) => ({ id, in: list }))
    .sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
}

/** Whether an agent works in `space`. */
export function worksIn(
  ctx: Pick<ReadContext, "resources">,
  { in: list }: Pick<Placed, "in">,
  space: string,
): boolean {
  return declaredOf(ctx, space) ? list.includes(space) : sees(list, space);
}

/**
 * Whether an agent works where a list says: in every space on it. Where all spaces see something,
 * in all of them; one person's Personal space left without it doesn't take it from everyone.
 */
export function worksAt(ctx: Pick<ReadContext, "resources">, agent: Placed, list: Seen): boolean {
  return spacesOn(list).every((space) => worksIn(ctx, agent, space)) &&
    (list.includes(ALL)
      ? agent.in.includes(ALL) &&
        (!agent.in.includes(OUT) ||
          agent.in.every((one) => !one.startsWith(OUT) || isPersonal(one) || list.includes(one)))
      : list.length > 0);
}

/**
 * Who works at a place (a space, `*`, or a thing several spaces see: `thread:t1`): the agents
 * whose list every space that sees it sees. To a guest, those open to guests alone: whoever
 * else reads the place reads where its agents work.
 */
export async function agentsAt(ctx: Context, place: string): Promise<string[]> {
  const system = ctx.as();
  const [list, all] = await Promise.all([listOf(place, system), everyAgent(system)]);
  const here = all.filter((agent) => worksAt(ctx, agent, list));
  const { actor } = ctx;
  const open = here.every((agent) => !agent.in.includes(ALL) || agent.in.includes(GUESTS));
  if (open || !actor || actor.kind !== "person" || narrows(actor)) return here.map(({ id }) => id);
  const reach = await reachOf(actor, system);
  return here.filter((agent) => verbsOn(agent.in, reach).has("read")).map(({ id }) => id);
}

/** What the org says of itself, in one document (`org`, its id `*`). */
export type Org = { _id: string; agent?: string | null };
/** The org's own document, for reading as the system. */
export const orgOf = (ctx: Reads): Promise<Org | null> =>
  ctx.db.collection<Org>("org").findOne({ _id: ORG });

/** Who's at a place, for chat: its agents, who answers there by default, and its people. */
export type Roster = { agents: string[]; default?: string; people?: string[] };

/**
 * Who works at a place and answers there: the space's default responder, else the org's, which
 * answers where several spaces see it; else the first agent there. `null` is no agent, and one
 * chosen that doesn't work there now is passed over.
 */
export async function rosterAt(
  ctx: Context,
  place: string,
  /** The space it is, or is in alone. */
  space: Pick<Space, "agent"> | null,
  people: boolean,
): Promise<Roster> {
  const system = ctx.as();
  const [agents, members] = await Promise.all([
    agentsAt(ctx, place),
    people ? listOf(place, system).then((list) => peopleAt(system, list)) : undefined,
  ]);
  const answering = (one?: string | null) =>
    one === null || (one !== undefined && agents.includes(one));
  const chosen = answering(space?.agent) ? space!.agent : (await orgOf(system))?.agent;
  const answers = answering(chosen) ? chosen ?? undefined : agents[0];
  return {
    agents,
    ...(answers ? { default: answers } : {}),
    ...(members ? { people: members } : {}),
  };
}

/** The people of a space, by their ids; of what several spaces see, everyone who reads it. */
async function peopleAt(ctx: ReadContext, list: Seen): Promise<string[]> {
  const space = only(list);
  const members = space
    ? (await ctx.db.collection<Member>("member").find({ space }))
      .filter((m) => !m.on && m.member.startsWith("person:") && live(m)).map((m) => m.member)
    : [...(await readersOf(list, ctx)).people];
  return members.map((one) => one.slice("person:".length)).sort();
}

/** One of the app's agents, as what has a list, whether or not it has a document yet. As the system. */
export async function appsAgent(
  ctx: Reads,
  id: string,
): Promise<{ _id: string; in: Seen; name?: string } | undefined> {
  const declared = declaredBy(ctx);
  if (!Object.hasOwn(declared, id)) return undefined;
  return {
    _id: id,
    in: await placesOf(ctx, id),
    ...(declared[id].name ? { name: declared[id].name } : {}),
  };
}

/**
 * Throws where an agent can't work as `list` says: one from outside, in all spaces or a Personal
 * one, where it reaches nothing (outside.ts); one the app declares in a space of its own, out of it.
 */
export async function mustFit(ctx: Context, id: string, list: Seen): Promise<void> {
  const kept = await ctx.as().db.collection<Kept>(AGENT).findOne({ _id: id });
  if (declaredBy(ctx)[id]?.outside || kept?.outside) {
    if (list.includes(ALL)) {
      throw invalid("An agent from outside works in the spaces it's given, not in all of them.");
    }
    const mine = await ctx.as().db.collection("space").findOne({
      _id: { $in: spacesOn(list) },
      kind: PERSONAL,
    });
    if (mine) throw forbidden("An agent from outside doesn't work in a Personal space.");
  }
  if (appsPlaces(ctx, id).some((space) => !list.includes(space))) {
    throw forbidden(`${id} works where the app declares too: its settings keep it there.`);
  }
}
