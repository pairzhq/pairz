/**
 * Orgs in the shell: the person's standing in the org they're in (spaces'
 * `org.me`), a role and what it lets, the org they're in as it shows, and
 * the `orgs` slot, which the front end that knows the app's orgs fills
 * (`@pairz/directory`'s `directoryWeb`): the shell knows none itself.
 */
import type { PaletteGroup } from "../../../hosts/web/mod.ts";
import { say } from "./web/words.ts";

/**
 * Someone's standing in the org they're in (spaces' `org.me`): their role, whether they're
 * platform staff, and, where the app serves many orgs, which org it is.
 */
export type Standing = {
  role: string | null;
  staff: boolean;
  org?: { id: string; name: string; kind: string };
};

/** The roles in an org, in the order they let more, each with what it lets (said when read). */
export const ORG_ROLES: readonly {
  readonly value: "owner" | "admin" | "finance" | "member" | "guest";
  readonly label: string;
  readonly lets: string;
}[] = [
  {
    value: "owner",
    get label() {
      return say("roleOwner");
    },
    get lets() {
      return say("roleOwnerLets");
    },
  },
  {
    value: "admin",
    get label() {
      return say("roleAdmin");
    },
    get lets() {
      return say("roleAdminLets");
    },
  },
  {
    value: "finance",
    get label() {
      return say("roleFinance");
    },
    get lets() {
      return say("roleFinanceLets");
    },
  },
  {
    value: "member",
    get label() {
      return say("roleMember");
    },
    get lets() {
      return say("roleMemberLets");
    },
  },
  {
    value: "guest",
    get label() {
      return say("roleGuest");
    },
    get lets() {
      return say("roleGuestLets");
    },
  },
] as const;

/** A role, as people say it. */
export const orgRoleName = (role: string | null | undefined): string =>
  ORG_ROLES.find((r) => r.value === role)?.label ??
    (role ? role[0].toUpperCase() + role.slice(1) : "");

/** Whether someone runs the org (owner or admin), or is staff, who reach all of it. */
export const runs = (standing: Standing | undefined): boolean =>
  !!standing && (standing.staff || standing.role === "owner" || standing.role === "admin");

/** Whether someone sees what the whole org used: who runs it, finance, and staff. */
export const seesOrgUsage = (standing: Standing | undefined): boolean =>
  runs(standing) || standing?.role === "finance";

/**
 * The org the person is in, as its page and the sidebar show it: one of the app's (their own,
 * `personal`, or a `team`'s), or, where the app serves one, the app itself (`app`), by its name.
 */
export type OrgHere = { id: string; name: string; kind: "personal" | "team" | "app" };

/**
 * Whether the org's page is theirs: anyone's in it (platform staff too), but its guests', who
 * work only in the spaces they're invited to. In an app of one org nobody need have a role.
 */
export const inOrg = (standing: Standing | undefined): boolean =>
  !!standing &&
  (standing.staff || (standing.role ? standing.role !== "guest" : !standing.org));

/** How the shell calls Actions. */
type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/**
 * The `orgs` resource: where the app serves many orgs, what the shell shows of
 * where the person is among them, filled by the front end that knows them
 * (`@pairz/directory`'s `directoryWeb`). The shell draws it when it's there;
 * without it, there's no switcher, and nothing of orgs in the palette.
 *
 * - `switcher`: a View at the top of the sidebar, beside the app's mark (in
 *   place of its whole logo), with hints `{ in, path }`, once `use` answers.
 * - `rail`: the switcher on the rail, the sidebar folded: a View of one
 *   `RailItem` (the org's face, named beside it) that opens the same choices,
 *   under the app's mark, with the same hints, once `use` answers. Without
 *   one, the rail has the app's mark alone.
 * - `overlay`: a View drawn once beside every page, outside the sidebar (a
 *   drawer, on a phone): what going between orgs shows over the page.
 * - `use`: what the shell's own parts list for the person's orgs, kept
 *   current: a React hook the frame calls on every draw, given how it calls
 *   Actions. Their email under their name, groups in the command palette,
 *   and the org they're in, for its page and its row in the sidebar (spaces').
 *   Nothing while it doesn't know yet, or where the server serves one org:
 *   the top of the sidebar is then the app's whole logo, as without the slot.
 *
 * ```ts
 * resources: {
 *   orgs: { switcher: "orgs.switcher", rail: "orgs.rail", overlay: "orgs.overlay", use: useShellOrgs },
 * }
 * ```
 */
export type OrgsSlot = {
  switcher: string;
  rail?: string;
  overlay?: string;
  use?(call: Call): OrgsShown | undefined;
};

/** What the `orgs` slot's hook gives the shell's own parts. */
export type OrgsShown = {
  /** The person's email, under their name. */
  email?: string | null;
  /** Groups in the command palette (switching, invitations, a new org). */
  palette?: PaletteGroup[];
  /** The org they're in, by the name it has now. */
  org?: OrgHere;
};

/** The `orgs` resource as given, or nothing where it names no switcher. */
export const orgsSlotOf = (given: unknown): OrgsSlot | undefined => {
  const slot = given as Partial<OrgsSlot> | null | undefined;
  return typeof slot?.switcher === "string" && slot.switcher ? slot as OrgsSlot : undefined;
};

const changes = new Set<() => void>();

/** Says, in the page, that the org changed (its owners renamed it): whatever shows orgs asks again. */
export function orgsChanged(): void {
  for (const listener of changes) listener();
}

/** Hears that the org changed (`orgsChanged`), until the function it returns is called. */
export function onOrgsChanged(listener: () => void): () => void {
  changes.add(listener);
  return () => changes.delete(listener);
}
