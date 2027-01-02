/**
 * What the org says of itself, in one document (`*`): who answers by default
 * where several spaces see a conversation, and in spaces that chose nobody
 * (`agent`: an agent, or null, no agent; `space.agent` says it). Its name is
 * the directory's, its people are memberships of it.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface OrgFields {
  agent?: string | null;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<OrgFields>({});
