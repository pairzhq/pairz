/**
 * How the computer program connects again after a connection drops (lib/program/reconnect.ts):
 * it says why the connection was lost, and why it still can't connect when that changes, then
 * waits as oxian-js would.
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

test("a drop that lasts says why it still can't connect, once for each new cause", async () => {
  const said: string[] = [];
  const delay = reconnects((why, attempt) => said.push(`${attempt}: ${why}`));
  const lost = { code: "connection_lost", message: "connection lost" };
  const refused = { code: "ECONNREFUSED", message: "connect refused" };
  const bad = { code: "handshake_failed", message: "unexpected response 530" };
  for (
    const [attempt, error] of [[1, lost], [2, refused], [3, refused], [4, bad], [5, bad]] as const
  ) {
    await delay({ attempt, error, credentialKind: "resume" });
  }
  // A new drop says why again, even for the same cause.
  await delay({ attempt: 1, error: bad, credentialKind: "resume" });
  assertEquals(said, [
    "1: connection_lost connection lost",
    "2: ECONNREFUSED connect refused",
    "4: handshake_failed unexpected response 530",
    "1: handshake_failed unexpected response 530",
  ]);
});

test("an error with nothing to say is said so; a long one is cut to a line", () => {
  assertEquals(whyOf(undefined), "no reason given");
  assertEquals(whyOf("socket closed"), "socket closed");
  assertEquals(whyOf(new Error("x".repeat(500))).length, 300);
});
