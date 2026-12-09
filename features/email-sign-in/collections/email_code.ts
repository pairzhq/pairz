/**
 * What email sign-in waits on: a sign-up until its address is confirmed
 * (`verify`), a new password's code (`reset`), an invitation's link
 * (`invite`), a code to sign in with (`signin`). Never a code or a token itself: what's kept is its seal
 * (`hash`, or an invitation's `_id`: see lib/codes.ts), with a sign-up's
 * password already hashed (`pending`), both private. A code works until
 * `expires` and for `CODE_TRIES` wrong tries; a sign-up stays a week
 * (`until`), so signing in with its password sends a new code. Each is used
 * once. Its changes record no events: they're short-lived, and an address
 * someone mistyped has no place in the log. Only the system reads it.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface CodeFields {
  email: string;
  purpose: "verify" | "reset" | "invite" | "signin";
  // Its code's seal (a code's); private.
  hash?: string;
  // A sign-up's password, hashed; private.
  pending?: string;
  // The name a sign-up gave.
  name?: string;
  // Wrong tries at its code.
  /** @integer */
  tries: number;
  // When its code or link stops working.
  expires: string;
  // When it goes.
  until: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<CodeFields>({
  events: false,
  private: ["hash", "pending"],
  indexes: [["email", "purpose"], ["until"]],
});

export type Code = CodeFields & { _id: string };
