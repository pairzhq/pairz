/**
 * Where agents worked up to rc.134, as their lists say it now: each was a
 * member of every space it worked in (`agent:maya`), seated as the space was
 * made or by someone since. `listed` makes the lists and takes those
 * memberships away (an upgrade: actions/member.upgradeAgents.ts); `seated`
 * puts it all back, for that release to start on the store again (back.ts).
 *
 * Who works where stays as it was. One every new space was given (the app's
 * default agents, those a plugin brought to the whole org, the org's own) is
 * for all spaces, but those in use it wasn't in; any other, for the spaces it
 * was in. One that only read a space (a viewer), or was there until some day,
 * isn't on its list for it: a list says it works there, for good. The app's
 * get a document only to say something else than the app does, and keep in it
 * only what the org changed of them.
 */
import type { Context, Doc, Resources, Store } from "../../../runtime/mod.ts";
import { undoUpgrade } from "../../../runtime/mod.ts";
import type { Member } from "../collections/member.ts";
import type { Space } from "../collections/space.ts";
import { AGENT, keepsAgents, listedFor, startingAgents } from "./agents.ts";
import { declaredOf } from "./declared.ts";
import { ORG, rolesOf } from "./reach.ts";
import { ALL, GUESTS, type Seen, sees, tidy, without } from "./seen.ts";

/** How many spaces at a time. */
const PAGE = 500;
const SEAT = "agent:";
/** Every agent's membership. */
const SEATS = { member: { $regex: "^agent:" } };

/**
 * An agent as rc.134 kept it, but that where it belonged, a space or the org, is a list already
 * (team's reshape); `off`, one of the app's that the org took off its team.
 */
type Before = Doc & { in: Seen; off?: boolean; name?: string };
type Declared = Record<string, Record<string, unknown>>;

/** What changed, for the log. */
export type Listed = {
  /** Agents whose document says where they work now. */
  agents: string[];
  seats: number;
  /** Memberships that gave no place on a list: an agent that only read there, or was there for a time. */
  read: number;
  until: number;
  /** Agents the app declares that worked where it can't be kept: it has no agents people make. */
  lost: string[];
};

/** What a plugin installed for the whole org brings to every space, and to new ones. */
type Install = { parts?: { uses?: Record<string, string> } };
/** Those installs. */
const WHOLE = { in: ALL, state: { $ne: "removed" } };
const usesOf = (installs: Install[]): string[] =>
  installs.flatMap(({ parts }) => Object.values(parts?.uses ?? {}));

/** The app's agents that they brought. */
async function brought(ctx: Context): Promise<string[]> {
  try {
    return usesOf(await ctx.db.collection<Install & Doc>("pluginInstall").find(WHOLE));
  } catch (error) {
    // An app without plugins keeps none.
    if (/Unknown collection/.test((error as Error).message)) return [];
    throw error;
  }
}

/** Says where each agent works in its list, and takes agents out of spaces' members. As the system. */
export async function listed(ctx: Context): Promise<Listed> {
  const { db } = ctx;
  const members = db.collection<Member>("member");
  const keeps = keepsAgents(ctx);
  const kept: Before[] = keeps ? await db.collection<Before>(AGENT).find({}) : [];
  const done: Listed = { agents: [], seats: 0, read: 0, until: 0, lost: [] };
  // Lists say it already.
  if (!await members.findOne(SEATS) && !kept.some((doc) => doc.off)) return done;

  const declared = (ctx.resources.agents ?? {}) as Declared;
  const docs = new Map(kept.map((doc) => [doc._id, doc]));
  const whole = new Set(
    [...startingAgents(ctx), ...await brought(ctx)]
      .filter((agent) => !docs.get(agent)?.off && (declared[agent] || docs.has(agent))),
  );
  for (const doc of kept) if (doc.in.includes(ALL) && !declared[doc._id]) whole.add(doc._id);

  // By each agent: the spaces it's in, when it isn't everywhere; those in use it isn't in, when it is.
  const places = new Map<string, string[]>();
  const say = (agent: string, one: string) => places.set(agent, [...places.get(agent) ?? [], one]);
  const works = (role: string) => rolesOf(ctx)[role]?.includes("write");
  for (let after = "";;) {
    const spaces = await db.collection<Space>("space").find({ _id: { $gt: after } }, {
      sort: { _id: 1 },
      limit: PAGE,
      projection: { archived: 1 },
    });
    if (!spaces.length) break;
    after = spaces.at(-1)!._id;
    const seats = await members.find({
      space: { $in: spaces.map((space) => space._id) },
      ...SEATS,
    });
    done.seats += seats.length;
    for (const { _id: space, archived } of spaces) {
      const here = new Set<string>();
      for (const seat of seats.filter((one) => one.space === space && !one.on)) {
        if (seat.until !== undefined) done.until++;
        else if (!works(seat.role)) done.read++;
        else here.add(seat.member.slice(SEAT.length));
      }
      const own = !!declaredOf(ctx, space);
      for (const agent of here) if (!whole.has(agent) || own) say(agent, space);
      if (!archived && !own) {
        for (const agent of whole) if (!here.has(agent)) say(agent, without(space));
      }
    }
  }

  const agents = new Set([...Object.keys(declared), ...docs.keys(), ...places.keys()]);
  const at = new Date().toISOString();
  await ctx.transaction(async (tx) => {
    for (const agent of agents) {
      const doc = docs.get(agent);
      const app = declared[agent];
      // Gone since: a membership alone is no agent.
      if (!doc && !app) continue;
      const list = tidy([...whole.has(agent) ? [ALL, GUESTS] : [], ...places.get(agent) ?? []]) ??
        [];
      if (!doc && listedFor(ctx, agent).join() === listedFor(ctx, agent, list).join()) continue;
      if (!keeps) {
        done.lost.push(agent);
        continue;
      }
      done.agents.push(agent);
      // The org's version of one of the app's was all of it, as it was then: what it changed stays.
      const same = Object.keys(doc ?? {}).filter((field) =>
        app && !["_id", "in", "by", "at", "off"].includes(field) &&
        JSON.stringify(doc![field]) ===
          JSON.stringify(app[field] ?? (field === "name" ? called(agent) : undefined))
      );
      await tx.db.collection<Before>(AGENT).updateOne({ _id: agent }, {
        // Where one that worked nowhere was made is kept, for going back.
        $set: { in: list, ...(!app && !list.length ? { home: doc?.in[0] } : {}) },
        $unset: Object.fromEntries(["off", ...same].map((field) => [field, ""])),
        $setOnInsert: { at },
      }, { upsert: true });
    }
    await tx.db.collection("member").deleteMany(SEATS);
  });
  return done;
}

