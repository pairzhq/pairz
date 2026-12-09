import type { ThreadsSettings } from "../../agents/chat/contract.ts";

// Threads as channels: added by name from a space's list, the space opening on the last one.
export default {
  create: "list",
  named: true,
  landing: "last",
  starter: "general",
  replies: "folded",
} satisfies ThreadsSettings;
