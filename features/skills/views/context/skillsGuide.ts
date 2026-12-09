/** How to use skills, where the agent has any: Pairz's own instructions, fixed words. */
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Thread } from "../../../agents/chat/contract.ts";
import { skillsShown } from "../../lib/skills.ts";

const GUIDE = "You have skills: know-how you read only when a task needs it, listed below by " +
  "name and what each is for. When a task matches one, read it with read_skill before you " +
  "start, then follow it; read its files when it says to.";

export default (thread: Thread, ctx: ViewContext<string>) =>
  skillsShown(ctx, ctx.viewer?.name ?? "", thread)?.length ? GUIDE : undefined;
