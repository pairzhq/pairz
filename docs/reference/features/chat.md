---
title: "chat"
description: "Chat: threads where people and agents talk."
section: "Reference"
order: 3
---

<!-- Made by scripts/describe.ts from the feature itself: run it again rather than edit this page. -->

# chat

Chat: threads where people and agents talk.

```ts
import { chat } from "pairz/features/chat";
```

## How it works

Agents reply with an LLM and tools; with the `send_message` tool they also message each other and
people: in the thread by default, in a subthread when they choose, from a subthread in the thread it
hangs from too (`also`), or in a new thread.

How a conversation moves:

- A message addressed to agents starts one `turn.requested` per agent, in its own commit
  (lib/delivery.ts `deliver`, which every writer of a message calls); or, sent with `quiet` (a
  customer writing in bursts), once its sender has been quiet that long (`chat.quiet`, by a timer
  each message sets again), answering them all at once. Turns run keyed by thread and agent, so
  different agents work in parallel and each agent's turns stay in order.
- Whatever comes for an agent while it works, from anyone, goes into its next response: each message
  waits in a turn of its own behind the run, which takes it in between its steps (`took`, on what
  the run writes next), and that turn finds nothing left to do. A run that waits on a reply isn't
  working: a message starts a turn, which reads all that's waiting. The run's one answer goes to
  everyone it read, an agent waiting on it too, and so does its failure. Before it answers, it takes
  in replies alone: what it's asked as it writes its answer, it reads next. What someone else than
  whom it works for says is left for a turn of theirs, with what's theirs.
- An agent's final answer goes back to whoever addressed it, as a reply, once: with no words when
  its model stopped by itself with nothing to say (`silent`): the agent that asked reads so in its
  prompt, a person who asked sees it. Only a turn that couldn't answer (its model out of room,
  refused, broken) failed.
- What an agent's run sends (`chat.post`: send_message's messages, its tools' questions) is its
  run's, and what comes back of what it sent where it works is a reply there, taken back to it in
  the reply's own commit (`chat.replied`). Sent in `await` mode, the step that sent it keeps the
  replies it waits for (`awaits`) and the run stops: each reply checks itself off, and the last one
  resumes it, once, with every reply in its history. Waiting holds nothing open. One message to
  several agents (send_message's `to`, a list) waits on each one's reply. Sent in `notify` mode, the
  run goes on, and a reply that comes once it's over wakes its agent there (`Turn.woke`): its turn
  goes on with what a person asked, and else answers nobody (an agent that asked has its answer, and
  hears more only if the agent writes to it). It may end without a word. It doesn't run when its
  prompt wouldn't show the reply (older than its window). So what's sent comes back once, and
  nothing answers what came back. The hop limit is checked as agents send, the one place: past it
  nothing goes to an agent, and the agent is told.
- A job an agent's run started on a computer comes back the same way: a notice from the system at
  home, replying to the call that started it (`chat.notice`). Its turn goes on with what that run
  was asked, and answers whoever asked it. After a stop of that work it's only said, and wakes
  nobody.
- Agents read other conversations (`list_conversations`, `read_conversation`) and say something in
  one that's there already (send_message's `thread`): in their space, or, from their person's
  Personal space, in any space the person reaches, as that person may (design/work.md, "Authority").
- People are reached the same way: a question to a person waits until they reply to it. So does a
  tool that needs a person's answer to go on (a yes to run a command): it sends its question as the
  run's (`question`, a message `chat.post` sends, naming its call: `again`) and says it asked; its
  turn waits with the step's other messages, and, resumed, runs that call again with the same input
  (`<callId>:again`) before its model goes on: on a yes, or any answer to a plain question; on a no,
  or a reply to a card that isn't a yes, it's told so instead. An agent another one asked still
  answers it, whatever it waited on meanwhile.
- Stopping (`chat.stop`) answers a run "(stopped)" (`stopped: true`), or cancels it where it runs or
  waits its turn, with what agents there set going, wherever, though the turn that did is over:
  nothing that comes back goes to a stopped run. It answers the runs it stopped, so other features
  stop what those started (computers: their jobs). A job of a run over by then goes on, and says it
  ended, waking nobody.
