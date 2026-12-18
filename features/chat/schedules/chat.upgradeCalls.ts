import type { ScheduleDef } from "../../../runtime/mod.ts";

// The calls of releases before rc.106 are kept as what comes back is now, once, as a deploy first
// starts.
export default {
  once: true,
  call: "chat.upgradeCalls",
  input: {},
  retries: 5,
} satisfies ScheduleDef;
