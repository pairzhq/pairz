/**
 * How an import reaches the web: https only, only the hosts it's for, never
 * a private or internal address (webTools' guard, as each integration's), each
 * redirect held to the same, within a time and a size. What it reads is
 * counted as it arrives and once it's unpacked, whatever its sender said it
 * would be, so nothing small on the way turns out large here.
 */
import { type Context, failure } from "pairz";
import { allowed, type Resolve } from "pairz/features/webTools/contract";

/** The `pluginImports` resource: importing plugins from outside, which an app turns on by saying it. */
export type PluginImports = {
  /** A token for GitHub's API, which lets more requests through; only public repositories are read. */
  github?: { token?: string };
  /** The MCP registry's address, if it isn't the official one. */
  registry?: string;
  /** How long one request may take (20 s). */
  timeout?: number;
  /** Hosts whose addresses are looked up some other way (tests). */
  resolve?: Resolve;
};

export const settingsOf = (ctx: Pick<Context, "resources">): PluginImports | undefined =>
  (ctx.resources.pluginImports ?? undefined) as PluginImports | undefined;

const lookup: Resolve = async (host) => {
  const { lookup } = await import("node:dns/promises");
  return (await lookup(host, { all: true })).map((one) => one.address);
};

export const refused = (code: string, message: string) => failure(code, message, { public: true });

export type Got = { status: number; headers: Headers; body: Uint8Array };

/** Reads one address: its answer's body whole, at most `max` bytes of it. */
export type Get = (
  url: string,
  more: { max: number; headers?: Record<string, string> },
) => Promise<Got>;

/** What an import reads the web with, for `hosts` alone. */
export function getter(
  ctx: Pick<Context, "fetch" | "signal" | "resources">,
  hosts: readonly string[],
): Get {
  const { timeout = 20_000, resolve = lookup } = settingsOf(ctx) ?? {};
  // One import asks for many files, and is over in its time whatever each takes.
  const whole = AbortSignal.timeout(timeout * 9);
  return async (address, { max, headers = {} }) => {
    let url = new URL(address);
    const limits = [AbortSignal.timeout(timeout), whole, ctx.signal].filter((one) => !!one);
    for (let hop = 0; hop < 4; hop++) {
      const { protocol, username, password, port, host } = url;
      if (protocol !== "https:" || username || password || port || !hosts.includes(host)) {
        throw refused("forbidden", `${host} isn't where plugins are brought from.`);
      }
      await allowed(url, resolve);
      const response = await ctx.fetch(url.toString(), {
        headers,
        redirect: "manual",
        signal: AbortSignal.any(limits),
      }).catch(() => {
        throw refused("unreachable", `Couldn't reach ${host}.`);
      });
      const { status } = response;
      const to = status >= 300 && status < 400 ? response.headers.get("location") : null;
      if (to === null) {
        return { status, headers: response.headers, body: await bytesOf(response, max, host) };
      }
      await response.body?.cancel();
      const next = new URL(to, url);
      // What's for one host is never sent to another.
      if (next.host !== url.host) headers = {};
      url = next;
    }
    throw refused("unreachable", `${url.host} redirects too many times.`);
  };
}

async function bytesOf(response: Response, max: number, host: string): Promise<Uint8Array> {
  const large = () => refused("too_large", `What ${host} sent is too large to bring here.`);
  if (Number(response.headers.get("content-length") ?? 0) > max) {
    await response.body?.cancel();
    throw large();
  }
  const parts: Uint8Array[] = [];
  let size = 0;
  const reader = response.body?.getReader();
  try {
    while (reader) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) throw large();
      parts.push(value);
    }
  } finally {
    await reader?.cancel().catch(() => {});
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.byteLength;
  }
  return all;
}

/** Bytes as text; undefined when they aren't. */
export function textOf(bytes: Uint8Array): string | undefined {
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return undefined;
  }
}

/** An answer that should be JSON. */
export function jsonOf({ body }: Got, host: string): unknown {
  try {
    return JSON.parse(textOf(body) ?? "");
  } catch {
    throw refused("unreachable", `${host} answered something else than expected.`);
  }
}
