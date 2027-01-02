/**
 * Chat: threads where people and agents talk. Agents reply with an LLM and
 * tools; with the `send_message` tool they also message each other and
 * people: in the thread by default, in a subthread when they choose, from a
 * subthread in the thread it hangs from too (`also`), or in a new thread.
 *
 * How a conversation moves:
 * - A message addressed to agents starts one `turn.requested` per agent, in
 *   its own commit (lib/delivery.ts `deliver`, which every writer of a
 *   message calls); or, sent with `quiet` (a customer writing in bursts),
 *   once its sender has been quiet that long (`chat.quiet`, by a timer each
 *   message sets again), answering them all at once. Turns run keyed by
 *   thread and agent, so different agents work in parallel and each agent's
 *   turns stay in order.
 * - Whatever comes for an agent while it works, from anyone, goes into its next
 *   response: each message waits in a turn of its own behind the run, which
 *   takes it in between its steps (`took`, on what the run writes next), and
 *   that turn finds nothing left to do. A run that waits on a reply isn't
 *   working: a message starts a turn, which reads all that's waiting. The
 *   run's one answer goes to everyone it read, an agent waiting on it too, and
 *   so does its failure. Before it answers, it takes in replies alone: what
 *   it's asked as it writes its answer, it reads next. What someone else than
 *   whom it works for says is left for a turn of theirs, with what's theirs.
 * - An agent's final answer goes back to whoever addressed it, as a reply,
 *   once: with no words when its model stopped by itself with nothing to say
 *   (`silent`): the agent that asked reads so in its prompt, a person who
 *   asked sees it. Only a turn that couldn't
 *   answer (its model out of room, refused, broken) failed.
 * - What an agent's run sends (`chat.post`: send_message's messages, its
 *   tools' questions) is its run's, and what comes back of what it sent
 *   where it works is a reply there, taken back to it in the reply's own
 *   commit (`chat.replied`). Sent
 *   in `await` mode, the step that sent it keeps the replies it waits for
 *   (`awaits`) and the run stops: each reply checks itself off, and the
 *   last one resumes it, once, with every reply in its history.
 *   Waiting holds nothing open. One message to several agents (send_message's
 *   `to`, a list) waits on each one's reply. Sent in `notify` mode, the run
 *   goes on, and a reply that comes once it's over wakes its agent there
 *   (`Turn.woke`): its turn goes on with what a person asked, and else
 *   answers nobody (an agent that asked has its answer, and hears more only
 *   if the agent writes to it). It may end without a word.
 *   It doesn't run when its prompt wouldn't show the reply (older than its
 *   window). So what's sent comes back once, and nothing answers what came
 *   back. The hop
 *   limit is checked as agents send, the one place: past it nothing goes to
 *   an agent, and the agent is told.
 * - A job an agent's run started on a computer comes back the same way: a
 *   notice from the system at home, replying to the call that started it
 *   (`chat.notice`). Its turn goes on with what that run was asked, and
 *   answers whoever asked it. After a stop
 *   of that work it's only said, and wakes nobody.
 * - Agents read other conversations (`list_conversations`, `read_conversation`)
 *   and say something in one that's there already (send_message's `thread`):
 *   in their space, or, from their person's Personal space, in any space the
 *   person reaches, as that person may (design/work.md, "Authority").
 * - People are reached the same way: a question to a person waits until they
 *   reply to it. So does a tool that needs a person's answer to go on (a yes
 *   to run a command): it sends its question as the run's (`question`, a
 *   message `chat.post` sends, naming its call: `again`) and says it asked;
 *   its turn waits with the step's other messages, and, resumed, runs that
 *   call again with the same input (`<callId>:again`) before its model goes
 *   on: on a yes, or any answer to a plain question; on a no, or a reply to
 *   a card that isn't a yes, it's told so instead. An agent another one
 *   asked still answers it, whatever it waited on meanwhile.
 * - Stopping (`chat.stop`) answers a run "(stopped)" (`stopped: true`), or
 *   cancels it where it runs or waits its turn, with what agents there set
 *   going, wherever, though the turn that did is over: nothing that
 *   comes back goes to a stopped run. It answers the runs it stopped, so
 *   other features stop what those started (computers: their jobs). A job
 *   of a run over by then goes on, and says it ended, waking nobody.
 * - Asking for a yes is chat's, for every feature (its contract's `ask`): what
 *   a call waits on is an `approval` its person answers with `chat.approve`,
 *   only as that kind of ask allows (`answers`: yes this once, in this
 *   conversation, for the routine that set it going, always, or no); a yes
 *   beyond once is a `grant`, taken back with `chat.forgetGrant`. A
 *   computer's command asks so, and so does a share: a tool's write refused
 *   for going where not everyone reaches what the agent's work may read
 *   (`needs_approval`) asks the person it works for (never always), and on a
 *   yes runs again with that place `approved`. An answer to work handed over
 *   goes back without asking only where everyone could see what its work
 *   may read; otherwise whoever handed it over says where: there, or to them
 *   alone, in their Personal space.
 * - What an agent is writing shows as it comes: a `live` document per running
 *   turn, kept in memory, swapped for the step or reply it became in one commit.
 * - A step's model call and each of its tool calls are on the record
 *   (`chat.step`, `chat.tool`, as its agent): a retried turn makes the same
 *   calls, and the log answers those that returned, so its model isn't
 *   asked again for a step it answered, a call that returned never runs
 *   twice, and one cut short runs again as itself (`ctx.callId`, the key for
 *   what it does outside), told it's a retry. A turn that fails for good, or
 *   is stopped, keeps the step it was taking as it showed live.
 * - A file goes in on its own before the message that sends it
 *   (`chat.attach`: one a call, kept as its sender's draft, which nobody
 *   else reads), and the message names it by id (`chat.send`): no call
 *   carries more than one file. Drafts not sent within a day go
 *   (`chat.prune`, hourly).
 * - A conversation says who sees it (`in`, spaces' lists): one space, several,
 *   or all of them (`#general`). What's in it (messages, files) says its place
 *   (`placeIn`): that space, `"*"`, or, when several see it, the conversation
 *   itself. Who sees it changes through spaces' `seen.set`, or `chat.move`,
 *   which shows it to another space instead, with everything in it
 *   (`chat.place`); not while an agent is writing in it. That's sharing it:
 *   front ends say first who'll see it, how much was said and what it drew on
 *   (`thread.moving`, from its messages' `drew`). An app's rules move one
 *   on their own (a contact's chat to people, on an agent's reply) from a
 *   Processor that declares a grant (`as`): an agent's turn is a Processor
 *   (`turn.requested`), so its tools are a Processor's code, and in a chat
 *   shared with a contact, their grants reach only Actions a contact may
 *   call (the spaces feature's rule); a Processor acting as its own grant
 *   acts for nobody, and isn't asked.
 * - Whoever may write in a conversation renames it (`chat.rename`), a
 *   subthread too, and the latest title stands: a person from its header's
 *   menu, a thread's lane, a list's row or the palette; an agent working for
 *   one with `rename_conversation`. Its notes take the title too. A thread is
 *   titled as it opens, too: by an agent (send_message's `title`), or with the
 *   reply that opens it (`chat.send`'s).
 * - A person archives a conversation (`chat.archive`), for everyone who sees
 *   it, as a title: lists leave it out, with its notes and subthreads, and
 *   list it apart when asked (`thread.recent`'s `archived`); nothing in it
 *   changes. Restoring it, or any new message in it, its notes or a
 *   subthread, brings it back, in that message's own commit. Archiving checks
 *   the newest message the person was shown (`latest`) against the whole
 *   conversation.
 * - A chat shared with someone outside its space (a contact's) has notes
 *   beside it (`chat.notes`): a thread of its own in the same space, made
 *   the first time it's asked for, where its people work with agents about
 *   it (they reach all the space does; contacts tells them the chat's
 *   latest), and that the one outside never sees. A reply
 *   drafted there goes into the chat as its person's own message
 *   (`chat.send`). The notes go wherever the chat goes, and are erased with
 *   it.
 * - A chat can be opened empty (`chat.open`), to share it with a contact
 *   (someone outside the org, who then writes there with `chat.send` and
 *   reaches only it, never its agents' private steps); a contact's message
 *   is let in first by the app's `contactSend` hooks (a web visitor's
 *   limits, and its own chat, opened with its first message); trusted code
 *   has an agent say a fixed message in one without a turn (`chat.say`: a
 *   payment confirmed; with files, a picture a tool made), and erases one
 *   with everything in it (`chat.erase`: someone's data, gone).
 * - After an agent's answer, the place it goes to may show more (additions: a carousel
 *   of trips after the answer that found them), each once per chat per key,
 *   recorded in `shown` (`chat.shown`), and told to the model after that
 *   answer (`[then shown: …]`). A choice tapped comes with its id (`tap`).
 * - A conversation moves in from another app as it was (`chat.import`,
 *   the system's): its thread in a space, its title, and its messages with
 *   who said them, their files and when, under the importer's ids, so
 *   importing again replaces what it made. Nothing runs.
 * - Messages that kept the old marks (`sources`, from before the audience
 *   rule) are moved where only those who could read them see them
 *   (`chat.unmark`), once, as the runtime first starts with this release;
 *   operators run it again, or dry, over maintenance. So are the `call`
 *   records of releases before rc.106 (`chat.upgradeCalls`): an open one's
 *   wait becomes its step's `awaits`, its mode and home the message's; and
 *   their `intent` records (`chat.upgradeIntents`): an open one becomes the
 *   step it was, and its run goes on from the next.
 * - Threads record where they came from (`parent`). A fork (a subthread) sees
 *   its parent's conversation up to the message it started at, through every
 *   level, without copying it; a new thread starts from its first message.
 * - A thread stands alone. Agents talk in the conversation: `send_message`
 *   goes there unless the agent asks for a subthread (`in: subthread`, side
 *   work hanging from its message) or a new thread. The same agents work
 *   there, the same way, from the conversation up to that message. What's
 *   said there is read, answered and waited for there, and opening it waits
 *   for nothing. To say something in the thread it hangs from too, an agent
 *   sends it with `also`, as a person does: a copy goes there, saying which
 *   subthread it's from, and wakes whom it's to there, and only there. An
 *   agent always knows where it is: its prompt says so, and what it's for
 *   to send up; a marker shows where the subthread starts. Runs queue per
 *   thread or subthread, and agent.
 *
 * - Agents are the app's (its `agents` resource). Three optional hooks widen
 *   that, each an unrecorded Action called as the asker, and cost nothing
 *   when absent: `agentSources` say what agents beyond the app's are (the
 *   team feature's, agents people make), the `roster` says who answers
 *   in a space (the spaces feature's): conversations there go to its
 *   default (but one with its own: lib/responders.ts), and only its agents are mentioned or messaged there, and
 *   `agentModel` says which model an agent thinks with in a space (the
 *   tiers feature's), asked once each run of a turn; null, or none, is its
 *   own. Without a roster, every agent answers everywhere. `thread.agents`
 *   answers both for front ends.
 * - Each model call is tagged with its thread, agent, turn and space, for
 *   whoever records its use.
 *
 * Declares resource kinds the app (or another feature) fills in, plain objects:
 * - `agents`: { instructions, model, effort?, maxTokens?, temperature?,
 *   tools?, description?, default?, name?, icon? }, where `model` is
 *   `"provider/model"`, an alias, or a list tried in order (see the models feature);
 * - `tools`:  { description, input?, run(input) };
 * - `agentSources`: { action }: `{ names }` in, the definitions of those the asker meets out;
 * - `roster`: { action }: `{ space }` in, `{ agents, default?, people? }` out;
 * - `agentModel`: { action }: `{ agent, space? }` in, a model or null out;
 * - `contactSend`: { action }: asked as a contact about to send, `{ thread?,
 *   files }` in (each file's name, type and size), and for each file it
 *   uploads, as a message to nobody (`to: []`) carrying it; it refuses, or
 *   answers `{ thread?, transcribe?: false }` (see lib/contact-send.ts);
 * - `additions`: { order?, agents? }, each with an `addition:<name>` View in
 *   the place that shows it, given `{ thread, answer }` (see `Addition`).
 */
