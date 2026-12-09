/**
 * `agent.sketch` `{ asked, kinds? }`: a whole agent drafted from what a person
 * says it should do, for them to read before making it: its name, emoji,
 * what it does, instructions, and of the `kinds` of work given (`{ kind,
 * title, agents? }`), the closest (`like`). One quick model call (the app's
 * `cheap` alias when it has one); nothing is made.
 */
import { defineAction, invalid, people } from "pairz";
import type { Completion } from "pairz/features/models/contract";
import { draftingModel } from "../lib/agents.ts";

// A kind of work it may be, as the page offers them.
interface KindAsked {
  kind: string;
  title: string;
  agents?: string[];
  // Open: an item may hold other fields.
  [field: string]: unknown;
}

const SKETCH = "You design AI agents for a team where people and agents work together in " +
  "conversations. From what a person says an agent should do, call make_agent once with: a " +
  "short first name it's called by (one or two words, a person's name or a plain role, never " +
  "the word 'agent' or 'bot'), one emoji, what it does in one or two plain sentences (for " +
  "people and for other agents deciding whom to ask), its instructions in the second person " +
  '("You are…": who it is, what it does and doesn\'t, how it works and answers; plain prose, ' +
  "under 180 words), and the kind of work closest to it, from the list given. Write in the " +
  "language the person wrote in.";

export default defineAction({
  description: "Drafts a whole agent from what it should do",
  allow: people,
  run: async (ctx, input: {
    /**
     * @minLength 3
     * @maxLength 1000
     */
    asked: string;
    /** @maxItems 20 */
    kinds?: KindAsked[];
  }) => {
    const model = draftingModel(ctx);
    if (!model) throw invalid("There's no model to draft it with.");
    const kinds = (input.kinds ?? []) as { kind: string; title: string; agents?: string[] }[];
    const { text, toolCalls } = await ctx.call<Completion>("llm.generate", {
      model,
      instructions: SKETCH,
      messages: [{
        role: "user",
        text: `What it should do: ${input.asked}` +
          (kinds.length
            ? "\n\nKinds of work:\n" +
              kinds.map((k) =>
                `- ${k.kind}: ${k.title}${k.agents?.length ? ` (like ${k.agents.join(", ")})` : ""}`
              ).join("\n")
            : ""),
      }],
      tools: [{
        name: "make_agent",
        description: "The agent, drafted",
        input: {
          type: "object",
          properties: {
            name: { type: "string" },
            icon: { type: "string" },
            description: { type: "string" },
            instructions: { type: "string" },
            ...(kinds.length ? { kind: { type: "string", enum: kinds.map((k) => k.kind) } } : {}),
          },
          required: ["name", "icon", "description", "instructions"],
        },
      }],
      tags: { purpose: "agent.draft" },
    });
    const made = toolCalls.find((c) => c.name === "make_agent")?.input as
      | { name?: string; icon?: string; description?: string; instructions?: string; kind?: string }
      | undefined;
    if (!made?.name || !made.instructions) {
      throw Object.assign(invalid("Couldn't draft it this time: try saying a bit more."), {
        detail: { said: text.slice(0, 200) },
      });
    }
    return {
      name: made.name.trim().slice(0, 60),
      icon: [...(made.icon ?? "").trim()].slice(0, 2).join(""),
      description: (made.description ?? "").trim().slice(0, 500),
      instructions: made.instructions.trim(),
      ...(made.kind && kinds.some((k) => k.kind === made.kind) ? { like: made.kind } : {}),
    };
  },
});
