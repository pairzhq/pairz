/**
 * `env.values` `{ in, app?, computers? }`: a space's environment, names to
 * values, secrets opened: the system's only (an app's deploy).
 */
import { defineAction } from "../../../runtime/mod.ts";
import { envOf } from "../lib/env.ts";

export default defineAction({
  record: false,
  // No `allow`: only the system (an app's deploy) reads values, secrets opened.
  run: (ctx, input: { in: string; app?: string; computers?: boolean }) =>
    envOf(ctx, input.in, {
      ...(input.app ? { app: input.app } : {}),
      ...(input.computers ? { computers: true } : {}),
    }),
});
