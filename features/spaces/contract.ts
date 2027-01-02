/**
 * The spaces feature's contract: what features built on spaces may import from
 * it: the shapes of its documents (a space, a membership, a request to join,
 * an invitation, a person's profile) and of the resource kinds its web front
 * end reads, and how people show by name (`PROFILE`, `nameOf`, `namesOf`,
 * `withNames`: wherever a person's id would show, their name does; a page
 * adds their face, `picturesIn`), and whether what an agent's work writes
 * somewhere goes beyond what everyone there reaches (`beyond`: an answer
 * handed back) and who'd see it there (`audience`: a share's ask); who
 * reaches what (`reachOf`, `orgRoleOf`, `memberKey`, the roles), whether work
 * is an outside agent's, held to less (`outsideOf`), the shape
 * of the `shared` resource and of the `directory` port. They
 * reach the rest by name: its collections (`space`, `member`, `request`,
 * `invitation`, `profile`), its queries `space.reached` (each space with what the asker
 * may do there) and `invitation.mine` (those to the asker's email), and its
 * Actions (`space.create`, `space.personal`, `space.rename`, `space.can`,
 * `space.leave`, `space.archive`, `space.agent`, `space.keep`, `member.set`,
 * `member.remove`, `invitation.send`, `invitation.accept`,
 * `invitation.decline`, `request.grant`, `request.deny`).
 *
 * On the web, a space is a page (`/space/<id>`), and so is the org (`/org`),
 * the same one: a header, then tabs. Other front ends add to it, to the
 * sidebar, and to who can be added to a space, through these resource kinds:
 *
 * - `tabs`: a tab on a space's page (and in its side panel beside a chat), on
 *   the org's, or both (`for`). Its View gets item `{ _id }` and hints
 *   `{ in, mode }`: the space's id, or `*` for the org, and `page`, the tab's
 *   content under the page's header (the page is its frame: no title of its
 *   own), with the address's `query` too (`?tab=workflows&card=<id>`:
 *   `{ tab, card }`, so a tab opens what the address names), or `panel`, the
 *   same View, compact; on the org's page, `{ org, role, staff }` too, the
 *   person's standing there. Lowest `order` first; the address says which tab
 *   is open (`/space/<id>?tab=chats`), the first when it says none. One `under`
 *   another tab is a section of it, in its menu: Settings take what each
 *   front end sets there, in a menu beside them (`menu: "side"`), its channels
 *   under a heading (`group`: "Channels"); Plugins take skills and
 *   integrations, and Computers their environment, as tabs above. A section's
 *   key opens its tab there (`?tab=billing`). One that lists things by who sees
 *   them says so (`bySpace`): the org's page then offers a space to show it by.
 * - `overview`: what a front end shows at a glance on the org's first tab: a
 *   View with item `{ _id: "*" }` and hints `{ in: "*", mode: "overview" }`,
 *   drawn as a `Glance` (the web entry's), or nothing when there's nothing.
 * - `spaceSidebar`: what a space shows under it in the sidebar once it's
 *   unfolded (its latest chats): a View with item `{ _id }` and hints
 *   `{ in, path }`, the address open, to mark what's current; under the org
 *   too (`_id`: `*`), unless it's only for a space (`for`).
 * - `spaceInvite`: a kind of member to add, a tab in the space's invite
 *   surface (`space.invite`) beside People: a View with item `{ _id }` and
 *   hints `{ in }`, for those who manage the space; `personal: true` when
 *   it joins a Personal space too (agents do; people don't). Agents' is asked
 *   for the whole org too (`*`), by who runs it.
 * - `spaceAgents`: what a front end adds to a space's agents (its Members
 *   tab): a View above them (`view`: item `{ _id }`, the space), and one on
 *   each agent's row (`row`: item `{ _id }`, the agent), both with hints
 *   `{ in, manage, mode }` (`manage`: whether the person manages the space).
 * - `spaceMembers`: a section of a space's Members tab, below its agents,
 *   for members of a kind this feature doesn't show itself (developer keys,
 *   `key:<id>`): a View with item `{ _id }` (the space) and the same hints;
 *   nothing when it has nothing to show.
 * - `spaceStarts`: what a new space may start with, asked right after its
 *   name, over its page (`/space/<id>?new=1`): a View with item `{ _id }` and
 *   hints `{ in, done }`, a dialog that closes with `done()` (the space's
 *   page) or goes elsewhere itself; nothing when it has nothing to offer.
 *
 * ```ts
 * resources: {
 *   tabs: {
 *     notes: { title: "Notes", view: "notes", icon: "note", order: 50, for: "space" },
 *     slack: {
 *       title: "Slack", view: "slack.space", under: "settings", group: "Channels", for: "space",
 *     },
 *   },
 *   overview: { notes: { view: "notes.glance", order: 50 } },
 *   spaceSidebar: { chats: { view: "chats.recent", title: "chats" } },
 *   spaceInvite: { agents: { title: "Agents", view: "agent.add", personal: true } },
 *   spaceAgents: { tiers: { view: "tiers.space", row: "tiers.agent" } },
 *   spaceMembers: { keys: { view: "api.members" } },
 *   spaceStarts: { plugins: { view: "plugins.start" } },
 * }
 * ```
 *
 * An agent works where its list says (`seen.set` with `on: "agent"`, the list with a space more
 * or less: `joining`, `leaving`).
 *
 * **Who sees it, and where things are** (lib/seen.ts). A *list* (`in`) says who sees a thing; a
 * *place* (`ctx.in`, a message's `in`) says where work, or what's part of a thing, is: a space,
 * `*`, `*guests`, or the thing several spaces see (`thread:t1`).
 *
 * | | |
 * | --- | --- |
 * | from a list | `only` (its one space), `spacesOn`, `outOf`, `sees` (a space), `placeOf` (its place) |
 * | from a place | `listOf` (who sees it), `spaceAt` (the space it is), `thingAt` (the thing it is) |
 * | a filter | `{ in: seenIn(place) }` (a page's list), `isIn(place)` (what's in one space alone), `usedIn(list)` (what all who see it have) |
 * | two lists | `allSee` (all of one see the other), `inBoth` (the spaces that see both), `inEither` (who sees one or the other) |
 * | a new list | `joining`, `leaving`, `tidy`; `listGiven` (as an Action is given it, checked) |
 *
 * **What the caller may do** (lib/can.ts), of a list or at a place: `may`, `must`, `verbsAt`; who
 * makes things there, `mustMake`; what shows further than where the work is asks its person,
 * `mustCover` (`mustCoverChange`, of what's there already); for a page to offer, `rightsTo`.
 */
