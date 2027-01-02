/**
 * Agents people make, beside those the app declares (chat's `agents`
 * resource): a name to call it by (`_id`, as `@maya`), what it's shown as,
 * what it does, its instructions, model and tools. Its list (`in`, with the
 * access feature) says the spaces it works in: one, several, or all of them
 * (`*`). Who manages every space on it changes it; others meet it where it
 * works.
 *
 * One with the name of one of the app's agents says what's the org's of it:
 * where it works, when that isn't as the app has it, and what the org
 * changed (of its tools, only those added and taken away, `{ add, remove }`,
 * so tools the app adds later reach it). One people made can work `like` one
 * of the app's agents: it takes that one's model, where the app chooses
 * models (tiers).
 *
 * One from outside (`outside`: installed, made by someone its people don't
 * know) stays so for good: chat holds its work to less, and nothing here
 * takes the mark off.
 *
 * Its queries:
 *
 * - `known`: every agent the asker has met, each with where it works, to
 *   show them and to have one work somewhere else: the app's, and those
 *   people made that work in a space they reach (the rules say);
 * - `options`: what an agent can be made with: the app's tools and models.
 */
import { defineCollection, people } from "pairz";
import { type Agent, agentsOf, SEND, toolsOf } from "pairz/features/chat/contract";
import { definitionOf } from "../lib/definition.ts";

// Its fields' comments are `//`: a doc comment would be a description its schema never had.
interface AgentFields {
  // What it's shown as ("Maya"); its `_id` is what it's called by. One of the app's says it, and
  // what follows, only once the org changed it.
  name?: string;
  // What it does, for people and for other agents deciding whom to message.
  description?: string;
  instructions?: string;
  // `"provider/model"` or an alias (see the models feature). The org's version of one of the
  // app's has none of its own: the app's (and its tiers) choose.
  model?: string;
  effort?: string;
  // Names of `tools` resources it may call, and `send_message` to talk to others. The org's
  // version of one of the app's keeps what it changed of the app's: those it added and took away
  // (`{ add, remove }`); a whole list there, saved before rc.83, reads as the app's plus what it
  // has beyond them, and is kept as changes when it's next saved.
  tools?: string[] | { add?: string[]; remove?: string[] };
  // The integrations it may use, by their ids (mcpClient's); not said, all its person has.
  integrations?: string[];
  // It came from outside, and is held to less (chat's `Agent.outside`): said as it's made.
  outside?: boolean;
  // An emoji it's shown with.
  icon?: string;
  // The spaces it works in (spaces' lib/seen.ts): `["*"]`, all of them. None: nowhere, for now.
  in: string[];
  // One of the app's agents whose model it takes, where the app chooses models.
  like?: string;
  // Who made it: `person:ana`.
  by?: string;
  at: string;
  // Open: a document may hold other fields.
  [field: string]: unknown;
}

export default defineCollection<AgentFields>({
  queries: {
    known: {
      description: "Every agent the asker has met: the app's, and people's in spaces they reach",
      allow: people,
      run: async (agents, _, ctx) => {
        const declared = agentsOf(ctx);
        const [app, made] = await Promise.all([
          ctx.call<Record<string, Agent>>("agent.define", { names: Object.keys(declared) }),
          agents.find({}, { sort: { name: 1 } }) as Promise<AgentDoc[]>,
        ]);
        const known: Record<string, Agent> = {};
        for (const [name, agent] of Object.entries(declared)) {
          known[name] = { ...agent, ...app[name] };
        }
        for (const doc of made) {
          if (!declared[doc._id] && doc.name) known[doc._id] = definitionOf(ctx, doc);
        }
        return known;
      },
    },
    options: {
      description: "What an agent can be made with: the app's tools and models",
      allow: people,
      run: async (_, __, ctx) => {
        const tools = toolsOf(ctx);
        const declared = Object.values(
          (ctx.resources.agents ?? {}) as Record<string, { model: unknown }>,
        );
        const named = [
          ...new Set([
            ...declared.map((a) => a.model).filter((m): m is string => typeof m === "string"),
            ...Object.keys(ctx.resources.model ?? {}),
          ]),
        ];
        // Only those an agent can talk with (not a transcriber, an embedder).
        const models = (await Promise.all(
          named.map((model) =>
            ctx.call("models.check", { model, port: "llm" }).then(() => model, () => undefined)
          ),
        )).filter((model): model is string => model !== undefined);
        return {
          tools: [
            ...Object.entries(tools).map(([name, t]) => ({ name, description: t.description })),
            { name: SEND, description: "Message other agents and people, and wait for replies" },
          ],
          models,
        };
      },
    },
  },
});

export type AgentDoc = AgentFields & { _id: string };
