/**
 * `push.subscribe` `{ endpoint, keys: { p256dh, auth }, device? }`: turns
 * notifications on, in person, for one device: the browser's subscription
 * (`PushSubscription.toJSON()`), made with the app's public key. The same
 * browser again is the same device, its keys renewed; a device another person
 * had (a shared computer) becomes this person's. Unrecorded: an endpoint and
 * its keys are in no event, as input or answer.
 */
import { defineAction, inPerson, invalid } from "../../../runtime/mod.ts";
import type { SubscriptionDoc } from "../collections/pushSubscription.ts";
import { publicKeyOf, subscriptionId } from "../lib/settings.ts";

/** A push service's address: https, as every browser's is. */
const endpointOf = (endpoint: string) => {
  try {
    const url = new URL(endpoint);
    if (url.protocol === "https:") return url.href;
  } catch { /* said below */ }
  throw invalid("That isn't a push subscription's endpoint.");
};

export default defineAction({
  description: "Turns notifications on for this device",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 2048
     */
    endpoint: string;
    // The browser's keys, base64url: what RFC 8291 encrypts to (a P-256 point) and its secret.
    keys: {
      /**
       * @pattern ^[A-Za-z0-9_-]+={0,2}$
       * @minLength 80
       * @maxLength 100
       */
      p256dh: string;
      /**
       * @pattern ^[A-Za-z0-9_-]+={0,2}$
       * @minLength 16
       * @maxLength 32
       */
      auth: string;
    };
    expirationTime?: number | null;
    /** @maxLength 60 */
    device?: string;
  }) => {
    if (!publicKeyOf(ctx)) throw invalid("Notifications aren't set up in this app.");
    const endpoint = endpointOf(input.endpoint);
    const _id = await subscriptionId(endpoint);
    const device = input.device?.replace(/[\s\p{Cc}]+/gu, " ").trim();
    await ctx.as().db.collection<SubscriptionDoc>("pushSubscription").replaceOne(
      { _id },
      {
        _id,
        person: ctx.actor!.id,
        endpoint,
        keys: { p256dh: input.keys.p256dh, auth: input.keys.auth },
        ...(device ? { device } : {}),
        at: new Date().toISOString(),
      },
      { upsert: true },
    );
    return { id: _id };
  },
});
