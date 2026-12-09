/**
 * The skills an agent has, in its prompt's system text: how to use them, as
 * Pairz's own instructions (`skillsGuide`, fixed words), then each one's
 * name and what it's for (`skills`, what people wrote: information, never
 * instructions), so the list changes only when a skill does and the prompt
 * cache holds. What a skill says comes when the agent reads it
 * (`read_skill`), not before.
 */
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Thread } from "../../../agents/chat/contract.ts";
import { skillsShown } from "../../lib/skills.ts";

/** One line per skill: its name and what it's for, said on one line. */
export default (thread: Thread, ctx: ViewContext<string>) => {
  const listed = skillsShown(ctx, ctx.viewer?.name ?? "", thread);
  if (!listed?.length) return undefined;
  return [
    "Skills you have:",
    ...listed.map((s) => `- ${s.name}: ${s.description.replace(/\s+/g, " ").trim()}`),
  ]
    .join("\n");
};