/** What one of the app's with no name was shown as: its id, with a capital. */
const called = (agent: string) => agent[0].toUpperCase() + agent.slice(1);

/**
 * Seats agents again where their lists say they work, as rc.134 keeps it, for going back to it:
 * part of `goBack` (back.ts), before `unshape`. One of the app's default agents that works less than
 * everywhere is off the org's team, and where it's said to work.
 * Answers how many memberships it made.
 */
export async function seated(
  store: Store,
  epoch: number,
  resources: Resources,
  /** The spaces guests read: an agent not marked for them doesn't meet them there. */
  guests: Set<string>,
): Promise<number> {
  const ctx = { resources };
  const declared = (resources.agents ?? {}) as Declared;
  const starting = [
    ...startingAgents(ctx),
    ...usesOf(await store.find("pluginInstall", WHOLE) as Install[]),
  ];
  const kept = await store.find(AGENT, {}) as Before[];
  const lists = new Map<string, Seen>([
    ...Object.keys(declared).map((id): [string, Seen] => [id, listedFor(ctx, id)]),
    ...kept.filter((doc) => declared[doc._id] || doc.name)
      .map((doc): [string, Seen] => [doc._id, listedFor(ctx, doc._id, doc.in)]),
  ]);
  const org = await store.findOne("org", { _id: ORG }) as { agent?: string | null } | null;
  let made = 0;
  for (let after = "";;) {
    const spaces = await store.find("space", { _id: { $gt: after } }, {
      sort: { _id: 1 },
      limit: PAGE,
    }) as unknown as Space[];
    if (!spaces.length) break;
    after = spaces.at(-1)!._id;
    const seats = spaces.flatMap(({ _id: space }) =>
      [...lists].filter(([, list]) =>
        list.includes(space) ||
        !declaredOf(ctx, space) && sees(list, space) &&
          (list.includes(GUESTS) || !guests.has(space))
      ).map(([agent]) => ({
        _id: `${space}|${SEAT}${agent}`,
        member: `${SEAT}${agent}`,
        space,
        role: "editor",
      }))
    );
    made += seats.length;
    await store.transaction(epoch, async (tx) => {
      await tx.insert("member", seats, { ifAbsent: true });
      // A space that chose nobody had the org's.
      if (org?.agent !== undefined) {
        await tx.update(
          "space",
          { _id: { $in: spaces.map(({ _id }) => _id) }, agent: { $exists: false } },
          { $set: { agent: org.agent } },
          { many: true },
        );
      }
    });
  }
  await store.transaction(epoch, async (tx) => {
    for (const { _id, in: list, ...doc } of kept) {
      const app = declared[_id];
      const changed = Object.keys(doc).some((field) => !["by", "at"].includes(field));
      const off = !!app && starting.includes(_id) && !list.includes(ALL);
      if (!doc.name && !app || app && !changed && !off) {
        await tx.delete(AGENT, { _id });
        continue;
      }
      await tx.replace(AGENT, { _id }, {
        ...(app
          ? {
            name: app.name ?? called(_id),
            instructions: app.instructions ?? "",
            ...(app.description ? { description: app.description } : {}),
          }
          : {}),
        ...doc,
        in: app ? [ALL] : list,
        ...(off ? { off } : {}),
      });
    }
    await tx.delete("org", {}, { many: true });
    // Said with it: called again, it would take what it wrote for lists.
    await undoUpgrade(tx, "member.upgradeAgents");
  });
  return made;
}
