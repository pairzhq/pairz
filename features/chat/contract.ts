/**
 * The chat feature's contract: what features built on chat (memory, history,
 * spaces, computers) may import from it: the shapes of its documents and of
 * the resource kinds it reads (`agents`, `tools`, `context`, `additions`,
 * `roster`, `agentSources`, `agentModel`, `contactSend`; on the web,
 * `conversation` (with `Sending`, what its `beforeSend` is given), `home`,
 * `toolViews`, `refusals` and `composerNotes`),
 * `tool()` to declare a tool, its runner (`runTool`, `toolText`: how a turn
 * runs one, for interfaces that run them for a model outside), and what
 * knowing agents takes (`agentsOf`, `defaults`, `modelOf`, `agentsNamed`,
 * `agentsShown`, `SEND`); and, on a page, putting words in a conversation's
 * composer (`handDraft`).
 * Everything else they reach through the runtime: its collections by name
 * (`message`, `thread`…), its queries (`thread.agents`: who answers in a
 * space, and what each agent is), its events (`message.created`,
 * `turn.requested`), its Actions (`chat.send`, `chat.stop`, `chat.move`…).
 */
export type { File, FileAbout } from "./collections/file.ts";
export { FILE_CHARS, FILE_DATA, textual } from "./lib/file.ts";
export type { Live, LiveCall } from "./collections/live.ts";
export type { Message } from "./collections/message.ts";
export { heldTold, isAnswer, textTold } from "./lib/message.ts";
export type { AdditionShown } from "./collections/shown.ts";
export type { Moving, MovingPlace, Thread } from "./collections/thread.ts";
/**
 * Where a thread is: its place (`placeIn`: a space, all of them, or, in a channel several see, that
 * channel), the one space it's in, if it's only one (`spaceIn`, `spaceAt` of a place), what usage
 * says of it (`usedAt`), and who sees it, inside a View (`seenOf`).
 */
export { placeIn, seenOf, spaceAt, spaceIn, usedAt } from "./lib/chat-of.ts";
/** A chat's notes, by its id (`<chat>:notes`, see `chat.notes`). */
export { notesOf } from "./lib/notes.ts";
/**
 * Words for a conversation's composer, on this page (a front end's own: a
 * reply it suggests, a template picked): typed in after what's there, for
 * the person to send (`handDraft(thread, text)`).
 */
export { handDraft } from "./lib/web/handed.ts";
/** Where a conversation opens, by its id and place: in its space, or the org. */
export { threadPath } from "./lib/web/here.ts";
/** How a page shows threads, as chats or as channels (the `threads` resource). */
export type { ThreadsSettings } from "./lib/threads.ts";
export type {
  ActionTool,
  Addition,
  AdditionEntry,
  Agent,
  AskView,
  ChatSettings,
  ComposerControl,
  ComposerNote,
  ContextEntry,
  ConversationView,
  HomeView,
  Offer,
  Prompt,
  RefusalView,
  Sending,
  ShownCall,
  Step,
  Tool,
  ToolAnnotations,
  ToolContext,
  ToolSource,
  ToolViews,
  Turn,
  WelcomeStep,
} from "./lib/types.ts";
export { tool } from "./lib/types.ts";
/**
 * Chat's tool runner, for whoever else runs the app's tools (a model
 * outside, over MCP): a tool's input checked, run, and its result read as
 * agents read it, exactly as a turn does (`runTool`, `toolText`), and of a
 * failure only a public one's words (`toldOf`). On the record, a call is
 * `chat.tool`'s, which answers what the record keeps of it (`Ran`); one whose
 * input doesn't fit its tool comes to the same without running or being
 * recorded (`unfit`).
 */
export {
  FAILED,
  type Ran,
  runTool,
  sourcedNotes,
  sourcedTools,
  toldOf,
  type ToolAt,
  type ToolRun,
  toolsOf,
  toolText,
  unfit,
} from "./lib/tools.ts";
export { type Origin, originKey, originOf, workingFor } from "./lib/origin.ts";
/**
 * Asking a person before an agent's work goes on, for every feature that
 * needs a yes (computers: a command; chat itself: a share, an answer handed
 * back): `ask` (what the asking feature says: whom, about what, in its
 * words, and which answers it takes; chat keeps the `approval`, puts the
 * question in the conversation and holds the turn), `letOrigin` (a yes for a
 * routine, ahead of time), and the words each answer says (`said`). People
 * answer with `chat.approve`, and take a yes back with `chat.forgetGrant`.
 * A call that needs only an answer asks it (`question`): its turn waits, and
 * runs it again once answered (`ranAgain`).
 */
export {
  type Ask,
  ask,
  type Asking,
  askPerson,
  inCode,
  letOrigin,
  type Letting,
  question,
  ranAgain,
  SAID,
  said,
  withdraw,
} from "./lib/asks.ts";
export { type Answer, ANSWERS, type Approval } from "./collections/approval.ts";
export type { Grant } from "./collections/grant.ts";
/** The kinds of ask chat makes itself: a share (`share`), an answer handed back (`back`). */
export { SHARE } from "./lib/share.ts";
export { BACK } from "./lib/delivery.ts";
/**
 * Where a tool works: the space its call names (`in`), when the agent's work
 * reaches it, else where its conversation is; or, in words, why it can't.
 */
export { workIn, type WorkVerb } from "./lib/where.ts";
export type { AgentModel, AgentSource, Roster, RosterSource, Team } from "./lib/agents.ts";
export { CONTACT_TEXT, type ContactSend } from "./lib/contact-send.ts";
export { MEDIA_TYPE, MEDIA_TYPE_LENGTH } from "./lib/file.ts";
/**
 * The app's agents (`agentsOf`), who of them answer new conversations
 * (`defaults`), an agent's model (`modelOf`), which names are agents and
 * what each is (`agentsNamed`; inside a View, `agentsShown`), and the name
 * of the tool agents message with (`SEND`).
 */
export { agentsNamed, agentsOf, agentsShown, defaults, modelOf, SEND } from "./lib/agents.ts";
/**
 * A thread's latest messages, continued through the threads it forked from
 * (`lineage`): what chat's entry exported beside its contract.
 */
export { lineage } from "./lib/lineage.ts";

/**
 * A turn's tools when they're many: those offered as themselves, `search_tools` and `call_tool`
 * for the rest (lib/tool-search.ts).
 */
export {
  CALL_TOOL,
  type Listed,
  planTools,
  SEARCH_TOOLS,
  searched,
  type ToolPlan,
  unwrapped,
} from "./lib/tool-search.ts";