import type { IconName } from "../../hosts/web/mod.ts";

export type { Reached, Space } from "./collections/space.ts";
export type { Everyone } from "./lib/who.ts";
export type { Counted, Member } from "./collections/member.ts";
export type { Invitation } from "./collections/invitation.ts";
export type { Request } from "./collections/request.ts";
export type { Verb } from "./lib/reach.ts";
export type { DeclaredSpace } from "./lib/declared.ts";
export type { Profile } from "./collections/profile.ts";
export {
  idsIn,
  nameOf,
  namesFor,
  namesIn,
  namesOf,
  type NamesResource,
  type NamesSource,
  picturesIn,
  PROFILE,
  withNames,
} from "./lib/names.ts";
export { type Outside, outsideOf } from "./lib/outside.ts";
export {
  audience,
  beyond,
  listFor,
  listGiven,
  may,
  must,
  mustAsk,
  mustCover,
  mustCoverChange,
  mustMake,
  mustOwnOr,
  present,
  rightsTo,
  verbsAt,
} from "./lib/can.ts";
export { type Beyond, within } from "./lib/audience.ts";
export { type Clash, clashOf } from "./lib/clash.ts";
export {
  type Around,
  aroundOf,
  backTo,
  makesAt,
  mayIn,
  type Place,
  placeName,
  tabOf,
} from "./lib/around.ts";
export {
  ALL,
  allSee,
  GUESTS,
  inBoth,
  inEither,
  isIn,
  isPersonal,
  joining,
  leaving,
  listing,
  listOf,
  only,
  OUT,
  outOf,
  placeOf,
  type Seen,
  seenIn,
  sees,
  spaceAt,
  spacesOn,
  thingAt,
  tidy,
  usedIn,
  without,
} from "./lib/seen.ts";
export {
  memberKey,
  ORG,
  ORG_ROLES,
  type OrgRole,
  orgRoleOf,
  PUBLIC,
  type Reach,
  reachOf,
  ROLES,
  runsOrg,
  seesOrgUsage,
  sharedWith,
} from "./lib/reach.ts";
export { verbsOn } from "./lib/standing.ts";
export { listedFor, placesOf } from "./lib/agents.ts";
export { goBack, type WentBack } from "./lib/back.ts";
export type { Shared } from "./lib/rules.ts";
export type { DirectoryPort } from "./lib/org.ts";
export { PERSONAL, personalOf } from "./lib/personal.ts";
export { placePath } from "./lib/places.ts";

