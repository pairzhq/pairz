/**
 * A folder of a public repository on GitHub, as it was at one commit. It's
 * read file by file, never as an archive: the list of what's in the folder
 * comes first, with each one's size and what it is, so what's too much is
 * refused before it's sent, a link to another file is known for one, and
 * nothing is unpacked. Each file is held to the hash the commit has of it.
 */
import type { Context } from "pairz";
import type { Address } from "./address.ts";
import { type Entry, inside, LIMITS, type OutsideFolder } from "./folder.ts";
import { type Get, getter, type Got, jsonOf, refused, settingsOf, textOf } from "./get.ts";
import type { Source } from "./source.ts";

const API = "api.github.com";
const RAW = "raw.githubusercontent.com";
/** The longest list of what's in a folder, in bytes. */
const LISTING = 4_000_000;
/** How deep in a repository a folder may be. */
const DEEPEST = 12;

type Node = { path: string; mode: string; type: string; sha: string; size?: number };
type Github = Extract<Source, { from: "github" }>;
type Where = Extract<Address, { from: "github" }>;

const LICENSE = /^(licen[cs]e|copying)([-.][\w.-]+)?$/i;
/** What says a folder is a plugin, or a skill by itself. */
const MARKS = /^(\.claude-plugin\/plugin\.json|\.codex-plugin\/plugin\.json|SKILL\.md)$/;
const WHOLE = /^(skills|agents|commands|\.agents\/skills|\.claude\/skills)\/|^\.mcp\.json$/;

const isCommit = (ref: string) => /^[0-9a-f]{40}$/.test(ref);

/** Throws where GitHub says it's asked too much: by the hour, or at once. */
const notBusy = ({ status, headers }: Got) => {
  if (
    status === 429 ||
    (status === 403 &&
      (headers.get("x-ratelimit-remaining") === "0" || headers.has("retry-after")))
  ) throw refused("busy", "GitHub is being asked too much right now. Try again in a while.");
};

/** GitHub, for one repository: what an import asks it. */
function repository(ctx: Context, repo: string) {
  const get: Get = getter(ctx, [API, RAW]);
  const token = settingsOf(ctx)?.github?.token;
  const at = `https://${API}/repos/${repo}`;
  const ask = async (path: string, accept: string, max: number): Promise<Got> => {
    const got = await get(`${at}${path}`, {
      max,
      headers: {
        accept,
        "user-agent": "pairz",
        "x-github-api-version": "2022-11-28",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
    });
    notBusy(got);
    return got;
  };
  const commitAt = async (name: string) => {
    const got = await ask(
      `/commits/${encodeURIComponent(name)}`,
      "application/vnd.github.sha",
      200,
    );
    const sha = textOf(got.body)?.trim() ?? "";
    return got.status === 200 && isCommit(sha) ? sha : undefined;
  };
  const list = async (sha: string, whole: boolean) => {
    const got = await ask(
      `/git/trees/${sha}${whole ? "?recursive=1" : ""}`,
      "application/vnd.github+json",
      LISTING,
    );
    if (got.status !== 200) throw refused("unreachable", "GitHub didn't say what's in it.");
    const { tree, truncated, sha: its } = jsonOf(got, API) as {
      tree: Node[];
      truncated?: boolean;
      sha: string;
    };
    return { nodes: tree, truncated: !!truncated, sha: its };
  };
  return {
    list,
    /** What the repository is, by its own id: its name can be somebody else's later. */
    async about(): Promise<{ id: number; name: string; branch: string }> {
      const got = await ask("", "application/vnd.github+json", 200_000);
      const its = got.status === 200
        ? jsonOf(got, API) as {
          id: number;
          full_name: string;
          default_branch: string;
          private?: boolean;
        }
        : undefined;
      // One only the app's own token can see isn't for whoever asks.
      if (!its || its.private) {
        throw refused("not_found", `There's no public repository ${repo} on GitHub.`);
      }
      return { id: its.id, name: its.full_name, branch: its.default_branch };
    },
    /**
     * The commit a branch or a tag is at, or the one called so. GitHub answers with commits of
     * anyone's fork as if they were the repository's own, and with whatever someone asks it to
     * take in (`refs/pull/1/head`). So a name is a branch's or a tag's, which only its owners
     * make, and a commit is one its main branch has.
     */
    async commit(ref: string, main: string): Promise<string | undefined> {
      const at = await commitAt(`heads/${ref}`) ?? await commitAt(`tags/${ref}`);
      if (at || !/^[0-9a-f]{7,40}$/.test(ref)) return at;
      const own = await commitAt(ref);
      if (!own) return undefined;
      // The second page of what's between them: how they stand, without the files.
      const got = await ask(
        `/compare/${encodeURIComponent(main)}...${own}?per_page=1&page=2`,
        "application/vnd.github+json",
        LISTING,
      );
      const { status } = got.status === 200 ? jsonOf(got, API) as { status?: string } : {};
      if (status === "identical" || status === "behind") return own;
      throw refused(
        "invalid",
        `The branch "${main}" of ${repo} doesn't have the commit ${ref}: it may be from ` +
          "somebody's copy of it. Give a branch or a tag instead.",
      );
    },
    /** A file's text at a commit; undefined when it isn't text. */
    async text(commit: string, { path, sha }: Pick<Node, "path" | "sha">, max: number) {
      const where = path.split("/").map(encodeURIComponent).join("/");
      const got = await get(`https://${RAW}/${repo}/${commit}/${where}`, { max });
      notBusy(got);
      const { status, body } = got;
      if (status !== 200) throw refused("unreachable", `GitHub didn't send ${path}.`);
      if (await blobOf(body) !== sha) {
        throw refused("unreachable", `${path} isn't the file that commit has.`);
      }
      return textOf(body);
    },
  };
}

/** The hash git has a file by. */
async function blobOf(body: Uint8Array): Promise<string> {
  const head = new TextEncoder().encode(`blob ${body.byteLength}\0`);
  const all = new Uint8Array(head.byteLength + body.byteLength);
  all.set(head);
  all.set(body, head.byteLength);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))]
    .map((b) => b.toString(16).padStart(2, "0")).join("");
}

