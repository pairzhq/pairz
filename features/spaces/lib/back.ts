/**
 * Going back to rc.134, the release before things said who sees them in a
 * list: `goBack` makes a store what that release reads, all of it, in one
 * call an app's script makes for each org, with the app stopped, before the
 * older release starts.
 *
 * rc.134 knows one space, or all of them, so a list it can't say is narrowed:
 * nobody sees a thing there who didn't here. What several spaces see goes to
 * the first it names. What all see but some, to the first space that saw it
 * and where nobody new would (guests read a space's things); with none, to
 * the Personal space of who owns the org. Each is answered (`narrowed`), for
 * somebody to put where they want it. What's part of it (a channel's
 * messages, its threads, a document's versions) goes along.
 *
 * Agents say where they work by being members again, so they work where they
 * did; one of the org's that a space was left out of is read there, as it was
 * there before.
 *
 * Stopped halfway, it's called again. Opening the store with this release
 * moves it again, and what was narrowed stays so.
 */
import {
  type Doc,
  type Features,
  type Filter,
  type Store,
  undoUpgrade,
  unshape,
} from "../../../runtime/mod.ts";
import { merge } from "../../../runtime/registry.ts";
import { type Reshape, walk } from "../../../runtime/reshape.ts";
import { TIMERS } from "../../../runtime/schedules.ts";
import { UPGRADES } from "../../../runtime/upgrades.ts";
import type { Member } from "../collections/member.ts";
import type { Space } from "../collections/space.ts";
import { seated } from "./agents-upgrade.ts";
import { PERSONAL, personalOf } from "./personal.ts";
import { ORG } from "./reach.ts";
import type { Shared } from "./rules.ts";
import { ALL, GUESTS, OUT, placeOf, type Seen, sees, spacesOn, thingAt, tidy } from "./seen.ts";

/** What going back changed. */
export type WentBack = {
  /** How many documents each reshape put back, by its name. */
  documents: Record<string, number>;
  /** How many agents' memberships it made. */
  seats: number;
  /** What fewer see now: who did, and the one place it's in. */
  narrowed: { collection: string; _id: string; was: Seen; now: string }[];
};

/** The upgrades of this release: made again as it next opens the store. */
const UPGRADED = [
  "member.upgradeAgents",
  "mcp.upgradePersonal",
  "routine.upgradeLast",
  "plugin.upgradeInstalls",
];

/** The spaces people share, by name; those somebody reads who doesn't read what all spaces see. */
type Places = { spaces: string[]; guests: Set<string>; owner?: string };

async function placesIn(store: Store): Promise<Places> {
  const roles = new Map(
    (await store.find("member", { space: ORG }, { sort: { _id: 1 } }) as unknown as Member[])
      .map(({ member, role }) => [member, role]),
  );
  const reads = ({ member, on }: Member) =>
    !!on || /^(agent|key):/.test(member) ||
    (member.startsWith("person:") && (roles.get(member) ?? "guest") !== "guest");
  const members = await store.find("member", { space: { $ne: ORG } }) as unknown as Member[];
  const spaces = await store.find("space", {}, { sort: { name: 1 } }) as unknown as Space[];
  const owner = [...roles].find(([member, role]) =>
    role === "owner" && member.startsWith("person:")
  )?.[0];
  return {
    spaces: spaces.filter(({ archived, kind }) => !archived && kind !== PERSONAL)
      .map(({ _id }) => _id),
    guests: new Set(members.filter((one) => !reads(one)).map(({ space }) => space)),
    ...(owner ? { owner: owner.slice("person:".length) } : {}),
  };
}

/** Whether guests read what rc.134 kept for the whole org in a collection, as its reshape says. */
function guestsRead(collection: string, reshapes: Record<string, Reshape>): boolean {
  const reshape = Object.values(reshapes).find((one) => one.collection === collection);
  const list = reshape?.doc({ _id: "", in: ALL, space: ALL })?.in;
  return Array.isArray(list) && list.includes(GUESTS);
}

/** Every space's own install of a plugin: left out of the org's, it's without nothing. */
async function installedIn(store: Store): Promise<(doc: Doc) => Seen> {
  const own = new Set(
    (await store.find("pluginInstall", { state: "installed" }))
      .flatMap((doc) =>
        spacesOn(doc.in as Seen ?? []).map((space) => `${space}\u0000${doc.plugin}`)
      ),
  );
  return (doc) =>
    tidy(
      (doc.in as Seen).filter((one) => !own.has(`${one.slice(OUT.length)}\u0000${doc.plugin}`)),
    )!;
}

