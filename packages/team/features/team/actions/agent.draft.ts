/**
 * `agent.draft`: writes instructions for an agent from its name and what it
 * should do, for a person to read before making it.
 */
import { defineAction, invalid, people } from "pairz";
import type { Completion } from "pairz/features/models/contract";
import { usualModel } from "../lib/agents.ts";

const DRAFT = "You write the instructions an AI agent works by, in a team where people and " +
  "agents talk in conversations. From its name and what it should do, write its instructions " +
  'in the second person ("You are…"): who it is, what it does and doesn\'t, how it works and ' +
  "answers. Plain prose, under 200 words. Reply with the instructions alone.";

export default defineAction({
  description: "Writes instructions for an agent from its name and what it should do",
  allow: people,
  run: async (ctx, input: {
    /**
     * @minLength 1
     * @maxLength 60
     */
    name: string;
    /**
     * @minLength 1
     * @maxLength 500
     */
    description: string;
    /** @minLength 1 */
    model?: string;
  }) => {
    const model = input.model ?? usualModel(ctx);
    if (!model) throw invalid("Say which model writes it.");
    const { text } = await ctx.call<Completion>("llm.generate", {
      model,
      instructions: DRAFT,
      messages: [{
        role: "user",
        text: `Name: ${input.name}\nWhat it should do: ${input.description}`,
      }],
      tags: { purpose: "agent.draft" },
    });
    return { instructions: text.trim() };
  },
});
