/**
 * Where a plugin from outside came from, exactly: a folder of a repository
 * at one commit, or one version of a server in the MCP registry. The plugin
 * made of it is named after both what it calls itself and its source, so two
 * from different places are never taken for each other, nor for one the app
 * offers, whatever either says its name is.
 */
import type { Plugin } from "../plugin.ts";
import { pluginOf } from "../plugin.ts";
import type { Turned } from "./turned.ts";

export type Source =
  | {
    from: "github";
    /** `owner/name`, and the folder in it (`""`, the top). */
    repo: string;
    path: string;
    /** The repository itself, whatever it's called later. */
    id: number;
    /** The branch or tag it follows; none, the repository's own. A commit, it follows nothing. */
    ref?: string;
    commit: string;
    /** The folder as it was in that commit: the same one hasn't changed. */
    tree: string;
  }
  | { from: "registry"; name: string; version: string };

/** Where a person reads it. */
export const pageOf = (source: Source): string =>
  source.from === "github"
    ? `https://github.com/${source.repo}/tree/${source.commit}${source.path && `/${source.path}`}`
    : `https://registry.modelcontextprotocol.io/?q=${encodeURIComponent(source.name)}`;

/** What tells a source from any other, whatever version it's at. */
const keyOf = (source: Source) =>
  source.from === "github"
    ? `github:${source.repo.toLowerCase()}/${source.path}`
    : `registry:${source.name}`;

/** Whether two are one source, at whatever version: a repository by its own id, since its name can be somebody else's later. */
export const sameSource = (one: Source, other: Source): boolean =>
  one.from === "github" && other.from === "github"
    ? one.id === other.id && one.path === other.path
    : one.from === "registry" && other.from === "registry" && one.name === other.name;

const hex = async (text: string) => {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
};

/** The plugin's name here: `code-review-3f9a1c2b`. */
export const nameFor = async (called: string, source: Source): Promise<string> =>
  `${called.slice(0, 48).replace(/-+$/, "")}-${(await hex(keyOf(source))).slice(0, 8)}`;

/** Its version here: what it says, and the commit, since two commits may say the same. */
export function versionFor(said: string | undefined, source: Source): string {
  const own = /^v?(\d{1,6}\.\d{1,6}\.\d{1,6})(?:[-+].*)?$/.exec(said ?? "")?.[1] ?? "0.0.0";
  if (source.from === "github") return `${own}-${source.commit.slice(0, 12)}`;
  const rest = (said ?? "").replace(/^v?\d+\.\d+\.\d+/, "").replace(/[^0-9A-Za-z.]+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "").slice(0, 18);
  return own === "0.0.0" ? `${own}-${rest || "0"}` : rest ? `${own}-${rest}` : own;
}

/**
 * What was turned from a folder, as this format's files: one plugin for one
 * space. `as`: what it's called here already, for another version of it.
 */
export async function filesOf(
  made: Turned,
  source: Source,
  as?: string,
): Promise<Record<string, string>> {
  const { name, version, skills, agents, integrations, ...rest } = made.manifest;
  const manifest = {
    format: 1,
    name: as ?? await nameFor(name, source),
    version: versionFor(version, source),
    ...rest,
    where: ["space"],
    ...(skills.length ? { skills } : {}),
    ...(agents.length ? { agents } : {}),
    ...(integrations.length ? { integrations } : {}),
  };
  return { "plugin.json": `${JSON.stringify(manifest, null, 2)}\n`, ...made.files };
}

/** A plugin from outside, from files an import wrote: marked so, which nothing in them says. */
export const outsidePlugin = (files: Record<string, string>): Plugin => ({
  ...pluginOf(files),
  outside: true,
});
