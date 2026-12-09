/** A new password, as every sign-in by password takes it: 8 characters at least, as typed. */
import { failure } from "../../../runtime/mod.ts";

/** The shortest password taken. */
export const MIN_PASSWORD = 8;

/** A new password, refused when it's too short. */
export function passwordIn(password: string): string {
  if (password.length < MIN_PASSWORD) {
    throw failure("invalid", `Use at least ${MIN_PASSWORD} characters for your password.`, {
      public: true,
    });
  }
  return password;
}
