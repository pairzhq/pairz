/**
 * The header a pasted key goes in, for servers that don't take it as
 * `Authorization: Bearer`: its name and format are the catalog entry's, and
 * the key is the connection's, sealed; the two meet only as a request is
 * sent. A header the protocol or the connection itself uses is never one.
 */
import { failure } from "../../../runtime/mod.ts";
import type { McpHeader } from "../contract.ts";

const KEY = "{key}";

const TAKEN =
  /^(accept.*|connection|content-.*|cookie|expect|host|keep-alive|last-event-id|mcp-.*|origin|proxy-.*|referer|te|trailer|transfer-encoding|upgrade|user-agent)$/i;

/** What a header may hold: what's written on one line, in plain characters. */
const PLAIN = /^[\x21-\x7e]([\x20-\x7e]*[\x21-\x7e])?$/;

const invalid = (message: string) => failure("invalid", message, { public: true });

/** Why a key can't go in a header, if it can't. */
export function headerProblem({ name, format = KEY }: McpHeader): string | undefined {
  if (!/^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,100}$/.test(name) || TAKEN.test(name)) {
    return `A key can't go in a header called "${name}".`;
  }
  if (format.split(KEY).length !== 2 || !PLAIN.test(format)) {
    return `A header's format says where the key goes, once: "Token ${KEY}".`;
  }
  return undefined;
}

/** The header as an entry keeps it; refused when it can't be one. */
export function headerSaid(header: McpHeader): McpHeader {
  const problem = headerProblem(header);
  if (problem) throw invalid(problem);
  const { name, format } = header;
  return format === undefined || format === KEY ? { name } : { name, format };
}

export const sameHeader = (one?: McpHeader, other?: McpHeader): boolean =>
  one?.name === other?.name && one?.format === other?.format;

/** A key as it was pasted, with nothing around it; refused, and never repeated, when it can't be one. */
export function keyOf(token: string | undefined): string | undefined {
  const key = token?.trim();
  if (key && !PLAIN.test(key)) {
    throw invalid("That key has characters no key has: copy it again.");
  }
  return key;
}

/** The header a request carries its key, or its sign-in's token, in. */
export const carried = (token: string, header?: McpHeader): [name: string, value: string] =>
  header
    ? [header.name, (header.format ?? KEY).replace(KEY, () => token)]
    : ["authorization", `Bearer ${token}`];
