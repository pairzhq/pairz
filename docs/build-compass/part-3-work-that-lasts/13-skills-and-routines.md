---
title: "Chapter 13: Skills and routines"
description: "Know-how an agent reads only when a task needs it, and standing instructions that run on a schedule. A skill is listed in the prompt by name and read on demand; a routine North schedules is Ana's, and runs as her, on time, on the record. Tested with a manual clock."
section: Build Compass
order: 130
status: stable
---

# Chapter 13: Skills and routines

> Part 3 · Code: `chapter-13` · Reference:
> [AGENTS.md](https://github.com/pairzhq/pairz/blob/main/AGENTS.md),
> [schedules](../../reference.md#schedules), [skills](../../reference/plugins/skills.md),
> [routines](../../reference/plugins/routines.md)

## The pain

Teams have know-how: how to plan a project, what must be true before a launch. Paste it all into
every agent's prompt, and every turn pays for pages the agent rarely needs. And "every morning, tell
me what's stuck" usually becomes a cron job that runs as an admin account, outside the app's rules,
writing to a chat as nobody in particular.

## The problem

You want know-how kept as skills: each listed in the prompt by its name and what it's for, and read
only when a task calls for it. You want an agent to be able to schedule a standing instruction for a
person, which then runs as that person, on time, under the same rules, on the record. And you want
to test the schedule without waiting a day.

## The request

```text
Read node_modules/pairz/AGENTS.md, reference.md (Schedules: a manual clock in tests) and the
skills, skills-web, routines and routines-web plugin pages. Add `skills` and `routines` after
the access plugins; give every space Pairz's `planning` skill; put the two web front ends in the
browser; add production's "Skills" paragraph to the charter. Test with a manual clock that a
routine an agent schedules runs on time, as its person, on the record; and that a skill is
listed in the prompt but read only when asked.
```

A **skill** is a named piece of know-how: what it's for, and its instructions. A **routine** is a
message sent to an agent on a schedule, for a person.

## The solution

Seven files change: `git diff chapter-12 chapter-13`.

### Two plugins and a skill

`app.ts` adds `skills` and `routines` right after `devSignIn`, in production's order.
`plugins/compass/resources/skills.ts` fills the skills plugin's `skills` resource:

```ts
import { planning } from "pairz/plugins/agents";

/**
 * The app's skills, in every space (the skills plugin's `skills` resource): Pairz's `planning`,
 * read when a task calls for a plan. A space's own are made there, by its people and agents.
 */
export default { planning };
```

- **The app's skills are in every space.** `planning` is Pairz's own, opt-in, as production has it.
- **A space's own skills are made there,** by its people or its agents (`skill.create`), as the test
  does.
- **No tools to list.** `read_skill`, `schedule_routine`, `list_routines` and `cancel_routine` are
  offered to every agent by their plugins: Pairz's plugins offer their tools; you list your own.

`front.ts` adds `skillsWeb` and `routinesWeb` after `memoryWeb`: each space gets Skills and
Routines. The charter gains production's line, after "Look before you say it's missing":

```text
**Skills.** When a task matches one of your skills, read it first (`read_skill`) and follow it.
```

### Time, in tests

`tests/kit.ts` lets a test pass the clock that timers run on:

```ts
const runtime = await createRuntime({
  store,
  ...(options.clock ? { clock: options.clock } : {}),
  plugins: [...plugins(options.settings), script, testWho, ...(options.plugins ?? [])],
});
```

A test makes a `manualClock` and moves it with `clock.advance(ms)`. Nothing waits.

### The routine test

`tests/13-skills-routines.test.ts`. Ana asks North for a daily check, and North, scripted, schedules
a routine:

```ts
const clock = manualClock(Date.now());
const routine = {
  name: "Stuck work",
  text: "What's stuck on the board?",
  schedule: { kind: "daily", time: "09:00", timezone: "UTC" },
};
const script: Move[] = [
  { tool: "schedule_routine", input: routine },
  "Every day at 9:00 UTC, I'll look.",
  "Nothing is stuck.",
];
```

```ts
const made = (await store.events(0)).find((e) => e.type === "routine.created");
// The routine is Ana's, made through North: `via` says whose work set it.
assert.equal(made?.actor?.id, "ana");
assert.equal((made?.actor?.via as Actor | undefined)?.id, "north");

// A day later, it has run once: Ana's message, set going by the routine, and North's answer.
clock.advance(24 * HOUR);
await runtime.idle();
const sent = (await store.events(0)).filter(
  (e) => e.type === "message.created" && (e.data.doc as { text: string }).text === routine.text,
);
assert.equal(sent.length, 1);
assert.equal(sent[0].actor?.kind, "person");
assert.equal(sent[0].actor?.id, "ana");
assert.equal(originOf(sent[0].actor)?.name, routine.name); // set going by the routine
```

The clock starts at `Date.now()`, because a routine works out its next run from the computer's clock
while its timer runs on the runtime's. A day later, a daily routine has run exactly once, whatever
time the test started.

### Who's on the record

The record names both actors, each where it belongs:

- **The routine is made as Ana, `via` North.** North called `schedule_routine`, but a routine is the
  person's standing instruction, so it's hers: `routine.created`'s actor is Ana, with North in
  `via`, and the routine says `by: "ana"`. That's unlike the board's tools, whose writes are
  North's, for Ana.
- **Each run is a message from Ana, set going by the routine.** Its actor is Ana, with the routine
  as its `origin`, and North reads it as
  `ana (via routine "Stuck work"): What's stuck on the board?`. Each run is on the record, and in
  the routine's runs.

An actor's extra fields, such as `via`, are typed loosely, so the test casts to read `via.id`.
Chat's contract has `originOf(actor)` for the origin.

### The skill test

Ana makes a space skill, `launch-checklist`, and asks "Can we launch?". North's prompt lists it with
what it's for, beside the app's `planning`, but not what it says, until North reads it:

```ts
// In the prompt: each skill's name and when it's for (the app's planning, the space's own)…
const listed = north.sent[0].instructions ?? "";
assert.match(listed, /launch-checklist/);
assert.match(listed, /Use it before a launch: what must be true to ship\./);
assert.match(listed, /planning/);
// …and not what it says, until North reads it.
assert.doesNotMatch(listed, /Nothing is in Doing/);
assert.match(north.sent[1].messages.at(-1)?.text ?? "", /1\. Nothing is in Doing\./);
```

### What Pairz guarantees

- **Skills cost nothing until needed.** The prompt lists each skill's name and what it's for, and
  Pairz's own lines tell the agent to read one when a task matches. Its instructions reach the model
  only through `read_skill`.
- **A routine is its person's.** An agent schedules it, but it's made as the person, `via` the
  agent, and it runs as them, under their rules.
- **Time is a caller.** Each run is a message from the person, set going by the routine, to its
  agent, in its chat, once per occurrence, on the record.
- **Tests own the clock.** `manualClock(start)` and `clock.advance(ms)`.

## Review it

1. **Compose and configure** (AGENTS.md, "Entry points"): two plugins and a resource. No skill or
   routine code in the diff.
2. **Know-how is a resource** (AGENTS.md, "How Pairz works": a resource is configuration as named
   plain objects): `skills: { planning }`.
3. **Time in tests is a manual clock, not a wait** (AGENTS.md, "Test without an API key":
   `createRuntime({ clock: manualClock(Date.now()) })` and `clock.advance(ms)`).
4. **Who acted is read from the record, never assumed.** The test reads `via` and `originOf`; no
   code of the app's says who ran the routine.
5. **The charter names only tools that exist** (`read_skill`), and names match the reference, not
   memory: `schedule_routine { name, text, schedule }`, `skill.create`, `manualClock`, `originOf`.

## Check it works

```sh
npm run check
```

The two new tests, and the totals:

```text
✔ a routine North schedules runs on time, as Ana, on the record
✔ skills are listed in the prompt, and read only when asked
ℹ tests 25
ℹ pass 25
ℹ fail 0
```

A real run (`PORT=8912 npm start`, Ana signed in by name, ids shortened): a skill, a routine made
over REST, then the routine run now instead of at nine:

```text
$ POST /api/actions/skill.create {"in":"personal:ana","name":"launch-checklist",…}
{"skill":"<id>","name":"launch-checklist"}
$ POST /api/actions/routine.create {"in":"personal:ana","name":"Stuck work","text":"What's stuck on the board?","agent":"north","schedule":{"kind":"daily",…}}
{"routine":"<id>","next":"2026-12-06T09:00:00.000Z"}
$ POST /api/actions/routine.run {"routine":"<id>"}
{"run":"<id>@now:<id>","outcome":"sent","thread":"<id>"}
--- the routine's chat:
ana: What's stuck on the board?
north: You said: ana (via routine "Stuck work"): What's stuck on the board?
--- routine.runs: [{"routine":"<id>","in":"personal:ana","at":"…","outcome":"sent","thread":"<id>","message":"<id>","by":"ana",…
```

And `/prompt` in the terminal, cut short: every tool North has now, most offered by Pairz's plugins,
and the skills it can read:

```text
── tools · north
list_conversations, read_conversation, list_boards, read_board, create_board,
create_card, update_card, move_card, list_documents, read_document,
edit_document, append_document, write_document, remember, recall, forget,
request_access, read_skill, schedule_routine, list_routines, cancel_routine,
send_message
── system (cached across turns)
…
You have skills: know-how you read only when a task needs it, listed below by
name and what each is for. When a task matches one, read it with read_skill
before you start, then follow it; read its files when it says to.
…
<context name="skills">
Skills you have:
- planning: Plan work so others can act on it: turn a goal into projects,
milestones and tasks with clear outcomes, evidence and scope. Use it when asked
to plan, break down, organize or track a piece of work.
</context>
```

## What this unlocks

- **Know-how on demand.** A team writes down how it does things once, and agents read it when it
  applies.
- **Standing instructions that stay the person's.** A routine runs as the person who asked for it,
  under their rules, whichever agent set it up.
- **Part 3, done.** The team's work lasts: documents with versions, long conversations kept short,
  memory across chats, know-how, and work that comes back on its own.

## Your challenge

Ask your agent for a test that Bruno, who isn't in Launch, can't have North schedule a routine
there. Script North's `schedule_routine` with Launch's id as its space, from a chat in Bruno's
Personal space. What does North read back, and what does the record hold? Review whether the test
checks both.

Next, Part 4: agents in the world.
