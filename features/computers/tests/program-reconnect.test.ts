/**
 * How the computer program connects again after a connection drops (lib/program/reconnect.ts):
 * it says why the connection was lost, once per drop, then waits as oxian-js would.
 */
import { assert, assertEquals } from "@std/assert";
import { reconnects, whyOf } from "../lib/program/reconnect.ts";
import { test } from "../../../testing/mod.ts";

test("a drop says why, once: its error, with what caused it (a socket's close code and reason)", async () => {
  const said: string[] = [];
  const delay = reconnects((why) => said.push(why));
  const lost = Object.assign(new Error("connection lost"), {
    code: "connection_lost",
    cause: { code: 1006, reason: "abnormal closure" },
  });
  const waits = [];
  for (let attempt = 1; attempt <= 12; attempt++) {
    waits.push(await delay({ attempt, error: lost, credentialKind: "registration" }));
  }
  assertEquals(said, ["connection_lost connection lost: 1006 abnormal closure"]);
  // From about 250 ms, doubling, at most 30 s.
  assert(waits[0]! >= 200 && waits[0]! <= 300, `first wait ${waits[0]}`);
  assert(waits.every((ms) => ms !== null && ms <= 36_000), `waits ${waits}`);
  assert(waits.at(-1)! >= 24_000, `last wait ${waits.at(-1)}`);
});

test("an error with nothing to say is said so; a long one is cut to a line", () => {
  assertEquals(whyOf(undefined), "no reason given");
  assertEquals(whyOf("socket closed"), "socket closed");
  assertEquals(whyOf(new Error("x".repeat(500))).length, 300);
});
