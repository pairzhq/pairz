/**
 * An org's own keys for model providers (see collections/modelKey.ts), as the
 * models feature's `modelKeys` resource names them. Its owners and admins change
 * them, in person: `modelKey.set` `{ provider, key }` and `modelKey.remove`
 * `{ provider }`; `modelKey.may` says whether the person asking can.
 *
 * A person's own (`mine`): any person keeps keys of their own the same way
 * (`modelKey.set { provider, key, mine: true }`, `modelKey.remove { …, mine }`),
 * listed to them alone (`modelKey.mine`); a model call for them (made by them,
 * or an agent working for them) uses theirs first, then the org's, then the
 * app's. For trusted code only: `modelKey.list` (the org's, nothing secret)
 * and `modelKey.open` `{ provider, person? }`.
 *
 * All unrecorded: a key is in no event, as its input or its answer.
 */
import type { Context } from "../../../runtime/mod.ts";
import { runsOrg } from "../../spaces/contract.ts";
import type { ModelKeyDoc } from "../collections/modelKey.ts";

export const keysOf = (ctx: Context) => ctx.as().db.collection<ModelKeyDoc>("modelKey");

/** What a sealed key is bound to, so it can't be moved to another provider, org or person. */
export const boundTo = (ctx: Context, provider: string, person?: string) =>
  `modelKey:${(ctx.resources.org as { id?: string } | undefined)?.id ?? ""}:${
    person ? `person:${person}:` : ""
  }${provider}`;

/** Where a person's own key for a provider is kept. */
export const ownId = (person: string, provider: string) => `person:${person}:${provider}`;

/** Whether whoever asks runs the org: only they change its keys. */
export const runs = (ctx: Context) =>
  ctx.call<{ role?: string | null; staff?: boolean }>("org.me", {})
    .then((me) => !!me.staff || runsOrg(me.role ?? null), () => false);

const SHOW = 4;
/** A long key's last characters, to tell it apart; a short one shows nothing of itself. */
export const hintOf = (key: string) => key.length >= 16 ? `••••${key.slice(-SHOW)}` : "••••";
