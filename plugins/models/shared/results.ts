/**
 * Tool results as a model reads them. A result is text, and every provider
 * gets it as text: a file in it written out as a data URL (a browser's
 * screenshot, `data:image/png;base64,…`) would reach the model as millions of
 * characters, so it goes as a file instead, in a message right after the
 * results (where every adapter sends files), and its place in the text says
 * so. A result longer than `RESULTS.chars` shows its start, and how to read the
 * rest (`read_tool_result`, chat's tool). Done at every call, never to what's
 * kept: a conversation saved before reads the same way.
 */
import { mediumOf } from "./files.ts";
import type { LlmFile, LlmMessage } from "./types.ts";

/**
 * The most of one result a call shows (characters, about 8k tokens), and the
 * largest file from one it sends (base64 characters, ~3.7 MB: under
 * Anthropic's 5 MB an image; Gemini's and OpenAI's are larger).
 */
export const RESULTS = { chars: 32_000, file: 5_000_000 };

const DATA_URL = /data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]+={0,2})/g;

const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

/** "1.7 MB", "730 KB": what base64 of `chars` characters holds. */
export function sizeOf(chars: number): string {
  const bytes = Math.floor(chars * 3 / 4);
  return bytes >= 1_000_000
    ? `${(bytes / 1_000_000).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1000))} KB`;
}

/**
 * A result's text with each file written in it (one a model may read: an
 * image, a PDF, audio, video) taken out: in its place, a line naming it. The
 * same for a call (`toolResults`) and for `read_tool_result`, so offsets agree.
 */
export function unfiled(text: string, call: string): { text: string; files: LlmFile[] } {
  const files: LlmFile[] = [];
  if (!text.includes(";base64,")) return { text, files };
  const short = call.replace(/[^\w-]/g, "").slice(-8) || "result";
  const out = text.replace(DATA_URL, (whole, type: string, data: string) => {
    if (!mediumOf(type)) return whole;
    const name = `${short}-${files.length + 1}.${EXTENSIONS[type] ?? type.split("/")[1]}`;
    files.push({ name, type, data });
    return `[file ${name}: ${type}, ${sizeOf(data.length)}, shown after the results]`;
  });
  return { text: out, files };
}

/** A result's text cut to `RESULTS.chars`, saying how much there is and how to read on. */
export function clipped(text: string, call: string): string {
  if (text.length <= RESULTS.chars) return text;
  return `${text.slice(0, RESULTS.chars)}\n[Cut: this result is ${text.length} characters, ` +
    `and these are the first ${RESULTS.chars}. read_tool_result with call "${call}" and ` +
    `offset ${RESULTS.chars} reads on; with search, it finds a word in it.]`;
}

/**
 * The messages with each tool result as a model reads it: its files taken
 * out and sent after the results, each in a user message (the adapters join
 * it to the results' turn where they must), its text cut where it's long.
 */
export function toolResults(messages: LlmMessage[]): LlmMessage[] {
  const out: LlmMessage[] = [];
  let files: LlmFile[] = [];
  const notes: string[] = [];
  const flush = () => {
    if (!files.length && !notes.length) return;
    const names = files.map((f) => f.name).join(", ");
    out.push({
      role: "user",
      text: [
        ...(files.length ? [`[Files from the tool results above: ${names}]`] : []),
        ...notes,
      ].join("\n"),
      ...(files.length ? { files } : {}),
    });
    files = [];
    notes.length = 0;
  };
  for (const message of messages) {
    if (message.role !== "tool") {
      flush();
      out.push(message);
      continue;
    }
    const taken = unfiled(message.text, message.toolCallId);
    for (const file of taken.files) {
      if (file.data.length > RESULTS.file) {
        notes.push(
          `[${file.name} isn't shown: it's too large (${sizeOf(file.data.length)}); ` +
            `a smaller one (of the visible part of a page, say) would be]`,
        );
      } else files.push(file);
    }
    const text = clipped(taken.text, message.toolCallId);
    out.push(text === message.text ? message : { ...message, text });
  }
  flush();
  return out;
}