- Asking for a yes is chat's, for every feature (its contract's `ask`): what a call waits on is an
  `approval` its person answers with `chat.approve`, only as that kind of ask allows (`answers`: yes
  this once, in this conversation, for the routine that set it going, always, or no); a yes beyond
  once is a `grant`, taken back with `chat.forgetGrant`. A computer's command asks so, and so does a
  share: a tool's write refused for going where not everyone reaches what the agent's work may read
  (`needs_approval`) asks the person it works for (never always), and on a yes runs again with that
  place `approved`. An answer to work handed over goes back without asking only where everyone could
  see what its work may read; otherwise whoever handed it over says where: there, or to them alone,
  in their Personal space.
- What an agent is writing shows as it comes: a `live` document per running turn, kept in memory,
  swapped for the step or reply it became in one commit.
- A step's model call and each of its tool calls are on the record (`chat.step`, `chat.tool`, as its
  agent): a retried turn makes the same calls, and the log answers those that returned, so its model
  isn't asked again for a step it answered, a call that returned never runs twice, and one cut short
  runs again as itself (`ctx.callId`, the key for what it does outside), told it's a retry. A turn
  that fails for good, or is stopped, keeps the step it was taking as it showed live.
- A file goes in on its own before the message that sends it (`chat.attach`: one a call, kept as its
  sender's draft, which nobody else reads), and the message names it by id (`chat.send`): no call
  carries more than one file. Drafts not sent within a day go (`chat.prune`, hourly).
- A conversation says who sees it (`in`, spaces' lists): one space, several, or all of them
  (`#general`). What's in it (messages, files) says its place (`placeIn`): that space, `"*"`, or,
  when several see it, the conversation itself. Who sees it changes through spaces' `seen.set`, or
  `chat.move`, which shows it to another space instead, with everything in it (`chat.place`); not
  while an agent is writing in it. That's sharing it: front ends say first who'll see it, how much
  was said and what it drew on (`thread.moving`, from its messages' `drew`). An app's rules move one
  on their own (a contact's chat to people, on an agent's reply) from a Processor that declares a
  grant (`as`): an agent's turn is a Processor (`turn.requested`), so its tools are a Processor's
  code, and in a chat shared with a contact, their grants reach only Actions a contact may call (the
  spaces feature's rule); a Processor acting as its own grant acts for nobody, and isn't asked.
- Whoever may write in a conversation renames it (`chat.rename`), a subthread too, and the latest
  title stands: a person from its header's menu, a thread's lane, a list's row or the palette; an
  agent working for one with `rename_conversation`. Its notes take the title too. A thread is titled
  as it opens, too: by an agent (send_message's `title`), or with the reply that opens it
  (`chat.send`'s).
- A person archives a conversation (`chat.archive`), for everyone who sees it, as a title: lists
  leave it out, with its notes and subthreads, and list it apart when asked (`thread.recent`'s
  `archived`); nothing in it changes. Restoring it, or any new message in it, its notes or a
  subthread, brings it back, in that message's own commit. Archiving checks the newest message the
  person was shown (`latest`) against the whole conversation.
- A chat shared with someone outside its space (a contact's) has notes beside it (`chat.notes`): a
  thread of its own in the same space, made the first time it's asked for, where its people work
  with agents about it (they reach all the space does; contacts tells them the chat's latest), and
  that the one outside never sees. A reply drafted there goes into the chat as its person's own
  message (`chat.send`). The notes go wherever the chat goes, and are erased with it.
- A chat can be opened empty (`chat.open`), to share it with a contact (someone outside the org, who
  then writes there with `chat.send` and reaches only it, never its agents' private steps); a
  contact's message is let in first by the app's `contactSend` hooks (a web visitor's limits, and
  its own chat, opened with its first message); trusted code has an agent say a fixed message in one
  without a turn (`chat.say`: a payment confirmed; with files, a picture a tool made), and erases
  one with everything in it (`chat.erase`: someone's data, gone).
- After an agent's answer, the place it goes to may show more (additions: a carousel of trips after
  the answer that found them), each once per chat per key, recorded in `shown` (`chat.shown`), and
  told to the model after that answer (`[then shown: …]`). A choice tapped comes with its id
  (`tap`).
- A conversation moves in from another app as it was (`chat.import`, the system's): its thread in a
  space, its title, and its messages with who said them, their files and when, under the importer's
  ids, so importing again replaces what it made. Nothing runs.
- Messages that kept the old marks (`sources`, from before the audience rule) are moved where only
  those who could read them see them (`chat.unmark`), once, as the runtime first starts with this
  release; operators run it again, or dry, over maintenance. So are the `call` records of releases
  before rc.106 (`chat.upgradeCalls`): an open one's wait becomes its step's `awaits`, its mode and
  home the message's; and their `intent` records (`chat.upgradeIntents`): an open one becomes the
  step it was, and its run goes on from the next.
- Threads record where they came from (`parent`). A fork (a subthread) sees its parent's
  conversation up to the message it started at, through every level, without copying it; a new
  thread starts from its first message.
- A thread stands alone. Agents talk in the conversation: `send_message` goes there unless the agent
  asks for a subthread (`in: subthread`, side work hanging from its message) or a new thread. The
  same agents work there, the same way, from the conversation up to that message. What's said there
  is read, answered and waited for there, and opening it waits for nothing. To say something in the
  thread it hangs from too, an agent sends it with `also`, as a person does: a copy goes there,
  saying which subthread it's from, and wakes whom it's to there, and only there. An agent always
  knows where it is: its prompt says so, and what it's for to send up; a marker shows where the
  subthread starts. Runs queue per thread or subthread, and agent.

- Agents are the app's (its `agents` resource). Three optional hooks widen that, each an unrecorded
  Action called as the asker, and cost nothing when absent: `agentSources` say what agents beyond
  the app's are (the team feature's, agents people make), the `roster` says who answers in a space
  (the spaces feature's): conversations there go to its default (but one with its own:
  lib/responders.ts), and only its agents are mentioned or messaged there, and `agentModel` says
  which model an agent thinks with in a space (the tiers feature's), asked once each run of a turn;
  null, or none, is its own. Without a roster, every agent answers everywhere. `thread.agents`
  answers both for front ends.
- Each model call is tagged with its thread, agent, turn and space, for whoever records its use.

Declares resource kinds the app (or another feature) fills in, plain objects:

- `agents`: { instructions, model, effort?, maxTokens?, temperature?, tools?, description?,
  default?, name?, icon? }, where `model` is `"provider/model"`, an alias, or a list tried in order
  (see the models feature);
- `tools`: { description, input?, run(input) };
- `agentSources`: { action }: `{ names }` in, the definitions of those the asker meets out;
- `roster`: { action }: `{ space }` in, `{ agents, default?, people? }` out;
- `agentModel`: { action }: `{ agent, space? }` in, a model or null out;
- `contactSend`: { action }: asked as a contact about to send, `{ thread?,
  files }` in (each
  file's name, type and size), and for each file it uploads, as a message to nobody (`to: []`)
  carrying it; it refuses, or answers `{ thread?, transcribe?: false }`;
- `additions`: { order?, agents? }, each with an `addition:<name>` View in the place that shows it,
  given `{ thread, answer }` (see `Addition`).

## What it keeps

It keeps 11 collections, 7 of them on the record.

| Collection | Kept as                             | Fields                                                                                                                                                                                                                                                                                                                                            |
| ---------- | ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `approval` | documents                           | `agent`, `answers`, `at`, `byEvent`, `call`, `covers`, `decided`, `detail`, `doing`, `for`, `grant`, `in`, `name`, `on`, `origin`, `outside`, `owner`, `people`, `preview`, `question`, `reply`, `routines`, `run`, `staff`, `status`, `text`, `thread`, `work`                                                                                   |
| `call`     | documents                           | `agent`, `at`, `by`, `hops`, `job`, `kind`, `mode`, `parked`, `pending`, `silent`, `thread`, `to`, `trigger`, `turn`                                                                                                                                                                                                                              |
| `file`     | documents                           | `at`, `data`, `draft`, `in`, `name`, `private`, `size`, `thread`, `transcript`, `type`, `voice`                                                                                                                                                                                                                                                   |
| `grant`    | documents                           | `agent`, `at`, `call`, `on`, `once`, `origin`, `owner`, `rev`, `thread`, `work`                                                                                                                                                                                                                                                                   |
| `intent`   | documents                           | `again`, `agent`, `asks`, `at`, `calls`, `outputs`, `state`, `step`, `text`, `thread`, `told`                                                                                                                                                                                                                                                     |
| `live`     | in memory, gone on restart          | `agent`, `at`, `calls`, `in`, `open`, `retry`, `step`, `text`, `thread`, `turn`, `waking`                                                                                                                                                                                                                                                         |
| `mention`  | documents                           | `at`, `from`, `message`, `owner`, `thread`                                                                                                                                                                                                                                                                                                        |
| `message`  | documents                           | `also`, `at`, `awaits`, `back`, `drew`, `expectReply`, `failed`, `files`, `firstReply`, `from`, `held`, `home`, `hops`, `in`, `knew`, `mode`, `private`, `quiet`, `replyTo`, `silent`, `state`, `step`, `stopped`, `subthread`, `tap`, `text`, `thread`, `to`, `told`, `took`, `toolCalls`, `turn`, `up`, `via`; private: `home`, `state`, `told` |
| `shown`    | records, appended and never changed | `after`, `at`, `fallback`, `in`, `key`, `medium`, `note`, `thread`                                                                                                                                                                                                                                                                                |
| `thread`   | documents                           | `about`, `agents`, `archived`, `at`, `channel`, `fork`, `held`, `in`, `latest`, `messages`, `opened`, `parent`, `showing`, `starter`, `stopped`, `title`                                                                                                                                                                                          |
| `welcome`  | documents                           | `at`                                                                                                                                                                                                                                                                                                                                              |

The access rules cover `file`, `live`, `message`, `shown` and `thread`: each document is in a space,
and only those who reach the space reach it.

Its named queries read for callers, as the rules let them:

| Query                  | Who outside runs it                                                |
| ---------------------- | ------------------------------------------------------------------ |
| `approval.pending`     | people, agents for a person, keys and routines                     |
| `file.about`           | people, agents for a person, contacts, keys and routines           |
| `grant.forOrigin`      | people, agents for a person, keys and routines                     |
| `grant.mine`           | people, agents for a person, keys and routines                     |
| `message.conversation` | people, agents for a person, keys and routines                     |
| `message.files`        | people, agents for a person, keys and routines                     |
| `message.history`      | people, agents for a person, keys and routines                     |
| `message.questions`    | people, keys or routines, depending on input                       |
| `message.visible`      | the app's code                                                     |
| `thread.agents`        | people, agents for a person, keys and routines                     |
| `thread.moving`        | people, agents for a person, keys and routines                     |
| `thread.prompt`        | people, keys and routines; agents for a person, depending on input |
| `thread.recent`        | people, agents for a person, keys and routines                     |
| `welcome.seen`         | people, agents for a person, keys and routines                     |

## What it lets callers do

Of its 37 Actions, people may call 14; agents may call 5; contacts may call 2; someone signed out
may call none.

| Action                     | Person | Agent | Contact | Anyone | Key | Routine | Maintenance | What it does                                                                                                       |
| -------------------------- | ------ | ----- | ------- | ------ | --- | ------- | ----------- | ------------------------------------------------------------------------------------------------------------------ |
| `chat.answering`           | yes    | no    | no      | no     | no  | no      | no          | Sets a conversation's default responder: an agent, none, or whoever its space says.                                |
| `chat.approve`             | yes    | no    | no      | no     | no  | no      | no          | Answers what an agent waits on you for.                                                                            |
| `chat.archive`             | yes    | no    | no      | no     | no  | no      | no          | Archives a conversation, or brings it back.                                                                        |
| `chat.attach`              | yes    | no    | yes     | no     | yes | yes     | no          | Uploads a file to send: a draft that a message of yours sends, by its id.                                          |
| `chat.forgetGrant`         | yes    | no    | no      | no     | no  | no      | no          | Takes back what you let an agent do without asking.                                                                |
| `chat.fork`                | yes    | yes   | no      | no     | yes | yes     | no          | Forks a chat at one of its messages; with `again`, the agents it was for answer it again there.                    |
| `chat.keep`                | no     | no    | no      | no     | no  | no      | yes         | Keeps tool results saved before small: their files and long text become files.                                     |
| `chat.move`                | yes    | no    | no      | no     | no  | no      | no          | Moves a conversation, with everything in it, to another space.                                                     |
| `chat.notes`               | yes    | yes   | no      | no     | yes | yes     | no          | The notes beside a chat shared outside its space, made the first time.                                             |
| `chat.open`                | yes    | yes   | no      | no     | yes | yes     | no          | Opens an empty chat in a space.                                                                                    |
| `chat.rename`              | yes    | yes   | no      | no     | yes | yes     | no          | Renames a conversation.                                                                                            |
| `chat.seen`                | yes    | no    | no      | no     | no  | no      | no          | Takes a conversation's mentions off what waits for the person who opened it.                                       |
| `chat.send`                | yes    | no    | yes     | no     | yes | yes     | no          | Sends a message in a chat, as a person or a contact: to `to`, else those it @mentions, else its default responder. |
| `chat.stop`                | yes    | yes   | no      | no     | yes | yes     | no          | Stops agents' turns in a conversation (and its subthreads).                                                        |
| `chat.unmark`              | no     | no    | no      | no     | no  | no      | yes         | Takes the old marks off messages: each goes where only those who could read it see it.                             |
| `chat.upgradeCalls`        | no     | no    | no      | no     | no  | no      | yes         | Keeps the old calls as chat keeps what comes back now, then deletes them.                                          |
| `chat.upgradeFirstReplies` | no     | no    | no      | no     | no  | no      | yes         | Marks the messages people opened subthreads under with the reply that opened them.                                 |
| `chat.upgradeIntents`      | no     | no    | no      | no     | no  | no      | yes         | Keeps the old intents as the steps they were, then deletes them.                                                   |
| `chat.upgradeSubthreads`   | no     | no    | no      | no     | no  | no      | yes         | Keeps what agents answered and waited for in subthreads as threads stand alone now.                                |
| `chat.upgradeWaits`        | no     | no    | no      | no     | no  | no      | yes         | Keeps what turns waited for in notify mode as chat keeps a wait now.                                               |
| `chat.welcomed`            | yes    | no    | no      | no     | no  | no      | no          | Marks that you've seen the app's welcome.                                                                          |

An agent works for a person, and calls what both may. A key calls only what its scope names. A
routine is work done for a person, which they set going.

Only the app's own code calls `chat.erase`, `chat.hung`, `chat.import`, `chat.notice`, `chat.place`,
`chat.post`, `chat.prune`, `chat.quiet`, `chat.replied`, `chat.say`, `chat.shown`, `chat.step`,
`chat.told`, `chat.tool`, `chat.upgradeResponders` and `chat.upgradeTitles`: its features, its
schedules and the system.

| Action the app calls     | What it does                                                                              |
| ------------------------ | ----------------------------------------------------------------------------------------- |
| `chat.erase`             | Erases a chat and everything in it.                                                       |
| `chat.hung`              |                                                                                           |
| `chat.import`            | Brings in a conversation from another app, as it was, without running anything.           |
| `chat.notice`            |                                                                                           |
| `chat.place`             | Takes a conversation, with everything in it, to who sees it now.                          |
| `chat.post`              |                                                                                           |
| `chat.prune`             | Drops files uploaded to send that no message sent within a day.                           |
| `chat.quiet`             | Starts a turn that waited for its chat to be quiet.                                       |
| `chat.replied`           |                                                                                           |
| `chat.say`               | An agent's fixed message in a chat, with files if any, without a model call.              |
| `chat.shown`             | Records that an addition went out after an answer.                                        |
| `chat.step`              | A step's model call, on the record.                                                       |
| `chat.told`              | What an agent was told in the messages it sees in a thread, by message.                   |
| `chat.tool`              | One tool call, on the record.                                                             |
| `chat.upgradeResponders` | Has threads from before follow their space's default responder, but those with their own. |
| `chat.upgradeTitles`     | Takes off threads what said an agent might name them.                                     |

What each Action takes (`features.json` has each whole schema):

| Action                     | Required                                                    | Optional                                                                                                                |
| -------------------------- | ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `chat.answering`           | `thread`                                                    | `agents`                                                                                                                |
| `chat.approve`             | `answer`, `approval`                                        |                                                                                                                         |
| `chat.archive`             | `archived`, `thread`                                        | `latest`                                                                                                                |
| `chat.attach`              | `data`, `name`                                              | `thread`, `type`, `voice`                                                                                               |
| `chat.erase`               | `thread`                                                    |                                                                                                                         |
| `chat.forgetGrant`         | `grant`                                                     |                                                                                                                         |
| `chat.fork`                | `message`, `thread`                                         | `again`                                                                                                                 |
| `chat.hung`                | `thread`                                                    | `reply`                                                                                                                 |
| `chat.import`              | `messages`, `thread`                                        | `agents`, `at`, `in`, `title`                                                                                           |
| `chat.keep`                |                                                             | `batch`, `dryRun`                                                                                                       |
| `chat.move`                | `thread`, `to`                                              |                                                                                                                         |
| `chat.notes`               | `thread`                                                    |                                                                                                                         |
| `chat.notice`              | `agent`, `hops`, `of`, `text`, `thread`, `via`              | `by`, `replyTo`, `run`, `trigger`                                                                                       |
| `chat.open`                | `in`                                                        | `agents`, `channel`, `starter`, `thread`, `title`                                                                       |
| `chat.place`               | `id`                                                        | `in`                                                                                                                    |
| `chat.post`                | `agent`, `chat`, `hops`, `run`, `step`, `thread`, `trigger` | `again`, `approved`, `call`, `in`, `message`, `question`                                                                |
| `chat.prune`               | nothing                                                     |                                                                                                                         |
| `chat.quiet`               | `agent`, `hops`, `thread`, `trigger`                        |                                                                                                                         |
| `chat.rename`              | `thread`, `title`                                           | `channel`                                                                                                               |
| `chat.replied`             | `agent`, `home`, `hops`, `reply`, `trigger`                 | `entry`, `step`                                                                                                         |
| `chat.say`                 | `from`, `id`, `thread`                                      | `files`, `text`, `to`                                                                                                   |
| `chat.seen`                | `thread`                                                    |                                                                                                                         |
| `chat.send`                |                                                             | `also`, `files`, `from`, `in`, `quiet`, `replyTo`, `tap`, `text`, `thread`, `title`, `to`, `transcribe`, `under`, `via` |
| `chat.shown`               | `after`, `key`, `medium`, `thread`                          | `fallback`, `note`                                                                                                      |
| `chat.step`                | `agent`, `run`, `step`, `thread`                            |                                                                                                                         |
| `chat.stop`                | `thread`                                                    | `agent`                                                                                                                 |
| `chat.told`                | `agent`, `thread`                                           |                                                                                                                         |
| `chat.tool`                | `at`, `name`                                                | `input`                                                                                                                 |
| `chat.unmark`              |                                                             | `batch`, `dryRun`                                                                                                       |
| `chat.upgradeCalls`        |                                                             | `dryRun`                                                                                                                |
| `chat.upgradeFirstReplies` |                                                             | `dryRun`                                                                                                                |
| `chat.upgradeIntents`      |                                                             | `dryRun`                                                                                                                |
| `chat.upgradeResponders`   | nothing                                                     |                                                                                                                         |
| `chat.upgradeSubthreads`   |                                                             | `dryRun`                                                                                                                |
| `chat.upgradeTitles`       | nothing                                                     |                                                                                                                         |
| `chat.upgradeWaits`        |                                                             | `dryRun`                                                                                                                |
| `chat.welcomed`            | nothing                                                     |                                                                                                                         |

Agents act through its 4 tools, as whoever they work for:

| Tool                  | What it does                                                                                                                                                                                                                                            | Calls         | Offered to                          |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------- |
| `list_conversations`  | List the other conversations in this space, latest first, and the subthreads of this one, at every depth: each one's id, how it opened, where it is now, and how many messages it has; a subthread, what it hangs from, and the subthreads it's inside. |               | agents that list it                 |
| `read_conversation`   | Read what was said in another conversation (by its id, from list_conversations): its messages, oldest first, the latest `limit` of them, or those before `before` (a time from a previous read) to go further back.                                     |               | agents that list it                 |
| `read_tool_result`    | Read more of one of your tool results in this conversation that was cut (it ends with "[Cut: …]"): from offset, or from where search is found.                                                                                                          |               | every agent, where its `offer` says |
| `rename_conversation` | Give a conversation or a subthread a new title, which everyone there finds it by: this one, or another by its id.                                                                                                                                       | `chat.rename` | every agent, where its `offer` says |

An agent gets a tool it lists in its `tools`, and one offered to it without being listed.

It answers 1 route over HTTP:

| Method    | Path       |
| --------- | ---------- |
| GET, HEAD | `/files/*` |

It also adds rules every read and write keeps to (`guard`).

## Where it shows

Its Views show to the model and elsewhere.

- **To the model:** `llm.message`, `llm.news`, `llm.thread`.
- **Elsewhere:** `context`, `history`, `participants`.
- **Agents' tools:** `list_conversations`, `read_conversation`, `read_tool_result`,
  `rename_conversation`.
- **Front ends:** [`chat-terminal`](chat-terminal.md) and [`chat-web`](chat-web.md).
- **What it adds to resources:** `usageNames` (`thread`).

## What it needs

You set it in `resources.chat`.

| Setting            | Type       | Required | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ---------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `chat.toolSearch`  | `object`   | no       | Past `above` tools in a turn (16), only those that are `always` (and the ones named in `always` here: an app's choice of another feature's) are offered as themselves; the rest are found with `search_tools` and called with `call_tool`, the same tools every turn, so the prompt's cache holds. At `above` or under, every tool is offered as itself. Past it, `run_code` too, which runs JavaScript calling the tools marked `code` (lib/run-code.ts): `code: false` takes it away, as does `PAIRZ_RUN_CODE=off` in the server's environment (read each turn: off without a release). A run may take `codeMs` milliseconds (120,000: 2 min), kept within 5,000–600,000; its description says how long. |
| `chat.maxHops`     | `number`   | no       | How many agent messages in a row, after a person's, may start another agent's turn. Replies still resume agents waiting for them. Off by default.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `chat.maxSteps`    | `number`   | no       | How many steps (model calls) one agent turn may take before it fails, so a runaway agent stops. Off by default: a turn goes on until it answers, waits, or someone stops it (`chat.stop`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `chat.channels`    | `boolean`  | no       | The app shows a space's threads as channels (chat's web front end's `threads` resource, named and few, as `chatChannels` sets it): agents are told so, and start a new thread only when asked for one. Off by default.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `chat.starter`     | `string`   | no       | The channel every shared space starts with, by its title (`"general"`, as the page's `threads` resource names it): made as the space is, so it's there before anyone opens the space. None by default.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `chat.transcriber` | `ModelRef` | no       | The model that transcribes audio sent with a message (default: the `transcribe` alias, from `resources.model`).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

It also reads `agentModel`, `agentSources`, `agents`, `contactSend`, `context`, `roster`,
`toolSources` and `tools`, resource kinds the app and other features fill.

## What it requires

The runtime doesn't start without [`models`](models.md): add it too.

It ships with `pairz@1.0.0-rc.137`.

## What it does on its own

Some of its work starts without a caller: an event, or the time.

- `chat.failed` runs on `processor.failed`.
- `chat.mentioned` runs on `message.created`.
- `chat.starter` runs on `space.created`.
- `chat.turn` runs on `turn.requested`.
- `chat.keep` calls `chat.keep`, once, when the runtime first starts with it. Keeps tool results
  saved before small: their files and long text become files.
- `chat.prune` calls `chat.prune`, every 1h. Drops files uploaded to send that no message sent
  within a day.
- `chat.unmark` calls `chat.unmark`, once, when the runtime first starts with it. Takes the old
  marks off messages: each goes where only those who could read it see it.
- It emits `approval.answered`. A person answered what a run with no agent waits on.
- It emits `turn.requested`. An agent is to take a turn in a thread, because of a message.

## Listing

It breaks 1 listing rule as it is:

- Route "/files/*" isn't under /chat.
