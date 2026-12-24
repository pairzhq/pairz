/**
 * Price rules: what plugins charge, as data the runtime applies to each
 * event as it's saved (runtime/prices.ts, which says how). Only an install
 * writes them, as its own grant (`plugins`), once what it brings has been
 * checked: no Action here does, nor may any feature's as whoever called it.
 * Each says what a use costs too, so only the system reads them.
 */
import { defineCollection } from "../../../runtime/mod.ts";

export default defineCollection({
  prices: "plugins",
  schema: {
    type: "object",
    properties: {
      // The plugin it came with, the install that brought it, and its space (none: the whole org).
      plugin: { type: "string" },
      install: { type: "string" },
      space: { type: "string" },
      // Its place in the plugin's list, and when the install was made: who goes first.
      order: { type: "number" },
      installedAt: { type: "string" },
      // Which events, by type and by their data; or which of what they used.
      on: { type: ["string", "array"], items: { type: "string" } },
      where: { type: "object", additionalProperties: true },
      use: { type: "object", additionalProperties: true },
      // Charged one time for each value of this field of the event's data.
      once: { type: "string" },
      // The type of the entry it adds.
      type: { type: "string" },
      // Formulas: a number, a field (`$doc.fields.pages`), or a sum or product of those.
      cost: {},
      price: {},
      // The most one price may be.
      max: { type: "number", minimum: 0 },
    },
    required: ["plugin", "install", "order", "installedAt"],
    additionalProperties: false,
  },
});
