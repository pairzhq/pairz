/**
 * The directory (`@pairz/directory`), for apps that serve many orgs behind
 * one address (see design/tenancy.md): who signs in, which orgs each belongs
 * to, invitations, where each org lives and the hosts orgs claimed, and
 * platform staff. Each org's runtime gets `directoryMember(dir, org)` among
 * its features. See features/directory/feature.ts.
 */
export { directory, directoryMember } from "./features/directory/mod.ts";
export type {
  CreditCode,
  DirectorySettings,
  ExactPlugin,
  Invite,
  Membership,
  Operations,
  OrgDoc as Org,
  OrgHost,
  OrgInfo,
  OrgPartner,
  Partner,
  PartnerPlugin,
  PartnerTerms,
  PluginVersion,
} from "./features/directory/mod.ts";
export { directory as default } from "./features/directory/mod.ts";
