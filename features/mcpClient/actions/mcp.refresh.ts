/** `mcp.refresh`: asks a connection's server for its tools again. Unrecorded. */
import { defineAction, inPerson } from "../../../runtime/mod.ts";
import { ready } from "../lib/own.ts";
import { check } from "../lib/signin.ts";

export default defineAction({
  description: "Asks a connection's server for its tools again",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection: string;
  }) => check(ctx, (await ready(ctx, input.connection))._id),
});
