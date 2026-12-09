/**
 * Sign-ins under way: one per person and provider, kept by the hash of its
 * state, with its PKCE verifier and where the provider sends the person
 * back. Live state: in the owner's memory, never stored, and gone if it
 * restarts (the person starts again). Nobody reads it but the feature's own
 * Actions, and each is used once, within ten minutes.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface FlowFields {
  person: string;
  provider: string;
  verifier: string;
  redirect: string;
  expires: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<FlowFields>({ durable: false });

export type Flow = FlowFields & { _id: string };
