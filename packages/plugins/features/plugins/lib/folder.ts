/**
 * A plugin read from a folder on this machine (Node, Deno, Bun), when the
 * app starts: `@pairz/plugins/folder`, an entry of its own, so an app that
 * gets its plugins' files elsewhere never loads the file system.
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { type Plugin, pluginOf } from "./plugin.ts";

/** The plugin in a folder (`new URL("./plugins/reviews/", import.meta.url)`): its text files, but hidden ones. */
export async function readPlugin(folder: string | URL): Promise<Plugin> {
  const root = folder instanceof URL ? fileURLToPath(folder) : folder;
  const files: Record<string, string> = {};
  const found = await readdir(root, { recursive: true, withFileTypes: true });
  for (const entry of found.filter((e) => e.isFile())) {
    const full = join(entry.parentPath, entry.name);
    const path = relative(root, full).split(sep).join("/");
    if (path.split("/").some((part) => part.startsWith("."))) continue;
    files[path] = await readFile(full, "utf8");
  }
  // In one order wherever it's read: what tells a version apart doesn't follow the disk's.
  return pluginOf(Object.fromEntries(Object.entries(files).sort(([a], [b]) => a < b ? -1 : 1)));
}
