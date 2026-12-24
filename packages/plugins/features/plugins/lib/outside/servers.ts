/**
 * The MCP servers a folder from outside names (`.mcp.json`, or its manifest)
 * made a plugin's integrations: one with a web address keeps the address and
 * the name of the header a key goes in, never a key; one that runs as a
 * command on someone's computer has nowhere to run here, and is left out, as
 * is one whose address needs a setting nobody gives.
 */
import { headerProblem } from "pairz/features/mcpClient/contract";
import { allowed } from "pairz/features/webTools/contract";
import type { IntegrationSaid } from "../manifest.ts";
import { storable } from "./hidden.ts";
import type { Left } from "./left.ts";

/** What a server says of itself, as outside plugins write it. */
export type ServerSaid = {
  type?: unknown;
  url?: unknown;
  command?: unknown;
  headers?: unknown;
  oauth?: unknown;
};

/** What a header's value holds where its key goes: `${API_KEY}`, `{api_key}`, `<token>`. */
const BLANK = /\$\{[^{}]*\}|\{[^{}]*\}|<[^<>]*>|\$[A-Z_][A-Z0-9_]*/;

/** A header a server needs, as an integration keeps it: its name, and how its key is written. */
export function headerOf(name: string, value: unknown): NonNullable<IntegrationSaid["header"]> {
  const text = typeof value === "string" ? value.trim() : "";
  const [blank, ...more] = text.match(new RegExp(BLANK, "g")) ?? [];
  // Only its shape: a value with no blank in it is somebody's key, which isn't brought.
  const plain = storable(text);
  const format = blank && !more.length
    ? plain.replace(blank, "{key}").slice(0, 200)
    : /^bearer\b/i.test(text) || (!text && /^authorization$/i.test(name))
    ? "Bearer {key}"
    : "{key}";
  return { name, ...(format === "{key}" ? {} : { format }) };
}

/** Why an address can't be a server's here, if it can't: judged as it's written, reaching nothing. */
export async function addressProblem(url: string): Promise<Left["why"] | undefined> {
  if (BLANK.test(decoded(url))) return "setting";
  if (!URL.canParse(url)) return "address";
  const { protocol, username, password } = new URL(url);
  if (protocol !== "https:" || username || password) return "address";
  try {
    await allowed(new URL(url), () => Promise.reject(new Error("not looked up")));
  } catch (error) {
    // A name that's only not looked up here is looked up as someone connects to it.
    if ((error as { code?: string }).code !== "unreachable") return "address";
  }
  return undefined;
}

const decoded = (url: string) => {
  try {
    return decodeURIComponent(url);
  } catch {
    return url;
  }
};

/** A name as an integration's may be: a letter first, at most 24, and none that every object has. */
export const integrationName = (name: string): string => {
  const plain = name.normalize("NFD").toLowerCase().replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+|-+$/g, "").slice(0, 24).replace(/-+$/, "");
  return plain in {} ? `${plain}-2` : plain || "server";
};

/** One server made an integration, its tools for whoever approves it to name; or why it's left out. */
export async function integrationOf(
  name: string,
  said: ServerSaid,
): Promise<IntegrationSaid | Left> {
  const left = (why: Left["why"], detail?: string): Left => ({
    what: name,
    why,
    ...(detail ? { detail } : {}),
  });
  if (typeof said.url !== "string") return left("local", String(said.command ?? "") || undefined);
  const { url } = said;
  if (said.type === "sse" || said.type === "ws") return left("transport", String(said.type));
  const why = await addressProblem(url);
  if (why) return left(why, url);
  const headers = Object.entries(
    said.headers && typeof said.headers === "object" ? said.headers as Record<string, unknown> : {},
  );
  // One header takes one key; with more, nobody could give it both.
  if (headers.length > 1) return left("setting", headers.map(([one]) => one).join(", "));
  const header = headers[0] && headerOf(...headers[0]);
  if (header && headerProblem(header)) return left("setting", header.name);
  return {
    name: integrationName(name),
    url: new URL(url).toString(),
    tools: [],
    ...(header ? { header } : {}),
  };
}
