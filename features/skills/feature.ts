/**
 * Skills: know-how an agent reads only when it needs it. A skill is what a
 * SKILL.md says: a name, when it's for, then instructions, with files it
 * may read besides (references, templates, scripts).
 *
 * - **From code**, the `skills` resource, plain objects:
 *   `skills: { planning: { description, instructions, files?: { "templates.md": "…" } } }`.
 *   The feature ships one, opt-in: `planning` (`resources: { skills: { planning } }`).
 * - **Made by people** (`skill`), each kept once, with a list of the spaces
 *   that see it: one, several, or all of them (`skill.create` takes the place
 *   it's for, and `seen.set` changes the list). Who manages those spaces
 *   makes, changes and deletes it (`skill.update`, `skill.delete`): for one
 *   all spaces see, the org's owners and admins. Everyone there, and their
 *   agents, use it; guests, one all spaces see only when it's marked for
 *   them. Someone from outside never reads one, nor does an agent answering
 *   them. A name is used once in a space.
 * - **What agents see:** each turn's system text lists the name and purpose
 *   of each skill the agent has in that conversation (the app's, and those
 *   everyone there sees, by name, so the prompt cache holds until one changes), and
 *   `read_skill { name, file? }` reads one when a task calls for it. An
 *   agent definition may name the skills it gets (`skills: ["planning"]`);
 *   without it, all of them.
 *
 * Built on chat's extension points (a `context` and a tool it offers), so
 * chat pays nothing without it.
 *
 * ```ts
 * features: [models, chat, ...access, skills, app]
 * ```
 */
import { failure, type Feature } from "../../runtime/mod.ts";
import { problems } from "./lib/check.ts";
import { reshapes } from "./lib/seen.ts";
import { appSkills } from "./lib/skills.ts";

export default {
  requires: ["chat"],
  reshapes,
  // Its records change through its Actions, never written directly from outside.
  guard: (_actor, { collection, access, direct }) => {
    if (direct && access === "write" && ["skill", "skillFile"].includes(collection)) {
      throw failure("forbidden", `"${collection}" changes through the skills feature's Actions.`, {
        public: true,
      });
    }
    return undefined;
  },
  // The app's skills are what a SKILL.md could say, so a mistake stops the runtime from starting.
  check(merged) {
    for (const [name, declared] of Object.entries(appSkills(merged))) {
      const files = Object.entries(declared.files ?? {}).map(([path, text]) => ({ path, text }));
      const wrong = typeof declared.description !== "string" ||
          typeof declared.instructions !== "string" ||
          files.some((f) => typeof f.text !== "string")
        ? { shape: "it needs a description and instructions, and its files are text" }
        : problems({ name, ...declared, files });
      const [problem] = Object.values(wrong);
      if (problem) throw new Error(`Skill "${name}": ${problem}`);
    }
  },
} satisfies Partial<Feature>;
