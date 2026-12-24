/**
 * `send_file`: a file from the space's folder sent into the chat
 * (`chat.say`), for its people to open, up to a chat file's size. The agent
 * is told its id, as `save_file` takes it.
 */
import { FILE_DATA, tool } from "../../../chat/contract.ts";
import { type Computer, nameAsPath, on } from "../../lib/on.ts";
import { type FilesRead, WORK } from "../../lib/workloads.ts";

/** Media types by extension, for a file sent into a chat; anything else is bytes. */
const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  svg: "image/svg+xml",
  pdf: "application/pdf",
  txt: "text/plain",
  md: "text/markdown",
  csv: "text/csv",
  tsv: "text/tab-separated-values",
  json: "application/json",
  xml: "application/xml",
  yaml: "application/yaml",
  yml: "application/yaml",
  html: "text/html",
  htm: "text/html",
  css: "text/css",
  js: "text/javascript",
  ts: "text/typescript",
  py: "text/x-python",
  zip: "application/zip",
  gz: "application/gzip",
  tgz: "application/gzip",
  tar: "application/x-tar",
  mp3: "audio/mpeg",
  wav: "audio/wav",
  ogg: "audio/ogg",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const typeOf = (name: string) =>
  TYPES[name.slice(name.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";

/** The most bytes a file sent into a chat holds: a chat file's limit, as base64. */
const SENDABLE = Math.floor(FILE_DATA / 4) * 3;
/** What `send_file` reads at a time. */
const PART = 4 * 1024 * 1024;

const decode = (base64: string) => Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
const encode = (bytes: Uint8Array) => {
  let text = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(text);
};

export default tool({
  outside: false,
  description: "Sends a file from this space's folder on a computer into this chat, for its " +
    "people to open or download (a report, a chart, a zip you made): up to about 10 MB. text: " +
    "what you say with it, if anything.",
  run: async (input: {
    /** @minLength 1 */
    path: string;
    text?: string;
    computer?: Computer;
  }, ctx) => {
    const { path, text, computer } = input;
    const parts: Uint8Array[] = [];
    let size = 0;
    for (let offset = 0;;) {
      const read = await on(ctx, WORK.filesRead, {
        path,
        offset,
        length: PART,
        ...(computer ? { computer } : {}),
      });
      // What it couldn't read (not there, a folder, offline) says why, as the agent reads it.
      if (!read || typeof read !== "object" || !("content" in read)) return read;
      const got = read as FilesRead;
      if (got.size > SENDABLE) {
        return `Error: ${path} is ${megabytes(got.size)}: a file sent in a chat may be about ` +
          `${megabytes(SENDABLE)} at most. Make it smaller (compress it, split it), or share it ` +
          "another way (a preview link, for what a job serves).";
      }
      const bytes = got.encoding === "base64"
        ? decode(got.content)
        : new TextEncoder().encode(got.content);
      parts.push(bytes);
      size += bytes.length;
      offset += bytes.length;
      if (!got.truncated || !bytes.length) break;
    }
    const whole = new Uint8Array(size);
    let at = 0;
    for (const part of parts) {
      whole.set(part, at);
      at += part.length;
    }
    const name = nameAsPath(path);
    // Said once, whatever runs it again: its id is the call's.
    const said = await ctx.call<{ message: string; files: string[] }>("chat.say", {
      id: `send_file:${ctx.callId}`,
      thread: ctx.thread,
      from: ctx.agent,
      ...(text?.trim() ? { text } : {}),
      files: [{ name, type: typeOf(name), data: encode(whole) }],
    });
    // Its id too: `save_file` puts it on a computer (another, say) from the chat.
    return { sent: name, file: said.files[0], path, size, message: said.message };
  },
});

/** Bytes as a person reads them: "3.2 MB". */
const megabytes = (bytes: number) => `${(bytes / 1_000_000).toFixed(1)} MB`;
