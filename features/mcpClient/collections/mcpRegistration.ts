/**
 * A client registered dynamically, kept per authorization server, never
 * reused with another. Its secret is a private field.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface RegistrationFields {
  issuer: string;
  clientId: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<RegistrationFields>({ events: false, private: ["secret"] });

export type Registration = RegistrationFields & { _id: string; secret?: unknown };
