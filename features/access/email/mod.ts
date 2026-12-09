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
// The email and password-sign-in features moved to features/email/ and features/password-sign-in/:
// these lines keep the old entry points working until they go.
export {
  type CapturedMail,
  captureEmail,
  email,
  mime,
  quotedPrintable,
  typeOf,
} from "../../email/mod.ts";
export * from "./contract.ts";
export { emailSignIn } from "./sign-in.ts";
export { hashPassword, passwordSignIn, verifyPassword } from "../../password-sign-in/mod.ts";
export { INVITE_FRAGMENT } from "./actions/invite.ts";
