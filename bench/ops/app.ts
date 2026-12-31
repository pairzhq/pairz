/**
 * The app the operation budgets run: the features a full app lists (models and
 * their ledger, chat with history and memory, spaces and accounts, skills,
 * routines, computers, web tools, the developer API, WhatsApp and push), on
 * the offline models, with three agents of its own:
 *
 * - `assistant` answers (`fake/echo`, in one chunk);
 * - `worker`, asked to "work", rolls a die `STEPS` times before it answers;
 * - `scribe` writes its answer a word at a time.
 *
 * Ana, a person, talks to them in her Personal space.
 */
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Runtime,
  type Store,
} from "../../runtime/mod.ts";
import { memoryStore } from "../../stores/memory/mod.ts";
import { fake, type LlmAdapter, type LlmMessage, models } from "../../features/models/mod.ts";
import { chat, tool } from "../../features/chat/mod.ts";
import { history } from "../../features/history/mod.ts";
import { memory } from "../../features/memory/mod.ts";
import { routines } from "../../features/routines/mod.ts";
import { skills } from "../../features/skills/mod.ts";
import { webTools } from "../../features/webTools/mod.ts";
import { spaces } from "../../features/spaces/mod.ts";
import { identity } from "../../features/identity/mod.ts";
import { contacts } from "../../features/contacts/mod.ts";
import { accounts } from "../../features/accounts/mod.ts";
import { usage } from "../../features/usage/mod.ts";
import { computers } from "../../features/computers/mod.ts";
import { api } from "../../features/api/mod.ts";
import { push } from "../../features/push/mod.ts";
import { whatsapp } from "../../features/whatsapp/mod.ts";
import { testWho } from "../../testing/mod.ts";

/** How many steps the worker takes. */
export const STEPS = 20;

const echo = fake();
const said = (m: LlmMessage) => ("text" in m ? m.text ?? "" : "");
const script: LlmAdapter = {
  async *generate(request) {
    const { messages, connection } = request;
    const asked = messages.findLastIndex((m) => m.role === "user");
    if (connection.model === "worker" && said(messages[asked]).includes("work")) {
      const done = messages.slice(asked).filter((m) => m.role === "tool").length;
      yield done < STEPS
        ? { type: "tool_call", call: { id: `roll${done}`, name: "roll_dice", input: {} } }
        : { type: "text", text: `done after ${done} rolls` };
      return;
    }
    if (connection.model === "scribe") {
      for (let i = 0; i < 20; i++) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        yield { type: "text", text: "word " };
      }
      return;
    }
    yield* echo.generate(request);
  },
};

const app = defineFeature({
  name: "app",
  adapters: { llm: { script } },
  resources: {
    shared: { thread: {}, message: {}, memory: {}, file: {}, live: {} },
    provider: { script: { adapter: "script" } },
    model: { cheap: "fake/echo" },
    history: { summarizer: "cheap" },
    memory: { embedder: "hash/words" },
    agents: {
      assistant: { instructions: "Help.", model: "script/assistant", default: true },
      worker: { instructions: "Work.", model: "script/worker", tools: ["roll_dice"] },
      scribe: { instructions: "Write.", model: "script/scribe" },
    },
    tools: { roll_dice: tool({ description: "Roll a die.", run: () => 4 }) },
  },
});

export const ana: Actor = { kind: "person", id: "ana" };

/**
 * The app, started, with Ana's Personal space and its agents in it; `more`: features beside;
 * `store`: where it keeps things.
 */
export async function start(
  more: Parameters<typeof createRuntime>[0]["features"] = [],
  store: Store | Promise<Store> = memoryStore(),
) {
  const runtime = await createRuntime({
    store: await store,
    features: [
      models,
      usage,
      chat,
      history,
      memory,
      spaces,
      identity,
      contacts,
      accounts,
      skills,
      routines,
      computers,
      webTools,
      api,
      whatsapp,
      push,
      testWho,
      app,
      ...more,
    ],
  });
  const { space } = await runtime.call<{ space: string }>("space.personal", {}, { actor: ana });
  for (const id of ["assistant", "worker", "scribe"]) {
    await runtime.call("member.set", { space, member: { kind: "agent", id }, role: "editor" }, {
      actor: ana,
    });
  }
  return { runtime, space };
}

/** What a request cost: executor→owner calls (each one checked by the owner) and jobs. */
export async function cost(runtime: Runtime, request: () => Promise<unknown>) {
  await runtime.idle();
  const before = runtime.stats();
  await request();
  await runtime.idle();
  const after = runtime.stats();
  return { calls: after.calls - before.calls, jobs: after.jobs - before.jobs };
}
