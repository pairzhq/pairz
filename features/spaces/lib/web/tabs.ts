/**
 * A page's tabs, as the front ends add them (`tabs`, see contract.ts): those
 * of the place shown (a space, or the org), in their order, each with its
 * sections (the tabs `under` it), and which one the address asks for (a
 * section's key opens its tab there); the kinds of member a space's invite
 * surface adds (`spaceInvite`); and what a new space may start with
 * (`spaceStarts`).
 */
import type { Standing } from "../../../web-shell/contract.ts";
import type { PageTab, SpaceInvite, SpaceStart } from "../../contract.ts";
import { placePath } from "../places.ts";
import { ORG } from "../reach.ts";
import { say } from "./words.ts";

export type ShownTab = PageTab & { key: string; sections: ShownTab[] };

/**
 * For whom the org's tabs are: the person's standing in it, what it says of those only some orgs
 * have (`when`), by the Action each names, whether it has several spaces (so, unless it says it
 * doesn't), and the tab its address asks for.
 */
export type Asker = {
  standing?: Standing;
  has?: Record<string, boolean>;
  several?: boolean;
  asked?: unknown;
};

const ordered = (a: ShownTab, b: ShownTab) =>
  (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key);

/** Whether something a front end adds is for this place: the org's page, or a space's. */
export const isFor = (one: { for?: "org" | "space" }, place: string): boolean =>
  !one.for || (one.for === "org") === (place === ORG);

/** The tabs given for a place, by key, whoever they're for. */
const givenAt = (given: unknown, place: string): ShownTab[] =>
  Object.entries((given ?? {}) as Record<string, PageTab | null>)
    .flatMap(([key, tab]) => tab?.title ? [{ ...tab, key, sections: [] }] : [])
    .filter((tab) => isFor(tab, place));

/**
 * Whether one of the org's tabs is the asker's: their role is among those it names (staff see
 * every one), the org has it, and, where it lists what several spaces have, there are several (or
 * its address asks for it).
 */
const isTheirs = (tab: ShownTab, { standing, has, several = true, asked }: Asker) =>
  (!tab.roles || !!standing?.staff ||
    (!!standing?.role && tab.roles.includes(standing.role))) &&
  (!tab.when || has?.[tab.when] === true) &&
  (several || !tab.several || named(tab, asked));

/**
 * The tabs given for a place, lowest `order` first (by key when they tie),
 * leaving out those taken away (`null`) and, on the org's page, those that
 * aren't the asker's, each with its sections in their order. A
 * section whose tab isn't there is a tab of its own. A tab with no View of
 * its own is only its sections: it's left out when it has none.
 */
export function tabsOf(given: unknown, place: string, asker: Asker = {}): ShownTab[] {
  const all = givenAt(given, place).filter((tab) => place !== ORG || isTheirs(tab, asker));
  const keys = new Set(all.map((t) => t.key));
  const top = all.filter((t) => !t.under || t.under === t.key || !keys.has(t.under)).sort(ordered);
  for (const tab of top) {
    tab.sections = all.filter((t) => t.view && t.under === tab.key && t !== tab).sort(ordered);
  }
  return top.filter((t) => t.view || t.sections.length);
}

/** Whether an address names a tab: by its key, or by one it took over from (`was`). */
const named = (tab: ShownTab, asked: unknown) =>
  tab.key === asked || (asked !== undefined && [tab.was].flat().includes(asked as string));

/** The tab an address names at a place, whoever it's for; none when it names none there. */
export const givenTab = (given: unknown, place: string, asked?: unknown): ShownTab | undefined =>
  givenAt(given, place).find((tab) => named(tab, asked));

/** The tab asked for (`?tab=`): the one of that name, or the one with that section; or the first. */
export const chosen = (tabs: ShownTab[], asked?: unknown): ShownTab | undefined =>
  tabs.find((t) => named(t, asked) || partNamed(t, asked)) ?? tabs[0];

/** The section of a tab an address names; none when it names the tab, or something else. */
export const partNamed = (tab: ShownTab | undefined, asked?: unknown): ShownTab | undefined =>
  tab?.sections.find((s) => named(s, asked));

/**
 * The section shown in a tab: the one the address names; else none, the tab's own
 * View, or its first section when it has no View of its own.
 */
export const sectionOf = (tab: ShownTab | undefined, asked?: unknown): ShownTab | undefined =>
  partNamed(tab, asked) ?? (tab?.view ? undefined : tab?.sections[0]);

/** What a tab lists among its parts: its own View first (when it has one), then its sections. */
export const partsOf = (tab: ShownTab): ShownTab[] =>
  tab.view ? [tab, ...tab.sections] : tab.sections;

/** What a new space may start with (the `spaceStarts` resources), lowest `order` first. */
export const startsOf = (given: unknown): SpaceStart[] =>
  Object.values((given ?? {}) as Record<string, SpaceStart | null>)
    .filter((one) => one !== null)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** A space just made: its page, asking what it starts with when there's something to. */
export const newPath = (space: string, starts: unknown) =>
  `${placePath(space)}${startsOf(starts).length ? "?new=1" : ""}`;

/** A kind of member to add: people (spaces' own), or a front end's View. */
export type Kind = { key: string; title: string; view?: string };

/**
 * The kinds of member a space takes, as its invite surface shows them:
 * People first, then the `spaceInvite` resources in their order; a
 * Personal space, only those that join one.
 */
export function kindsOf(given: unknown, personal: boolean): Kind[] {
  const added = Object.entries((given ?? {}) as Record<string, SpaceInvite | null>)
    .flatMap(([key, kind]) =>
      kind?.view && kind.title && (!personal || kind.personal)
        ? [{ key, title: kind.title, view: kind.view, order: kind.order ?? 0 }]
        : []
    )
    .sort((a, b) => a.order - b.order || a.key.localeCompare(b.key))
    .map(({ key, title, view }) => ({ key, title, view }));
  return personal ? added : [{ key: "people", title: say("kindPeople") }, ...added];
}
