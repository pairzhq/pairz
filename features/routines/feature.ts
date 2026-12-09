/**
 * Routines: a message sent to an agent on a schedule, in a space ("every
 * weekday at 9:00, ask @researcher for the news on X").
 *
 * - **A routine** (`routine`) says what to send, to which agent answering
 *   there, when (every day, weekdays or some days at a time, every few
 *   hours, once, or a cron expression, each in a timezone), and where it
 *   posts: always the same chat (the one it was made from, or its first
 *   run's), or a new chat each run, to open later, named by `chatName`
 *   (`{date}`, `{time}`, `{run}`, `{name}`). Its messages say they're its.
 * - **It runs as whoever made it,** reaching only what they reach: its timer
 *   (the runtime's, `routine:<id>`) is always set as its maker, whoever
 *   changes it, and time runs it as whoever set it. Each run calls
 *   `chat.send` and records the chat it posted in, when, and how it went
 *   (`routineRun`). A maker who has left the space can't send there: the
 *   run fails as forbidden, and says so; a manager may take it over.
 * - **Nobody watching:** a run's work carries the routine as its `origin`, on
 *   the actor (chat's shared/origin.ts), so what needs a yes can be allowed
 *   for this routine alone (computers do, on its page through `routinePanels`).
 *   Changing what it does makes a new version (`rev`): that yes ends.
 * - **Actions:** `routine.create` (those who may write in the space),
 *   `routine.update`, `routine.pause`, `routine.resume`, `routine.delete`
 *   and `routine.run` (now), by its maker or a manager there; queries for a
 *   space's routines and a routine's runs.
 * - **From a conversation:** agents have `schedule_routine`, `list_routines`
 *   and `cancel_routine` where the person they work for may make routines,
 *   so "remind me every Monday…" works from chat, and posts back there unless
 *   each run should be its own chat. In such a chat, `name_chat` lets the
 *   agent name it for what it found.
 *
 * ```ts
 * features: [models, chat, ...access, routines, app]
 * ```
 */
import { failure, type Feature } from "../../runtime/mod.ts";

export default {
  // Runs post in chats, in spaces, as their makers.
  requires: ["chat", "spaces"],
  // A routine runs as its maker, on the yes they gave for what it does (`rev`): only its Actions
  // change it, or its runs, never a write from outside.
  guard: (_actor, { collection, access, direct }) => {
    if ((collection === "routine" || collection === "routineRun") && direct && access === "write") {
      throw failure("forbidden", "Routines change through their Actions.", { public: true });
    }
    return undefined;
  },
} satisfies Partial<Feature>;
