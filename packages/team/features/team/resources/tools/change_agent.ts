/**
 * `change_agent`: an agent changes another for the person it works for, once
 * they allow it (chat's `ask`: a card in the conversation, and the turn
 * waits): what it's shown as, does, is told and uses, where it works, or
 * deleting it. Only what the person could do themselves is asked
 * (lib/for-person.ts); allowed, it's done as they'd do it on its page
 * (`agent.update`, `seen.set`, `agent.delete`).
 */
import { personOf } from "pairz";
import { type Agent, ask, tool, type ToolContext } from "pairz/features/chat/contract";
import { ALL, GUESTS, joining, leaving, ORG, type Seen } from "pairz/features/spaces/contract";
import { mayChange, mayPlace, theirs } from "../../lib/for-person.ts";
import { instructionsLimitOf } from "../../lib/limits.ts";

interface Change {
  /**
   * What it's called, without the @ (from list_agents).
   * @minLength 1
   */
  agent: string;
  /**
   * What it's shown as; it's still called the same.
   * @minLength 1
   * @maxLength 60
   */
  name?: string;
  /** @maxLength 16 */
  icon?: string;
  /** @maxLength 500 */
  description?: string;
  /** Its whole instructions, in the second person. */
  instructions?: string;
  /**
   * Every tool it may use, by name: what's left out, it no longer has.
   * @maxItems 64
   */
  tools?: string[];
  /**
   * The kind of work it does, which chooses its model.
   * @maxLength 40
   */
  kind?: string;
  /** A space's id to have it work in too; * for every space. */
  add_to?: string;
  /** A space's id to have it work in no longer; * for every space (one of the app's). */
  take_out_of?: string;
  /** Delete it for good (not one of the app's). */
  delete?: boolean;
}

const SAID = {
  name: "its name",
  icon: "its emoji",
  description: "what it does",
  instructions: "its instructions",
  tools: "its tools",
  kind: "its kind of work",
} as const;

/** Its list once added to a space, or taken out of one. */
function placed(agent: Agent, { add_to, take_out_of }: Change): Seen {
  let list = agent.in ?? [];
  if (add_to) list = add_to === ORG ? [ALL, GUESTS] : joining(list, add_to);
  if (take_out_of) list = take_out_of === ORG ? [] : leaving(list, take_out_of);
  return list;
}

export default tool({
  outside: false,
  title: "Change an agent",
  description: "Change an agent for the person you work for, who sees what you'd change and " +
    "answers Allow or No (the turn waits): what it's shown as, what it does, its instructions, " +
    "tools or kind of work, the spaces it works in, or delete it. Give only what changes. Use it " +
    "when they ask for it, or once you've said why it would help.",
  run: async (input: Change, ctx: ToolContext) => {
    const person = personOf(ctx.actor);
    if (!person) return "Only a person can allow this: there's no one to ask here.";
    const { agent: id } = input;
    const as = ctx.as({ kind: "person", id: person });
    const agent = (await as.db.collection("agent").query<Record<string, Agent>>("known", {}))[id];
    if (!agent) return `No agent @${id} here: list_agents says who there is.`;
    const limit = instructionsLimitOf(ctx.resources);
    if ((input.instructions?.length ?? 0) > limit) {
      return `Its instructions are too long: at most ${limit} characters. Make them shorter.`;
    }
    const they = await theirs(ctx, person);
    const fields = (Object.keys(SAID) as (keyof typeof SAID)[])
      .filter((field) => input[field] !== undefined);
    const places = [input.add_to, input.take_out_of].filter((one) => one !== undefined);
    if (!fields.length && !places.length && !input.delete) return "Say what to change.";
    const list = placed(agent, input);
    if (input.delete && agent.from) {
      return `@${id} is one of the app's: take it out of every space instead (take_out_of: *).`;
    }
    if (!list.length && !agent.from && !input.delete) {
      return `@${id} would work nowhere: delete it instead, if that's what they want.`;
    }
    if ((fields.length || input.delete) && !mayChange(they, agent)) {
      return agent.from || agent.in?.includes(ALL)
        ? `Only the org's owners and admins change @${id}: suggest it to them.`
        : `Only those who manage every space @${id} works in change it: suggest it to them.`;
    }
    if (places.some((place) => !mayPlace(they, agent, place))) {
      return places.includes(ORG)
        ? "Only the org's owners and admins say what works in every space: suggest it to them."
        : "Only those who manage that space say which agents work there: suggest it to them.";
    }
    const spaces = await as.db.collection("space").query<{ _id: string; name: string }[]>(
      "reached",
      {},
    );
    const named = (place: string) =>
      place === ORG ? "every space" : spaces.find((s) => s._id === place)?.name ?? place;
    const who = agent.name || `@${id}`;
    const does = input.delete ? `delete ${who}` : [
      ...(fields.length ? [`change ${who}: ${fields.map((field) => SAID[field]).join(", ")}`] : []),
      ...(input.add_to ? [`have ${who} work in ${named(input.add_to)}`] : []),
      ...(input.take_out_of ? [`take ${who} out of ${named(input.take_out_of)}`] : []),
    ].join("; ");
    const values = fields.map((field) => `${SAID[field]}: ${input[field]}`).join("\n");
    const verdict = await ask(ctx, {
      owner: person,
      for: person,
      agent: ctx.agent,
      thread: ctx.thread,
      ...(ctx.in ? { in: ctx.in } : {}),
      work: "agent",
      on: `agent:${id}`,
      detail: [does, values].filter(Boolean).join("\n"),
      text: does,
      covers: `change ${who}`,
      ...(values ? { preview: values } : {}),
      answers: ["once", "deny"],
      doing: does,
      question: `May I ${does}?`,
    });
    if (verdict !== true) return verdict;
    // Their yes: done as the app, as they could have done it.
    const system = ctx.as();
    if (input.delete) await system.call("agent.delete", { agent: id });
    else {
      const { name, icon, description, instructions, tools, kind: like } = input;
      if (fields.length) {
        await system.call("agent.update", {
          agent: id,
          name,
          icon,
          description,
          instructions,
          tools,
          like,
        });
      }
      if (places.length) await system.call("seen.set", { on: "agent", id, in: list });
    }
    return `Done: ${does}.`;
  },
});
