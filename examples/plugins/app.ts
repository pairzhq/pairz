/**
 * An app that offers a plugin: `reviews/`, a folder with a skill, two
 * agents, a board and a routine, installed in a space with one Action. The
 * app says only what it has (team for agents, boards, skills, routines) and
 * which plugins it offers; nothing here is about this plugin in particular.
 */
import { defineFeature, type Feature } from "pairz";
import { chat } from "pairz/features/chat";
import { contacts } from "pairz/features/contacts";
import { identity } from "pairz/features/identity";
import { models } from "pairz/features/models";
import { routines } from "pairz/features/routines";
import { skills } from "pairz/features/skills";
import { spaces } from "pairz/features/spaces";
import { plugins } from "@pairz/plugins";
import { readPlugin } from "@pairz/plugins/folder";
import { team } from "@pairz/team";
import { boards } from "@pairz/work";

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
  boards,
  plugins,
];
