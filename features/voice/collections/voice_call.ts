/**
 * Phone calls to the app's lines, by Twilio's id for each (`CA…`): one
 * small record a call, kept as the call goes.
 *
 * - **ringing:** Twilio asked what to do with it, and was told to open its
 *   socket with a one-time ticket (`ticket` is that ticket's hash, gone once
 *   it's used; it lasts until `until`).
 * - **live:** its socket is open (`started`): the caller is a contact
 *   (`contact`), talking in a chat (`thread`). It holds its place among the
 *   line's calls at once until `until`: its hard end (the line's longest
 *   call, the goodbye's wait and closing), which no call outlasts.
 * - **over:** it ended (`over`), after `seconds`, for `reason`: `hangup`
 *   (the caller, or Twilio), `agent` (it said goodbye), `idle`, `limit`
 *   (the line's longest call), `setup` or `error`; with what Twilio said
 *   about it, when it said something (`twilio`).
 *
 * The caller's number (`from`) and the ticket are private, and nothing
 * outside reads this collection: no rule lets anyone but the feature's own
 * code. No events, so neither goes into the log; neither does every change
 * of a call. A record goes after the feature's `keep` days (30), with its
 * number; the caller's number goes when their contact is erased, and what
 * they heard of a cut answer when their chat is.
 */
import { defineCollection } from "../../../runtime/mod.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface CallFields {
  // The line it came by, and that line's space.
  line: string;
  in: string;
  // The caller's number, as Twilio gives it (`+5511…`), and the line's.
  from?: string;
  to: string;
  // Twilio verified the caller's number (STIR/SHAKEN's full attestation).
  verified?: boolean;
  // Its caller's contact was erased, and the number with it.
  erased?: boolean;
  state: "ringing" | "live" | "over";
  ticket?: string;
  // Its place among the calls at once is kept until then.
  until: string;
  // Twilio's id for its socket's session (`VX…`).
  session?: string;
  contact?: string;
  thread?: string;
  // What the caller last cut short (a message), and what they heard of it.
  cut?: { message: string; heard: string; [field: string]: unknown };
  // The agent ended it (`end_call`): it ends once its answer to `after` is said.
  end?: { reason: string; after?: string; [field: string]: unknown };
  reason?: string;
  seconds?: number;
  // What Twilio said when its relay ended: its status, and its error's code.
  twilio?: { status?: string; error?: string; [field: string]: unknown };
  // When Twilio first asked, when its socket opened, and when it ended.
  at: string;
  started?: string;
  over?: string;
  // Open, as the old schema was: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<CallFields>({
  events: false,
  private: ["from", "ticket"],
  indexes: [["line", "at"], ["thread"], ["contact"]],
});

export type VoiceCall = CallFields & { _id: string };
