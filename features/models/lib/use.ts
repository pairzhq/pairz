/**
 * Model use: after every call, the models feature tells whoever plugs into
 * its `modelUse` resource what was used (the usage feature rates and keeps it);
 * before one, of any port, a listener may refuse it (`may`: a budget spent), and
 * so may the org's limits (the `spending` resource), unless its own key pays.
 * It's called in the job that made the call, so what a listener says was used
 * (`ctx.use`) goes on the event of the Action that made it, however that ends.
 * Models' own metrics (tokens, time) are its telemetry.
 *
 * A call that fails, or is stopped, before its provider says what it used is
 * told too, as `failed` with no quantities: what it cost isn't known, so
 * nothing is made up. One whose provider had said by then is told as any.
 */
import type { Actor, Context, ReadContext } from "../../../runtime/mod.ts";
import { failure, personOf, tagsOf } from "../../../runtime/mod.ts";
import { keyable, type ModelKeys, type Resolved } from "./choice.ts";

/** One model call's use. */
export type ModelUse = {
  /** Which port: `llm`, `embeddings`, `transcription`, `image`. */
  type: string;
  /** The model that answered (`"provider/model"`). */
  subject: string;
  /** Its catalog entry, which prices it when nothing else does. */
  catalog?: string;
  /** Tokens (`input`, `output`, `cached`, `cacheWrite`, `reasoning`), seconds… */
  quantities: Record<string, number | undefined>;
  /** Who and what it was for (thread, agent, purpose…). */
  tags?: Record<string, string>;
  /** It failed or was stopped, and its provider said nothing of what it used (no quantities). */
  failed?: true;
  /** When (now, by default). */
  at?: string;
};

/**
 * What a listener reaches: the resources, Actions to ask, where a job says
 * what it used (missing in plain calls), who the call was made as, and, in a job, the
 * system to act as (`as`: a grant), for bookkeeping that isn't the actor's to
 * ask for (none in a read).
 */
export type UseContext = Pick<Context, "resources"> & {
  actor?: Actor;
  call?: ReadContext["call"];
  use?: Context["use"];
  metrics?: Context["metrics"];
  as?: Context["as"];
};

/**
 * Whether a call that failed never reached its provider, having nothing to ask it with: a key,
 * or a person's own account. It used nothing, so there's nothing to tell.
 */
export const unasked = (error: unknown): boolean =>
  ["key_missing", "account_missing", "account_needs_reconnect"].includes(
    (error as { code?: string } | undefined)?.code ?? "",
  );

/** A model call about to be made: which port, which model, and whom it's for. */
export type ModelCall = Pick<ModelUse, "type" | "subject" | "tags">;

/**
 * A `modelUse` resource: hears every model call's use; and may say, before
 * one, whether it may go (`may`: one that throws refuses it, and its turn
 * stops there: a budget spent).
 */
export type UseListener = {
  used(ctx: UseContext, use: ModelUse): void | Promise<void>;
  may?(ctx: UseContext, call: ModelCall): void | Promise<void>;
};

/**
 * Asks every `modelUse` listener that says whether a call may go (`may`):
 * one that refuses (throws) refuses it, for good (`final`: trying again, or
 * another model, won't help).
 */
export async function mayUse(ctx: UseContext, call: ModelCall): Promise<void> {
  const listeners = Object.values((ctx.resources.modelUse ?? {}) as Record<string, UseListener>);
  for (const listener of listeners) {
    if (!listener.may) continue;
    try {
      await listener.may(ctx, call);
    } catch (error) {
      throw Object.assign(error instanceof Error ? error : new Error(String(error)), {
        final: true,
      });
    }
  }
}

/**
 * Tells every `modelUse` listener about a use, and waits for them: what one
 * says was used has to go with the work that made the call, whose end can be
 * close behind. One that fails is logged; the call goes on.
 */
