/**
 * `pairz docs` on the repository's docs, as an installed package has them: the
 * listing, a page, a section by its heading's words or its link, an export by
 * its name, and what it says when a query matches many or none.
 */
import assert from "node:assert/strict";
import { docs } from "../docs.ts";
import { test } from "../../testing/mod.ts";

const root = new URL("../../docs/", import.meta.url);
const said = async (...args: string[]) => {
  let out = "";
  await docs(args, { root, write: (text) => out += text });
  return out;
};

test("pairz docs lists the pages with their sizes, and each guide's sections", async () => {
  const out = await said();
  assert.match(out, /\n {2}guides\/the-web-toolkit {2}The web toolkit {2}\(\d+ kB\)\n/);
  assert.match(out, /\n {4}Forms {2}\([\d.]+ kB, #forms\)\n/);
  assert.match(out, /\n {2}digest {2}The API in brief {2}\(\d+ kB\)\n/);
  // A feature's page is one name on the features' line, not a line of its own.
  assert.match(out, /\n {2}reference\/features\/<name>: accounts \(/);
});

test("pairz docs prints one section, by its heading's words or its link", async () => {
  const byWords = await said("a", "record", "in", "a", "dialog");
  assert.match(byWords, /^docs\/guides\/the-web-toolkit\.md#a-record-in-a-dialog {2}\(/);
  assert.match(byWords, /\n## A record in a dialog\n/);
  assert.doesNotMatch(byWords, /\n## Showing a refused field\n/);
  assert.equal(await said("docs/guides/the-web-toolkit.md#a-record-in-a-dialog"), byWords);
  // A long page prints its outline.
  const page = await said("reference");
  assert.match(page, /^docs\/reference\.md: Reference/);
  assert.match(page, /\n {2}Find it, by job {2}\(\d+ kB, #find-it-by-job\)/);
});

test("pairz docs prints an export whole, and where the docs explain it", async () => {
  const out = await said("RecordDialog");
  assert.match(out, /import \{ RecordDialog \} from "pairz\/web";\nfunction RecordDialog/);
  assert.match(out, /Explained in:\n {2}pairz docs guides\/the-web-toolkit#a-record-in-a-dialog/);
  // An object's members, a line each, with their docs.
  assert.match(await said("createRuntime"), /\n {2}\/\*\* Executors in this process/);
});

test("pairz docs lists the sections a query matches, and says when none do", async () => {
  // The sections called that first, then those whose heading says it among other words.
  const out = await said("dates");
  assert.match(out, /^\d+ sections match "dates"/);
  assert.match(out, /:\n {2}pairz docs guides\/the-web-toolkit#dates {2}Dates {2}\(/);
  assert.match(out, /\n {2}pairz docs guides\/the-web-toolkit#reading-typed-dates-and-times /);
  assert.doesNotMatch(out, /#updates/);
  await assert.rejects(said("no such thing anywhere"), /Nothing in the docs is called/);
  await assert.rejects(said("reference#no-such-heading"), /has no heading #no-such-heading/);
});
