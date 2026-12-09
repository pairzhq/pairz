import type { ScheduleDef } from "../../../runtime/mod.ts";

// Files uploaded to send that no message sent within a day go.
export default { every: "1h", call: "chat.prune", input: {} } satisfies ScheduleDef;
