/**
 * A table's JSON is what the screen shows, as rc.98 wrote it: each cell its column's words ("$12.50",
 * "Paid"), in both of JSON's shapes. `values: "typed"`, asked for, keeps a number a number and a
 * boolean a boolean: the field at the column's key, even where the column's own `text` formats it
 * (a price in cents, a status code, an epoch date), so it's the stored value, not its words. A
 * column whose key holds neither is its words. `values: "raw"` gives the fields as they are.
 */
import assert from "node:assert/strict";
import { act, createElement, type ReactNode } from "react";
import { test } from "../../../testing/mod.ts";
import { tableSheet } from "../toolkit/table-sheet.ts";
import { loadTsx } from "./load-tsx.ts";
import { page } from "./page.ts";

const { DataTable } = await loadTsx(() => import("../toolkit/data-table.tsx"));

type Sale = {
  id: number;
  cents: number;
  status: number;
  paid: boolean;
  at: number;
  customer: { name: string };
};
const STATUS = ["Open", "Sent", "Paid"];
const AT = Date.UTC(2025, 11, 10);
const sales: Sale[] = [
  { id: 7, cents: 1250, status: 2, paid: true, at: AT, customer: { name: "Ana" } },
];
const columns = [
  { key: "id", title: "Id" },
  { key: "cents", title: "Total", text: (s: Sale) => "$" + (s.cents / 100).toFixed(2) },
  { key: "status", title: "Status", text: (s: Sale) => STATUS[s.status] },
  { key: "paid", title: "Paid", text: (s: Sale) => (s.paid ? "Yes" : "No") },
  { key: "at", title: "Date", text: (s: Sale) => new Date(s.at).toISOString().slice(0, 10) },
  { key: "customer", title: "Customer", text: (s: Sale) => s.customer.name },
];
const words = {
  Id: "7",
  Total: "$12.50",
  Status: "Paid",
  Paid: "Yes",
  Date: "2025-12-10",
  Customer: "Ana",
};
const typed = { Id: 7, Total: 1250, Status: 2, Paid: true, Date: AT, Customer: "Ana" };
const byPlace = (cells: unknown[]) => Object.fromEntries(cells.map((cell, i) => [i, cell]));

test("a sheet's cells: the words shown, or, asked for, typed fields or raw ones", () => {
  assert.deepEqual(tableSheet(columns, sales).rows, [Object.values(words)]);
  assert.deepEqual(tableSheet(columns, sales, [], "typed").rows, [Object.values(typed)]);
  assert.deepEqual(tableSheet(columns, sales, [], "raw").rows, [
    [7, 1250, 2, true, AT, "[object Object]"],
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

test("a table's JSON is the words it shows, as before; typed only when it asks", () =>
  page(async (render) => {
    assert.deepEqual(await downloaded(render), [words]);
    assert.deepEqual((await downloaded(render, { json: "table" })).data, [
      byPlace(Object.values(words)),
    ]);
    assert.deepEqual(await downloaded(render, { values: "typed" }), [typed]);
    assert.deepEqual((await downloaded(render, { json: "table", values: "typed" })).data, [
      byPlace(Object.values(typed)),
    ]);
  }));
