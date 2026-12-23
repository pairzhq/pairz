/**
 * The web shell's contract: the shapes of the resource kinds it reads, for
 * front ends that fill them. `sidebar` (a section of the sidebar, and what it
 * shows on the rail, the sidebar folded), `shell` (its settings: how the
 * sidebar starts, whole or a rail), `panel` (the side panel beside a page),
 * `palette` (what the command palette lists), `userMenu` (a page of the
 * person's own, in their menu), `orgs` (where the app serves many orgs, the
 * switcher and what goes with it: see `OrgsSlot`) and `orgSettings` (a
 * section of the org's page, `/org`, which the front end that fills `orgs`
 * shows: members, usage, about), each a View of the front end's own; the
 * words for org roles; and the person's standing in the org (`useStanding`:
 * spaces' `org.me`, asked once per page), with `orgsChanged`, which a front
 * end that changed the org (renamed it) says so with. And a section's items
 * (`ItemLink`, `useItems`): a View that lists things opens one in its place,
 * wherever it shows (a space's tab or panel, Settings, the org's page), from
 * its `item` hint; the page draws Back to the list above it.
 *
 * The web sites' settings (`resources.web`) have their shapes in web-lines' contract.
 *
 * ```ts
 * resources: {
 *   orgSettings: { usage: { title: "Usage", view: "usage.org", icon: "chart", order: 30 } },
 *   orgs: { switcher: "orgs.switcher", overlay: "orgs.overlay", use: useShellOrgs },
 * }
 * ```
 */
export type { Section } from "./lib/web/shell.tsx";
export type { Panel } from "./lib/panel.ts";
export type { PaletteSource } from "./lib/palette.ts";
export type { UserMenuEntry } from "./lib/menu.ts";
export type { ShellSettings } from "./lib/sidebar.ts";
export {
  onOrgsChanged,
  ORG_ROLES,
  orgRoleName,
  orgsChanged,
  type OrgSection,
  type OrgsShown,
  type OrgsSlot,
  runs,
  seesOrgUsage,
  type Standing,
} from "./lib/orgs.ts";
export { restand, useStanding } from "./lib/standing.ts";
export {
  ItemBack,
  ItemLink,
  type Items,
  ItemsOf,
  pageItems,
  panelItems,
  useItems,
  usePanelAsk,
  withQuery,
} from "./lib/web/items.tsx";
