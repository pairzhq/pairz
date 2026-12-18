import type { ScheduleDef } from "../../../runtime/mod.ts";

// The intents of releases before rc.106 are kept as the steps they were, once, as a deploy first
// starts.
export default {
  once: true,
  call: "chat.upgradeIntents",
  input: {},
  retries: 5,
} satisfies ScheduleDef;
