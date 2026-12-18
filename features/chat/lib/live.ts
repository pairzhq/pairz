/**
 * Writing a turn's `live` document as it streams: at most every LIVE_MS, one
 * write at a time, but a step's first words at once, so they show as soon as
 * they come. It is there from the step's start (an agent at work, before its
 * first token). Before the commit that writes what the step
 * became, it stops (`settle`), and that commit removes the document (`done`).
 * When the model's call breaks and is tried again (`retry`), it says when,
 * and keeps what it showed until the new attempt writes something. While
 * the model waits for its computer to wake (`waking`), it says so, until
 * whatever the model sends next. A step that failed is written as it was
 * (`flush`): a turn that fails for good, or is stopped, keeps it. A turn
 * that offers no tools only answers: its documents say so (`open`), and a
 * contact reads their words as they come (see collections/live.ts).
 */
import type { Context, TransactionScope } from "../../../runtime/mod.ts";
import type { LiveCall, LiveFields } from "../collections/live.ts";
import { NO_ANSWER, now } from "./agents.ts";
import type { Turn } from "./types.ts";

/** How often a turn's live document is written, at most (ms): a few times a second. */
export const LIVE_MS = 150;

export type LiveWriter = {
  /** Step `step` starts: the document shows the agent at work. */
  begin(step: number): void;
  /** Tokens of the step's answer. */
  text(delta: string): void;
  /** The model's call broke: it's tried again in `wait` ms. */
  retry(at: { attempt: number; wait: number; reason: string }): void;
  /** The model waits for its computer to wake, about `seconds`. */
  waking(about: { seconds?: number; slower?: true }): void;
  /** The model sent something else: its computer is awake. */
  awake(): void;
  /**
   * A step's calls, about to run, with its words (as its model wrote them, or as the record
   * answered for it: a retried turn): written at once, and waited for, so a turn stopped while
   * they run finds them. Then what each returned.
   */
  calls(calls: LiveCall[], text: string): Promise<void>;
  result(id: string, output: string): void;
  /** Stops writing and waits for what's on its way: the step's commit comes next. */
  settle(): Promise<void>;
  /**
   * Writes what it shows now, and waits for it: a step that failed leaves it as it was, which
   * the turn keeps if it fails for good (chat.failed).
   */
  flush(): Promise<void>;
  /** In the step's commit: removes the document. The next step starts a new one. */
  done(tx: TransactionScope): Promise<unknown>;
};

export function liveWriter(
  ctx: Context,
  t: Turn,
  run: string,
  space?: string,
  open = false,
): LiveWriter {
  const live = ctx.db.collection<LiveFields>("live");
  let doc: LiveFields = fresh();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let writing = Promise.resolve();
  let dirty = false;

  function fresh(): LiveFields {
    return {
      thread: t.thread,
      agent: t.agent,
      turn: run,
      text: "",
      calls: [],
      ...(open ? { open: true as const } : {}),
      ...(space ? { in: space } : {}),
      at: now(),
    };
  }
  const write = () => {
    timer = undefined;
    if (!dirty) return;
    dirty = false;
    const shown = structuredClone(doc);
    writing = writing.then(() =>
      live.replaceOne({ _id: run }, shown, { upsert: true }).then(() => {}, () => {})
    );
  };
  const soon = () => {
    dirty = true;
    timer ??= setTimeout(write, LIVE_MS);
  };
  /** Writes what's there now: the step's first words wait for no timer. */
  const atOnce = () => {
    clearTimeout(timer);
    dirty = true;
    write();
  };

  /** After a retry, what the new attempt writes replaces what the broken one did. */
  const over = () => {
    if (!doc.retry) return;
    const { retry: _, ...rest } = doc;
    doc = { ...rest, text: "", calls: [] };
  };

  return {
    begin(step) {
      doc.step = step;
      soon();
    },
    text(delta) {
      over();
      const first = !doc.text;
      doc.text += delta;
      if (first) atOnce();
      else soon();
    },
    retry({ attempt, wait, reason }) {
      doc.retry = { attempt, at: new Date(Date.now() + wait).toISOString(), reason };
      soon();
    },
    waking({ seconds, slower }) {
      doc.waking = {
        at: now(),
        ...(seconds !== undefined ? { seconds } : {}),
        ...(slower ? { slower } : {}),
      };
      soon();
    },
    awake() {
      if (!doc.waking) return;
      delete doc.waking;
      soon();
    },
    async calls(calls, text) {
      over();
      doc.text = text;
      doc.calls.push(...calls);
      atOnce();
      await writing;
    },
    result(id, output) {
      const call = doc.calls.find((c) => c.id === id);
      if (call) call.output = output;
      soon();
    },
    async settle() {
      clearTimeout(timer);
      timer = undefined;
      dirty = false;
      await writing;
    },
    async flush() {
      atOnce();
      await writing;
    },
    done(tx) {
      doc = fresh();
      return tx.db.collection("live").deleteOne({ _id: run }, NO_ANSWER);
    },
  };
}
