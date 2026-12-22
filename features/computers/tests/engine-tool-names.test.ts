/**
 * Repro tests for "Error: No such tool available: <short_name>" on plan engines.
 *
 * Our MCP server (`mcp.ts`, named `pairz`) registers and serves bare tool names
 * (`terminal`, `start_job`, `send_message`, …), while plan CLIs expose them to
 * their models with an engine-specific prefix:
 *   - Claude Code / Codex: `mcp__pairz__<tool>`
 *   - Antigravity: `mcp_pairz_<tool>`
 *   - Grok Build: `pairz__<tool>`
 *   - Cursor: `CallDynamicTool({ namespace: "pairz", toolName: "<tool>" })` (bare)
 *
 * On a fresh session (after restart, idle eviction, Stop, or history compaction),
 * `engine.ts` replays prior turns as `[you called <short_name> …]`, passes
 * compacted step lines as `s<id>+<n>|<short_name>(…) → …`, and sends instructions
 * with no prefix note on claude/codex/grok. In 339 real Claude Code sessions on
 * the cloud computer, 41% failed on their first tool call with
 * `Error: No such tool available: <short_name>` (vs 0% on brand-new sessions
 * with no replay/summary). Claude Code rejects bare names locally before calling
 * our MCP server, so accepting bare names in `mcp.ts` (which it already does)
 * cannot fix the bug.
 */
import { assert, assertEquals, assertStringIncludes } from "@std/assert";
import type { LlmMessage, LlmRequest, LlmTool } from "../../models/contract.ts";
import type { EngineEvent, EngineName } from "../lib/engines.ts";
import type { PromptInput } from "../lib/workloads.ts";
import engineAdapter from "../adapters/llm/engine.ts";
import { ENGINES } from "../lib/program/agents/engines.ts";
import { createMcp } from "../lib/program/agents/mcp.ts";
import { test } from "../../../testing/mod.ts";

const TOOLS: LlmTool[] = [
  {
    name: "terminal",
    description: "Runs a command. For long commands, use start_job instead.",
    input: { type: "object", properties: { command: { type: "string" } } },
  },
  {
    name: "start_job",
    description: "Starts a background job. Read its output with job_logs.",
    input: { type: "object", properties: { command: { type: "string" } } },
  },
  {
    name: "send_message",
    description: "Sends a message to another agent or person.",
    input: { type: "object", properties: { text: { type: "string" } } },
  },
];

/** Runs one fresh-session step through `engineAdapter` and returns what was sent to `computer.engine`. */
async function askFresh(
  engine: EngineName,
  messages: LlmMessage[],
  instructions = "Use `terminal`, `start_job`, and `send_message` to do the work.",
): Promise<PromptInput> {
  let captured: PromptInput | undefined;
  const request: LlmRequest = {
    connection: {
      model: "test-model",
      call: <T>(action: string, input?: unknown): Promise<T> => {
        if (action !== "computer.engine") {
          throw new Error(`Unexpected action: ${action}`);
        }
        captured = input as PromptInput;
        async function* stream(): AsyncGenerator<EngineEvent> {
          yield { type: "computer", computer: "comp-1" };
          yield { i: 0, type: "session", session: "sess-1" };
          yield { i: 1, type: "done", stopReason: "end_turn" };
        }
        return Promise.resolve(stream() as T);
      },
    },
    options: { engine },
    instructions,
    tools: TOOLS,
    messages,
  };
  for await (const _chunk of engineAdapter.generate(request)) {
    // consume stream
  }
  assert(captured, "expected computer.engine to be called");
  return captured;
}

const promptText = (asked: PromptInput): string =>
  (asked.prompt as { type?: string; text?: string }[])
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("\n");

test("fresh session on prefixed engines replays prior tool calls with the engine's MCP prefix", async () => {
  const history: LlmMessage[] = [
    { role: "user", text: "Check git status and tell east." },
    {
      role: "assistant",
      text: "",
      toolCalls: [
        { id: "call_1", name: "terminal", input: { command: "git status" } },
        { id: "call_2", name: "send_message", input: { text: "ready" } },
      ],
    },
    { role: "tool", toolCallId: "call_1", text: "clean" },
    { role: "tool", toolCallId: "call_2", text: "sent" },
    { role: "assistant", text: "Done." },
    { role: "user", text: "Now start the build job." },
  ];

  // Control: Cursor calls MCP tools via CallDynamicTool({ namespace: "pairz", toolName: "<bare>" }).
  const cursor = await askFresh("cursor", history);
  assertStringIncludes(promptText(cursor), "[you called terminal (call_1)");
  assertStringIncludes(promptText(cursor), "[you called send_message (call_2)");

  // Prefixed engines must replay prior calls with the name their CLI actually exposes to the model.
  const expected: [EngineName, string][] = [
    ["claude", "mcp__pairz__"],
    ["codex", "mcp__pairz__"],
    ["antigravity", "mcp_pairz_"],
    ["grok", "pairz__"],
  ];
  const failures: string[] = [];
  for (const [engine, prefix] of expected) {
    const asked = await askFresh(engine, history);
    const text = promptText(asked);
    if (!text.includes(`[you called ${prefix}terminal (call_1)`)) {
      failures.push(`${engine}: missing [you called ${prefix}terminal (call_1)`);
    }
    if (!text.includes(`[you called ${prefix}send_message (call_2)`)) {
      failures.push(`${engine}: missing [you called ${prefix}send_message (call_2)`);
    }
    if (text.includes("[you called terminal (call_1)")) {
      failures.push(`${engine}: still emits bare [you called terminal (call_1)`);
    }
  }
  assertEquals(
    failures,
    [],
    "prefixed engines should replay prior tool calls with their MCP prefix",
  );
});

