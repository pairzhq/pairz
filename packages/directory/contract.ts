/**
 * The directory's contract (`@pairz/directory/contract`): what other
 * features use of it, on the server as in the browser. `directoryMember(dir,
 * org)`, what each org's runtime gets of it, and the shapes of its settings
 * and records (`DirectorySettings`, `Operations`, `OrgInfo`, `OrgDoc`,
 * `Membership`, `Invite`, `OrgHost`, `CreditCode`, `Partner`, `OrgPartner`).
 * It loads no React and nothing of the web: the browser half (`useOrgs`,
 * `enterOrg`, `refreshOrgs`…) is `@pairz/directory/web`'s. See
 * features/directory/contract.ts.
 */
export * from "./features/directory/contract.ts";
