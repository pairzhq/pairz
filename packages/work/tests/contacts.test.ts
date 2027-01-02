/**
 * Contacts (people outside the org, writing on a line) are let into nothing of
 * work's: workflows, what their columns do, and documents are the org's people's and their agents'.
 */
import { assertEquals } from "@std/assert";
import { openTo, test } from "pairz/testing";
import { columnActions, documents, workflows } from "../mod.ts";

test("no Action, query or event of work's features is open to a contact", () => {
  assertEquals(
    openTo({ kind: "contact", id: "c-someone" }, [workflows, columnActions, documents]),
    [],
  );
});
