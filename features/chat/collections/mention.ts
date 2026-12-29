/**
 * What people said to someone here that they haven't opened yet: one document
 * for each message a person wrote to another (an `@name`), theirs alone to
 * read (`owner`). Their pages show it until they open the conversation
 * (`chat.seen`), wherever they are in the app; away from it, a device of
 * theirs is told by the push feature. Made from the message
 * (processors/chat.mentioned.ts), for those who may read it.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface MentionFields {
  // Whom it's for: a person's id.
  owner: string;
  message: string;
  thread: string;
  from: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<MentionFields>({ indexes: [["owner", "at"], ["thread"]] });

export type Mention = MentionFields & { _id: string };
