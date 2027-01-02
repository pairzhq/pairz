/**
 * Views observed for what they return, not drawn, as the page's person
 * (`web()`'s connection), while a component is shown: the palette's lists,
 * or what a page reads only once it's asked for (a workflow's older cards).
 * Given new hints (what's typed), a View is observed again, and keeps its
 * last answer until the new one is ready, so nothing blinks (what both read
 * stays watched, and answers at once); one no longer asked for, or its
 * component gone, stops.
 *
 * ```tsx
 * const { values: [older] } = useOutputs(asked ? [{ kind: "workflow.cards", item: { _id } }] : []);
 * ```
 */
import { useEffect, useReducer, useRef, useSyncExternalStore } from "react";
import type { Client } from "../../runtime/client.ts";
import type { Observation } from "../../runtime/mod.ts";
import { session } from "./session.ts";

type Slot = {
  /** What it shows, and what it was asked with. */
  shown?: Observation;
  key?: string;
  /** Asked again, not ready yet. */
  next?: { key: string; observation: Observation };
  off?: () => void;
};

const keyOf = (source: { kind: string; item?: unknown; hints?: unknown }) =>
  JSON.stringify([source.kind, source.item ?? {}, source.hints ?? {}]);

const closed = (slot: Slot) => {
  slot.off?.();
  slot.shown?.close();
  slot.next?.observation.close();
};

/** What Views return, not drawn: each one's latest (undefined until its first), and if any is to come. */
export function useOutputs(
  sources: { kind: string; item?: unknown; hints?: Record<string, unknown> }[],
): { values: unknown[]; loading: boolean } {
  const slots = useRef(new Map<string, Slot>());
  const [, redraw] = useReducer((n: number) => n + 1, 0);
  const ids = sources.map((s, i) => `${i}:${s.kind}`);
  const keys = sources.map(keyOf);

  useEffect(() => {
    const { client, viewer } = session;
    if (!client) return;
    sources.forEach((source, i) => {
      const id = ids[i];
      const key = keys[i];
      const slot = slots.current.get(id) ?? slots.current.set(id, {}).get(id)!;
      if (slot.key === key || slot.next?.key === key) return;
      slot.next?.observation.close();
      const observation = client.observe(source.kind, source.item ?? {}, {
        ...(viewer ? { viewer } : {}),
        hints: source.hints ?? {},
      });
      slot.next = { key, observation };
      void observation.ready.then(() => {
        if (slot.next?.observation !== observation) return;
        closed({ ...slot, next: undefined });
        slot.shown = observation;
        slot.key = key;
        slot.next = undefined;
        slot.off = observation.subscribe(redraw);
        redraw();
      });
    });
    for (const [id, slot] of slots.current) {
      if (ids.includes(id)) continue;
      closed(slot);
      slots.current.delete(id);
    }
  }, [JSON.stringify(keys)]);

  useEffect(() => () => {
    for (const slot of slots.current.values()) closed(slot);
    slots.current.clear();
  }, []);

  const outputs = ids.map((id) => slots.current.get(id)?.shown?.get());
  return {
    values: outputs.map((o) => o?.status === "ready" ? o.value : undefined),
    loading: outputs.some((o) => !o || o.status === "loading"),
  };
}

/** A View many components show something of, observed once while any does. */
type Once = {
  client?: Client;
  observation?: Observation;
  listeners: Set<() => void>;
  off?(): void;
  subscribe(listener: () => void): () => void;
  now(): unknown;
};
const once = new Map<string, Once>();

function onceOf(kind: string): Once {
  const known = once.get(kind);
  if (known) return known;
  const one: Once = {
    listeners: new Set(),
    subscribe(listener) {
      one.listeners.add(listener);
      const { client, viewer } = session;
      if (client && one.client !== client) {
        one.off?.();
        const observation = client.observe(kind, {}, viewer ? { viewer } : {});
        const heard = () => one.listeners.forEach((each) => each());
        const stop = observation.subscribe(heard);
        Object.assign(one, { client, observation });
        one.off = () => {
          stop();
          observation.close();
          one.client = one.observation = one.off = undefined;
        };
        void observation.ready.then(heard, () => {});
      }
      return () => {
        one.listeners.delete(listener);
        if (!one.listeners.size) one.off?.();
      };
    },
    now() {
      const output = one.client === session.client ? one.observation?.get() : undefined;
      return output?.status === "ready" ? output.value : undefined;
    },
  };
  once.set(kind, one);
  return one;
}

/**
 * What a View returns, not drawn, for a small component a page shows many times (a label on each
 * row of a list): observed once for all of them, as the page's person, while any is shown;
 * undefined until its first answer.
 *
 * ```tsx
 * const spaces = useSharedOutput("seen.spaces") as Spaces | undefined;
 * ```
 */
export function useSharedOutput(kind: string): unknown {
  const one = onceOf(kind);
  return useSyncExternalStore(one.subscribe, one.now, () => undefined);
}
