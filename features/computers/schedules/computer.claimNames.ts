import type { ScheduleDef } from "../../../runtime/mod.ts";

// Previews' labels and names claimed at the directory as names, once, as a deploy first starts.
export default {
  once: true,
  call: "computer.claimNames",
  input: {},
  retries: 5,
} satisfies ScheduleDef;
