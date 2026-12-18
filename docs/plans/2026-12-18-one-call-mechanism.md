# Plan: tools are actions, and everything that comes back is a reply (rc.106)

_Drafted 2026-12-18 and revised the same day with the founder: all of it ships in rc.106. It builds
on `2026-12-18-notify-and-subthreads.md` (Part A is the take-in rule; Part B, subthreads). Not
started; the decisions at the end are the founder's._

Words used here:

- a **run** is an agent's whole stretch of work, from what starts it to its answer (what the code
  calls a turn);
- a **step** is one model call and its tools;
- a **place** is a thread or a subthread.

## The design

1. **Every tool call is an action call, recorded.**
   - The runtime records it: `action.started`, then `action.completed` or `action.failed`, by the
     call's id (the founder, 2026-12-18: every call).
   - The action's `allow` checks it, as the agent for its person.
   - A retried step's call answers from that record.
   - Each action finishes when it returns: "sent", "job started".
   - How long the log keeps a call's input and result can be set (design point 8).
2. **Everything that comes back is a message replying to what was sent** (`replyTo`): another
   agent's answer, a person's reply or yes/no, a hand-over's result, a job's end notice. The message
   log is the record. Nothing stays open, so actions need no "finish later".
3. **Two processors:**
   - **`chat.reply`, on `message.created`.** It replaces `delivery()` and `chat.call`.
     - A message to an agent is an item for it in that place.
     - A reply to something a run waits on takes its id out of the step's `awaits` with one `$pull`,
       as today's `call` does. The update that empties it resumes the run, once.
     - A reply to a notify send becomes a notification for the sender, at its run's home.
     - The hop limit is checked here, and only here.
     - A reply to anything a stopped run sent starts nothing.
   - **`chat.turn`, as today, with the take-in rule (Part A):**
     - one run at a time per thread or subthread, and agent;
     - a fresh run takes in every unread item from its trigger's sender, plus every notification for
       it there;
     - an item already taken in starts nothing;
     - a person's message always gets a run of its own.
     - The check replaces `answered()`'s read, so it costs no extra read. What a run took in goes on
       its first step, so it costs no extra write.
4. **Asking a person is a regular call: `ctx.ask` goes** (the founder, 2026-12-18).
   - **The agent asks** with `send_message` to the person, `await`.
   - **A tool asks** by calling the same send action that `send_message` calls, as a regular action
     call: to the person, `await`, with the approval card as its content. The card states what the
     tool will do (this command, this write, in this place), since the tool writes it, not the
     agent.
     - The send names the call that asked (`again: <call id>`).
     - The run waits because its step now has an `await` send, as with any other.
   - **The answer is a reply,** and the run resumes.
     - **On a yes, or any answer to a plain question,** chat calls the action that asked again, with
       the same input, before the model goes on. The grant (once, for this conversation, or always)
       lets it through, and the model sees what the tool did, with no extra model call.
     - **On a no,** nothing runs again, and the model sees the no.
   - **One way, not two:** a share's `needs_approval` (the `sharing()` wrapper) asks the same way.
   - **Gone:**
     - `ctx.ask` and `ctx.answer`;
     - the answer handed to the tool;
     - `intent`'s `asks` and `again`.
5. **A step's plan is one event; the step commits once.**
   - When the model answers, `chat.turn` emits one event: its text, its calls and its state.
     - It's in the log, not a document.
     - A retry reads it by id instead of asking the model again.
   - Each call's output is its action's recorded outcome.
   - The step message commits once, at the end, with every output, as today.
   - `intent` goes. Today it's an insert, one update per call and a delete, per step.
6. **The terminal's long commands come back as a reply** (the founder, 2026-12-18).
   - A command still running when its call returns becomes a job of the run. Its end comes back as a
     reply, like `start_job`'s.
   - Meanwhile the agent can still look at it, type into it or stop it by `commandId`. Only the
     polling to learn when it ends goes.
   - The computer's program has to say when a shell command ends (a wait, as `jobs.wait` does for
     jobs). How computers on older programs are handled is settled in implementation; the upgrade
     ask exists.
7. **Subthreads by choice and visible (Part B).** The default stays in the thread, `in: parent`
   exists, and agents always know where they are and where each message is.
8. **Retention: how long the log keeps a call's input and result** (runtime; the founder,
   2026-12-18).
   - Today the log is never pruned (`docs/operations/stores.md`, "The record"). That stays the
     default.
   - An action (or an app, for all its actions, or a feature, for its own) can say `retain: "30d"`.
     Past that, its lifecycle events keep who, what action, when, how long and whether it failed,
     but their input and result are dropped.
     - The record keeps its shape and its causes: nothing is deleted, and no `seq` moves.
     - Retries need a call's outcome for minutes, so any `retain` of an hour or more is safe.
   - A blob that only dropped results referenced is collected. Today blobs are never deleted, so
     this is new.
   - It runs as a scheduled sweep, in batches, by type and age: an index on the events' (`type`,
     time) on PostgreSQL and SQLite.
   - Chat's tool actions take the app's setting; none is set unless the app sets one.

