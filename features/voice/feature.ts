/**
 * Voice: people call the app's phone number and talk to its agents, through
 * Twilio's ConversationRelay (Twilio hears them and speaks for the agent;
 * the app gets and sends text).
 *
 * - **A number** is a Twilio number the app declares in its settings
 *   (`resources.voice.<name>`: the space its chats live in, Twilio's
 *   account SID and auth token, the app's public address, its agent,
 *   language, voice, greeting and limits), open to anyone who calls. In
 *   Twilio's console, the number's "a call comes in" webhook is
 *   `POST <origin>/hooks/voice/<name>`.
 * - **A caller** is a contact (someone outside the org), in a chat of their
 *   own in the number's space, answered by its agent. A number isn't proof of
 *   who's calling, so a caller is the same contact, in the same chat (until
 *   the number's `gap`, 12 hours, and never one with another call on), only
 *   when Twilio verified their number (STIR/SHAKEN), or the number trusts
 *   numbers (`trustCallerId`); else, and for a hidden number, each call is a
 *   new contact. Its managers block a caller (`voice.block`, for good or so
 *   many days), by a hash of their number, and lift it (`voice.unblock`).
 *   Erasing a contact (`contact.forget`) erases its number here too, and
 *   erasing a chat what was kept of it; calls' records go after the
 *   number's `keep` days (30), once they're over.
 * - **A call** (see lib/hook.ts, lib/ring.ts and lib/relay.ts): Twilio's
 *   webhook is checked against Twilio's signature, taken within its
 *   caller's limits and the number's (else rejected as busy: nothing is
 *   spent), and told to open the number's socket with a ticket good once, for
 *   a minute. On the socket, what the caller says goes to the agent as
 *   theirs, one turn at a time (a new prompt stops the turn still answering
 *   the one before), and what the agent writes for them is said as it writes
 *   it; a caller speaking over it stops it there. A failed or too slow answer
 *   says a short sentence in the number's language, never the error; a too long
 *   one is cut. Silence, a call too long or too many prompts end it with a
 *   goodbye; the agent ends it too, once it said goodbye (the `end_call`
 *   tool, offered to the agent answering a call while it goes on). A call
 *   that ends stops its agent's turn. Each call is a small record
 *   (`voice_call`): when, how long, why it ended.
 * - **The phone has Views of its own:** what an agent writes is said through
 *   its `voice.message` View (the words, without Markdown), which an
 *   app may replace; the caller's chat is read as theirs, so only what they
 *   may read is said, and only of the turns their own words started.
 *
 * ```ts
 * features: [models, chat, ...access, voice]
 * resources: {
 *   spaces: { line: { name: "Support", agents: ["phone"] } },
 *   voice: { support: { in: "line", account, token, origin, agent: "phone", language: "pt-BR" } },
 * }
 * ```
 *
 * The socket needs a listener that takes a route's socket: `listen` from
 * `pairz/web/node` (with or without a page), or `Deno.serve(runtime.fetch)`.
 */
import { failure, type Feature } from "../../runtime/mod.ts";
import { numbersOf, problemOf } from "./lib/settings.ts";

export default {
  requires: ["chat", "spaces", "contacts"],
  // At start: every number the app declares has what it needs.
  check: (merged) => {
    for (const [name, number] of Object.entries(numbersOf(merged))) {
      const problem = problemOf(name, number);
      if (problem) throw new Error(`voice.${name} ${problem}`);
    }
  },
  // A block is by a number's hash, which only the feature makes: its Actions change them.
  guard: (_actor, { collection, access, direct }) => {
    if (collection === "voice_blocked" && direct && access === "write") {
      throw failure("forbidden", "Blocks change through their Actions.", { public: true });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
