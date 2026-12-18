# Plan: notifications like a person's messages, and subthreads by choice

*Drafted 2026-12-18, after the Compass incident of 2026-12-17 (one message from a person grew into
hundreds of agent runs across about 200 subthreads). Not started. The decisions at the end are the
founder's.*

Words used here: a **run** is an agent's whole stretch of work, from what starts it to its answer
(what the code calls a turn). A **step** is one model call and the tools it calls. A **place** is a
thread or a subthread.

## Goal

1. **A notification behaves exactly like a person's message that arrives mid-run.** A notification
   is a reply to a message the agent sent without waiting (`send_message` with `mode: notify`), or
   the notice that a job it started (`start_job`) ended. It waits for the run in progress. The next
   run reads it together with everything else that's new, and nothing runs again for what a run
   already read.
2. **Agents talk in the conversation by default.**
   - A subthread opens only when the agent asks for one.
   - Agents always know whether a message is in a subthread, and whether they are working in one.
   - From a subthread, an agent can also post to the thread it hangs from.

## What happens today (rc.105, checked in the code)

- **A person's message mid-run.**
  - It waits: runs queue per place and agent (`chat.turn`'s key, `` `${thread}:${agent}` ``).
  - The next run reads it.
  - Runs for the person's other messages already read exit (`answered()` in
    `processors/chat.turn.ts`). That check applies only to people's messages (`t.hops === 0`).
- **A reply to a notify message.**
  - The reply settles the message's call (`lib/delivery.ts`).
  - `processors/chat.call.ts` then starts one run per call, back where the sender was working.
  - Every one of those runs goes ahead, even when an earlier run already read its reply.
- **A job that ends.** `actions/computer.watch.ts` writes the notice where the agent was working and
  settles the job's call, which starts a run in the same way.
- **Subthreads.**
  - `send_message` defaults to `in: thread` (`lib/send.ts`).
  - But in channel mode, which Compass uses, the tool's description tells agents to "keep side work
    in a subthread". So agents opened one for most messages, and each subthread is a place of its
    own, with its own queue per agent.
- **Agents can't see where they are.**
  - `views/llm.message.ts` renders every message the same way, wherever it was written.
  - A subthread's history is the parent's messages up to where it started, then its own (`lib/lineage.ts`),
    with no marker between them.
  - Nothing tells the agent it is working in a subthread.
- **No way back up.** From a subthread, an agent can reach the parent thread only through
  `thread: <id>`. That's the hand-over path, built for other chats, which sends the answer back
  separately.

## Part A: notifications like a person's messages

**The rule.** A run of agent A in place P reads, when it starts:
- the conversation;
- every reply to what A sent, wherever it was written (`message.visible` already adds these);
- every job notice written in P.

Anything it read needs no run of its own.

**The mechanism.**
1. **Mark what a fresh run reads.** A run that isn't resuming from a wait marks every settled
   notify call of (A, P) not yet read as read by it: `call.read = <run>`. That's one `updateMany`,
   and the `["thread", "agent"]` index exists.
2. **A woken run checks its own call first.**
   - It finds the call its trigger settled: `{ thread: P, agent: A, settledBy: trigger }`.
   - If another run already read that call, it exits before doing anything.
   - This needs no new field on the event, so runs queued by rc.105 merge too, and no compatibility
     code is needed.
3. **A person's message always gets a run of its own (the founder, 2026-12-18).**
   - A run woken by a notification doesn't count as answering anyone, even if it saw a person's
     new message. Its answer goes to nobody, as today, so the person's queued run still goes ahead
     after it, sees what the agent just did, and answers them. `answered()` already works this way;
     nothing changes there.
   - A run started by a person's message is a fresh run, so it marks the notifications it read
     (step 1): when the person wrote first, their run covers the replies too, and the woken runs
     exit.
4. **What doesn't change:**
   - `mode: await` (the run waits and resumes as the same run);
   - Stop (a silenced call is never read);
   - hop counting (a merged run carries its trigger's count).
5. **Replace the branch's current prototype** (`notified` on the event, calls marked `woke` per
   originating run). It merged only the replies of one originating run; this merges by place and
   agent, as people's messages do.

**What it fixes.** In any place, however many replies and notices come in, an agent runs once per
burst, as with people. Runs no longer multiply.

**What stays as it always was.** An agent that sends a new message every time it's woken still goes
on, one run after another, in plain view in the conversation. It always could, and it was never a
problem. `maxHops` stays unlimited by default (the founder, 2026-12-18).

## Part B: subthreads by choice, and visible

1. **Default stays in the conversation.**
   - Drop the channel-mode line that pushes agents into subthreads (`lib/send.ts`, `sendTool`).
   - Describe a subthread as an opt-in for side work the conversation shouldn't carry. It's never
     the default.
2. **`in: parent`.** From a subthread, this posts in the thread it hangs from.
   - Whoever it's for there runs there.
   - Their reply comes back to the sender in the subthread, through the same call record.
   - Outside a subthread, it's refused with a plain reason.
3. **Agents always know where.**
   - **A line in the run's context, when its place is a subthread:** "You're in a subthread of
     "<parent title>", opened from <who>'s message "<first words>". Messages before the marker are
     the main conversation's, up to there. `in: parent` posts there."
   - **A marker in the history** where the subthread starts.
   - **A label on messages written elsewhere than the run's place**, such as a reply that came from
     a subthread: `[in subthread "<title>"]`, or `[in the main conversation]`.
   - `send_message` results already say where a message went.
4. **Queue scope stays one queue per place and agent.**
   - A subthread an agent opens on purpose is side work that may run beside the conversation;
     that's the point of opening one.
   - With Part A merging and Part B making subthreads opt-in, copies of an agent exist only where
     agents asked for them. See decision 1.

## Compass

- Drop the `app.ts` comment "agents keep side work in subthreads". Keep channels.
- Remove the emergency `maxHops: 30` (d8aae29) with the rc.106 deploy: the fix replaces it.
- Upgrade to rc.106 and deploy.

## Tests (`features/chat/tests`, `features/computers/tests`)

**Part A:**
- Replies to messages sent at different steps, arriving mid-run: one run. The test is on this
  branch; adapt it.
- Replies to messages from different runs of the same agent in the same place: one run.
- A job notice and a reply arriving mid-run: one run.
- A reply arriving after the merged run started: exactly one more run, and none lost.
- A reply, then a person's message, arriving mid-run: two runs. First one for the reply (it answers
  nobody), then one that answers the person.
- A person's message, then a reply, arriving mid-run: one run, which answers the person; the woken
  run exits.
- A run queued without the new field (as rc.105 queued them) merges too.
- `await`, Stop and stop-race tests stay green.

**Part B:**
- In channel mode, `send_message`'s description no longer pushes subthreads, and the default goes
  in the thread.
- `in: parent` from a subthread:
  - posts in the parent;
  - the recipient runs there;
  - the reply wakes the sender in the subthread;
  - it's refused outside a subthread.
- The agent's prompt in a subthread has the context line and the marker. A reply written in a
  subthread is labelled.
- The existing subthread tests (about 20) stay green.

## Order

1. Part A with its tests. This alone closes the class of incident behind 2026-12-17.
2. Part B with its tests.
3. Docs (chat's notify and subthread reference) and CHANGELOG for rc.106.
4. Release rc.106: tag on main once main's tests pass. Then the Compass upgrade and deploy.

Rough size: Part A is half a day of work; Part B is about a day.

## Decisions for the founder

1. **Queue scope:** one queue per place and agent (recommended, with subthreads opt-in), or one per
   agent per conversation including its subthreads.
2. **The name `in: parent`**, or another.
