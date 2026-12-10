/**
 * Email sign-in: people make an account, sign in and set a new password with their email address,
 * or a code sent to it (with identity and `email`).
 *
 * - **Making an account:** `email.sign-up` sends a six-digit code, its
 *   password waiting for it; `email.verify` with the code makes the account
 *   and signs in. An address that has one gets a word saying so instead,
 *   with the same answer. `signUp: false` leaves only invitations.
 * - **Signing in:** `email.sign-in`, refused with `unverified` (and a new
 *   code sent) for an address not confirmed yet, the page's cue to ask for
 *   the code. With `signInByCode`, by a code instead: `email.code` sends
 *   one to an address someone has (with sign-up, to any), and `email.enter`
 *   signs in with it, confirming the address.
 * - **A new password:** `email.forgot` sends a code, answering the same for
 *   an address nobody has; `email.reset` with it sets the password, ends
 *   every other session and signs in.
 * - **Invitations:** trusted code (a webhook, once someone bought) calls
 *   `email.invite` for an address: its person, answered at once, and a link
 *   that works once for a day (`/#email-invite=<token>`), where they choose
 *   a password and arrive signed in (`email.accept`).
 * - **Moving in:** `email.import` brings a person with their password's
 *   hash as another app kept it (bcrypt's `$2a$`, `$2b$` or `$2y$`, as Rails,
 *   PHP and Parse keep it; Pairz 0.x's `salt:hash` hex, PBKDF2-SHA256 at
 *   100,000), hashed again our way at their first sign-in.
 *
 * - **Per host:** an app serving brands on hosts of their own says, per
 *   host, its name, sender, words and where links go (`hosts`); the page's
 *   steps say the host it was served on, and an invitation takes one.
 *
 * Passwords are hashed with PBKDF2-SHA256 on WebCrypto, in six stages of
 * 100,000 (workerd's most for one): `pbkdf2-sha256$6x100000$<salt>$<hash>`
 * (password sign-in's lib/password.ts). Codes and links' tokens are kept only as HMACs
 * under the app's secret (`links.secret`), each used once, codes for 15
 * minutes and five wrong tries. Messages to an address, tries at it, and
 * what one caller asks are limited (`too_many`). Hashes are a private field
 * (no event, no actor's read), and every Action whose input or answer holds
 * a secret is unrecorded. Only the system reads the feature's collections.
 *
 * Its routes (see routes/signin/email.ts) are `GET /signin/email`, which tells
 * the page it's here, `POST /signin/email` and its steps under it, each one
 * that ends signed in setting the session's cookie (identity's `signedIn`).
 * The page's sign-in screen offers it.
 */
import { type Feature, linksOf } from "../../runtime/mod.ts";
import { allowed, type EmailSettings } from "../email/contract.ts";
import type { EmailSignInSettings } from "./contract.ts";

/** Only the system reads or writes these: addresses' hashes, codes and links waiting, counters. */
const SYSTEM_ONLY = ["email_login", "email_code", "email_rate"];

export default {
  requires: ["identity", "email"],
  // Nobody but the system reads or writes them: every actor's ops find nothing.
  guard: (_actor, { collection }) =>
    SYSTEM_ONLY.includes(collection) ? { _id: { $in: [] } } : undefined,
  check(merged) {
    if (!linksOf(merged.resources)) {
      return "off until the links resource ({ origin, secret }) is set: its links go to the " +
        "origin, and its codes are kept sealed with the secret";
    }
    // A host's sender is one the email resource allows, or its messages would never go.
    const settings = merged.resources.emailSignIn as Partial<EmailSignInSettings> | undefined;
    const mail = merged.resources.email as EmailSettings | undefined;
    for (const [host, here] of Object.entries(settings?.hosts ?? {})) {
      if (here?.from && mail && !allowed(mail, here.from)) {
        throw new Error(
          `emailSignIn.hosts["${host}"].from (${here.from}) isn't an address the email ` +
            "resource allows: add it to its senders",
        );
      }
    }
  },
} satisfies Partial<Feature>;
