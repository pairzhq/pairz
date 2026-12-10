/**
 * Password sign-in: people sign in by an identifier (a username, a badge
 * number, a CPF) and a password, with the identity feature. For staff and
 * back-office apps, whose accounts an admin makes, or an import brings:
 * nobody signs up, and there's no email to reset by.
 *
 * - **Accounts** are trusted code's: `password.set` `{ person, identifier,
 *   password?, name? }` makes or changes one (an admin's screen calls it
 *   through an Action of the app's that says who may), `password.import`
 *   brings one with the hash another app kept (bcrypt's `$2a$`, `$2b$`,
 *   `$2y$`; hashed again our way at the first sign-in), and
 *   `password.remove` takes one away, with every session. Each is atomic:
 *   an import calls them in its transaction, with identity's `person.set`
 *   and the app's own records, all or nothing.
 * - **Signing in:** `password.sign-in` `{ identifier, password }`, one
 *   refusal for anything wrong (`unauthorized`), as slow for an identifier
 *   nobody has. An identifier is read without spaces and case, and without
 *   what the `passwordSignIn` resource says to `ignore` (`".-/"` for a CPF).
 * - **A new password:** the person signed in changes theirs
 *   (`password.change`, with the one they have); an admin sets one
 *   (`password.set`). Either ends their other sessions.
 *
 * Email sign-in shares its password hashing (PBKDF2-SHA256 in stages) and
 * its limits, from its contract: here, tries at an identifier, and what one
 * caller asks, in 15 minutes (`passwordSignIn.limits`). Hashes are a private field; Actions
 * whose input or answer holds a secret are unrecorded; only the system
 * reads its collections. Its routes: `GET /signin/password` (it's here, for
 * the page, which then offers it) and `POST /signin/password`, which sets the
 * session's cookie, and `POST /signin/password/change`.
 *
 * ```ts
 * features: [...access, passwordSignIn, defineFeature({
 *   name: "app",
 *   resources: { passwordSignIn: { ignore: ".-/" } },
 * })]
 * await runtime.call("password.set", { person: "emp-7", identifier: "ana", password, name: "Ana" });
 * ```
 */
import type { Feature } from "../../runtime/mod.ts";

/** Only the system reads or writes these: identifiers' hashes, and counters. */
const SYSTEM_ONLY = ["password_login", "password_rate"];

export default {
  requires: ["identity"],
  // Nobody but the system reads or writes them: every actor's ops find nothing.
  guard: (_actor, { collection }) =>
    SYSTEM_ONLY.includes(collection) ? { _id: { $in: [] } } : undefined,
} satisfies Partial<Feature>;
