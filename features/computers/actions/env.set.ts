/**
 * `env.set` `{ in, name, value?, secret?, computers?, app? }`: makes or
 * changes a variable of a space's environment (or, with `app`, an app's
 * own; see collections/envVar.ts). Without `value`, a change keeps the one
 * it has (a secret is never sent back to be kept). A secret is sealed, and
 * shows only its `hint`. `computers` (true unless said): its computers' jobs
 * and shells get it too; apps always do, those published already started
 * again with it (see lib/app-env.ts).
 *
 * People change it when they manage the space; the system (another
 * feature's Action, an app's publisher's) always may.
 */
import { defineAction, invalid, people, personOf } from "../../../runtime/mod.ts";
import type { EnvVar } from "../collections/envVar.ts";
import { appsEnvSoon } from "../lib/app-env.ts";
import { envId, mustManage } from "../lib/env.ts";
import { seal } from "../lib/seal.ts";
import { settingsOf } from "../lib/settings.ts";

/** A long secret's last characters, to tell it apart; a short one shows nothing of itself. */
const hintOf = (value: string) => value.length >= 16 ? `••••${value.slice(-4)}` : undefined;

export default defineAction({
  description: "Sets a variable or secret of a space's environment (or an app's own)",
  // Unrecorded: its input is the secret, which must never land in the log.
  record: false,
  allow: people,
  run: async (ctx, input: {
    in: string;
    // What it's called: what the web checks as it's typed (`ENV_NAME`, lib/web/environment.ts).
    /**
     * @pattern ^[A-Z_][A-Z0-9_]*$
     * @maxLength 128
     */
    name: string;
    app?: string;
    /** @maxLength 32768 */
    value?: string;
    secret?: boolean;
    computers?: boolean;
  }) => {
    await mustManage(ctx, input.in);
    const vars = ctx.as().db.collection<EnvVar>("envVar");
    const _id = envId(input.in, input.name, input.app);
    const had = await vars.findOne({ _id });
    const secret = input.secret ?? had?.secret ?? false;
    if (input.value === undefined && (!had || secret !== had.secret)) {
      throw invalid(`${input.name} needs a value`);
    }
    const value = input.value;
    const now = new Date().toISOString();
    const set: Record<string, unknown> = {
      space: input.in,
      ...(input.app ? { app: input.app } : {}),
      name: input.name,
      secret,
      computers: input.computers ?? had?.computers ?? true,
      by: personOf(ctx.actor) ?? had?.by ?? "system",
      at: now,
    };
    const unset: Record<string, ""> = {};
    if (value !== undefined) {
      if (secret) {
        set.sealed = await seal(settingsOf(ctx).key, _id, value);
        const hint = hintOf(value);
        if (hint) set.hint = hint;
        else unset.hint = "";
        unset.value = "";
      } else {
        set.value = value;
        unset.sealed = "";
        unset.hint = "";
      }
    }
    await vars.updateOne({ _id }, {
      $set: set,
      ...(Object.keys(unset).length ? { $unset: unset } : {}),
    }, { upsert: true });
    await appsEnvSoon(ctx, input.in);
    const kept = (await vars.findOne({ _id }))!;
    const { sealed: _sealed, ...shown } = kept;
    return shown;
  },
});
