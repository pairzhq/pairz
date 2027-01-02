/**
 * An app whose agents do as they're told, with an MCP server to use: a person
 * says "call <tool> <JSON>" (or "code <JavaScript>"; several, with "then") to
 * an agent, which calls it, and says what it heard. For what an agent may reach (outside.test.ts)
 * and what it asks first (asks.test.ts).
 */
import {
  type Actor,
  createRuntime,
  defineFeature,
  type Feature,
  type Resources,
  type Store,
} from "../../../../runtime/mod.ts";
import models, { type LlmAdapter, type LlmMessage } from "../../../models/mod.ts";
import { type Agent, type Approval, chat, type Message } from "../../../chat/mod.ts";
import { spaces } from "../../../spaces/mod.ts";
import { identity } from "../../../identity/mod.ts";
import { contacts } from "../../../contacts/mod.ts";
import { accounts } from "../../../accounts/mod.ts";
import { webTools } from "../../../webTools/mod.ts";
import { testWho } from "../../../../testing/mod.ts";
import { mcpClient, type McpConnected } from "../../mod.ts";
import { type PlainAnswers, plainMcp } from "./plainMcp.ts";
import { placed, works } from "../../../spaces/tests/placed.ts";

export const PLAIN = "http://localhost:9560/mcp";
export const person = (id: string): Actor => ({ kind: "person", id });
export const ana = person("ana");
export const bob = person("bob");

const text = (m: LlmMessage) => "text" in m ? m.text ?? "" : "";

/**
 * What a scripted agent does next, of what it was last told ("call a {} then call b {}"): the
 * next call it hasn't made (one run again after a yes is the same one), else what it heard.
 */
function next(messages: LlmMessage[]) {
  const at = messages.findLastIndex((m) => m.role === "user" && /\b(call|code) \S/.test(text(m)));
  const since = messages.slice(at + 1);
  const said = since.findLastIndex((m) => m.role === "assistant");
  // What came of its calls, and what others answered since: not what a call said as it waited,
  // nor the yes or no itself.
  const heard = since.filter((m) => m.role !== "assistant").map(text)
    .filter((said) => !/^(Waiting for|Sent to|<context|\w+: (Yes,|No:)) /.test(said));
  if (at < 0 || (said >= 0 && !since.some((m) => m.role === "tool"))) {
    return { says: `read: ${text(messages.at(-1)!)}` };
  }
  const steps = text(messages[at]).match(/\b(?:call|code) [\s\S]+$/)![0].split(" then ");
  const made = since.flatMap((m) => m.role === "assistant" ? m.toolCalls ?? [] : [])
    .filter((c) => !c.id.endsWith(":again")).length;
  const step = steps[made];
  if (!step) return { says: `heard: ${heard.join(" | ")}` };
  if (step.startsWith("code ")) return { name: "run_code", input: { code: step.slice(5) } };
  const [, name, input] = step.match(/^call (\S+)\s*([\s\S]*)$/)!;
  return { name, input: input ? JSON.parse(input) as Record<string, unknown> : {} };
}

