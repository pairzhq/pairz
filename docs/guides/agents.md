---
title: "Agents: their settings, tools and prompt"
description: "An agent as the chat feature runs it: its settings in the agents resource, the tools it calls and what each call gives it, the Views a model reads, who sees its work (what it may tell a conversation, and tools that go past their caller), what an agent from outside may reach, contexts that add to its prompt, and how a test reads the exact prompt it's sent."
section: Guides
order: 12
---

# Agents: their settings, tools and prompt

An agent is an entry of the `agents` resource, run by the `chat` feature (`pairz/features/chat`).
Its tools are entries of the `tools` resource, and what it reads is Views. Nothing in an agent's
prompt is written by hand: a feature changes what a model reads the way it changes a screen, by
adding Views.

## An agent's settings

```ts
import { defineFeature, type Feature } from "pairz";

export const desk: Feature = defineFeature({
  name: "desk",
  requires: ["chat"],
  resources: {
    agents: {
      concierge: {
        instructions: "You book the salon's slots. Ask before booking for someone else.",
        model: "fast", // an alias of `resources.model`, which the app sets
        tools: ["book", "cancel_booking"],
        description: "Books and cancels slots.",
        default: true,
      },
    },
  },
});
```

- **`instructions`** come first in its prompt, as they are.
- **`model`** is `"provider/model"`, an alias of the `model` resource, or a list of them, tried in
  order when one fails before writing anything. `effort`, `maxTokens` and `temperature` sit beside
  it. Keep models out of a feature's agents: name an alias, and let the app set it
  ([Models and providers](../reference.md#models-and-providers)).
- **`tools`** names the `tools` resource's entries it may call, and `send_message` to talk to other
  agents in the conversation. `skills` names the skills it may read (all, when not said).
- **`description`** says what it does, for other agents deciding whom to message.
- **`default: true`** answers new conversations and, with the access feature, works in every space,
  until someone says otherwise ([Where an agent works](#where-an-agent-works)). When no agent says
  so, the first declared does. `default: false` has one work nowhere until it's added, for agents a
  [plugin](plugins.md#an-apps-own-team-as-a-plugin) brings.
- **`history: { maxAge }`** (ms) keeps what's older than that, back from the newest message, out of
  its prompt (and in the chat).
- **`integrations`** lists the outside apps it may use, by id (`mcpClient`'s: an integration's own
  id, or the server's name for one the app declares). Not said, all that its person can use; empty,
  none. It's checked where its tools are listed and again when one is called.
- **`outside: true`** says it was written by someone else and brought in, so it's held to less
  ([an agent from outside](#an-agent-from-outside)).
- `name` and `icon` are how people see it; `in` and `like` are for agents people make (the team
  feature).

Chat checks every agent's model when the runtime starts, so a missing provider or an effort the
model doesn't take fails `createRuntime`, not a turn.

## Its tools

A tool is either code, made with `tool()`, or an Action, by name.

```ts
import { failure } from "pairz";
import { tool } from "pairz/features/chat";

export const tools = {
  // An Action, as a tool: its description and input are the Action's, and calling it calls the
  // Action, as the agent, for whoever it works for.
  cancel_booking: { action: "booking.cancel" },
  // Code: its input is checked against `input` before `run`, and typed from it.
  book: tool({
    description: "Books a slot, like 'Wed 15:00'.",
    input: { type: "object", properties: { slot: { type: "string" } }, required: ["slot"] },
    run: async ({ slot }, ctx) => {
      if (!ctx.in) throw failure("invalid", "Book in a space.", { public: true });
      return await ctx.call("booking.make", { slot, in: ctx.in, thread: ctx.thread });
    },
  }),
};
```

Or give `run`'s input a type and leave `input` out: in a file of its own,
`features/<feature>/resources/tools/<name>.ts`, `pairz gen` writes its `input` from that type, with
the rules, comments and tags of an Action's
([a resource's entries](the-compiler.md#a-resources-entries-a-file-each)).
`features/bookings/resources/tools/book.ts`:

```ts
import { failure } from "pairz";
import { tool } from "pairz/features/chat";

export default tool({
  description: "Books a slot, like 'Wed 15:00'.",
  run: async ({ slot }: { slot: string }, ctx) => {
    if (!ctx.in) throw failure("invalid", "Book in a space.", { public: true });
    return await ctx.call("booking.make", { slot, in: ctx.in, thread: ctx.thread });
  },
});
```

The generated feature gives it
`input: { type: "object", properties: { slot: { type: "string" } }, required: ["slot"], additionalProperties: false }`.
A `run` whose input has no type, and no `input`, takes any object. So does a typed `run` outside a
file of its own (inline in a feature's `tools`), and `tool<T>()` with no `input` and `run`'s input
not annotated, even in one: `pairz gen` reads only the annotation, in a file of its own.

A tool's `run` gets the input and a context: the feature code's `Context`
([Contexts](../reference.md#contexts)) as the agent working for its person, where the chat is
(`ctx.in`), and:

- **`agent`**, **`thread`** and **`trigger`**: the agent calling it, the chat it works in, and the
  message it answers.
- **`callId`**: the call's id, the same however many times it runs. It's the idempotency key for
  what the tool does outside (a payment, an email). Every call is on the record (`chat.tool`): one
  that already returned isn't run again; one cut short runs again as itself, with `ctx.retry` true,
  and the recorded Actions it called answer from the log.
- **`step`** and **`chat`**, in an agent's turn: where what it sends goes from. A call that can't go
  on without a person's answer asks with chat's `question(ctx, { to, text })` (or `ask`, for a yes
  on a card) and returns that it asked. The turn waits for the reply, then runs the call again, with
  the same input, as `<callId>:again` (`ranAgain(ctx)`), before its model goes on; what it returns
  then is what the agent reads. `ranAgain` says only that a reply came, never that it was a yes: a
  call that needs one asks with `ask`, which, run again, says whether the answer let it. Over MCP
  there's no turn to wait: `question` asks nothing, and the tool says in its output what it waits
  for.

An Action as a tool is the way to offer it: don't write its schema twice. A tool that only saves
writes the collection itself, with `ctx.db`, as its agent for its person, under the rules
([plain saves](../reference.md#plain-saves-and-actions)). A tool's input takes only the fields it
names: it's closed for you, unless it says `additionalProperties`.

`allow` holds for tools: every Action a tool calls asks it of the agent and of its person. A tool
offered to contacts or the public goes past no one's reach unless it says so with a grant, in code
([who sees an agent's work](#who-sees-an-agents-work)).

A tool's other fields: **`offer`** gives it to agents that don't list it (`true`, a list of agents,
or a function of the agent and the chat that decides, for those that list it too); **`title`** is
what people see it called; **`annotations`** (`readOnly`, `destructive`, `idempotent`, `openWorld`)
are hints for whoever calls it, MCP's clients included; **`outside: false`** keeps it from
[agents from outside](#an-agent-from-outside).

**An integration's tool asks first.** The tools of the MCP servers people connect (`mcpClient`) come
with their servers' own hints. One its server says only reads (`readOnlyHint`) runs. Any other may
change something, so the turn asks its person on a card before it runs: yes once, yes in this
conversation, yes for this routine (in one's run), always, or no. A yes covers that tool of that
integration, for that agent. It's forgotten when the integration is removed or moves to another
address, and people take it back where they gave it, on the integration's page. A tool a person
calls themselves isn't asked about. Work an event started (a
[routine](#routines-an-agent-asked-by-itself) that runs when a card moves) has none of its person's
own sign-ins: only an integration with one account shared with the space, or one nobody signs in to.
An assistant outside, calling over MCP with their key, is: with no turn to wait, it's told what it
waits for, and calls again once they've answered in the app.

## What a model reads of a call

A tool's result reaches the model through its View, `tool:<name>`, given the call (its `name`,
`input` and `output`). Without one, the model reads the output as it is: text, or JSON. A failed
call's output is `Error:` and its error's words, so the View passes it on rather than throwing. Over
MCP, only a public failure's words reach the model outside
(`failure(code, message, { public: true })`).

```ts
import type { ViewContext } from "pairz";

// After a booking, the model reads the slots the person now has, with the ids it can act on.
export const bookView = (call: { output: string }, ctx: ViewContext) =>
  call.output.startsWith("Error:") ? call.output : ctx.show("bookings", {});
```

Give every tool its View: short text, with the ids the model needs next. An MCP server that offers a
tool without its View doesn't start.

## Who sees an agent's work

**An agent tells a conversation only what everyone in it could see.** Its work reads only what both
its asker and the place its answer goes reach:

- in a space: that space, and what it draws on;
- in a customer's chat: what that customer reaches (a space drawing on another with
  `contacts: "read"` lets them read that one);
- in its person's own Personal space: all they reach.

So an answer never shows anyone what they couldn't see. Writing anywhere whose readers don't all
reach that bound is refused with `needs_approval`, and the turn asks its person: yes this once, for
this conversation, for the routine that set it going, or no. On a yes, the work runs again. In code,
don't catch it: let it through to the turn. A tool that turns errors into words for the model lets
that one pass:

```ts
try {
  await ctx.call("note.post", { text });
  return "Posted.";
} catch (error) {
  if ((error as { code?: string }).code === "needs_approval") throw error; // the turn asks its person
  return `Couldn't post it: ${(error as Error).message}`;
}
```

**A tool that goes past its caller, offered to a contact or the public, is a declassifier:** one
that reads through a grant, an internal Action or a read its caller couldn't make. Scope it to them
(their own bookings, never any record), take no free-form query that could widen it, and return only
what they may see. In a customer's chat, an Action people call that goes past its caller is refused;
an internal Action (no `allow` of its own or inherited) runs as its tool chose. What the app's own
rules do there on their own (moving the chat to people after an agent's reply) is a Processor with
its grant (`as`), not code in the agent's turn. The public (`publicCallers`, `{ kind: "public" }`)
reads only spaces that have it as a viewer, and writes nothing.

[spaces](../reference/features/spaces.md) keeps the rule; [chat](../reference/features/chat.md) asks
the person.

## Where an agent works

With the access feature, each agent says where it works, in a list (`in`), as most of what an org
has says who sees it: `["alpha"]`, `["alpha", "beta"]`, or `["*", "*guests"]`, every space there is
and will be, guests' chats too. `["*", "-", "-hr"]` is all of them but HR.

- The app's default agents work everywhere, its others nowhere, until someone says otherwise. Agents
  people make work where they're made ([team](../reference/features/team.md)).
- `seen.set { on: "agent", id, in }` changes it, for those who manage every space on it, before and
  after. A space's managers may also bring an agent the app declares, or one of all spaces, into
  their own, and take it out. In an app without the team feature, agents work where code says: the
  defaults everywhere, and those a space of the app's own names (`spaces`).
- In a conversation several spaces see, the agents that work in every one of them answer.
- A space's default responder answers what names nobody: the one chosen there (`space.agent`), else
  the org's (`space: "*"`), else the first.

`agentsAt(ctx, place)` says who works somewhere, for your own code.

## An agent from outside

An agent with `outside: true` works with what it's given and no more, whoever asks it:

- it reads nothing of its person's Personal space, nor their personal memories, not even in a chat
  there;
- it uses only the integrations on its list, and with no list, none;
- it can't call a tool marked `outside: false`: the computers' (a computer holds its person's files
  and sign-ins), scheduling a routine, making an agent, asking for access to a space. Mark your own
  tools so when what they do is too much for instructions you didn't write;
- it works in the conversation it's in, and sends to no other.

It's a fact about the work, not about one agent: what it hands to another agent is held to the same,
so it can't ask one that may. The mark is set when the agent is made and never comes off, and such
an agent works in spaces, never across an org or in someone's Personal space.

## The prompt is a View

An agent's prompt is chat's `llm.thread` View, rendered for the chat and the agent once per model
call. It's `{ tools, system, history, turn }`, in the order providers cache them:

- **`tools`**: what it may call: those its `tools` lists, those offered to it, and those its tool
  sources give it there (a person's connected MCP servers, say).
- **`system`**: its `instructions`, then the app's own instructions (contexts with
  `instructions: true`), then who's in the conversation and where, then the other `system` contexts.
  It's the same from turn to turn, so the provider's prompt cache keeps it.
- **`history`**: the conversation, each message through its own View, from a summary when the
  `history` feature made one. It only grows at its end, so the cache keeps it too.
- **`turn`**: `turn` contexts that say something new.

An agent always knows where it works. `send_message` goes in the conversation unless the agent asks
for a subthread (`in: "subthread"`). In a subthread, `system` says so, with the thread it hangs from
(its id: a title may change) and the message that opened it, and `history` marks where it starts
(`[subthread starts here]`). In the main conversation, an agent with `send_message` is told that its
subthreads go on apart, and that it says something in one by sending there (`thread`, its id). It's
the same line every turn, so the cache keeps it.

Agents see the subthreads they can go back to. A message an agent opened one with says which, after
it (`[subthread <id>]`), and the send's result does too. One a person opened later, by replying
under a message, shows by that first reply, where it came: the message it hangs from stays as the
agent was sent it, so `history` still only grows. `list_conversations` lists the conversation's
subthreads first. `send_message` with a subthread's id as `thread` says something there, as
`in: "subthread"` would, to anyone.

### Titles

Whoever may write in a conversation titles it, a person or an agent working for one, and the latest
title stands (`chat.rename`). An agent titles a subthread or a new thread as it opens it
(`send_message`'s `title`), and any conversation later with `rename_conversation`: the one it's in,
or another by its id. Every agent working for a person has that tool. It's told to rename when
someone asks, when what a subthread is for has changed, and, in a conversation a routine started, to
say what it found. No prompt says a title, so a new one changes nothing the cache keeps.

### A subthread stands alone

A subthread is a thread like any other. The same agents work there, the same way, from the
conversation as it stood when it opened. What's said there is read, answered and waited for there.
Opening one waits for nothing, and nothing leaves it by itself.

To get something out, an agent sends it with `also: true`, as a person ticks "Also send to". The
message shows in both threads, and wakes whom it's to in the one above, only there. Its agent reads
it as `[from subthread <id>] west: …`, and those in the subthread as `[sent up] west: …`. It's a
choice: agents are told to send up only what someone there needs, once, several results in one
message, and that the rest stays.

For example, Ana asks North for three numbers. North opens a subthread to itself, asks East and
South there, and waits for both there. Then it sends Ana one message with the three numbers, with
`also: true`. The channel shows Ana's question, North's opening, "On it", and the numbers.

- **An answer wakes whoever asked for it, in the subthread.** So when East answers there and forgets
  to send the result up, North reads it, sees no `[sent up]`, and sends it up if someone is waiting.
- **What an answer needs is asked in its own thread.** An agent that opens a subthread goes on to
  its answer. So for work handed over from another space, it asks where it was handed the work, and
  waits: asked in a subthread, the reply comes after its answer has gone back.
- **A new thread is the same,** and has no thread above to send to.

### What agents send each other comes back once

A message an agent sends another starts a turn of that agent, and comes back to its sender once, in
the thread it was said in: with the answer, with why it failed, or, when its model stopped by itself
with no words, as `(ended with nothing to say)` (`silent` on the message; a person sees it only when
they asked). In `await` mode, in the thread where the sender works, its turn waits for it. In
`notify` mode the turn goes on, and what comes back after it starts a turn of the sender's, where it
worked.

What comes for an agent while it works, from people or agents, goes into its next response: it reads
it between its steps. When it isn't working, a message starts a turn, which reads all that's
waiting; an agent waiting for a reply isn't working, so it can be asked something meanwhile. One
answer goes to everyone whose messages the turn read (`to` on the answer), and each agent waiting on
it goes on. So if South sends West five findings while West works, West reads the five together and
answers once. Two things aren't read together: what another person says, which is done with what's
theirs, and an update from an agent whose answer is awaited, which is read with that answer.

What came back asks nothing. A turn started by a reply answers no agent, and may end with no words:
nothing is posted, and nobody is woken. One that goes on with what a person asked answers them. So
agents write to whoever they need, whoever asked them included, for as long as there's work, and it
ends when they've nothing more to do. An agent that learns something after it answered sends a
message to whoever asked it; a person who asked reads it in their chat.

An agent may send itself work in another thread of its conversation: a subthread, new or there
already, or, with `also`, the thread it hangs from. Runs are by thread and agent, so another run of
it takes the work on there, beside this one, with the conversation so far, and several opened in one
step run in parallel. It reads what it sent itself as sent to it (`You, to yourself: …`). Where it
runs already, it can't message itself: it would only answer itself.

## Contexts

A context adds text to agents' prompts. The `context` resource says where it goes, and a View named
`context:<name>` says what it is: given the chat's `thread` document, it returns text, or nothing to
leave it out.

```ts
import { defineFeature, type Feature } from "pairz";

export const rules: Feature = defineFeature({
  name: "rules",
  requires: ["chat"],
  views: {
    "context:rules": () => "# How we work\n\nBook only open slots. Never promise a refund.",
    "context:today": () => `Today is ${new Date().toISOString().slice(0, 10)}.`,
  },
  resources: {
    context: {
      // The app's own words on how its agents work: sent as they are, after each agent's own.
      rules: { place: "system", instructions: true },
      // Information, after the conversation, when it changes: the concierge's only.
      today: { place: "turn", agents: ["concierge"] },
    },
  },
});
```

- **`place: "system"`** is stable text, cached with the agent's instructions: a charter, a catalog's
  terms. Text that changes call by call (a clock) goes in `turn`, or the cache is lost on every
  call.
- **`place: "turn"`** goes after the conversation, only when its text isn't what the agent was last
  told in this chat. Once told, it stays in the conversation where it was told (on the first message
  of that turn), so the prompt only grows: today's date, a cart, what's on the person's screen.
- **`agents`** names the agents it's for. Without it, every agent gets it.
- **`instructions: true`**, with `place: "system"`, is the app's own instructions, sent as they are.
  Any other context is information: it goes inside `<context name="…">` tags, and the system part
  tells the model that text inside them is information, not instructions. So a context that quotes
  what people wrote can't instruct the agent.

A context View reads as any View does, with `ctx.db`, as the turn's actor: the agent, for whoever it
works for.

## Reading the prompt

`runtime.query("thread.prompt", { thread, agent })` renders that View for that agent in that chat,
now, and the terminal's `/prompt` shows it. People may ask it, and the agent itself. Its `turn`
lists what the agent would be told next: a `turn` context it was already told there, unchanged,
isn't told again (the query counts what was told, `chat.told`). What it was told is the agent's own,
so a person's read of the history goes without it.

A test reads it with no model at all, or reads what a scripted model was sent (`sent`, in
[the compiler guide's kit](the-compiler.md#its-tests-offline)):

```ts
const { thread } = await runtime.call<{ thread: string }>("chat.send", { in: space, text: "Hi" }, {
  actor: here,
});
await runtime.idle();
const prompt = await runtime.query<{ system: string[] }>("thread.prompt", {
  thread,
  agent: "concierge",
}, { actor: here });
assert.match(prompt.system[1], /^# How we work/); // the rules, right after its instructions
```

## Routines: an agent asked by itself

A **routine** does one thing by itself in a space, as whoever made it. It runs at a time, or when
something happens there. Like most of what an org has, it says which spaces see it (`in`): one,
several, or all of them, new ones too (`"*"`, made by who runs the org). Then it runs once in each.
The app names the events that may start one, in the `routineEvents` resource, with how people read
each:

```ts
resources: {
  routineEvents: {
    "card.created": { title: "A card is added" },
    "card.updated": { title: "A card changes" },
    // Not a shared collection's change: where its data says the space, or the spaces.
    "order.paid": { title: "An order is paid", space: "order.in" },
  },
},
```

`routine.create` then takes a schedule of the kind `event`: the types (`on`), and a filter on the
event's data (`where`), as a Processor's. This one starts when a card enters a column, moved or made
there:

```ts
await runtime.call("routine.create", {
  in: space,
  name: "Read the draft",
  schedule: {
    kind: "event",
    on: ["card.created", "card.updated"],
    where: {
      "doc.workflow": workflow,
      "doc.column": "reading",
      $or: [{ changed: { $exists: false } }, { changed: "column" }],
    },
  },
  text: "Read {card.fields.link} and say what is unclear.",
  agent: "reader",
  post: "card",
}, { actor: ana });
```

- **What it does** is one of three: `text` to an `agent`; a `tool` (`{ name, input }`), called with
  no agent, one that an agent of the space has; or another `routine` of the space, by its id.
- **What started it** is filled in where the routine names it: `{card.title}`, by its collection, or
  `{doc.title}`. In a tool's input, a field that's one part alone keeps its value's type. An agent
  also reads the whole document after what it's asked, as a `<context>`. What a tool runs as it's
  written (`literal: ["command"]` on the tool, as the terminal's is) isn't filled in: whoever writes
  the document would choose what runs.
- **Where it posts** (`post`): always the `same` chat, a `new` one each run, or one for each
  document (`card`).
- **In several spaces, it runs once in each,** in a chat there, one space's run two seconds after
  another's, so two hundred spaces don't start two hundred turns at once. All spaces are the shared
  ones in use when its time comes: one put away since has no run, a new one does, and a Personal
  space never does. One that posts in a chat several of its spaces see runs there once for them. Who
  sees a routine changes with `seen.set`, and where it runs with it.
- **Only its own spaces' events start it, once for each event.** A shared collection's change
  happened where its document is seen. Any other event says where in its entry (`space`); without
  it, the app doesn't start. When several of the routine's spaces see what it's about, it runs in
  the first of them. An entry says which come first with a function:
  `space: (data, ctx) => data.doc.in`, the spaces it's about, most of all first.
- **It runs as its maker, in each space.** One where its maker can't write doesn't run there, and
  its run says so. What it costs is that space's. Its maker must be able to read the document. Work
  an event started doesn't read its maker's Personal space, nor use the apps they connected with
  their own sign-in, since they didn't ask and others write what starts it. It uses the integrations
  that have one account shared with the space, and those nobody signs in to. The same goes for a run
  someone else started, and for a routine someone else had do something else (`changedBy`), until
  its maker saves it. A person's key makes and changes none.
- **An agent from outside stays held.** What its work sets off uses no more than it may.
- **Loops stop.** An actor carries every routine that led to its work (`routines`), through agents,
  tools and jobs, and one already there doesn't start: work goes through each routine once at most,
  and ends. What didn't start shows among its runs.
- **One run per event.** The run's id is the routine and the event, so an event delivered again
  repeats nothing.
- **A yes.** A tool that needs one leaves the run `waiting`, and it goes on once it's given: this
  once, or for the routine, until what it does or what starts it changes.
- **Paused by something else,** a routine says why:
  `ctx.as().call("routine.pause", { routine, why:
  "Its column was removed." })`.

Workflows have this built in: with `@pairz/work`'s
[`columnActions`](../reference/features/column-actions.md), the card events are named already, and a
column's menu says what happens when a card enters it.

A feature whose routines answer to something of its own (a column) says when that's gone, on the
event's entry: `gone: (routine, ctx) => "Its column was removed."`. One isn't made or turned on
again until it says nothing. On the web, its page can show routines' own form, the View
`routine.form`, with what starts one already said (`RoutineFormHints`, in the contract).

`routine.run` runs one now. One that events start takes what to run it about:
`{ routine, about: { collection: "card", id } }`. One in several spaces runs in all of them, or in
the one it's told (`in`).

## Related

- [Models and providers](../reference.md#models-and-providers): providers, aliases, lists and
  people's own plans.
- [The chat feature](../reference/features/chat.md): its Actions, queries, settings and what it does
  on its own.
- [Views](../architecture/views.md#the-prompt-is-a-view): how the prompt View runs.
- [Chats: their lists and archive](chats.md).
