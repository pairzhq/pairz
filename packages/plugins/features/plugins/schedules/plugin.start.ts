import type { ScheduleDef } from "pairz";

// What a new org starts with, once, as it first opens; one that didn't finish, each time it does.
export default { once: true, call: "plugin.start", input: {}, retries: 5 } satisfies ScheduleDef;
