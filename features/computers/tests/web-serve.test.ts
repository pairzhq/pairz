/**
 * Computers and previews on the web, their logic: what a job serves and its
 * preview's address; a job to start from the form; and an agent's ask to
 * publish, in words.
 */
import { assert, assertEquals } from "@std/assert";
import type { Preview } from "../collections/preview.ts";
import { addressOf, asked, publishOf, sentence } from "../lib/web/asked.ts";
import {
  jobToStart,
  portsOf,
  previewOfJob,
  previewsAt,
  serves,
  shown,
} from "../lib/web/previews.ts";
import { test } from "../../../testing/mod.ts";

test("what a job serves, and its preview's address", () => {
  assertEquals(portsOf({ port: 3000, ports: [3000, 24678] }), [3000, 24678]);
  assertEquals(portsOf({ ports: [5173] }), [5173]);
  assertEquals(portsOf({}), []);
  assertEquals(serves({ running: true, ports: [8080] }), true);
  assertEquals(serves({ running: false, port: 8080 }), false);
  assertEquals(serves({ running: true }), false);
  assertEquals(shown("https://abc-preview.pairz.dev/"), "abc-preview.pairz.dev");
  const p = (over: Partial<Preview>): Preview => ({
    _id: "p",
    computer: "c1",
    space: "s1",
    folder: "acme",
    who: "person:ana",
    port: 3000,
    by: "ana",
    visibility: "members",
    at: "2026-10-30T10:00:00.000Z",
    ...over,
  });
  const previews = [
    p({ _id: "old", job: "j1", at: "2026-10-30T09:00:00.000Z" }),
    p({ _id: "new", job: "j1" }),
    p({ _id: "theirs", computer: "c2" }),
    p({ _id: "there", space: "s2" }),
  ];
  const here = previewsAt(previews, "c1", "s1");
  assertEquals(here.map((x) => x._id), ["new", "old"]);
  assertEquals(previewOfJob(here, "j1")?._id, "new");
  assertEquals(previewOfJob(here, "j2"), undefined);
});

test("a job to start, from the form: its port and whether it's kept", () => {
  assertEquals(jobToStart({ command: " npm run dev ", name: "", port: "", keep: false }), {
    command: "npm run dev",
  });
  assertEquals(jobToStart({ command: "npm start", name: "web", port: "3000", keep: true }), {
    command: "npm start",
    name: "web",
    port: 3000,
    keep: true,
  });
  assert("error" in jobToStart({ command: "x", name: "", port: "70000", keep: false }));
  assert("error" in jobToStart({ command: "  ", name: "", port: "", keep: false }));
});

test("an agent's ask to publish, in words", () => {
  const ask = {
    agent: "assistant",
    work: "publish",
    detail: "publish My Shop from job dev on port 3000 from web",
  };
  assertEquals(publishOf(ask.detail), { name: "My Shop", job: "dev", port: 3000, path: "web" });
  assertEquals(publishOf("publish Notes"), { name: "Notes" });
  assertEquals(publishOf("publish Site on port 8080"), { name: "Site", port: 8080 });
  // A preview's: where it'll be, then what it's served from.
  assertEquals(publishOf("publish shop at https://shop.pairz.app/ from job web on port 5173"), {
    name: "shop",
    job: "web",
    port: 5173,
  });
  assertEquals(publishOf("publish a link anyone can open from job web"), {
    name: "a link anyone can open",
    job: "web",
  });
  assertEquals(asked(ask), { verb: "publish", wants: "wants to publish", what: "My Shop" });
  assertEquals(sentence(ask), "assistant wants to publish My Shop");
  const at = { ...ask, preview: "https://my-shop.pairz.app" };
  assertEquals(addressOf(at), "https://my-shop.pairz.app");
  assertEquals(addressOf({ work: "writes", preview: "https://x.app" }), undefined);
  assertEquals(sentence(at), "assistant wants to publish My Shop at https://my-shop.pairz.app");
});
