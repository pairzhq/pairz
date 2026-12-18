/**
 * An agent's work, folded: a turn's steps (its tool calls) don't each take
 * a row. A turn that answered shows its answer, with its steps under "Show
 * work"; one still going (or stopped, or failed before answering) shows one
 * row where its first step was, its steps folded in it. What the turn sent
 * to people or other agents are messages of their own, and show as before.
 */
import type { Live } from "../../collections/live.ts";
import type { Message } from "../../collections/message.ts";

/** A turn's steps, as the row they fold into shows them. */
export type Work = {
  /** Its steps, oldest first. */
  steps: Message[];
  /** From its first step to its answer (or its last step, while it goes on), in ms. */
  ms: number;
  /** Whether it's still going: its agent is writing in that thread now. */
  running: boolean;
  /** Whether the row is the answer (the steps above it), or stands for the steps themselves. */
  answered: boolean;
};

const step = (m: Message) => !!m.toolCalls && !!m.turn;

/**
 * What a conversation shows, its turns' steps folded: the messages to show,
 * in order, and the work each carries, by its id.
 */
export function foldWork(
  said: Message[],
  live: Pick<Live, "agent" | "thread">[] = [],
): { shown: Message[]; work: Record<string, Work> } {
  const steps = new Map<string, Message[]>();
  for (const m of said) {
    if (!step(m)) continue;
    const key = `${m.thread}\n${m.turn}`;
    steps.set(key, [...steps.get(key) ?? [], m]);
  }
  if (!steps.size) return { shown: said, work: {} };
  // A turn's answer: its own message, in its thread (`<turn>:reply`; what it sent carries its turn
  // too).
  const answers = new Map<string, Message>();
  for (const m of said) {
    if (!m.turn || m._id !== `${m.turn}:reply`) continue;
    const key = `${m.thread}\n${m.turn}`;
    const own = steps.get(key);
    if (own && own[0].from === m.from && !answers.has(key)) answers.set(key, m);
  }
  const work: Record<string, Work> = {};
  const hidden = new Set<string>();
  for (const [key, own] of steps) {
    const first = own[0], last = own[own.length - 1];
    const answer = answers.get(key);
    const row = answer ?? first;
    const end = answer ?? last;
    for (const m of own) if (m !== row) hidden.add(m._id);
    work[row._id] = {
      steps: own,
      ms: Math.max(0, Date.parse(end.at) - Date.parse(first.at)),
      running: !answer && live.some((l) => l.agent === first.from && l.thread === first.thread),
      answered: !!answer,
    };
  }
  return { shown: said.filter((m) => !hidden.has(m._id)), work };
}

/** How long, in a few characters: "40 s", "3 min", "1 h 5 min". */
export function took(ms: number): string {
  const s = Math.round(ms / 1000);
  if (s < 60) return `${s} s`;
  const min = Math.round(s / 60);
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}`;
}