/** The app: `agents` over its one default agent, north; `more` features beside chat's. */
export async function appWith(
  store: Store,
  { agents = {}, more = [], resources = {}, answers = {} }: {
    agents?: Record<string, Partial<Agent>>;
    more?: Feature[];
    resources?: Resources;
    answers?: PlainAnswers;
  } = {},
) {
  const plain = plainMcp(answers);
  /** What each agent was sent, by its latest prompt: its tools' names, and all its words. */
  const sent: Record<string, { tools: string[]; words: string }> = {};
  let moves = 0;
  const script: LlmAdapter = {
    async *generate({ connection, messages, tools, instructions }) {
      sent[connection.model] = {
        tools: (tools ?? []).map((t) => t.name).sort(),
        words: [instructions, ...messages.map(text)].join("\n"),
      };
      const move = next(messages);
      if (move.says !== undefined) yield { type: "text", text: move.says };
      else {
        yield {
          type: "tool_call",
          call: { id: `c${++moves}`, name: move.name!, input: move.input! },
        };
      }
    },
  };
  const rt = await createRuntime({
    store,
    fetch: ((input: string | URL | Request, init?: RequestInit) =>
      plain.handle(new Request(input, init))) as typeof fetch,
    features: [
      models,
      chat,
      spaces,
      placed,
      identity,
      contacts,
      accounts,
      webTools,
      mcpClient,
      ...more,
      testWho,
      defineFeature({
        name: "app",
        resources: {
          shared: { thread: {}, message: {} },
          provider: { script: { adapter: "script" } },
          mcpClient: { url: "https://app.pairz.test", key: "a-test-key", loopback: true },
          ...resources,
          agents: Object.fromEntries(
            Object.entries({ north: { default: true }, ...agents }).map(([name, agent]) => [name, {
              instructions: `You are ${name}.`,
              model: `script/${name}`,
              ...agent,
            }]),
          ),
        },
        adapters: { llm: { script } },
      }),
    ],
  });
  running.push(() => rt.close({ drain: 0 }));
  const launch = "launch";
  // Opened again on a store that has it all already (a runtime that closed, or crashed).
  const again = (await store.find("space", { _id: launch })).length > 0;
  await rt.call("org.join", { person: "ana", role: "owner" });
  await rt.call("org.join", { person: "bob" });
  if (!again) {
    await rt.call("space.create", { id: launch, name: "Launch" }, { actor: ana });
  }
  const seat = (space: string, id: string) => works(rt, id, space);
  for (const id of Object.keys(agents)) if (id !== "north") await seat(launch, id);
  await rt.call("member.set", { space: launch, member: bob, role: "editor" });
  const { space: personal } = await rt.call<{ space: string }>("space.personal", {}, {
    actor: ana,
  });
  const history = (thread: string, actor = ana) =>
    rt.query<Message[]>("message.history", { thread }, { actor });
  return {
    rt,
    plain,
    sent,
    launch,
    personal,
    seat,
    history,
    /** Installs the server in Launch (used as `mode` says; connected by Ana when each signs in). */
    install: async (name: string, more: Record<string, unknown> = {}, space = launch) => {
      const { server } = await rt.call<{ server: string }>("mcp.add", {
        url: PLAIN,
        name,
        space,
        tools: ["*"],
        mode: "none",
        ...more,
      }, { actor: ana });
      if (more.mode !== "each") return { server, connection: undefined };
      const { connection } = await rt.call<McpConnected>("mcp.connect", {
        server,
        token: `ana-${name}`,
      }, { actor: ana });
      return { server, connection };
    },
    /** Says `words` to `to`, and what it answered once nothing is left to run. */
    say: async (
      words: string,
      { to = "north", thread, actor = ana, in: space = launch }: {
        to?: string;
        thread?: string;
        actor?: Actor;
        in?: string;
      } = {},
    ) => {
      const said = await rt.call<{ thread: string }>("chat.send", {
        ...(thread ? { thread } : { in: space }),
        to: [to],
        text: words,
      }, { actor });
      await rt.idle();
      const answer = (await history(said.thread, actor)).findLast((m) =>
        m.from === to && !m.private && m.mode !== "await"
      );
      return { thread: said.thread, answer: answer?.text ?? "" };
    },
    pending: (actor = ana) => rt.query<Approval[]>("approval.pending", {}, { actor }),
    /** Answers what waits, as its owner. */
    answer: async (approval: Approval, answer: string, actor = ana) => {
      await rt.call("chat.approve", { approval: approval._id, answer }, { actor });
      await rt.idle();
    },
  };
}

const running: (() => Promise<void>)[] = [];

export type App = Awaited<ReturnType<typeof appWith>>;

/** Runs `fn`, closing every app made in it. */
export async function closing(fn: () => Promise<void>) {
  try {
    await fn();
  } finally {
    for (const close of running.splice(0)) await close();
  }
}