type Repository = ReturnType<typeof repository>;

/** The branch and the folder an address says, the branch being whichever of its first words is one. */
async function placeIn(repo: Repository, { rest, ref, path }: Where, branch: string) {
  if (!rest) {
    const commit = await repo.commit(ref ?? branch, branch);
    if (!commit) throw refused("not_found", `It has no branch, tag or commit "${ref ?? branch}".`);
    return { commit, path, ref };
  }
  for (let n = 1; n <= Math.min(rest.length, 4); n++) {
    const ref = rest.slice(0, n).join("/");
    const commit = await repo.commit(ref, branch);
    if (commit) return { commit, path: [...rest.slice(n), path].filter(Boolean).join("/"), ref };
  }
  throw refused("not_found", `It has no branch, tag or commit "${rest[0]}".`);
}

/** Walks to a folder by its path, one level at a time: only that folder is listed whole. */
async function folderAt(repo: Repository, commit: string, path: string) {
  const parts = path.split("/").filter(Boolean);
  if (parts.length > DEEPEST) throw refused("invalid", "That folder is too deep.");
  let at = commit;
  let top: Node[] | undefined;
  for (const part of parts) {
    const { nodes } = await repo.list(at, false);
    top ??= nodes;
    const next = nodes.find((node) => node.path === part && node.type === "tree");
    if (!next) throw refused("not_found", `It has no folder "${path}".`);
    at = next.sha;
  }
  return { sha: at, top };
}

/** The folder an address names, at the commit it's at now; its files are read as they're asked for. */
export async function fromGithub(
  ctx: Context,
  address: Where,
): Promise<{ folder: OutsideFolder; source: Github }> {
  const repo = repository(ctx, address.repo);
  const { id, name, branch } = await repo.about();
  const { commit, path, ref } = await placeIn(repo, address, branch);
  const { sha, top } = await folderAt(repo, commit, path);
  const { nodes, truncated } = await repo.list(sha, true);
  const files = nodes.filter((node) => node.type !== "tree");
  const mine = files.some((node) => MARKS.test(node.path) || WHOLE.test(node.path));
  const large = truncated || files.length > LIMITS.entries;
  // Of one that's too much whole, a folder inside may be what's wanted.
  if (!mine || large) {
    const folders = [
      ...new Set(files.flatMap((node) => {
        const [, folder] =
          /^(.+?)\/(?:\.claude-plugin\/plugin\.json|\.codex-plugin\/plugin\.json|SKILL\.md)$/
            .exec(node.path) ?? [];
        return folder && inside(folder) ? [path ? `${path}/${folder}` : folder] : [];
      })),
    ].sort();
    if (folders.length) {
      throw refused(
        "pick_one",
        `It holds several: say which folder to bring.\n${
          folders.slice(0, 30).map((one) => `- ${one}`).join("\n")
        }${folders.length > 30 ? `\n… and ${folders.length - 30} more` : ""}`,
      );
    }
  }
  if (large) {
    throw refused("too_large", "There's too much in it to bring here: say a folder inside it.");
  }
  const entries = files.map((node): Entry => ({
    path: node.path,
    size: node.size ?? 0,
    is: node.type === "blob" && node.mode !== "120000"
      ? "file"
      : node.type === "blob"
      ? "link"
      : "module",
  }));
  const text = async (node: Node, name = node.path) => {
    if ((node.size ?? 0) > LIMITS.file) return undefined;
    return await repo.text(commit, { path: name, sha: node.sha }, LIMITS.file);
  };
  const file = (node: Node) =>
    node.type === "blob" && node.mode !== "120000" && LICENSE.test(node.path);
  const own = files.find(file);
  const license = own ?? top?.find(file);
  const its = license && await text(license, own && path ? `${path}/${own.path}` : license.path);
  return {
    folder: {
      name: path.split("/").at(-1) || name.split("/")[1],
      entries,
      async text(at) {
        const node = files.find((one) => one.path === at && one.mode !== "120000");
        return node && await text(node, path ? `${path}/${at}` : at);
      },
      ...(license && its ? { license: { path: license.path, text: its } } : {}),
    },
    source: {
      from: "github",
      repo: name,
      path,
      id,
      ...(ref !== undefined ? { ref } : {}),
      commit,
      tree: sha,
    },
  };
}

/** Where a source is now: the commit its branch is at, and its folder there; undefined, unchanged. */
export async function newerOnGithub(ctx: Context, source: Github): Promise<Where | undefined> {
  const { repo: name, path, ref, commit, tree, id } = source;
  if (ref !== undefined && commit.startsWith(ref) && /^[0-9a-f]{7,40}$/.test(ref)) return undefined;
  const repo = repository(ctx, name);
  const { id: now, branch } = await repo.about();
  if (now !== id) {
    throw refused("moved", `${name} is another repository now than the one this came from.`);
  }
  const at = await repo.commit(ref ?? branch, branch);
  if (!at) throw refused("not_found", `It has no branch, tag or commit "${ref ?? branch}" now.`);
  if (at === commit) return undefined;
  if (path && (await folderAt(repo, at, path)).sha === tree) return undefined;
  return { from: "github", repo: name, path, ...(ref !== undefined ? { ref } : {}) };
}
