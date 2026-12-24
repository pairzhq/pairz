/**
 * A folder from outside, before anything of it is ours: what's in it, by
 * path, and each file's text as it's asked for, so only what's used is
 * downloaded. Where it comes from (a repository: ./github.ts; a test's plain
 * data) is whoever makes it's business.
 */
import { hides } from "./hidden.ts";

/** Something in a folder: a file, or what isn't one (a link to another file, another repository). */
export type Entry = { path: string; size?: number; is: "file" | "link" | "module" };

export type OutsideFolder = {
  /** What it's called where it is: what a plugin that doesn't say its name is named after. */
  name: string;
  entries: Entry[];
  /** A file's text; undefined when it isn't text. */
  text(path: string): Promise<string | undefined>;
  /** The license's text, from this folder or the repository it's in. */
  license?: { path: string; text: string };
};

/** What an import takes, at most: a folder past any of these is refused before it's downloaded. */
export const LIMITS = {
  /** Things in the folder. */
  entries: 2_000,
  /** One file, in bytes: as long as a skill's file may be. */
  file: 500_000,
  /** Everything that's read of it, in bytes. */
  total: 4_000_000,
} as const;

/**
 * A path as it's safe to use: inside its folder, plain, with no link's or
 * another system's tricks in it, nor anything hidden; undefined for any other.
 */
export function inside(path: string): string | undefined {
  const parts = path.replace(/^\.\//, "").replace(/\/+$/, "").split("/");
  const odd = parts.some((part) => part === "" || part === "." || part === "..");
  return odd || /[\\\r\n\t]/.test(path) || hides(path) ? undefined : parts.join("/");
}

/**
 * The folders of it that are a plugin or a skill, a line each, for whoever has to say which: of
 * those inside another, only the outer one. Empty when there's none.
 */
export function several(paths: string[], within = ""): string {
  const found = new Set(paths.flatMap((path) => {
    const [, folder] =
      /^(.+?)\/(?:\.claude-plugin\/plugin\.json|\.codex-plugin\/plugin\.json|SKILL\.md)$/.exec(
        path,
      ) ??
        [];
    return folder && inside(folder) ? [within ? `${within}/${folder}` : folder] : [];
  }));
  const outer = [...found].sort().filter((one) =>
    !one.split("/").some((_, n, all) => n > 0 && found.has(all.slice(0, n).join("/")))
  );
  const more = outer.length - 100;
  return outer.slice(0, 100).map((one) => `\n- ${one}`).join("") +
    (more > 0 ? `\n… and ${more} more` : "");
}

/** A folder held in memory, each file its text. */
export const folderOf = (name: string, files: Record<string, string>): OutsideFolder => ({
  name,
  entries: Object.entries(files).map(([path, text]) => ({ path, size: text.length, is: "file" })),
  text: (path) => Promise.resolve(Object.hasOwn(files, path) ? files[path] : undefined),
});
