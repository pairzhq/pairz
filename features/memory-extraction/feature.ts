/**
 * Memories that arrive on their own: the extractor model reads every few
 * messages, and what a conversation said before going quiet.
 */
import type { Feature } from "../../runtime/mod.ts";
import { memorySettings } from "../memory/contract.ts";

export default {
  requires: ["memory", "models"],
  // Off without its model: nothing is read, and memories come only as agents remember them.
  async check(merged) {
    const { extractor } = memorySettings(merged);
    if (!extractor) return "off until the memory resource has its extractor model";
    await merged.call("models.check", { model: extractor, port: "llm" });
  },
} satisfies Partial<Feature>;
