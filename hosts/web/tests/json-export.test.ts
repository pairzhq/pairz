/**
 * A table's JSON is typed: a number stays a number, and a boolean a boolean, though the screen shows
 * them as words ("$12.50", "Yes"), in both of JSON's shapes. A column whose key holds no number or
 * boolean (text, or a value its `text` makes) is its words. `values: "display"` gives the words of
 * every cell, as before; `values: "raw"` the fields as they are.
 */
import assert from "node:assert/strict";
import { act, createElement, type ReactNode } from "react";
import { test } from "../../../testing/mod.ts";
import { tableSheet } from "../toolkit/table-sheet.ts";
import { loadTsx } from "./load-tsx.ts";
import { page } from "./page.ts";

const { DataTable } = await loadTsx(() => import("../toolkit/data-table.tsx"));

type Sale = { id: number; total: number; paid: boolean; customer: { name: string } };
const sales: Sale[] = [{ id: 7, total: 12.5, paid: true, customer: { name: "Ana" } }];
const columns = [
  { key: "id", title: "Id" },
  { key: "total", title: "Total", text: (s: Sale) => `$${s.total.toFixed(2)}` },
  { key: "paid", title: "Paid", text: (s: Sale) => (s.paid ? "Yes" : "No") },
  { key: "customer", title: "Customer", text: (s: Sale) => s.customer.name },
];

test("a sheet's typed cells: numbers and booleans from the field, the rest as shown", () => {
  assert.deepEqual(tableSheet(columns, sales, [], "typed").rows, [[7, 12.5, true, "Ana"]]);
  assert.deepEqual(tableSheet(columns, sales).rows, [["7", "$12.50", "Yes", "Ana"]]);
  assert.deepEqual(tableSheet(columns, sales, [], "raw").rows, [
    [7, 12.5, true, "[object Object]"],
  ]);
});

/** The JSON a table downloads, with these export options. */
async function downloaded(render: (node: ReactNode) => Promise<void>, options?: unknown) {
  await render(
    createElement(DataTable, {
      columns,
      rows: sales,
      rowKey: (s: Sale) => s.id,
      exports: ["json"],
      ...(options ? { tableExportOptions: options } : {}),
    }),
  );
  let url = "";
  const take = (event: Event) => {
    if (event.target instanceof window.HTMLAnchorElement) {
      event.preventDefault();
      url = event.target.href;
    }
  };
  document.addEventListener("click", take);
  try {
    document.querySelector<HTMLElement>('[role="menu"]')!.hidePopover = () => {};
    await act(() => document.querySelector<HTMLElement>('[role="menuitem"]')!.click());
    return JSON.parse(await (await fetch(url)).text());
  } finally {
    document.removeEventListener("click", take);
  }
}

test("a table's JSON keeps numbers and booleans typed, unless it asks for its words", () =>
  page(async (render) => {
    assert.deepEqual(await downloaded(render), [
      { Id: 7, Total: 12.5, Paid: true, Customer: "Ana" },
    ]);
    assert.deepEqual((await downloaded(render, { json: "table" })).data, [
      { 0: 7, 1: 12.5, 2: true, 3: "Ana" },
    ]);
    assert.deepEqual(await downloaded(render, { values: "display" }), [
      { Id: "7", Total: "$12.50", Paid: "Yes", Customer: "Ana" },
    ]);
    assert.deepEqual((await downloaded(render, { json: "table", values: "display" })).data, [
      { 0: "7", 1: "$12.50", 2: "Yes", 3: "Ana" },
    ]);
  }));
