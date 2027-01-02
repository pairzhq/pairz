/**
 * The web shell's contract: the shapes of the resource kinds it reads, for
 * front ends that fill them. `sidebar` (a section of the sidebar, and what it
 * shows on the rail, the sidebar folded), `shell` (its settings: how the
 * sidebar starts, whole or a rail), `panel` (the side panel beside a page),
 * `palette` (what the command palette lists), `userMenu` (a page of the
 * person's own, in their menu), `moved` (where a page that had an address of
 * its own is now), `orgs` (where the app serves many orgs, the
 * switcher and what goes with it: see `OrgsSlot`), each a View of the front
 * end's own; the words for org roles; and the person's standing in the org
 * (`useStanding`: spaces' `org.me`, asked once per page; `useOrg`: with the
 * org itself), with `orgsChanged`, which a front end that changed the org
 * (renamed it) says so with.
 *
 * The web sites' settings (`resources.web`) have their shapes in web-lines' contract.
 *
 * ```ts
 * resources: {
 *   orgs: { switcher: "orgs.switcher", overlay: "orgs.overlay", use: useShellOrgs },
 * }
 * ```
 */
export type { Section } from "./lib/web/shell.tsx";
export type { Panel } from "./lib/panel.ts";
export type { PaletteSource } from "./lib/palette.ts";
export type { UserMenuEntry } from "./lib/menu.ts";
export type { Moved } from "./lib/moved.ts";
export type { ShellSettings } from "./lib/sidebar.ts";
export {
  inOrg,
  onOrgsChanged,
  ORG_ROLES,
  type OrgHere,
  orgRoleName,
  orgsChanged,
  type OrgsShown,
  type OrgsSlot,
  runs,
  seesOrgUsage,
  type Standing,
} from "./lib/orgs.ts";
export { restand, useOrg, useStanding } from "./lib/standing.ts";