### How a tool becomes an action

- **A tool that is business logic** people also call is `{ action }`, as today.
- **A tool declared with `run`** (agent-only work: terminal, read_page, memory) becomes an internal
  action of its feature, made from the declaration. Outside actors can't call it.
  - The tool's place (agent, thread, run, call id) reaches it in fields the model doesn't see. It
    gets its `ToolContext` as today, so the runtime still knows no agents or threads.
  - Apps' `tool({ run })` declarations keep working (Compass's cloud tools, the getting-started and
    build-compass chapters).
- **The sending tools are chat's and computers' own actions:** `send_message`, questions, hand-over,
  `start_job`.
- **Outside servers' tools** (an MCP client's) go through the `mcp.use` action.

## Performance

What decides cost is model calls first (seconds and thousands of tokens each), then database writes
and bytes, then processor hops (in-process, milliseconds).

| Path                     | rc.105                                                            | rc.106                                                         |
| ------------------------ | ----------------------------------------------------------------- | -------------------------------------------------------------- |
| N replies to one agent   | N runs, each re-sending the context                               | 1 run                                                          |
| Long terminal command    | One model step per poll                                           | No step until it ends                                          |
| A step with N tool calls | `intent` insert + N updates + delete, then the step's commit      | One plan event + N recorded calls, then the step's commit      |
| A send                   | Message + `call` insert (`call.created`, a `history.compact` run) | Message only                                                   |
| A reply to an `await`    | `$pull` on the `call` (`call.updated`, a `chat.call` run)         | `$pull` on the step's `awaits`                                 |
| A run's start            | `answered()` read (people only)                                   | The take-in read, in its place                                 |
| An approval answered     | Re-run, then the model                                            | Re-run, then the model (same)                                  |
| A message's delivery     | Inline, in the writer's commit                                    | `chat.reply`, just after the commit (in-process, milliseconds) |

**The one thing that grows is the log's bytes:** every tool call's input and result are recorded.

- A result over 16 KiB is a blob, kept once, and shared by the step and the event.
- A smaller one is kept twice: in the step and in the event.
- `retain` bounds that second copy (design point 8).

**Gate.**

- A counting harness runs the same scenarios on rc.105 and rc.106, on Postgres:
  - a person's message and its answer;
  - a fan-out to three agents with `await`;
  - a notify back-and-forth;
  - a job;
  - an approval;
  - a long terminal command.
- It counts, per scenario: model calls, writes, bytes written, events, processor runs and wall time.
- rc.106 is no worse than rc.105 on any of them, except for log bytes (as above).
- After the deploy, Compass's processor lag (`pairz_*` metrics) and DB CPU are checked against the
  week before.

## What it removes

**Chat:**

- **The `call` collection, its schema and its docs,** and **the `chat.call` processor.**
- **`delivery()`.** `starts()` folds into `chat.reply`.
- **`waitOf`, `callOf`, `RECEIPT`,** and the three hop refusals in `lib/send.ts`.
- **In `chat.turn`:**
  - its call writes;
  - `silenced`;
  - the retry check's call reads;
  - `answered()`, which becomes the take-in rule;
  - the direct `runCall` / `runTool` path, and with it `ctx.branch`;
  - **the `intent` collection**, its `outputs`, `asks` and `again`; `again()` becomes the re-run on
    a yes (design point 4);
  - `ctx.ask` / `ctx.answer` and the `sharing()` wrapper: a tool asks with the regular send;
  - the uncommitted prototype (`notified`, `woke`, `takesIn`).
- **In `chat.stop`:**
  - call silencing;
  - the job / ask / message switch;
  - `outcome: "cancelled"`;
  - the unused `runningOf`.
- **Duplicates, each down to one:**
  - "(stopped)" answers, written in 3 places;
  - "question still awaited", worked out 4 ways (`chat.send`, `message.ts`, `terminal/message.tsx`,
    `asks.ts`);
  - "whom the run works for", built 3 ways;
  - run ids by convention, in 4 places, which become one `runOf`.

**Computers:**

- **The `jobWatch` collection and the legacy notice path,** which went through `chat.send` as the
  person.
- **The call-keyed job watch** (`lib/job-call.ts`) and the call writes in `computer.watch`,
  `computer.ready` and `stop_job`.
- **Writing chat's collections.** A job's end goes through a chat action.
- **`computers.job-cancelled`,** which listens for `call.updated` today. Computers listens for
  `chat.stop` instead.

**Elsewhere:**

