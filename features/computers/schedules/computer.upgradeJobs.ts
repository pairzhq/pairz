import type { ScheduleDef } from "../../../runtime/mod.ts";

// Jobs agents are told of, kept the old ways, are kept as jobs, once, as a deploy first starts.
export default {
  once: true,
  call: "computer.upgradeJobs",
  input: {},
  retries: 5,
} satisfies ScheduleDef;
