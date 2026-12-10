/**
 * What commands printed, per person: text, or an item to show through its
 * kind's View. The screen prints each once, in order. Only live: kept in
 * memory, the latest ones.
 */
import { defineCollection, type Json } from "../../../runtime/mod.ts";

interface OutputFields {
  person: string;
  text?: string;
  kind?: string;
  item?: Json;
  hints?: Record<string, unknown>;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<OutputFields>({ durable: false });
