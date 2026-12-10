/**
 * `account.callback`: a provider sent the person back after they signed in
 * (`/accounts/callback/<provider>`, this feature's route), with the code and
 * state it gave: the sign-in must be theirs. It answers how it went
 * (`{ connected }`, or `{ failed, why }`: a code, never what the provider
 * said), which the route sends them to Connected accounts with. Unrecorded:
 * the code stays out of the log.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { codeOf } from "../lib/errors.ts";
import { finish } from "../lib/flow.ts";

export default defineAction({
  description: "Finishes connecting an account, once its provider sent the person back",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 100 */
    provider: string;
    /** @maxLength 4096 */
    code?: string;
    /** @maxLength 4096 */
    state?: string;
    // What the provider said went wrong instead, if it did.
    /** @maxLength 200 */
    error?: string;
  }): Promise<{ connected: string } | { failed: string; why: string }> => {
    const { provider, code, state, error } = input;
    try {
      await finish(ctx, provider, { code, state, error });
      return { connected: provider };
    } catch (failure) {
      return { failed: provider, why: codeOf(failure) ?? "failed" };
    }
  },
});