test("fresh session on prefixed engines rewrites compacted step lines (s<id>+<n>|<tool>(...)) with the engine's MCP prefix", async () => {
  const compacted: LlmMessage[] = [
    {
      role: "user",
      text: "Earlier in this conversation, summarized, oldest first. Each line is id+n|text.\n" +
        "<chat>\n" +
        "0+1|ana: check the repo\n" +
        's3207+1|terminal({"command":"pwd"}) → /app\n' +
        's3208+1|start_job({"command":"deno test"}) → job-1\n' +
        "1+1|north: running\n" +
        "</chat>",
    },
    { role: "user", text: "Start the release prep job and notify east." },
  ];

  const expected: [EngineName, string][] = [
    ["claude", "mcp__pairz__"],
    ["codex", "mcp__pairz__"],
    ["antigravity", "mcp_pairz_"],
    ["grok", "pairz__"],
  ];
  const failures: string[] = [];
  for (const [engine, prefix] of expected) {
    const asked = await askFresh(engine, compacted);
    const text = promptText(asked);
    if (!text.includes(`s3207+1|${prefix}terminal(`)) {
      failures.push(`${engine}: missing s3207+1|${prefix}terminal(`);
    }
    if (!text.includes(`s3208+1|${prefix}start_job(`)) {
      failures.push(`${engine}: missing s3208+1|${prefix}start_job(`);
    }
  }
  assertEquals(
    failures,
    [],
    "prefixed engines should rewrite compacted step lines with their MCP prefix",
  );
});

test("prefixed engines tell the model their MCP tool prefix in instructions (as antigravity's LEAD does)", async () => {
  // Control: antigravity already carries LEAD naming mcp_pairz_.
  assertStringIncludes(ENGINES.antigravity.lead ?? "", "mcp_pairz_");

  const expected: [EngineName, string][] = [
    ["claude", "mcp__pairz__"],
    ["codex", "mcp__pairz__"],
    ["grok", "pairz__"],
  ];
  const failures: string[] = [];
  for (const [engine, prefix] of expected) {
    const asked = await askFresh(engine, [{ role: "user", text: "hi" }]);
    const effective = `${ENGINES[engine].lead ?? ""}\n${asked.instructions}`;
    if (!effective.includes(prefix)) {
      failures.push(`${engine}: neither ENGINES.${engine}.lead nor instructions mention ${prefix}`);
    }
  }
  assertEquals(failures, [], "prefixed engines should tell the model their MCP tool prefix");
});

test("mcp.ts already serves bare names; Claude Code's prefixing means a bare tool_use fails before reaching mcp.ts", async () => {
  const received: string[] = [];
  const mcp = createMcp();
  const endpoint = await mcp.open(
    TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.input })),
    (held) => {
      received.push(held.name);
      held.settle({ content: `ran ${held.name}` });
    },
  );
  try {
    const rpc = async (method: string, params?: unknown) => {
      const res = await fetch(endpoint.server.url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          accept: "application/json",
          Authorization: endpoint.server.headers[0].value,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      });
      return await res.json();
    };

    // 1. Our MCP server lists bare names under server name "pairz".
    assertEquals(endpoint.server.name, "pairz");
    const listed = await rpc("tools/list");
    const servedNames = listed.result.tools.map((t: { name: string }) => t.name);
    assertEquals(servedNames, ["terminal", "start_job", "send_message"]);

    // 2. Claude Code prefixes each MCP tool as `mcp__pairz__<name>` in its model registry.
    const claudeRegistry = new Map<string, string>(
      servedNames.map((bare: string) => [`mcp__${endpoint.server.name}__${bare}`, bare]),
    );

    // 3. When the model emits a bare name ("start_job"), Claude Code rejects it locally
    //    before ever sending tools/call to mcp.ts.
    const dispatchInClaude = async (modelToolName: string) => {
      const bare = claudeRegistry.get(modelToolName);
      if (!bare) {
        return {
          is_error: true,
          content:
            `<tool_use_error>Error: No such tool available: ${modelToolName}</tool_use_error>`,
        };
      }
      const res = await rpc("tools/call", { name: bare, arguments: { command: "echo hi" } });
      return { is_error: false, content: res.result.content[0].text };
    };

    const bareAttempt = await dispatchInClaude("start_job");
    assertEquals(bareAttempt.is_error, true);
    assertStringIncludes(bareAttempt.content, "Error: No such tool available: start_job");
    assertEquals(received, [], "mcp.ts never receives a bare tool_use rejected by Claude Code");

    // 4. When the model emits the prefixed name, Claude Code strips the prefix and mcp.ts runs it.
    const prefixedAttempt = await dispatchInClaude("mcp__pairz__start_job");
    assertEquals(prefixedAttempt.is_error, false);
    assertEquals(prefixedAttempt.content, "ran start_job");
    assertEquals(received, ["start_job"]);
  } finally {
    endpoint.close();
    await mcp.close();
  }
});
