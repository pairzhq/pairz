import type { ViewContext } from "../../../runtime/mod.ts";
import type { LlmFile, LlmMessage, LlmState } from "../../models/contract.ts";
import type { File } from "../collections/file.ts";
import { FILE_CHARS, text, textual } from "../lib/file.ts";
import type { Message } from "../collections/message.ts";
import { isAnswer, textTold } from "../lib/message.ts";
import type { AdditionShown } from "../collections/shown.ts";
import { filesShown, toolFiles } from "../lib/kept.ts";
import { DELEGATED, type Step, type Told } from "../lib/types.ts";
import { type Kin, type Placed, STARTS, type Written } from "../lib/places.ts";
import { rootOf } from "../lib/chat-of.ts";
import { nameOf, namesIn } from "../../spaces/contract.ts";

/** Files a model may be shown as they are: images and PDFs (the models feature decides, by model). */
const viewable = (type: string) =>
  /^image\/(png|jpeg|gif|webp)$/.test(type) || type === "application/pdf";

/**
 * Its files, as an agent reads them: text files' content, what audio says,
 * images and PDFs as they are (named in the text too), the rest by name.
 * Each says its id, which a tool takes to use the file itself (a computer's
 * `save_file`). Each file's content is read on its own, all in the same
 * pass: one answer from the owner carries one file, never a message's files
 * together, which could pass the most one answer carries (16 MiB).
 */
function attached(m: Message, ctx: ViewContext): { text: string; files: LlmFile[] } {
  if (!m.files?.length) return { text: "", files: [] };
  const files: LlmFile[] = [];
  const lines = m.files.map((f) => {
    const data = textual(f.type) || viewable(f.type)
      ? ctx.db.collection<File>("file").findOne({ _id: f.id }).value?.data
      : undefined;
    if (f.transcript !== undefined) {
      return `\n[${f.voice ? "voice message" : `audio ${f.name}`}, transcribed, id ${f.id}]\n` +
        `${f.transcript}\n[end of ${f.voice ? "voice message" : f.name}]`;
    }
    if (f.untranscribed) {
      return `\n[${f.voice ? "voice message" : `audio ${f.name}`}, id ${f.id}: not transcribed, ` +
        "because this org can't pay for that right now]";
    }
    if (data !== undefined && viewable(f.type)) {
      files.push({ name: f.name, type: f.type, data });
      return `\n[${f.type === "application/pdf" ? "pdf" : "image"} ${f.name}, id ${f.id}]`;
    }
    if (data === undefined || !textual(f.type)) {
      return `\n[file ${f.name}: ${f.type}, ${f.size} bytes, id ${f.id}]`;
    }
    const content = text(data);
    const cut = content.length > FILE_CHARS ? `${content.slice(0, FILE_CHARS)}\n[…cut]` : content;
    return `\n[file ${f.name}, id ${f.id}]\n${cut}\n[end of ${f.name}]`;
  });
  return { text: lines.join(""), files };
}

/**
 * What went out after an answer beyond its text (an addition: a carousel of
 * trips), as the model is told: `[then shown: <note>]`. One read per pass,
 * for the whole chat.
 */
function shownAfter(m: Message, ctx: ViewContext): string {
  if (!isAnswer(m)) return "";
  const shown = ctx.db.collection<AdditionShown>("shown").find({ thread: m.thread }).value ?? [];
  return shown.filter((s) => s.after === m._id && s.note)
    .map((s) => `\n[then shown: ${s.note}${s.fallback ? " (as text)" : ""}]`).join("");
}

/** Where a message written elsewhere than the run's place was, before it (lib/places.ts). */
function labelOf(written: Written | undefined): string {
  if (!written) return "";
  if ("subthread" in written) {
    return written.subthread
      ? `[in subthread ${written.id} "${written.subthread}"] `
      : `[in subthread ${written.id}] `;
  }
  if ("main" in written) return "[in the main conversation] ";
  return written.other
    ? `[in another conversation "${written.other}"] `
    : "[in another conversation] ";
}

/**
 * How a message between two runs of the viewing agent (`me`) starts, as the run reading it
 * stands to the other: its lead's (`asks`, when sent waiting on an answer), its copy's (as
 * `<agent> · <subthread>`, where it's working), or a record of what it handed a copy itself.
 */
function kinHead(kin: Kin, me: string, asks: boolean): string {
  if ("lead" in kin) return `Your lead (you, in ${kin.lead}) ${asks ? "asks" : "says"}: `;
  if ("handed" in kin) {
    return `You handed this to your copy in subthread "${kin.name}" ${kin.handed}; it's working ` +
      "there and its answer comes back here. What you handed it: ";
  }
  if (!kin.copy) return "Your copy (another run of you): ";
  const where = rootOf(kin.copy) ? `[in subthread ${kin.copy}] ` : "[in another conversation] ";
  return `${where}${me}${kin.name ? ` · ${kin.name}` : ""} (your copy): `;
}

