/**
 * `account.changed`: an account was connected, lost (it needs signing in
 * again, or its provider ended it) or disconnected. The audit trail of
 * accounts, by whoever did it, with nothing secret in it: the `account`
 * collection itself records no events, since they'd copy its tokens.
 */
import { defineEvent } from "../../../runtime/mod.ts";
import type { Changed } from "../contract.ts";

export default defineEvent<Changed>({
  description: "An account was connected, lost or disconnected",
});
