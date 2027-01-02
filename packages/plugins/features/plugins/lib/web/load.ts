/**
 * What the plugins' screens read: `plugin.list` and `plugin.get`, asked
 * again when an install record they show changes (`stamp`, from the live
 * records), so an install someone else started shows here too.
 */
import { useCallback, useEffect, useState } from "react";
import type { Install, Listed, Shown } from "../../contract.ts";
import { say } from "./words.ts";

export type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What tells when a space's installs changed enough to ask again: which there are, and their state. */
export const stampOf = (records: Install[] = []): string =>
  records.map(({ _id, state, version, in: list }) => [_id, state, version, ...list].join()).sort()
    .join(";");

/** A refusal's words, else that it didn't work. */
export const wordsOf = (error: unknown): string =>
  (error as { code?: string; message?: string }).code
    ? (error as { message: string }).message
    : say("failed");

/** What an Action answers: asked as its screen opens, again as `stamp` changes, and by `load`. */
export function useAnswer<T>(
  call: Call,
  action: string,
  input: Record<string, string>,
  stamp = "",
) {
  const [answer, setAnswer] = useState<T>();
  const [failed, setFailed] = useState<string>();
  const key = JSON.stringify(input);
  const load = useCallback(
    () =>
      call<T>(action, JSON.parse(key)).then(
        (found) => (setAnswer(found), setFailed(undefined)),
        (error) => setFailed(wordsOf(error)),
      ),
    [call, action, key],
  );
  useEffect(() => void load(), [load, stamp]);
  return { answer, failed, load };
}

export const useList = (call: Call, space: string, stamp: string) =>
  useAnswer<{ manage: boolean; plugins: Listed[] }>(call, "plugin.list", { space }, stamp);

export const useOne = (call: Call, plugin: string, space: string, stamp: string) =>
  useAnswer<Shown>(call, "plugin.get", { plugin, space }, stamp);
