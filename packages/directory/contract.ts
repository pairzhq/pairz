/**
 * The directory's contract (`@pairz/directory/contract`): what other
 * features' front ends use of it in the browser. See
 * features/directory/contract.web.ts.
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
} from "./features/directory/contract.web.ts";
