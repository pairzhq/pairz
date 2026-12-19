/**
 * A turn's tools when they're many (lib/tool-search.ts): past `toolSearch.above`, it's offered
 * those marked `always`, `search_tools` and `call_tool`, the same list and words every step; a
 * tool found and called through `call_tool` is the call itself, run as the turn runs any (its
 * ask for a yes, its run again on the yes, its step). On memory and PGlite.
 */
import { assert, assertEquals } from "@std/assert";
import { type Actor, createRuntime, defineFeature, type Store } from "../../../runtime/mod.ts";
import { memoryStore } from "../../../stores/memory/mod.ts";
import { postgresStore } from "../../../stores/sql/postgres/mod.ts";
import models, { type LlmAdapter, type LlmMessage, type LlmRequest } from "../../models/mod.ts";
import { type Approval, ask, chat, type Message, type Step, tool } from "../mod.ts";
import { spaces } from "../../spaces/mod.ts";
import { identity } from "../../identity/mod.ts";
import { contacts } from "../../contacts/mod.ts";
import { test } from "../../../testing/mod.ts";

const ana: Actor = { kind: "person", id: "ana" };
const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

const stores: Record<string, () => Store | Promise<Store>> = {
  memory: () => memoryStore(),
  pglite: () => postgresStore({ url: ":memory:" }),
};

const filler = (what: string) =>
  tool({ description: `Lists the ${what}.`, run: () => Promise.resolve(`no ${what}`) });

for (const [store, make] of Object.entries(stores)) {
  test(`${store}: past the threshold, call_tool runs a tool found as the turn runs it, its yes and all`, async () => {
    const sent: LlmRequest[] = [];
    const runs: string[] = [];
    // "find": it searches; "launch": it calls launch through call_tool; told, it says so.
    const script: LlmAdapter = {
      async *generate(request) {
        sent.push(request);
        const last = request.messages.at(-1)!;
        if (last.role === "tool") {
          const results = request.messages.slice(
            request.messages.findLastIndex((m) => m.role === "assistant") + 1,
          );
          yield { type: "text", text: `tool said: ${results.map(text).join(" | ")}` };
        } else if (/find$/.test(text(last))) {
          yield {
            type: "tool_call",
            call: { id: `c${sent.length}`, name: "search_tools", input: { query: "rocket" } },
          };
        } else if (/launch$/.test(text(last))) {
          yield {
            type: "tool_call",
            call: { id: `c${sent.length}`, name: "call_tool", input: { name: "launch" } },
          };
        } else yield { type: "text", text: "ok" };
      },
    };
    const app = defineFeature({
      name: "app",
      resources: {
        provider: { s: { adapter: "s" } },
        chat: { toolSearch: { above: 2 } },
        agents: {
          north: {
            instructions: "n",
            model: "s/north",
            default: true,
            tools: ["launch", "check", "list_moons", "list_planets"],
          },
        },
        tools: {
          launch: tool({
            description: "Launches the rocket, once Ana says yes.",
            run: async (_input, ctx) => {
              runs.push(ctx.callId);
              const said = await ask(ctx, {
                owner: "ana",
                for: "ana",
                agent: ctx.agent,
                thread: ctx.thread,
                ...(ctx.in ? { in: ctx.in } : {}),
                work: "launch",
                on: "rocket",
                detail: "the rocket",
                answers: ["once", "deny"],
                doing: "launch the rocket",
                question: "May I launch the rocket?",
              });
              return said === true ? "launched" : said;
            },
          }),
          check: tool({
            description: "Checks the weather.",
            always: true,
            run: () => Promise.resolve("clear"),
          }),
          list_moons: filler("moons"),
          list_planets: filler("planets"),
        },
      },
      adapters: { llm: { s: script } },
    });
    const rt = await createRuntime({
      store: await make(),
      features: [models, chat, spaces, identity, contacts, app],
    });
    try {
      const { space } = await rt.call<{ space: string }>("space.personal", {}, { actor: ana });
      const say = async (said: string) => {
        const { thread } = await rt.call<{ thread: string }>(
          "chat.send",
          { text: said, in: space },
          {
            actor: ana,
          },
        );
        await rt.idle();
        return thread;
      };
      const history = (thread: string) =>
        rt.query<Message[]>("message.history", { thread }, { actor: ana });

      // Found by what it does, with its schema; offered: the one always, and the two.
      await say("find");
      assertEquals(sent[0].tools?.map((t) => t.name), ["check", "search_tools", "call_tool"]);
      const found = sent[1].messages.filter((m) => m.role === "tool").map(text).join("");
      const hits = JSON.parse(found) as { name: string; input: unknown }[];
      assertEquals(hits[0].name, "launch");
      assert(hits[0].input && typeof hits[0].input === "object");

      // Called through call_tool: it asks as itself, and runs again on the yes.
      sent.length = 0;
      const thread = await say("launch");
      const [asked] = await rt.query<Approval[]>("approval.pending", {}, { actor: ana });
      assertEquals([asked.work, asked.doing], ["launch", "launch the rocket"]);
      assert(asked.call?.endsWith(":0:0"), asked.call);
      await rt.call("chat.approve", { approval: asked._id, answer: "once" }, { actor: ana });
      await rt.idle();
      assertEquals(runs, [asked.call, `${asked.call}:again`]);
      const again = (await history(thread)).find((m) =>
        (m.toolCalls as Step[] | undefined)?.some((c) => c.id.endsWith(":again"))
      )!;
      assertEquals((again.toolCalls as Step[])[0].output, "launched");
      const words = (await history(thread)).filter((m) => m.from === "north" && !m.private);
      assertEquals(words.at(-1)?.text, "tool said: launched");
      // Every step of the turn had the same tools, in the same words: the cache holds.
      assert(sent.length >= 2);
      for (const request of sent) assertEquals(request.tools, sent[0].tools);
    } finally {
      await rt.close();
    }
  });
}
