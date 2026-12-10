import type { ScheduleDef } from "../../../runtime/mod.ts";

// Tool results saved before results were kept small are kept small, once (a deploy).
export default { once: true, call: "chat.keep", input: {}, retries: 5 } satisfies ScheduleDef;
