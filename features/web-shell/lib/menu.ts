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
  /** Its key in the resource (filled in by `userMenuOf`): its tab's name in the address. */
  key?: string;
};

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