export async function used(ctx: UseContext, use: ModelUse): Promise<void> {
  const listeners = Object.values((ctx.resources.modelUse ?? {}) as Record<string, UseListener>);
  await Promise.all(listeners.map(async (listener) => {
    try {
      await listener.used(ctx, use);
    } catch (error) {
      console.error(
        `models: a listener failed on ${use.subject}:`,
        error instanceof Error ? error.message : error,
      );
    }
  }));
}

/**
 * Tells what a call to a model used (`used`), tagged as its model says and as whoever asked did.
 * With no `quantities`, it failed or was stopped before its provider said.
 */
export function tell(
  ctx: UseContext,
  m: Resolved,
  type: string,
  asked: Record<string, string> | undefined,
  quantities?: ModelUse["quantities"],
): Promise<void> {
  const tags = { ...m.tags, ...asked };
  return used(ctx, {
    type,
    subject: m.id,
    catalog: m.catalog,
    quantities: quantities ?? {},
    ...(Object.keys(tags).length ? { tags } : {}),
    ...(quantities ? {} : { failed: true }),
  });
}

/**
 * A model with a key of its own for its provider, which goes before the
 * app's: the person's it's for (who calls, or whom an agent works for), else
 * its org's. A provider only such a key reaches, without one, is told so.
 */
export async function keyed(ctx: UseContext, m: Resolved): Promise<Resolved> {
  const keys = ctx.resources.modelKeys as ModelKeys | undefined;
  if (!keys || !keyable(m.provider)) return m;
  const person = personOf(ctx.actor);
  // From a read there's no system to ask as, and so no key: only the app's.
  const key = ctx.as
    ? await ctx.as().call<string | null>(keys.open, {
      provider: m.provider,
      ...(person ? { person } : {}),
    })
    : null;
  if (key) {
    return {
      ...m,
      endpoint: { ...m.endpoint, apiKey: key },
      tags: { ...m.tags, paid: "own-key" },
    };
  }
  if (m.endpoint.apiKey || m.endpoint.headers) return m;
  throw failure("key_missing", `There's no key for ${m.provider}: this org's admins can add one.`);
}

/**
 * Asks whoever keeps the org's limits (the `spending` resource's `check`)
 * whether this use may be made. It's told what the use will be, tagged as it
 * will be recorded (who acts, and where), never what it will cost: nobody
 * knows yet. Saying no is final: trying again won't help.
 */
export async function maySpend(ctx: UseContext, call: ModelCall): Promise<void> {
  const spending = ctx.resources.spending as { check?: string } | undefined;
  if (!spending?.check || !ctx.as) return;
  const verdict = await ctx.as().call<{ ok: boolean; why?: string; message?: string }>(
    spending.check,
    { type: call.type, subject: call.subject, tags: { ...tagsOf(ctx.actor), ...call.tags } },
  );
  if (verdict.ok) return;
  const why = verdict.why ?? "spending";
  throw Object.assign(
    failure(why, verdict.message ?? "This org can't spend right now.", {
      // Its words are for whoever asked ("your subscription isn't active"): a failed turn
      // says them in its chat.
      public: true,
      detail: { spending: why },
    }),
    { final: true },
  );
}

/**
 * Why the org couldn't spend (`credits`, `budget`, or its check's own word),
 * when that's why a call failed: nothing was asked of a provider, and it works
 * again once there's credit, so what can wait does. Any other failure: undefined.
 */
export const unfunded = (error: unknown): string | undefined =>
  (error as { detail?: { spending?: string } } | undefined)?.detail?.spending;

/**
 * Whether what's about to run may: whoever listens to model use, then the
 * org's limits, which aren't asked for a model the app doesn't pay for (the
 * org's own key, a person's subscription).
 */
export async function mayRun(
  ctx: UseContext,
  m: Resolved,
  type: string,
  tags?: Record<string, string>,
): Promise<void> {
  // Whoever listens to model use may refuse it first (a web line's budget, spent): a model
  // the app doesn't pay for too, since the line's budget counts a visitor's use of any.
  await mayUse(ctx, { type, subject: m.id, ...(tags ? { tags } : {}) });
  if (!m.tags?.paid) await maySpend(ctx, { type, subject: m.id, tags: { ...m.tags, ...tags } });
}
