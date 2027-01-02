/**
 * Routines: something done by itself in a space, several or all of them, on a
 * schedule or when something happens there ("every weekday at 9:00, ask @researcher for the
 * news on X"; "when a card is done, ask @writer for a summary").
 *
 * - **A routine** (`routine`) does one thing: sends a message to an agent
 *   answering there (`text`, `agent`), calls a tool one of them has, with no
 *   agent (`tool`), or runs another routine (`routine`). It says when (every
 *   day, weekdays or some days at a time, every few hours, once, or a cron
 *   expression, each in a timezone; or on an event), and where it posts:
 *   always the same chat (the one it was made from, or its first run's), a
 *   new chat each run, to open later, named by `chatName` (`{date}`,
 *   `{time}`, `{run}`, `{name}`), or one chat for each document that starts
 *   it (`post: "card"`). Its messages say they're its.
 * - **On an event:** `{ kind: "event", on: "card.updated", where: {
 *   "doc.column": "done" } }`, the types the app names (`routineEvents`)
 *   and a filter on the event's data, as a Processor's. It starts in the
 *   first of its spaces that sees what the event is about, once, whoever
 *   caused it. What it says of the event's
 *   document is filled in (`{card.title}`, `{doc.fields.site}`), and an agent
 *   gets the whole document after it, marked as content. The run is the
 *   routine's and the event's: the same event never runs it twice.
 * - **Where:** once in each space on its list (`in`, spaces' `Seen`; new
 *   ones too, when it's for all), less those put away, a run in each, a while
 *   apart; a chat that several of them see gets one for all of them. Each
 *   costs the space it ran in. `seen.set` says where.
 * - **Loops stop.** Work carries every routine that led to it, however far
 *   it goes, and a routine never starts from its own work.
 * - **It runs as whoever made it,** reaching only what they reach: its timer
 *   (the runtime's, `routine:<id>`) is always set as its maker, whoever
 *   changes it, and time runs it as whoever set it. Each run calls
 *   `chat.send` and records the chat it posted in, when, and how it went
 *   (`routineRun`). A maker who can't write in a space can't send there: the
 *   run there fails as forbidden, and says so; who manages all its spaces may
 *   take it over.
 * - **Nobody watching:** a run's work carries the routine as its `origin`, on
 *   the actor (chat's lib/origin.ts), so what needs a yes can be allowed
 *   for this routine alone (computers do, on its page through `routinePanels`).
 *   Changing what it does makes a new version (`rev`): that yes ends. A tool
 *   it calls itself waits for a yes too, and its run goes on once it's given.
 *   Work an event started doesn't read its maker's Personal space.
 * - **Actions:** `routine.create` (those who may write in the space; for all
 *   of them, who runs the org),
 *   `routine.update`, `routine.pause` (with why, when something else does),
 *   `routine.resume`, `routine.delete` and `routine.run` (now, about a
 *   document when events start it), by its maker or who manages where it runs;
 *   `routine.tools`, those one may call; queries for a space's routines, a
 *   routine's runs, and the events that may start one.
 * - **From a conversation:** agents have `schedule_routine`, `list_routines`
 *   and `cancel_routine` where the person they work for may make routines,
 *   so "remind me every Monday…" works from chat, and posts back there unless
 *   each run should be its own chat. Its agent may title that one for what it
 *   found (chat's `rename_conversation`).
 *
 * ```ts
 * features: [models, chat, ...access, routines, app]
 * // app: resources: { routineEvents: { "card.updated": { title: "A card changes" } } }
 * ```
 */
import { failure, type Feature } from "../../runtime/mod.ts";
import { changeOf, eventsOf, sharedOf } from "./lib/about.ts";
import { reshapes } from "./lib/reshapes.ts";

export default {
  // Runs post in chats, in spaces, as their makers.
  requires: ["chat", "spaces"],
  reshapes,
  upgrades: ["routine.upgradeLast"],
  // An event that starts routines says which space it happened in: a shared collection's change
  // does; any other, by its entry.
  check: ({ resources }) => {
    for (const [type, event] of Object.entries(eventsOf(resources))) {
      const change = changeOf(type);
      if (!event || event.space || (change && sharedOf(resources, change.collection))) continue;
      throw new Error(
        `routineEvents "${type}": say where its data has its space (space: "order.in"), or share ` +
          "its collection (shared).",
      );
    }
  },
  // A routine runs as its maker, on the yes they gave for what it does (`rev`): only its Actions
  // change it, or its runs, never a write from outside.
  guard: (_actor, { collection, access, direct }) => {
    if ((collection === "routine" || collection === "routineRun") && direct && access === "write") {
      throw failure("forbidden", "Routines change through their Actions.", { public: true });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
