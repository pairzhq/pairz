/**
 * Callers a line's people blocked (`voice.block`), each block by an id of
 * its own (`b-…`): the line, its space, the chat it was made from, until
 * when (none: until lifted, `voice.unblock`), and the caller's key (`key`: a
 * hash of their number, with the line; see lib/caller.ts), which is how
 * their calls are found and rejected as busy, before they're answered. Kept
 * apart from the calls, so erasing a contact (`contact.forget`), or a call's
 * record going, doesn't let them in again, nor keeps a block from being
 * lifted. Blocking a caller whose number was hidden blocks every hidden
 * number on the line.
 *
 * The space's members read its blocks (the spaces feature's `shared`), never
 * their key (private): a hash anyone could match to a number by trying them
 * all. Only its managers change them. No events.
 */
import { defineCollection } from "../../../runtime/mod.ts";

interface BlockFields {
  line: string;
  in: string;
  thread?: string;
  key: string;
  until?: string;
  at: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<BlockFields>({
  events: false,
  private: ["key"],
  indexes: [["key"]],
});

export type VoiceBlock = BlockFields & { _id: string };
