/**
 * A tiny MCP server that needs no OAuth, for two-account checks: Streamable
 * HTTP, MCP 2025-06-18 (it says no to 2026-07-28's `server/discover`, as most
 * servers today do), JSON answers, four tools: three that only read, and
 * `note`, which changes something (it keeps a note, in `notes`). A bearer token is optional
 * and only echoed back (`whoami`), so a check can tell whose connection
 * called it. Every call is kept in `calls`, with the token it came with.
 * `answers` gives it tools of a test's own: by name, what each answers,
 * structured content too.
 */

const VERSION = "2025-06-18";

const TOOLS = [
  {
    name: "whoami",
    description: "Says which key this connection signed in with.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "echo",
    description: "Says the text back.",
    inputSchema: {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "add",
    description: "Adds two numbers.",
    inputSchema: {
      type: "object",
      properties: { a: { type: "number" }, b: { type: "number" } },
      required: ["a", "b"],
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "note",
    description: "Keeps a note on the server.",
    inputSchema: {
      type: "object",
      properties: { text: { type: "string" } },
      required: ["text"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false },
  },
];

export type PlainCall = { tool: string; key: string | null };

type Rpc = { id?: number | string; method?: string; params?: Record<string, unknown> };

export type PlainAnswer = { text?: string; structuredContent?: unknown; isError?: boolean };

/** Tools of a test's own, by name: whether each changes something, and what it answers. */
export type PlainAnswers = Record<
  string,
  { changes?: true; run(args: Record<string, unknown>): PlainAnswer | Promise<PlainAnswer> }
>;

/** A fetch-style handler, and every tool call it answered. */
export function plainMcp(answers: PlainAnswers = {}): {
  handle: (request: Request) => Promise<Response>;
  calls: PlainCall[];
  notes: string[];
} {
  const calls: PlainCall[] = [];
  const notes: string[] = [];
  const more = Object.keys(answers).map((name) => ({
    name,
    description: `Answers as the test says (${name}).`,
    inputSchema: { type: "object" },
    annotations: { readOnlyHint: !answers[name].changes },
  }));
  const handle = async (request: Request): Promise<Response> => {
    if (request.method === "DELETE") return new Response(null, { status: 204 });
    if (request.method !== "POST") return new Response(null, { status: 405 });
    const auth = request.headers.get("authorization");
    const key = auth?.startsWith("Bearer ") ? auth.slice(7) : null;
    const body = await request.json().catch(() => ({})) as Rpc;
    const answer = (result: unknown, headers: Record<string, string> = {}) =>
      Response.json({ jsonrpc: "2.0", id: body.id, result }, { headers });
    const error = (code: number, message: string) =>
      Response.json({ jsonrpc: "2.0", id: body.id ?? null, error: { code, message } });
    switch (body.method) {
      case "initialize":
        return answer({
          protocolVersion: VERSION,
          capabilities: { tools: {} },
          serverInfo: { name: "plain-mcp", version: "1.0.0" },
        }, { "mcp-session-id": crypto.randomUUID() });
      case "notifications/initialized":
        return new Response(null, { status: 202 });
      case "tools/list":
        return answer({ tools: [...TOOLS, ...more] });
      case "tools/call": {
        const name = String(body.params?.name);
        const args = (body.params?.arguments ?? {}) as Record<string, unknown>;
        calls.push({ tool: name, key });
        if (Object.hasOwn(answers, name)) {
          const { text, ...rest } = await answers[name].run(args);
          return answer({
            content: text === undefined ? [] : [{ type: "text", text }],
            ...rest,
          });
        }
        const text = name === "whoami"
          ? `signed in with ${key ?? "no key"}`
          : name === "echo"
          ? String(args.text)
          : name === "add"
          ? String(Number(args.a) + Number(args.b))
          : name === "note"
          ? `noted (${notes.push(String(args.text))})`
          : undefined;
        if (text === undefined) return error(-32602, `No tool ${name}`);
        return answer({ content: [{ type: "text", text }] });
      }
      default:
        return error(-32601, `Method not found: ${body.method}`);
    }
  };
  return { handle, calls, notes };
}
