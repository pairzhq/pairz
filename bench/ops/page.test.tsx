/**
 * The operation budget of showing a conversation: the web's conversation View
 * (`web.thread`) rendered for a 20-message conversation, held under a
 * ceiling about 20% above what was measured (13 calls, 2026-12-08; 21
 * before, with a read for each message to the person asking whether an agent
 * waits on it). See budget.test.ts.
 */
import { assert } from "@std/assert";
import { test } from "../../testing/mod.ts";
import { webShell } from "../../features/interfaces/web/mod.ts";
import { chatWeb } from "../../features/agents/web.tsx";
import { ana, cost, start } from "./app.ts";

const SHOWN = { calls: 16, jobs: 1 };

test("showing a 20-message conversation costs at most 16 calls, in one job", async () => {
  const { runtime, space } = await start([webShell, chatWeb]);
  try {
    const { thread } = await runtime.call<{ thread: string }>("chat.send", {
      text: "hello",
      in: space,
    }, { actor: ana });
    await runtime.idle();
    // 18 more, Ana's and the assistant's in turn: half of them to her, none a reply.
    const base = Date.parse("2026-11-01T00:00:00Z");
    await runtime.call("chat.import", {
      thread,
      in: space,
      messages: Array.from({ length: 18 }, (_, k) => ({
        id: `old-${k}`,
        from: k % 2 ? "assistant" : "ana",
        to: [k % 2 ? "ana" : "assistant"],
        text: `message ${k}`,
        at: new Date(base + k * 60_000).toISOString(),
      })),
    });
    for (let i = 0; i < 2; i++) {
      const got = await cost(
        runtime,
        () =>
          runtime.render("web.thread", { _id: thread }, {
            viewer: { kind: "person", name: "ana" },
          }),
      );
      assert(
        got.calls <= SHOWN.calls && got.jobs <= SHOWN.jobs,
        `${got.calls} calls and ${got.jobs} jobs, over ${SHOWN.calls} and ${SHOWN.jobs}`,
      );
    }
  } finally {
    await runtime.close();
  }
});