/**
 * A `tabs` resource: a tab on a space's page (and in its side panel), on the
 * org's, or both, or, `under` another tab, one of that tab's sections.
 */
export type PageTab = {
  title: string;
  /**
   * The View it shows: item `{ _id }` (the space, or `*`, the org), hints
   * `{ in, mode: "page" | "panel", item? }`, and on the org's page `{ org, role, staff }`.
   * `item` is one of its own things it opens in its place (a computer, an integration), by the
   * id it gave `ItemLink` or `useItems().open` (`pairz/web`): it shows
   * that one, and the address says so; the page draws Back to its list above it. None: a tab only of its
   * sections, which opens its first.
   */
  view?: string;
  icon?: IconName;
  /** Among its tabs, or among its tab's sections: lowest first. */
  order?: number;
  /** Only the org's page (`org`), or only a space's (`space`); both unless said. */
  for?: "org" | "space";
  /** On the org's page, the org roles it's shown to (`owner`, `admin`…): every one unless said. Platform staff see them all. */
  roles?: string[];
  /**
   * On the org's page, an Action that says whether this org has it at all (`{}` → true), asked
   * once as the page opens; what it says no to shows to nobody, staff included.
   */
  when?: string;
  /**
   * It lists things by who sees them: on the org's page, a choice of a space shows over it, and
   * its View gets the one chosen as the hint `space` (`seenIn(space)`; none chosen: `{ in: seenIn("*") }`).
   */
  bySpace?: boolean;
  /**
   * It lists what the org's spaces have: on the org's page, it's there once there are several. In an
   * org of one, that space's page has it (an address that names it opens it all the same).
   */
  several?: boolean;
  /** A section of this tab (its key), listed in its menu rather than among the tabs. */
  under?: string;
  /** Among its tab's sections, the heading it's listed under ("Channels"). */
  group?: string;
  /** A tab with sections: its own View's name among them ("General"; its title otherwise). */
  own?: string;
  /** A tab with sections: a menu beside them (`side`, as settings) or tabs above (`top`). */
  menu?: "side" | "top";
  /** The key of a tab this one took over from, that's gone, or several: addresses with one open this. */
  was?: string | string[];
};

/** An `overview` resource: what a front end shows at a glance on the org's first tab (see above). */
export type Overview = { view: string; order?: number };

/** A `spaceSidebar` resource: a View under a place in the sidebar, item `{ _id }`, hints `{ in, path }`. */
export type SpaceSidebar = {
  view: string;
  /** What it shows, as the fold says it: "Show Launch's chats". */
  title?: string;
  order?: number;
  /** Only under a space (`space`), or only under the org (`org`); both unless said. */
  for?: "org" | "space";
};

/**
 * A `spaceAgents` resource: what a front end adds to a space's agents: a View
 * above them (item `{ _id }`, the space) and one on each agent's row (item
 * `{ _id }`, the agent), with hints `{ in, manage, mode: "page" | "panel" }`.
 */
export type SpaceAgents = { view?: string; row?: string; order?: number };

/**
 * A `spaceMembers` resource: a section of a space's Members tab, below its
 * agents (item `{ _id }`, the space; hints `{ in, manage, mode }`), for
 * members of a kind the spaces feature doesn't show (`key:<id>`).
 */
export type SpaceMembers = { view: string; order?: number };

/** A `spaceInvite` resource: a kind of member added to a space, a tab of its invite surface. */
export type SpaceInvite = {
  title: string;
  /** The View it shows: item `{ _id }`, hints `{ in }`. */
  view: string;
  order?: number;
  /** Whether it's added to a Personal space too. */
  personal?: boolean;
};

/** A `spaceStarts` resource: what a new space is offered after its name, item `{ _id }`, hints `{ in, done }`. */
export type SpaceStart = { view: string; order?: number };
