/**
 * Files attached to messages. Their content (`data`, base64) is kept as a
 * blob, by the hash of what it holds: the same file attached twice is stored
 * once, and a store's blobs can live elsewhere (a directory, a bucket).
 *
 * Nothing answers a file whole: a query's answer comes from an executor in
 * one piece, which is no way to move megabytes. `file.about` says what a
 * file is, and `/files/<id>` (lib/serve-file.ts) streams its content.
 *
 * Nor does a call carry more than one: a file comes in on its own
 * (`chat.attach`), as a draft (`draft`: whose it is, nobody else reads it;
 * no `thread` yet), and the message that sends it (`chat.send`) names it by
 * id. Drafts never sent go after a day (`chat.prune`).
 */
import { defineCollection, peopleOrContacts } from "../../../runtime/mod.ts";
import type { Base64 } from "../lib/file.ts";
import type { Integer } from "../lib/types.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface FileFields {
  name: string;
  // Its media type: `text/plain`, `image/png`…
  type: string;
  // Bytes.
  size: Integer;
  // The content, base64.
  data: Base64;
  // Not sent yet: whose it is (a person's id, `contact:<id>`, or `system`). Only they reach it,
  // and only a message of theirs sends it.
  draft?: string;
  // A recording's length (ms) and its loudness over time (up to 64 values, 0–1), for its player.
  voice?: {
    duration: number;
    /** @maxItems 64 */
    peaks?: number[];
    [field: string]: unknown;
  };
  // What an audio file says, transcribed when it was sent: what agents read.
  transcript?: string;
  // Its conversation, once a message sends it.
  thread?: string;
  // Where its thread is (`placeIn`).
  in?: string;
  // A tool's, from what it was given (an API's response), as an agent's step is: those in the
  // conversation from outside (a contact) never read it.
  private?: boolean;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<FileFields>({
  // A conversation's files: what moves and goes with it.
  indexes: [["thread"]],
  queries: {
    /**
     * One file as its reader reaches it, all but its content (`data`): what
     * `/files/<id>` checks before it streams that. A contact reaches those of
     * its own chat (what was sent there), never a tool's. Left out as it's
     * read, the content isn't even loaded.
     */
    about: {
      description: "One file as its reader reaches it: all but its content",
      allow: peopleOrContacts,
      // Its params untyped: a type would give the query an `input` it has never had.
      run: (files, params) =>
        files.findOne({ _id: (params as { id: string }).id }, { projection: { data: 0 } }),
    },
  },
});

export type File = FileFields & { _id: string };

/** A file as `file.about` answers it: everything but its content. */
export type FileAbout = Pick<
  File,
  | "_id"
  | "name"
  | "type"
  | "size"
  | "voice"
  | "transcript"
  | "thread"
  | "in"
  | "private"
  | "draft"
  | "at"
>;
