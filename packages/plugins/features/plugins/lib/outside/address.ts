/**
 * What someone pastes to say what to import: a repository on GitHub, a
 * folder in it at a branch, a tag or a commit, or a server's name in the MCP
 * registry (`com.example/tickets`: it has a dot before the slash, which no
 * owner on GitHub has).
 */
import { refused } from "./get.ts";
import { hides } from "./hidden.ts";

export type Address =
  | {
    from: "github";
    repo: string;
    /** The folder and the branch, once a source says them. */
    path?: string;
    ref?: string;
    /** What follows `/tree/`: a branch, whose name may have slashes, then a folder. */
    rest?: string[];
  }
  | { from: "registry"; name: string; version?: string };

const OWNER = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,38})$/;
const REPO = /^(?!\.{1,2}$)[A-Za-z0-9._-]{1,100}$/;
const SERVER = /^[a-zA-Z0-9.-]*\.[a-zA-Z0-9.-]*\/[a-zA-Z0-9._-]{1,200}$/;

const unknown = () =>
  refused(
    "invalid",
    "Give an address on GitHub (https://github.com/owner/repository, or a folder in it), " +
      "or a server's name in the MCP registry (com.example/tickets).",
  );

/** Reads what was pasted. */
export function addressOf(said: string): Address {
  const text = said.trim();
  const [name, version] = text.split("@");
  if (SERVER.test(name) && !/^(www\.)?github\.com\//i.test(name)) {
    if (version !== undefined && !/^[\w.+-]{1,255}$/.test(version)) throw unknown();
    return { from: "registry", name, ...(version ? { version } : {}) };
  }
  const short = /^[^/\s:]+\/[^/\s:]+$/.test(text);
  const full = short
    ? `https://github.com/${text}`
    : /^(www\.)?github\.com\//i.test(text)
    ? `https://${text}`
    : text;
  if (!URL.canParse(full)) throw unknown();
  const url = new URL(full);
  if (url.protocol !== "https:" || !/^(www\.)?github\.com$/.test(url.host) || url.username) {
    throw unknown();
  }
  let parts: string[];
  try {
    parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  } catch {
    throw unknown();
  }
  const [owner = "", named = "", kind, ...rest] = parts;
  const repo = named.replace(/\.git$/, "");
  if (!OWNER.test(owner) || !REPO.test(repo)) throw unknown();
  if (kind !== undefined && kind !== "tree" && kind !== "blob") throw unknown();
  if (!rest.length) return { from: "github", repo: `${owner}/${repo}` };
  // A file's own page stands for the folder it's in.
  const at = kind === "blob" ? rest.slice(0, -1) : rest;
  if (!at.length || !at.every(fits)) throw unknown();
  return { from: "github", repo: `${owner}/${repo}`, rest: at };
}

/** Whether a folder, or a part of a branch's name, may be called that. */
const fits = (part: string): boolean =>
  part.length <= 200 && part !== "." && !part.includes("..") && !hides(part) &&
  // deno-lint-ignore no-control-regex
  !/[\x00-\x1f\x7f~^:?*[\\]/.test(part);