/** Puts each thing whose list rc.134 can't say in one place, and what's part of it there. */
async function narrow(
  store: Store,
  epoch: number,
  { resources, reshapes, collections }: ReturnType<typeof merge>,
  { spaces, guests, owner }: Places,
): Promise<WentBack["narrowed"]> {
  const shared = (resources.shared ?? {}) as Shared;
  const narrowed: WentBack["narrowed"] = [];
  /** Where what says one of these places goes. */
  const moves = new Map<string, string>([[GUESTS, ALL]]);
  const rewrites: [string, { where: Filter; make(doc: Doc): Doc | undefined }][] = [];
  for (const [collection, { list, works, own = "in" }] of Object.entries(shared)) {
    if (!list || works) continue;
    const all = guestsRead(collection, reshapes);
    const said = collection === "pluginInstall"
      ? await installedIn(store)
      : (doc: Doc) => doc[own] as Seen;
    /** Where one goes, when it isn't one place already. */
    const placed = (doc: Doc): string | undefined => {
      if (!Array.isArray(doc[own])) return undefined;
      const seen = said(doc);
      if (seen.length === 1 && !(all && seen[0] === ALL)) return undefined;
      if (seen.includes(ALL) && !seen.includes(OUT) && (!all || seen.includes(GUESTS))) return ALL;
      const saw = (space: string) =>
        sees(seen, space) && (seen.includes(GUESTS) || !guests.has(space));
      return spacesOn(seen)[0] ?? spaces.find(saw) ??
        (owner ? personalOf(owner) : "none");
    };
    const where: Filter = {
      $or: [{ [`${own}.1`]: { $exists: true } }, ...(all ? [{ [own]: ALL }] : [])],
    };
    const linked = new Map<string, string>();
    await walk(store, epoch, {
      from: collection,
      where,
      make: (doc) => {
        const now = placed(doc);
        if (now === undefined) return undefined;
        const was = doc[own] as Seen;
        const before = placeOf(collection, { _id: doc._id, in: was });
        if (thingAt(before)) moves.set(before, now);
        else if (before !== now) linked.set(doc._id, now);
        if (now !== ALL || spacesOn(was).length || (was.includes(GUESTS) && !all)) {
          narrowed.push({ collection, _id: doc._id, was, now });
        }
        return undefined;
      },
    });
    rewrites.push([collection, {
      where,
      make: (doc) => {
        // A list goes back to what it says first.
        const now = placed(doc);
        return now === undefined || now === (doc[own] as Seen)[0]
          ? undefined
          : { ...doc, [own]: [now], in: [now] };
      },
    }]);
    // What's part of one that was where others are too: found by what it's part of.
    for (const [part, entry] of Object.entries(shared)) {
      if (entry.part !== collection || !linked.size) continue;
      await walk(store, epoch, {
        from: part,
        where: { [collection]: { $in: [...linked.keys()] } },
        make: (doc) => {
          const now = linked.get(String(doc[collection]))!;
          return doc.in === now ? undefined : { ...doc, in: now };
        },
      });
    }
  }
  // First what says where a thing is, then the things: stopped between, they're found again.
  const at = (place: unknown) => moves.get(String([place].flat()[0]));
  for (const collection of Object.keys(collections)) {
    await walk(store, epoch, {
      from: collection,
      where: { in: { $in: [...moves.keys()] }, "in.1": { $exists: false } },
      make: (doc) => ({ ...doc, in: Array.isArray(doc.in) ? [at(doc.in)!] : at(doc.in) }),
    });
  }
  await walk(store, epoch, {
    from: TIMERS,
    where: { "actor.in": { $in: [...moves.keys()] } },
    make: (doc) => {
      const actor = doc.actor as { in: string };
      return { ...doc, actor: { ...actor, in: at(actor.in)! } };
    },
  });
  for (const [from, shape] of rewrites) await walk(store, epoch, { from, ...shape });
  return narrowed;
}

/** The first of a plugin's agents answers in new spaces: an install lists them in its order. */
async function inOrder(store: Store, epoch: number, plugins: Record<string, unknown>) {
  await walk(store, epoch, {
    from: "pluginInstall",
    where: { team: { $exists: true } },
    make: (doc) => {
      const plugin = plugins[String(doc.plugin)] as { manifest: { uses?: string[] } } | undefined;
      const uses = plugin?.manifest.uses ?? [];
      const team = doc.team as string[];
      const first = uses.filter((agent) => team.includes(agent));
      const now = [...first, ...team.filter((agent) => !first.includes(agent))];
      return now.join() === team.join() ? undefined : { ...doc, team: now };
    },
  });
}

/**
 * Makes a store this release opened what rc.134 reads again, with the features
 * the app opens it with; the app is stopped, and the store the caller's to
 * close. Nothing, for a store this release never opened.
 */
export async function goBack(store: Store, features: Features): Promise<WentBack> {
  const registry = merge(features);
  const { reshapes, resources } = registry;
  const { epoch } = await store.open();
  const upgrades = UPGRADED.filter((action) => registry.upgrades.includes(action));
  const done = (await store.find(UPGRADES, { at: { $exists: true } })).map(({ _id }) => _id);
  const moved = (name: string) => done.includes(name);
  if (![...Object.keys(reshapes), ...upgrades].some(moved)) {
    return { documents: {}, seats: 0, narrowed: [] };
  }
  const places = await placesIn(store);
  const narrowed = await narrow(store, epoch, registry, places);
  // Agents' lists say where they work until their own reshape is undone.
  const seats = moved("member.upgradeAgents")
    ? await seated(store, epoch, resources, places.guests)
    : 0;
  const documents = await unshape(store, epoch, reshapes);
  await inOrder(store, epoch, (resources.plugins ?? {}) as Record<string, unknown>);
  await store.transaction(epoch, async (tx) => {
    for (const action of upgrades.filter(moved)) await undoUpgrade(tx, action);
  });
  return { documents, seats, narrowed };
}
