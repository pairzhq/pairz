/**
 * The person's menu, at the foot of the sidebar: what front ends put there
 * (the `userMenu` resource), pages of the person's own, in their order.
 */
import type { IconName } from "../../../hosts/web/mod.ts";

/**
 * A `userMenu` resource: a page of the person's own, in their menu (Connected accounts). With
 * `tab`, it's a tab of their Settings (`/settings/<key>`, the View its `href` names drawn there),
 * and the menu reaches it through Settings; its own address goes on working.
 */
export type UserMenuEntry = {
  label: string;
  icon?: IconName;
  href: string;
  order?: number;
  tab?: boolean;
  /**
   * With `tab`, a part of another Settings tab rather than one of its own: `general` (a part of
   * its page, under its label: Notifications), `toolbox` (one of its tabs: Integrations,
   * Computers), or another entry's key. Its address is the same, `/settings/<key>`.
   */
  under?: string;
  /** Its key in the resource (filled in by `userMenuOf`): its tab's name in the address. */
  key?: string;
};

/**
 * A `languages` resource: the languages the app's page comes in, by code (`en`, `pt`), each
 * as it's called in itself ("Português") and where its page is (`/?lang=pt`); `current`, the
 * one shown. With two or more, Settings → General offers them.
 */
export type Language = { label: string; href: string; current?: boolean; order?: number };

/** The languages offered, in their order (none: fewer than two). */
export const languagesOf = (given: unknown): (Language & { code: string })[] => {
  const all = Object.entries((given ?? {}) as Record<string, Language | null>)
    .flatMap(([code, language]) => language?.label && language.href ? [{ ...language, code }] : [])
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.code.localeCompare(b.code));
  return all.length > 1 ? all : [];
};

/** Settings' own tabs: General (how you show, language, look) and Toolbox (only its parts). */
export const GENERAL = "general";
export const TOOLBOX = "toolbox";

/** A tab of the person's Settings, with its parts. */
export type SettingsTab = {
  key: string;
  label: string;
  icon?: IconName;
  order: number;
  /** The entry it draws (none: General's own page, or Toolbox, which is only its parts). */
  entry?: UserMenuEntry;
  parts: UserMenuEntry[];
};

/**
 * Settings' tabs: General first, then each `tab` entry not `under` another, in their order,
 * then Toolbox (when anything is in it); each with its parts, in their order. A part whose
 * tab isn't there is a tab of its own.
 */
export function settingsTabsOf(
  given: unknown,
  labels: { general: string; toolbox: string },
): SettingsTab[] {
  const entries = userMenuOf(given).filter((entry) => entry.tab && entry.key);
  const own = new Set([GENERAL, TOOLBOX, ...entries.filter((e) => !e.under).map((e) => e.key!)]);
  const partsOf = (key: string) => entries.filter((e) => e.under === key && e.key !== key);
  const tabs: SettingsTab[] = [
    {
      key: GENERAL,
      label: labels.general,
      icon: "person",
      order: -Infinity,
      parts: partsOf(GENERAL),
    },
    ...entries.filter((e) => !e.under || !own.has(e.under)).map((entry) => ({
      key: entry.key!,
      label: entry.label,
      ...(entry.icon ? { icon: entry.icon } : {}),
      order: entry.order ?? 0,
      entry,
      parts: partsOf(entry.key!),
    })),
    { key: TOOLBOX, label: labels.toolbox, icon: "tool", order: Infinity, parts: partsOf(TOOLBOX) },
  ];
  return tabs.filter((tab) => tab.key !== TOOLBOX || tab.parts.length)
    .sort((a, b) => a.order - b.order);
}

/** The tab an address names (`/settings/<key>`, a part's key opening its tab), and the part. */
export function settingsAt(
  tabs: SettingsTab[],
  key: string | undefined,
): { tab: SettingsTab; part?: UserMenuEntry } {
  for (const tab of tabs) {
    if (tab.key === key) return { tab, ...(tab.key === TOOLBOX ? { part: tab.parts[0] } : {}) };
    const part = tab.parts.find((p) => p.key === key);
    if (part) return { tab, part };
  }
  return { tab: tabs[0]! };
}

/** Where the person's Settings are, each tab under it (`/settings/notifications`). */
export const SETTINGS = "/settings";

/** The entries front ends give, in their order, without those taken away (`null`). */
export const userMenuOf = (given: unknown): UserMenuEntry[] =>
  Object.entries((given ?? {}) as Record<string, UserMenuEntry | null>)
    .filter((entry): entry is [string, UserMenuEntry] => !!entry[1]?.label && !!entry[1].href)
    .map(([key, entry]) => ({ ...entry, key }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

/** The View a tab draws: the page its `href` names (`/notifications` → `notifications`). */
export const tabView = (entry: UserMenuEntry): string =>
  decodeURIComponent(entry.href.split(/[?#]/)[0].split("/").filter(Boolean)[0] ?? "");
