/**
 * The directory feature's contract.
 *
 * - **Its browser half** (lib/web/orgs.ts), what its own front end and other
 *   features' use in the browser: the person's orgs and invitations, going
 *   between them, and staff's console. It reaches the directory's routes
 *   (`/orgs`, `/orgs/enter`, `/orgs/invites/answer`, staff's
 *   `/console/orgs/<id>/export`) and, for staff's console, its Actions over
 *   its REST API (`/api/actions/<name>`, as the staff member signed in). The
 *   web shell's slot hook (`useShellOrgs`) and the dialog that makes an org
 *   (`openNewOrg`) are here too.
 * - **What each org's runtime gets** (`directoryMember(dir, org)`, the
 *   `directory-member` feature), and the shapes an app gives the directory
 *   and gets from it: its settings (`DirectorySettings`, `Operations`), an
 *   org as it opens one (`OrgInfo`), and what it keeps (`OrgDoc`,
 *   `Membership`, `Invite`, `OrgHost`, `CreditCode`).
 */
export {
  answerOrgInvite,
  arrived,
  asStaff,
  type ConsoleOrg,
  consoleOrgs,
  createGiftCode,
  createOrg,
  currentOrg,
  deleteOrg,
  enterOrg,
  exportOrgUrl,
  type GiftCode,
  giftCodes,
  loadOrgs,
  moveOrg,
  type Org,
  type OrgInvite,
  orgName,
  type Orgs,
  type OrgsState,
  reenter,
  refreshOrgs,
  revokeGiftCode,
  type Switching,
  updateOrg,
  useOrgs,
  useSwitching,
} from "./lib/web/orgs.ts";
export { openNewOrg, useShellOrgs } from "./lib/web/switcher.tsx";
export { directoryMember } from "./lib/member.ts";
export type { DirectorySettings, Operations, OrgInfo } from "./lib/settings.ts";
export type { CreditCode } from "./collections/creditCode.ts";
export type { Invite } from "./collections/invite.ts";
export type { Membership } from "./collections/membership.ts";
// An org as the directory keeps it; `Org` is the browser half's, the org as the page shows it.
export type { Org as OrgDoc } from "./collections/org.ts";
export type { OrgHost } from "./collections/orgHost.ts";
