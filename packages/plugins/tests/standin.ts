/**
 * A stand-in for GitHub and the MCP registry, as an import asks them: a
 * repository's branches, each a commit of files, and servers by name. A test
 * changes what they hold, and reads what was asked (`asked`). Never the
 * network: any other address fails, and is kept in `strays`.
 */
export type Files = Record<string, string | Uint8Array | { link: string }>;
export type Repo = {
  id: number;
  branch?: string;
  private?: boolean;
  /** Its branches and tags, each what's in it. */
  refs: Record<string, Files>;
  /** What GitHub also answers of it, by commit or by these names: others' forks, and what they ask to be taken in. */
  forks?: Record<string, Files>;
};

const bytes = (text: string) => new TextEncoder().encode(text);
const hex = (buffer: ArrayBuffer) =>
  [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
const blob = async (body: Uint8Array) => {
  const all = new Uint8Array([...bytes(`blob ${body.byteLength}\0`), ...body]);
  return hex(await crypto.subtle.digest("SHA-1", all));
};
const contentOf = (file: Files[string]) =>
  typeof file === "string" ? bytes(file) : file instanceof Uint8Array ? file : bytes(file.link);

export function standin() {
  const repos: Record<string, Repo> = {};
  const servers: Record<string, Record<string, unknown>[]> = {};
  const asked: string[] = [];
  const strays: string[] = [];
  /** Changes an answer on its way, by its address. */
  const answers: Record<string, () => Response> = {};

  /** The name of a commit, made of what's in it. */
  const commitOf = async (files: Files) => {
    const each = await Promise.all(
      Object.entries(files).map(async ([path, file]) => [path, await blob(contentOf(file))]),
    );
    return hex(await crypto.subtle.digest("SHA-1", bytes(JSON.stringify(each))));
  };

  async function github(url: URL, repo: Repo, rest: string[], accept: string): Promise<Response> {
    const [kind, ...more] = rest;
    if (kind === undefined) {
      const full_name = Object.keys(repos).find((name) => repos[name] === repo);
      return Response.json({
        id: repo.id,
        full_name,
        default_branch: repo.branch ?? "main",
        private: repo.private ?? false,
      });
    }
    const named = (refs: Record<string, Files>) =>
      Promise.all(
        Object.entries(refs).map(async ([ref, files]) => ({
          ref,
          files,
          commit: await commitOf(files),
        })),
      );
    const own = await named(repo.refs);
    const all = [...own, ...await named(repo.forks ?? {})];
    if (kind === "commits" && accept.endsWith(".sha")) {
      const said = decodeURIComponent(more[0]);
      const found = own.find(({ ref }) => said === `heads/${ref}` || said === `tags/${ref}`) ??
        all.find(({ ref, commit }) => ref === said || commit === said);
      return found
        ? new Response(found.commit)
        : Response.json({ message: "No commit found" }, { status: 422 });
    }
    if (kind === "compare") {
      // Its main branch has what any of its own has.
      const [, commit] = decodeURIComponent(more[0]).split("...");
      const status = own.some((one) => one.commit === commit) ? "behind" : "diverged";
      return Response.json({ status });
    }
    if (kind === "git" && more[0] === "trees") {
      // A tree is named here by its commit, and the folder in it.
      const [commit, ...folder] = decodeURIComponent(more[1]).split(":");
      const found = all.find((one) => one.commit === commit) ??
        await (async () => {
          for (const one of all) {
            for (const path of folders(one.files)) {
              if (await treeOf(one.files, path) === commit) return { ...one, at: path };
            }
          }
        })();
      if (!found) return Response.json({}, { status: 404 });
      const at = "at" in found ? String(found.at) : folder.join("");
      return Response.json({
        sha: commit,
        tree: await listed(found.files, at, url.searchParams.has("recursive")),
        truncated: false,
      });
    }
    return Response.json({}, { status: 404 });
  }

  const folders = (files: Files) => [
    ...new Set(
      Object.keys(files).flatMap((path) =>
        path.split("/").slice(0, -1).map((_, i, all) => all.slice(0, i + 1).join("/"))
      ),
    ),
  ];
  const under = (files: Files, at: string) =>
    Object.entries(files).filter(([path]) => !at || path.startsWith(`${at}/`))
      .map((
        [path, file],
      ): [string, Files[string]] => [at ? path.slice(at.length + 1) : path, file]);
  const treeOf = async (files: Files, at: string) =>
    `7${(await commitOf(Object.fromEntries(under(files, at)))).slice(1)}`;

  async function listed(files: Files, at: string, whole: boolean) {
    const nodes = [];
    const seen = new Set<string>();
    for (const [path, file] of under(files, at)) {
      const [first, ...rest] = path.split("/");
      if (rest.length && !seen.has(first)) {
        seen.add(first);
        const sha = await treeOf(files, at ? `${at}/${first}` : first);
        nodes.push({ path: first, mode: "040000", type: "tree", sha });
      }
      if (rest.length && !whole) continue;
      const body = contentOf(file);
      const link = typeof file === "object" && "link" in file;
      nodes.push({
        path,
        mode: link ? "120000" : "100644",
        type: "blob",
        sha: await blob(body),
        size: body.byteLength,
      });
    }
    return nodes;
  }

  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const request = new Request(input, init);
    const url = new URL(request.url);
    asked.push(request.url);
    const said = answers[request.url];
    if (said) return said();
    const parts = url.pathname.split("/").filter(Boolean);
    if (url.host === "api.github.com" && parts[0] === "repos") {
      const repo = repos[`${parts[1]}/${parts[2]}`];
      return repo
        ? await github(url, repo, parts.slice(3), request.headers.get("accept") ?? "")
        : Response.json({}, { status: 404 });
    }
    if (url.host === "raw.githubusercontent.com") {
      const [owner, name, commit, ...path] = parts.map(decodeURIComponent);
      const { refs = {}, forks = {} } = repos[`${owner}/${name}`] ?? {};
      for (const files of [...Object.values(refs), ...Object.values(forks)]) {
        const file = files[path.join("/")];
        if (file !== undefined && await commitOf(files) === commit) {
          return new Response(contentOf(file) as BodyInit);
        }
      }
      return new Response("404", { status: 404 });
    }
    if (url.host === "registry.modelcontextprotocol.io") {
      const [, , name, , version] = parts.map(decodeURIComponent);
      if (name === undefined) {
        const words = url.searchParams.get("search") ?? "";
        const all = Object.values(servers).map((one) => one.at(-1)!);
        return Response.json({
          servers: all.filter((one) => JSON.stringify(one.server).includes(words)),
          metadata: {},
        });
      }
      const versions = servers[name] ?? [];
      const found = version === "latest"
        ? versions.at(-1)
        : versions.find((one) => (one.server as { version: string }).version === version);
      // One taken down isn't there, unless it's asked for with those that are gone.
      const down = JSON.stringify(found?._meta ?? {}).includes('"deleted"') &&
        !url.searchParams.has("include_deleted");
      return found && !down ? Response.json(found) : Response.json({}, { status: 404 });
    }
    strays.push(request.url);
    throw new Error("no such address");
  }) as typeof globalThis.fetch;

  return {
    repos,
    servers,
    answers,
    asked,
    strays,
    fetch,
    commitOf,
    /** The resource an app says, its hosts looked up nowhere. */
    imports: { resolve: () => Promise.resolve(["140.82.112.5"]) },
  };
}

/** An entry of the registry's. */
export const listing = (
  name: string,
  version: string,
  more: Record<string, unknown> = {},
  status = "active",
) => ({
  server: {
    name,
    version,
    remotes: [{ type: "streamable-http", url: "https://tickets.example.com/mcp" }],
    ...more,
  },
  _meta: { "io.modelcontextprotocol.registry/official": { status, isLatest: true } },
});
