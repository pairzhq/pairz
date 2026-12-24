/**
 * The directory's settings, its `directory` resource:
 *
 * - `pool`: the schema new orgs share ("orgs" by default; a big org is
 *   placed apart by changing its placement);
 * - `staff`: the emails of platform staff to start with;
 * - `partners`: what a new partner starts from (`terms`, its share), unless
 *   staff say otherwise. The app's: there's none here;
 * - `orgs`: the orgs' runtimes (`runtimes(open)`, the runtime's pool), the
 *   app's: each opened with the org's own store and features, and
 *   `directoryMember(dir, org)`. The directory's routes forward to them;
 * - `lobby`: what answers someone signed in nowhere (the sign-in page): a
 *   runtime with the page (`webPage`), or any fetch handler. Without one,
 *   they're told to sign in (401);
 * - `operations`: what staff may do to an org's rows (its stores know where
 *   they live): move them to another placement, export them, drop them.
 *   The directory closes the org first where it must.
 */
import type { ReadContext, Runtimes } from "pairz";
import type { OrgPartner, PartnerTerms } from "./partners.ts";

/** An org as the directory opens it: its name, its kind, where its rows live, who brought it. */
export type OrgInfo = {
  id: string;
  name: string;
  kind: "personal" | "team";
  placement: { schema: string };
  suspended?: true;
  /** The partner whose link brought it, as the partner stands now. */
  partner?: OrgPartner;
};

/** What staff may do to an org's rows: the app's, as its stores know where they live. */
export type Operations = {
  move?(org: OrgInfo, to: OrgInfo["placement"]): Promise<void>;
  export?(org: OrgInfo): ReadableStream<Uint8Array> | Promise<ReadableStream<Uint8Array>>;
  drop?(org: OrgInfo): Promise<void>;
};

export type DirectorySettings = {
  /**
   * The schema new orgs share (`"orgs"` unless said): a big org is placed apart by changing its
   * placement.
   */
  pool?: string;
  /** The emails of platform staff to start with. */
  staff?: string[];
  /** The share a new partner gets unless staff say another; none: staff say each one's. */
  partners?: { terms?: PartnerTerms };
  /**
   * The orgs' runtimes (`runtimes(open)`), each opened with the org's own store and features, and
   * `directoryMember(dir, org)`: the directory's routes forward to them.
   */
  orgs?: Runtimes;
  /**
   * What answers someone signed in nowhere, the sign-in page: a runtime with the page (`webPage`),
   * or any fetch handler; without one, they're told to sign in (401).
   */
  lobby?: { fetch(request: Request): Response | Promise<Response> };
  /** What staff may do to an org's rows: move them to another placement, export them, drop them. */
  operations?: Operations;
};

export const settingsOf = (ctx: { resources: ReadContext["resources"] }): DirectorySettings =>
  (ctx.resources.directory ?? {}) as DirectorySettings;

/** Where a new org's rows go: the shared schema, as its own tenant. */
export const placementOf = (ctx: { resources: ReadContext["resources"] }, _org: string) => ({
  schema: settingsOf(ctx).pool ?? "orgs",
});

/** Whether someone is platform staff: by their sign-in, or the email they verified. */
export async function isStaff(ctx: ReadContext, person: string, email?: string) {
  const listed = (settingsOf(ctx).staff ?? []).map((e) => e.toLowerCase());
  const known = email ? email.toLowerCase() : undefined;
  if (known && listed.includes(known)) return true;
  if (listed.includes(person.toLowerCase())) return true;
  const kept = ctx.db.collection("staff");
  return !!(await kept.findOne({ _id: person }) || (known && await kept.findOne({ _id: known })));
}
