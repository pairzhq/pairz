/**
 * Email: sending it (`email`), and signing in with it (`emailSignIn`).
 *
 * ```ts
 * features: [...access, email, emailSignIn, defineFeature({
 *   name: "app",
 *   resources: {
 *     links: { origin: "https://app.example.com", secret: env.LINKS_SECRET },
 *     email: { adapter: "resend", from: "App <noreply@example.com>", apiKey: env.RESEND_API_KEY },
 *     emailSignIn: { app: "App", messages: { verify: { subject: "{code} é o seu código" } } },
 *   },
 * })]
 * const { person } = await runtime.call("email.invite", { email: "ana@example.com" });
 * ```
 */
// Moved to features/email/, features/email-sign-in/ and features/password-sign-in/: this file
// keeps the old entry points working until they go.
export {
  type CapturedMail,
  captureEmail,
  email,
  type EmailAdapter,
  type EmailAttachment,
  type EmailMessage,
  type EmailSettings,
  mime,
  quotedPrintable,
  type SendmailSettings,
  type SmtpSettings,
  typeOf,
} from "../../email/mod.ts";
export {
  emailSignIn,
  type EmailSignInHost,
  type EmailSignInMessages,
  type EmailSignInSettings,
  type EmailWords,
  INVITE_FRAGMENT,
  type SignedInByEmail,
} from "../../email-sign-in/mod.ts";
export {
  hashPassword,
  passwordSignIn,
  type PasswordSignInSettings,
  verifyPassword,
} from "../../password-sign-in/mod.ts";