/**
 * A message as the viewing agent sees it: its own as its turns (after what it
 * was told then), others' as labelled input. So is what it handed between
 * spaces itself: that was other work, in another chat, not this turn's. A
 * choice tapped says what it was (`[tapped: trip:123]`); an answer, what went
 * out after it, and its own message the files it sent (`[sent: logo.png, id …]`).
 * One standing where a reply went elsewhere (`held`) says where, in English.
 * As the prompt hands it on (`Placed`): one written elsewhere than the run's
 * place says where first (`[in subthread <id> "…"]`), and the one the run's
 * subthread starts with comes after the marker that says so. One a subthread
 * was opened with says which, after it (`[subthread <id>]`). What it sent
 * itself from another run of its own (`self`) it reads as that run stands to
 * it (`kin`): `Your lead (you, in …) asks: …` in a copy's subthread, `[in
 * subthread <id>] <agent> · <name> (your copy): …` where its lead is, and a
 * brief it handed on, shown without its step, as a record of that.
 */
export default function messageView(m: Placed, ctx: ViewContext): LlmMessage[] {
  const shown = rendered(m, ctx);
  return m.opens ? [{ role: "user", text: STARTS }, ...shown] : shown;
}

/** The message itself, as `messageView` says. */
function rendered(m: Placed, ctx: ViewContext): LlmMessage[] {
  const me = ctx.viewer?.name;
  // The reply that opened a subthread here, later: that it's there, and who opened it. What's
  // said there stays there (staff's, under a chat shared with a contact, too).
  if (m.opened) {
    const who = nameOf(m.from, namesIn(ctx, [m.from]));
    return [{ role: "user", text: `${labelOf(m.written)}${who} started this subthread.` }];
  }
  const handed = m.via?.kind === DELEGATED;
  const then = shownAfter(m, ctx);
  // A reply held elsewhere: where it went, its person by name.
  const held = m.held?.for ? [m.held.for] : [];
  const text = (names: Record<string, string>) =>
    textTold(m, held.length ? nameOf(held[0], names) : undefined);
  if (m.from !== me || handed || m.self || m.kin) {
    // People by name (an agent's own name is as it is).
    const names = namesIn(ctx, [m.from, ...m.to, ...held]);
    const to = !me || m.to.includes(me) || !m.to.length
      ? ""
      : ` → ${m.to.map((who) => nameOf(who, names)).join(", ")}`;
    // The subthread it opened: by its id, to say something there or read it.
    const hangs = m.hangs && !(m.kin && "handed" in m.kin) ? ` [subthread ${m.hangs}]` : "";
    const { text: notes, files } = attached(m, ctx);
    // Sent for them, not typed now: they may not be there to answer.
    const via = m.via ? ` (via ${m.via.kind} "${m.via.name}")` : "";
    const tapped = m.tap ? ` [tapped: ${m.tap.id}]` : "";
    // Another run of its own: as it stands to this one (a lead's ask, a copy's word, a record of
    // what this run handed on), never as a task it set itself.
    const head = m.kin
      ? kinHead(m.kin, me!, m.mode !== undefined)
      : `${labelOf(m.written)}${m.from === me ? "You" : nameOf(m.from, names)}${via}${to}: `;
    return [{
      role: "user",
      text: `${head}${text(names) ?? ""}${hangs}${tapped}${notes}${then}`,
      ...(files.length ? { files } : {}),
    }];
  }
  // What it was told at the start of the turn, where it was told it.
  const told: LlmMessage[] = m.told?.length
    ? [{ role: "user", text: (m.told as Told[]).map((c) => c.text).join("\n\n") }]
    : [];
  // Its model's state goes back with it: thinking, signatures (only to the model that wrote them).
  const state = m.state ? { state: m.state as LlmState } : {};
  // It ended a turn with nothing to say: it said nothing.
  if (m.silent) return told;
  if (!m.toolCalls?.length) {
    // Files it sent (`chat.say`'s), as it's told them, with their ids: `[sent: logo.png, id …]`.
    const sent = m.files?.length
      ? `[sent: ${m.files.map((f) => `${f.name}, id ${f.id}`).join("; ")}]`
      : "";
    const said = [text(held.length ? namesIn(ctx, held) : {}), sent].filter(Boolean).join("\n");
    return [...told, { role: "assistant", text: `${said}${then}`, ...state }];
  }
  const calls = m.toolCalls as Step[];
  return [
    ...told,
    {
      role: "assistant",
      text: m.text || undefined,
      toolCalls: calls.map(({ id, name, input }) => ({ id, name, input })),
      ...state,
    },
    ...calls.map((c): LlmMessage => {
      // A tool's own View decides how its result reads (clipped, summarized…).
      const shown = ctx.show(`tool:${c.name}`, c);
      return { role: "tool", toolCallId: c.id, text: typeof shown === "string" ? shown : c.output };
    }),
    // The files its results name, shown after them: each read on its own, as attached ones are.
    ...filesShown(
      calls.flatMap((c) => toolFiles(String(c.output ?? ""))).map((f) => ({
        ...f,
        data: ctx.db.collection<File>("file").findOne({ _id: f.id }).value?.data,
      })),
    ),
  ];
}
