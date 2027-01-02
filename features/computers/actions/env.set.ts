/**
 * `env.set` `{ in, name, value?, secret?, computers?, app? }`: makes or
 * changes the variable that has this list of spaces (`in`: one, several, or
 * `"*"`, all of them; see collections/envVar.ts), or, with `app`, an app's
 * own. A name a space on the list has already, with another list, is
 * refused, saying where. Without `value`, a change keeps the one it has (a
 * secret is never sent back to be kept). A secret is sealed, and shows only
 * its `hint`. `computers` (true unless said): the spaces' computers' jobs
 * and shells get it too; apps always do, those published already started
 * again with it (see lib/app-env.ts).
 *
 * People change it when they manage every space on the list, and for all of
 * them, when they run the org; the system (another feature's Action, an
 * app's publisher's) always may.
 */
import { defineAction, invalid, people, personOf } from "../../../runtime/mod.ts";
import type { EnvVar } from "../collections/envVar.ts";
import { only } from "../../spaces/contract.ts";
import { appsEnvOf } from "../lib/app-env.ts";
import { envList, mustBeFree, mustManage, varOf } from "../lib/env.ts";
import { seal } from "../lib/seal.ts";
import { settingsOf } from "../lib/settings.ts";

/** A long secret's last characters, to tell it apart; a short one shows nothing of itself. */
const hintOf = (value: string) => value.length >= 16 ? `••••${value.slice(-4)}` : undefined;

/** What's kept of a value, and what goes: a secret sealed for its variable, and its hint. */
async function keep(key: string | undefined, _id: string, value: string, secret: boolean) {
  if (!secret) return { $set: { value }, $unset: { sealed: "" as const, hint: "" as const } };
  const hint = hintOf(value);
  return {
    $set: { sealed: await seal(key, _id, value), ...(hint ? { hint } : {}) },
    $unset: { value: "" as const, ...(hint ? {} : { hint: "" as const }) },
  };
}

export default defineAction({
  description: "Sets a variable or secret of spaces' environment (or an app's own)",
  // Unrecorded: its input is the secret, which must never land in the log.
  record: false,
  allow: people,
  run: async (ctx, input: {
    in: string | string[];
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
    const { name, app, value } = input;
    const list = await envList(ctx, input.in);
    if (app && only(list) === undefined) throw invalid("An app's own variable is in its space.");
    await mustManage(ctx, list);
    const kept = await ctx.as().transaction(async (tx) => {
      const vars = tx.db.collection<EnvVar>("envVar");
      const had = await varOf(tx, { list, name, ...(app ? { app } : {}) });
      const secret = input.secret ?? had?.secret ?? false;
      if (value === undefined && (!had || secret !== had.secret)) {
        throw invalid(`${name} needs a value`);
      }
      const _id = had?._id ?? crypto.randomUUID();
      if (!had && !app) await mustBeFree(tx, { _id, name, in: list });
      const { $set, $unset } = value === undefined
        ? {}
        : await keep(settingsOf(ctx).key, _id, value, secret);
      await vars.updateOne({ _id }, {
        $set: {
          ...$set,
          in: list,
          ...(app ? { app } : {}),
          name,
          secret,
          computers: input.computers ?? had?.computers ?? true,
          by: personOf(ctx.actor) ?? had?.by ?? "system",
          at: new Date().toISOString(),
        },
        ...($unset ? { $unset } : {}),
      }, { upsert: true });
      return (await vars.findOne({ _id }))!;
    });
    await appsEnvOf(ctx, list);
    const { sealed: _sealed, ...shown } = kept;
    return shown;
  },
});
