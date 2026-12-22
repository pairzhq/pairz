/**
 * Serves features/mcpClient/tests/fixtures/plainMcp.ts: an MCP server with no
 * OAuth, for trying connected tools by hand (a preview, two test accounts).
 * Node 24 or Deno: `node scripts/plain-mcp-server.ts [port]` or
 * `deno run -A scripts/plain-mcp-server.ts [port]` (8790 unless said).
 * Connect it at http://127.0.0.1:<port>/mcp (the app needs `loopback`), or
 * behind an https link; paste any key as its token to tell callers apart.
 */
import { createServer } from "node:http";
import { Buffer } from "node:buffer";
import process from "node:process";
import { plainMcp } from "../features/mcpClient/tests/fixtures/plainMcp.ts";

const port = Number(process.argv[2] ?? 8790);
const { handle, calls } = plainMcp();

createServer(async (req, res) => {
  const chunks: Uint8Array[] = [];
  for await (const chunk of req) chunks.push(chunk as Uint8Array);
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(name, value);
  }
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const before = calls.length;
  const answer = await handle(
    new Request(`http://${req.headers.host ?? "localhost"}${req.url}`, {
      method: req.method,
      headers,
      body: req.method === "GET" || req.method === "HEAD" ? undefined : body,
    }),
  );
  res.writeHead(answer.status, Object.fromEntries(answer.headers));
  res.end(Buffer.from(await answer.arrayBuffer()));
  for (const { tool, key } of calls.slice(before)) {
    console.log(`${new Date().toISOString()} ${tool} key=${key ?? "-"}`);
  }
}).listen(port, () => console.log(`plain MCP server on http://127.0.0.1:${port}/mcp`));
