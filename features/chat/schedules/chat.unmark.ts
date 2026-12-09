import type { ScheduleDef } from "../../../runtime/mod.ts";

// The old marks come off once, as the runtime first starts with this release (a deploy).
export default { once: true, call: "chat.unmark", input: {}, retries: 5 } satisfies ScheduleDef;