import { failure, type Feature, personOf } from "../../runtime/mod.ts";
import { listing } from "../spaces/contract.ts";
import { agentsOf, modelOf } from "./lib/agents.ts";
import { drafter } from "./lib/file.ts";
import { serveFile } from "./lib/serve-file.ts";
import { toolsOf } from "./lib/tools.ts";

/** Chat's collections, changed only through its Actions. */
const CHAT_RECORDS = [
  "message",
  "live",
  "thread",
  "file",
  "shown",
  "approval",
  "grant",
  "welcome",
  "mention",
];
/** What a person reaches only their own of: what agents ask them, what they let, what waits for them. */
const OWNED = ["approval", "grant", "mention"];

export default {
  requires: ["models"],
  // Who sees a thread was one space, up to rc.134. What's in it says the same as before.
  reshapes: { "thread.seen": listing("thread") },
  // What releases before rc.106 kept, kept as chat keeps it now, once per store, before anything
  // runs: a turn's uncommitted step (`intent`), then what its runs waited on (`call`). And the
  // turns rc.123 left waiting for what they sent in `notify` mode, and who answered in each thread.
  // Then what was answered, or waited for, across threads, before each stood alone.
  upgrades: [
    "chat.upgradeIntents",
    "chat.upgradeCalls",
    "chat.upgradeFirstReplies",
    "chat.upgradeWaits",
    "chat.upgradeResponders",
    "chat.upgradeSubthreads",
    "chat.upgradeTitles",
  ],
  // Every agent's model can be called as configured (the models feature says); a window by age
  // is in ms.
  async check(merged) {
    // A tool that is an Action names one that's there (else this throws).
    toolsOf(merged);
    for (const [name, agent] of Object.entries(agentsOf(merged))) {
      if (agent.model === undefined) throw new Error(`Agent "${name}" has no model`);
      const maxAge = agent.history?.maxAge;
      if (maxAge !== undefined && !(Number.isFinite(maxAge) && maxAge > 0)) {
        throw new Error(`Agent "${name}": history.maxAge is in ms, a number over 0`);
      }
      try {
        await merged.call("models.check", { model: modelOf(agent), port: "llm" });
      } catch (error) {
        throw new Error(`Agent "${name}": ${(error as Error).message}`);
      }
    }
  },
  // Chat's records change through its Actions, never written directly from outside: what's said
  // (who said it), what a turn is doing, a conversation's state, its files, what was shown. A file
  // not sent yet (a draft) is its sender's alone, wherever it is: a rule on every read and write
  // of files, that never lets anyone read them directly where no other rule does (`direct`).
  guard: (actor, { collection, access, direct }) => {
    if (direct && access === "write" && CHAT_RECORDS.includes(collection)) {
      throw failure("forbidden", `"${collection}" changes through chat's Actions (chat.send…).`, {
        public: true,
      });
    }
    // What agents ask, what's let them, and what people said to someone: each person's own.
    if (OWNED.includes(collection)) {
      const person = personOf(actor);
      return person ? { owner: person } : { owner: { $in: [] } };
    }
    if (direct || collection !== "file") return undefined;
    const by = drafter(actor);
    const sent = { draft: { $exists: false } };
    return by ? { $or: [sent, { draft: by }] } : sent;
  },
  // Files people sent, as whoever asks reaches them (or by a link signed for one). A Route with a
  // bare `*` can't be a file's name, so chat's Routes stay here.
  routes: { "/files/*": serveFile },
} satisfies Partial<Feature>;
