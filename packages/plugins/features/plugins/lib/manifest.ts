/**
 * `plugin.json`: what a plugin installs and what it charges, as its JSON
 * Schema says it, the one place the format is written: the types here, what
 * `check` reports and what the guide lists all come from it. What a board,
 * a routine or a skill may hold is its own Action's to say (`check` asks
 * each Action's input too), so the two never disagree.
 */
import type { Formula, Infer, JSONSchema } from "pairz";

/** Names that end up in ids: lowercase words joined by dashes. */
const NAME = { type: "string", pattern: "^[a-z0-9]+(-[a-z0-9]+)*$", maxLength: 64 } as const;
const NAMES = { type: "array", items: NAME, maxItems: 50 } as const;
const TEXT = { type: "string", minLength: 1, maxLength: 500 } as const;
/** An event type, or several. */
const EVENTS = {
  anyOf: [TEXT, { type: "array", items: TEXT, minItems: 1, maxItems: 20 }],
} as const;

export const MANIFEST = {
  type: "object",
  properties: {
    /** The format's version: this one. */
    format: { const: 1 },
    /** What it's called by, everywhere and for good: `reviews`. */
    name: NAME,
    version: { type: "string", pattern: "^\\d+\\.\\d+\\.\\d+(-[0-9A-Za-z.-]+)?$", maxLength: 40 },
    /** What people read. */
    title: { type: "string", minLength: 1, maxLength: 80 },
    description: TEXT,
    /** An emoji it's shown with. */
    icon: { type: "string", maxLength: 16 },
    /** Who makes it. */
    maker: { type: "string", minLength: 1, maxLength: 80 },
    /** Where it may be installed: in one space, in the whole org. */
    where: { type: "array", items: { enum: ["space", "org"] }, minItems: 1, maxItems: 2 },
    /** Each a folder, `skills/<name>/SKILL.md`. */
    skills: NAMES,
    /** Each a file, `agents/<name>.md`. */
    agents: NAMES,
    /** Agents the app has already, which join the space. */
    uses: { type: "array", items: { type: "string", pattern: "^[\\w-]+$" }, maxItems: 50 },
    /** Outside MCP servers: never a key, which each person or the space's manager gives. */
    integrations: {
      type: "array",
      maxItems: 20,
      items: {
        type: "object",
        properties: {
          name: { type: "string", pattern: "^[a-z][a-z0-9-]{0,23}$" },
          url: { type: "string", minLength: 1, maxLength: 2000 },
          /** The tools it needs, by the server's names. */
          tools: { type: "array", items: TEXT, maxItems: 500 },
          /** Who signs in: each person (the default), one account for the space, or nobody. */
          mode: { enum: ["each", "space", "none"] },
          /** Where a key goes, for one that takes it otherwise than as `Authorization: Bearer`. */
          header: {
            type: "object",
            properties: {
              name: { type: "string", minLength: 1, maxLength: 100 },
              format: { type: "string", maxLength: 200 },
            },
            required: ["name"],
            additionalProperties: false,
          },
        },
        required: ["name", "url", "tools"],
        additionalProperties: false,
      },
    },
    boards: {
      type: "array",
      maxItems: 20,
      items: {
        type: "object",
        properties: {
          /** What the plugin calls it: `{{board.<key>}}` is its id. */
          key: NAME,
          name: TEXT,
          description: { type: "string" },
          columns: { type: "array", items: { type: "string" }, minItems: 1 },
          fields: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: TEXT,
                type: { enum: ["text", "number", "date", "choice", "checkbox", "link"] },
                required: { type: "boolean" },
                /** A choice's. */
                options: { type: "array", items: TEXT, minItems: 1 },
              },
              required: ["name", "type"],
              additionalProperties: false,
            },
          },
        },
        required: ["key", "name", "columns"],
        additionalProperties: false,
      },
    },
    /** As `routine.create` takes them, naming agents and routines as the plugin does. */
    routines: {
      type: "array",
      maxItems: 20,
      items: {
        type: "object",
        properties: {
          /** What the plugin calls it; its name made one, unless it says. */
          key: NAME,
          name: TEXT,
          schedule: { type: "object" },
          /** One of its agents, or of those it uses, and what to send it. */
          agent: TEXT,
          text: { type: "string", minLength: 1 },
          /** Or a tool to call, with its input. */
          tool: {
            type: "object",
            properties: { name: TEXT, input: { type: "object" } },
            required: ["name"],
            additionalProperties: false,
          },
          /** Or another of its routines to run, by its key. */
          routine: TEXT,
          post: { type: "string" },
          /** With one chat for each document that starts it: the field that tells them apart. */
          chatKey: TEXT,
          chatName: { type: "string" },
        },
        required: ["name", "schedule"],
        additionalProperties: false,
      },
    },
    /** The agent to talk to first. */
    answers: TEXT,
    /** What to do first, in words for whoever installed it. */
    start: { type: "string", minLength: 1, maxLength: 2000 },
    prices: {
      type: "array",
      maxItems: 50,
      items: {
        type: "object",
        properties: {
          name: NAME,
          /** What people read of it, before they install: "A finished review". */
          title: { type: "string", minLength: 1, maxLength: 80 },
          /** Which events, and which of them by their data. */
          on: EVENTS,
          where: { type: "object" },
          /** Which entries of the event's usage, priced one by one. */
          use: { type: "object" },
          /** Charged one time for each value of this field of the event's data. */
          once: { type: "string", pattern: "^[\\w-]+(\\.[\\w-]+)*$", maxLength: 200 },
          /** The entry's type, for a rule that adds one. */
          type: NAME,
          /** What it costs the business, and what it takes from the credits (see formula.ts). */
          cost: {},
          price: {},
          /** The most one price may be. */
          max: { type: "number", minimum: 0 },
        },
        required: ["name"],
        additionalProperties: false,
      },
    },
  },
  required: ["format", "name", "version", "title", "where"],
  additionalProperties: false,
} as const satisfies JSONSchema;

export type { Formula };

type Said = Infer<typeof MANIFEST>;
type Rule = NonNullable<Said["prices"]>[number];

/** What `plugin.json` says. */
export type Manifest = Omit<Said, "prices"> & { prices?: PriceSaid[] };
export type PriceSaid = Omit<Rule, "cost" | "price"> & { cost?: Formula; price?: Formula };
export type BoardSaid = NonNullable<Said["boards"]>[number];
export type RoutineSaid = NonNullable<Said["routines"]>[number];
export type IntegrationSaid = NonNullable<Said["integrations"]>[number];
