/**
 * `mcp.refresh`: asks a connection's server for its tools again; or, by who
 * may change it, checks an entry nobody signs in to again (`server`), which
 * turns it back on once it no longer asks for a sign-in. Unrecorded.
 */
import { defineAction, failure, inPerson } from "../../../runtime/mod.ts";
import { changeable, modeOf, probeEntry, servers } from "../lib/catalog.ts";
import { ready } from "../lib/own.ts";
import { check } from "../lib/signin.ts";

export default defineAction({
  description:
    "Asks a connection's server, or an integration nobody signs in to, for its tools again",
  record: false,
  allow: inPerson,
  run: async (ctx, input: {
    /** @maxLength 64 */
    connection?: string;
    /** @maxLength 64 */
    server?: string;
  }) => {
    if (input.connection) return check(ctx, (await ready(ctx, input.connection))._id);
    const entry = await changeable(ctx, input.server ?? "");
    if (modeOf(entry) !== "none" || entry.status !== "approved") {
      throw failure("invalid", "Only an approved integration nobody signs in to is checked so", {
        public: true,
      });
    }
    try {
      const done = await probeEntry(ctx, entry);
      return { server: done._id, status: "connected", tools: (done.listed ?? []).map((t) => t.as) };
    } catch (error) {
      if ((error as { code?: string }).code === "mcp_signs_in") {
        await servers(ctx).updateOne({ _id: entry._id }, {
          $set: { problem: (error as Error).message },
        });
      }
      throw error;
    }
  },
});
