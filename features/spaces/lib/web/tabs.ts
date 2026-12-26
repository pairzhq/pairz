/**
 * A space's tabs, as the front ends add them (`spaceTabs`, see contract.ts):
 * in their order, each with its sections (the tabs `under` it), which one
 * the address asks for (a section's key opens its tab there), and each one's
 * address; the kinds of member its invite surface adds (`spaceInvite`); and
 * what a new space may start with (`spaceStarts`).
 */
import type { SpaceInvite, SpaceStart, SpaceTab } from "../../contract.ts";
import { say } from "./words.ts";

export type ShownTab = SpaceTab & { key: string; sections: ShownTab[] };

const ordered = (a: ShownTab, b: ShownTab) =>
  (a.order ?? 0) - (b.order ?? 0) || a.key.localeCompare(b.key);

/**
 * The tabs given, lowest `order` first (by key when they tie), leaving out
 * those taken away (`null`), each with its sections in their order. A
 * section whose tab isn't there is a tab of its own. A tab with no View of
 * its own is only its sections: it's left out when it has none.
 */
export function tabsOf(given: unknown): ShownTab[] {
  const all: ShownTab[] = Object.entries((given ?? {}) as Record<string, SpaceTab | null>)
    .flatMap(([key, tab]) => tab?.title ? [{ ...tab, key, sections: [] }] : []);
  const keys = new Set(all.map((t) => t.key));
  const top = all.filter((t) => !t.under || t.under === t.key || !keys.has(t.under)).sort(ordered);
  for (const tab of top) {
    tab.sections = all.filter((t) => t.view && t.under === tab.key && t !== tab).sort(ordered);
  }
  return top.filter((t) => t.view || t.sections.length);
}

/** Whether an address names a tab: by its key, or by the one it took over from (`was`). */
const named = (tab: ShownTab, asked: unknown) =>
  tab.key === asked || (tab.was !== undefined && tab.was === asked);

/** The tab asked for (`?tab=`): the one of that name, or the one with that section; or the first. */
export const chosen = (tabs: ShownTab[], asked?: unknown): ShownTab | undefined =>
  tabs.find((t) => named(t, asked) || t.sections.some((s) => named(s, asked))) ?? tabs[0];

/**
 * The section asked for in a tab: one of its own, by key; none, the tab's own
 * View, or its first section when it has no View of its own.
 */
export const sectionOf = (tab: ShownTab | undefined, asked?: unknown): ShownTab | undefined =>
  tab?.sections.find((s) => named(s, asked)) ?? (tab?.view ? undefined : tab?.sections[0]);

/** What a tab lists among its parts: its own View first (when it has one), then its sections. */
export const partsOf = (tab: ShownTab): ShownTab[] =>
  tab.view ? [tab, ...tab.sections] : tab.sections;

/**
 * A space's page, at a tab (a section's key opens its tab there). With
 * `chose`, the address says the tab's own View was chosen, not just its tab
 * opened: a phone shows a tab's menu of sections until one is.
 */
export const spacePath = (space: string, tab?: string, chose?: boolean) =>
  `/space/${encodeURIComponent(space)}${tab ? `?tab=${encodeURIComponent(tab)}` : ""}${
    tab && chose ? "&open=1" : ""
  }`;

/** What a new space may start with (the `spaceStarts` resources), lowest `order` first. */
export const startsOf = (given: unknown): SpaceStart[] =>
  Object.values((given ?? {}) as Record<string, SpaceStart | null>)
    .filter((one) => one !== null)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** A space just made: its page, asking what it starts with when there's something to. */
export const newPath = (space: string, starts: unknown) =>
  `${spacePath(space)}${startsOf(starts).length ? "?new=1" : ""}`;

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
