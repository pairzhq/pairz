/**
 * `push.key` `{}`: the public key to subscribe with, or `null` when the app
 * has no key pair (push is off).
 */
import { defineAction, people } from "../../../runtime/mod.ts";
import { publicKeyOf } from "../lib/settings.ts";

export default defineAction({
  description: "The app's public key for push notifications, or null when they're off",
  allow: people,
  run: (ctx) => ({ key: publicKeyOf(ctx) ?? null }),
});
