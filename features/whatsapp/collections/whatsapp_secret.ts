/**
 * Connected numbers' credentials, by the number's id: the access token the
 * app calls Meta with, the Meta app's secret (which signs what its webhook
 * delivers) and the webhook's verify token. No events (they'd carry them in
 * the log), no rule (nothing outside reads them): only this feature's code,
 * acting as the system where it must.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface SecretFields {
  // The access token the app calls the Graph API with.
  token: string;
  // The Meta app's secret, which signs what its webhook delivers.
  secret: string;
  // What Meta shows to check the webhook is ours, when it's set up.
  verify: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<SecretFields>({
  events: false,
  private: ["token", "secret", "verify"],
});

export type WhatsAppSecret = SecretFields & { _id: string };
