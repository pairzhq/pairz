/**
 * An app that offers a plugin: `reviews/`, a folder with a skill, two
 * agents, a workflow and a routine, installed in a space with one Action. The
 * app says only what it has (team for agents, workflows, skills, routines) and
 * which plugins it offers; nothing here is about this plugin in particular.
 */
import { defineFeature, type Feature } from "../../runtime/mod.ts";
import { chat } from "../../features/chat/mod.ts";
import { contacts } from "../../features/contacts/mod.ts";
import { identity } from "../../features/identity/mod.ts";
import { models } from "../../features/models/mod.ts";
import { routines } from "../../features/routines/mod.ts";
import { skills } from "../../features/skills/mod.ts";
import { spaces } from "../../features/spaces/mod.ts";
import { plugins } from "../../packages/plugins/mod.ts";
import { readPlugin } from "../../packages/plugins/folder.ts";
import { team } from "../../packages/team/mod.ts";
import { workflows } from "../../packages/work/mod.ts";

export const reviews = await readPlugin(new URL("./reviews/", import.meta.url));

export const app: Feature = defineFeature({
  name: "app",
  resources: {
    shared: { thread: {}, message: {} },
    agents: {
      assistant: { name: "Assistant", instructions: "Help.", model: "fake/echo", default: true },
    },
    plugins: { reviews },
  },
});

export const features: Feature[] = [
  models,
  chat,
  spaces,
  identity,
  contacts,
  skills,
  routines,
  team,
  workflows,
  plugins,
];
