/**
 * `computer.upload` `{ desk, path }`: a person putting a file on a space's
 * computer (its desk there), at `path` in the space's folder: only where
 * they may change it from its panel (`computer.work`'s rules), a computer
 * that sleeps woken, and said to be in use. It answers where the bytes go,
 * `{ computer, scope }`, for the upload route (lib/upload.ts) to stream
 * them there: an Action is given JSON, never a stream. On the record: who
 * put what where, never its content.
 */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { personalDesk } from "../lib/desks.ts";
import { touch } from "../lib/wake.ts";
import type { Scope } from "../lib/workloads.ts";

export default defineAction({
  description: "Puts a file on a space's computer, in its folder there: where its bytes go",
  allow: inPerson,
  run: async (ctx, input: {
    desk: string;
    // Where in the space's folder, relative to it.
    /**
     * @minLength 1
     * @maxLength 4096
     */
    path: string;
  }): Promise<{ computer: string; scope: Scope; woke?: boolean }> => {
    const { desk, woke } = await personalDesk(ctx, input.desk, true);
    await touch(ctx, desk.computer);
    return {
      computer: desk.computer,
      scope: { space: desk.in, folder: desk.folder, who: `person:${ctx.actor!.id}` },
      ...(woke !== undefined ? { woke } : {}),
    };
  },
});
