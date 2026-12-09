/**
 * The email features' contract, as it was: email's, email sign-in's and
 * password sign-in's own contracts have it now.
 */
// Moved to features/email/, features/email-sign-in/ and features/password-sign-in/: this file
// keeps the old entry points working until they go.
export type {
  EmailAdapter,
  EmailAttachment,
  EmailMessage,
  EmailSettings,
  SendmailSettings,
  SmtpSettings,
} from "../../email/contract.ts";
export type {
  EmailSignInHost,
  EmailSignInMessages,
  EmailSignInSettings,
  EmailWords,
  SignedInByEmail,
} from "../../email-sign-in/contract.ts";
export type { PasswordSignInSettings } from "../../password-sign-in/contract.ts";
