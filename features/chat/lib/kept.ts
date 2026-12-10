/**
 * A tool's result as it's kept: what `runTool` returns, for a turn's step and
 * for MCP's call alike, so whatever saves a result saves it small.
 *
 * - **Files out:** each file written in it as a data URL (a browser's
 *   screenshot, `data:image/png;base64,…`) one a model may read (an image, a
 *   PDF, audio, video) becomes a `file` document of the conversation, private as
 *   the step is, and in its place a line naming it: `[file <name>: <type>,
 *   <size>, id <id>]`. A model is shown it after the results (`toolFiles`, in
 *   the views), the page through `/files/<id>`, like a file people send.
 * - **Long text out:** a result longer than `RESULTS.chars` keeps its start, and
 *   the whole of it is a text file, which `read_tool_result` reads on from.
 *
 * Each file's id comes from its conversation and its content, so a call run
 * again saves nothing twice.
 */
import type { Context } from "../../../runtime/mod.ts";

/**
 * The most of one result kept in its step (characters, about 8k tokens), and
 * the largest file from one a model is shown (base64 characters, ~3.7 MB: under
 * Anthropic's 5 MB an image; Gemini's and OpenAI's are larger).
 */
export const RESULTS = { chars: 32_000, file: 5_000_000 };

/**
 * What `read_tool_result` reads: the most at once (characters: under the
 * cut, with its first line), and the steps it looks back through.
 */
export const READ = { most: RESULTS.chars - 200, steps: 400 };

const DATA_URL = /data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]+={0,2})/g;

/** A file's place in a result: `[file shot-1.png: image/png, 1.7 MB, id <id>]`. */
export const FILE_LINE = /\[file ([^\]:]+): ([\w.+-]+\/[\w.+-]+), [^\]]*?, id ([^\]\s]+)\]/g;

/** Where a cut result's whole text is: `[Cut: …, file <id>, …]`. */
const CUT_FILE = /\[Cut: [^\]]*?, in file ([^\]\s,]+)/;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** Files a model may be shown from a result. */
const medium = (type: string) =>
  /^image\/(png|jpeg|gif|webp)$/.test(type) || type === "application/pdf" ||
  type.startsWith("audio/") || type.startsWith("video/");

/** "1.7 MB", "730 KB": what base64 of `chars` characters holds. */
export function sizeOf(chars: number): string {
  const bytes = Math.floor(chars * 3 / 4);
  return bytes >= 1_000_000
    ? `${(bytes / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

async function digest(text: string): Promise<string> {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(hash.slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

const base64 = (text: string) => {
  const bytes = new TextEncoder().encode(text);
  let out = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(out);
};

/** Where a result is: the conversation its files go with. */
export type KeptAt = { thread?: string; in?: string };

/**
 * Saves a file of the conversation (once: its id is its content's), as a
 * tool's are: private, as its step is. Its id.
 */
export async function keepFile(
  ctx: Pick<Context, "db">,
  at: KeptAt & { thread: string },
  name: string,
  type: string,
  data: string,
): Promise<string> {
  const id = `${at.thread}:file.${await digest(`${type}:${data}`)}`;
  const files = ctx.db.collection("file");
  if (!await files.countDocuments({ _id: id })) {
    // Two calls running together may both save it: the same document either way.
    await files.replaceOne({ _id: id }, {
      name,
      type,
      size: Math.floor(data.replace(/=+$/, "").length * 3 / 4),
      data,
      thread: at.thread,
      ...(at.in ? { in: at.in } : {}),
      private: true,
      at: new Date().toISOString(),
    }, { upsert: true });
  }
  return id;
}

/** A result as it's kept (see above). Without a conversation, it's only cut. */
export async function kept(
  ctx: Pick<Context, "db">,
  at: KeptAt,
  call: string,
  output: string,
): Promise<string> {
  const thread = at.thread;
  if (!thread) return output.length > RESULTS.chars ? output.slice(0, RESULTS.chars) : output;
  const here = { ...at, thread };
  const short = call.replace(/[^\w-]/g, "").slice(-8) || "result";
  let text = output;
  if (text.includes(";base64,")) {
    const found: { whole: string; type: string; data: string }[] = [];
    for (const m of text.matchAll(DATA_URL)) {
      if (medium(m[1])) found.push({ whole: m[0], type: m[1], data: m[2] });
    }
    for (const [i, f] of found.entries()) {
      const name = `${short}-${i + 1}.${EXTENSIONS[f.type] ?? f.type.split("/")[1]}`;
      const id = await keepFile(ctx, here, name, f.type, f.data);
      text = text.replace(f.whole, `[file ${name}: ${f.type}, ${sizeOf(f.data.length)}, id ${id}]`);
    }
  }
  if (text.length <= RESULTS.chars) return text;
  const id = await keepFile(ctx, here, `${short}.txt`, "text/plain", base64(text));
  return `${text.slice(0, RESULTS.chars)}\n[Cut: this result is ${text.length} characters, ` +
    `in file ${id}, and these are the first ${RESULTS.chars}. read_tool_result with call ` +
    `"${call}" and offset ${RESULTS.chars} reads on; with search, it finds a word in it.]`;
}

/** The file a cut result's whole text is in, if it was cut. */
export const cutFile = (output: string): string | undefined => CUT_FILE.exec(output)?.[1];

/** The files a result names that a model may be shown: each `{ id, name, type }`. */
export function toolFiles(output: string): { id: string; name: string; type: string }[] {
  return [...output.matchAll(FILE_LINE)]
    .filter((m) => medium(m[2]))
    .map((m) => ({ name: m[1], type: m[2], id: m[3] }));
}

/**
 * The line after a step's results that shows a model their files: those
 * found (`data`, read by the caller, one at a time), and a note for each too
 * large to show.
 */
export function filesShown(
  found: { name: string; type: string; data?: string }[],
): { role: "user"; text: string; files?: { name: string; type: string; data: string }[] }[] {
  const files: { name: string; type: string; data: string }[] = [];
  const notes: string[] = [];
  for (const f of found) {
    if (f.data === undefined) continue;
    if (f.data.length > RESULTS.file) {
      notes.push(
        `[${f.name} isn't shown: it's too large (${sizeOf(f.data.length)}); ` +
          `a smaller one (of the visible part of a page, say) would be]`,
      );
    } else files.push({ name: f.name, type: f.type, data: f.data });
  }
  if (!files.length && !notes.length) return [];
  return [{
    role: "user",
    text: [
      ...(files.length
        ? [`[Files from the tool results above: ${files.map((f) => f.name).join(", ")}]`]
        : []),
      ...notes,
    ].join("\n"),
    ...(files.length ? { files } : {}),
  }];
}
