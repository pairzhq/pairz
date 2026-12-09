/**
 * Work a computer couldn't do answers `{ error: { message, code } }` (see
 * workloads.ts): as an Error with that code, for whoever called; else
 * undefined.
 */
import { failure } from "../../../../runtime/mod.ts";
import type { Failed } from "./workloads.ts";

export function failed(answer: unknown): (Error & { code: string }) | undefined {
  const error = (answer as Partial<Failed> | null)?.error;
  if (!error || typeof error !== "object" || typeof error.message !== "string") return undefined;
  // The computer's own words for what it couldn't do: for whoever asked, a model included.
  return failure(String(error.code ?? "failed"), error.message, { public: true });
}
