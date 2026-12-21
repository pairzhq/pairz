/** A sign-in under way: live state, used once, within ten minutes. */
import { defineCollection } from "../../../runtime/mod.ts";

interface FlowFields {
  connection: string;
  url: string;
  person: string;
  verifier: string;
  redirect: string;
  issuer: string;
  issRequired?: boolean;
  resource: string;
  tokenEndpoint?: string;
  clientId?: string;
  registration?: string;
  scopes?: string[];
  expires: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<FlowFields>({ durable: false });

export type Flow = FlowFields & { _id: string; secret?: unknown };
