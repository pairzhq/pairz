/**
 * The password-sign-in feature's contract: what apps and other features may
 * import: its settings (the `passwordSignIn` resource) and the shape of an
 * account (`PasswordLogin`). They reach the rest by name: `password.set`,
 * `password.import`, `password.remove`.
 *
 * And what email sign-in shares with it: passwords as they're kept and
 * checked (`hashPassword`, `verifyPassword`, `readable`, `stale`,
 * `noPassword`, `same`), a new password's rule (`passwordIn`), the limits
 * on tries (`aTry`, `take`, `SAID`), what a sign-in keeps of a person
 * (`keepPerson`) and the session it ends with (`sessionFor`), and a
 * sign-in's step on the web (`step`).
 */
export type { PasswordLogin } from "./collections/password_login.ts";

/**
 * The `passwordSignIn` resource: how people sign in by an identifier (a
 * username, a badge number, a CPF) and a password.
 */
export type PasswordSignInSettings = {
  /**
   * Characters an identifier is read without, wherever it's typed or set:
   * `".-/"` for a CPF typed with its dots. Spaces never count, nor case.
   */
  ignore?: string;
  /**
   * How much one identifier, and one caller, may try (`too_many` past it):
   * tries at an identifier's password in 15 minutes (`tries`, 10), and all
   * one caller asks in 15 minutes (`address`, 30).
   */
  limits?: { tries?: number; address?: number };
};

export { hashPassword, noPassword, readable, same, stale, verifyPassword } from "./lib/password.ts";
export { passwordIn } from "./lib/inputs.ts";
export { type Asker, aTry, type Counting, type Kind, SAID, take } from "./lib/limits.ts";
export { keepPerson, sessionFor } from "./lib/people.ts";
export { step, type StepOptions } from "./lib/step.ts";