- **`history.compact`'s listener on `call.created`.**
- **`ctx.branch` in the runtime,** if only chat uses it (true in Pairz and Compass today). It's
  public, so its removal is listed as breaking.
- **To check: MCP's `mcp_receipt`.** With a server's `tools/call` an action call, the action's
  recorded outcome may be the receipt. It goes only if that holds; MCP's joining of identical calls
  and polling stay.

**Not part of it, and why:**

- **Routines** already go the main way: a routine sends a message as its person, which is an item
  like any other. There is nothing separate to remove.
- **Engine held calls** are how one kind of model gets tool results. With an engine (Claude Code,
  Codex or Cursor on a computer), the conversation lives in the CLI, which waits holding the call
  while chat runs the tool. That's the same as a model API's `tool_use` → `tool_result`. Runs don't
  see it, and tools as actions don't change it.
- **WhatsApp's and voice's state** is the wire:
  - which WhatsApp message is which of ours, so a quoted reply becomes `replyTo`;
  - the typing indicator;
  - an open phone call. They hand people's words to runs as messages already.
- **The terminal's long commands** (`commandId`, which the agent polls) are a second way to run a
  command in the background, next to `start_job`. See decision 4.

## Migration (one-time, as the runtime first starts with rc.106; no read-time fallback)

It runs as `chat.unmark` did: an action plus a schedule that runs once.

1. **Runs parked on an `await`:** their open `call` records become `awaits` on their step, so a
   reply after the deploy resumes them.
2. **Open notify sends:** the step records the mode each send resolved to, so a late reply wakes the
   sender as before.
3. **Open job calls and `jobWatch` documents:** they become the job's origin (run, agent, home), and
   their watch timers are re-armed under the new key.
4. **Runs in flight:** each open `intent` becomes its step's plan event, and its recorded outputs
   become those calls' outcomes, so a retry after the deploy neither asks the model again nor runs a
   tool again. Its pending `asks` become question sends the run waits on, naming the call to run
   again.
5. **Queued work for the removed processors** (`chat.call`, `computers.job-cancelled`) is cleared.
   Otherwise it would fail as "Unknown processor" (`runtime/executor.ts:1031`).
   - Queued wakes for `chat.turn` need nothing: a wake's trigger is the reply message itself, which
     the take-in rule reads.
6. **Then** `call`, `jobWatch` and `intent` are dropped.

Approvals' `call` field already holds the tool call's id, not a `call` record, so it needs nothing.

## Order inside rc.106

1. Tools as actions, every call recorded: one execution path. A step's plan is one event, and
   `intent` goes. A tool asks with the regular send, and `ctx.ask` goes.
2. Retention in the runtime (`retain`) and its sweep, blobs included.
3. `chat.reply` and the take-in rule. The sending tools become actions, and `call` and `chat.call`
   go.
4. Computers: jobs come back through a chat action, Stop goes through `chat.stop`, and `jobWatch`
   goes.
5. The migration, tested against a copy of rc.105 data shapes.
6. Subthreads (Part B).
7. The duplicates down to one, and the likely bugs from the maps, each failing in a test first:
   - a stopped answer leaves whoever waited on it waiting;
   - Stop doesn't silence a finished run's notify sends;
   - job notices aren't `noted`;
   - approvals are deleted directly in `desks.ts` and `computers.left.ts`;
   - the stale `wait` docs in `mod.ts`.
8. Docs and CHANGELOG:
   - `mod.ts` and the generated reference;
   - the tool descriptions;
   - one page: "tools are actions; what comes back is a reply";
   - breaking changes listed (`call` gone, `ctx.branch` gone if it goes).

**About 11 to 12 days, with retention and the performance gate.**

**Safety net.**

- About 60 existing cases pin down today's behavior: `chat.test.ts`, `stop-races`, `stop`,
  `hand-over`, `delegate`, `chief-of-staff`, `approval-waits`, `job-notices` and
  `routine-approvals`. They stay green, except where behavior changes on purpose; then the test
  changes with it.
- New cases cover the take-in rule, resuming once, Stop, jobs, the migration and each likely bug.
- Run on memory, SQLite, PGlite and Postgres. CI takes about 11 minutes, and main's run must pass
  before the tag.

**Compass.** Upgrade to rc.106 and remove the emergency `maxHops: 30`, then deploy with the
founder's go. The migration runs on first start, so check the journal for it.

## Decisions (the founder, 2026-12-18)

- **Tools declared with `run`** each become an internal action made from their declaration; apps
  don't change.
- **Queue:** one per thread or subthread, and agent.
- **The name:** `in: parent`.
- **The terminal's long commands:** in rc.106 (design point 6).
- **Asking:** a regular call. `ctx.ask` goes (design point 4).
- **Every tool call is recorded,** with optional retention (design points 1 and 8).
