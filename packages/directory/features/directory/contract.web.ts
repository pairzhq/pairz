/**
 * The directory's web side's contract: its browser half (lib/web/orgs.ts),
 * what its own front end and other features' use in the browser: the
 * person's orgs and invitations, going between them, and staff's console. It
 * reaches the directory's routes (`/orgs`, `/orgs/enter`,
 * `/orgs/invites/answer`, staff's `/console/orgs/<id>/export`) and, for
 * staff's console, its Actions over its REST API (`/api/actions/<name>`, as
 * the staff member signed in). The web shell's slot hook (`useShellOrgs`) and
 * the dialog that makes an org (`openNewOrg`) are here too. Only the web
 * entry exports it, so the server's loads none of it.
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
