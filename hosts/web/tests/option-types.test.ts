/**
 * The web entry names what its pieces take, so an app looks an option up instead of guessing it:
 * each piece's props (`InputProps`, `TabsProps<T>`…), the options they hold (`Tab`,
 * `ConfirmOptions`…), and the icons' names (`ICONS`, `IconName`, `IconLike`). A prop a piece
 * doesn't have fails the type check, which this file's own check proves.
 */
import { assert, assertEquals } from "@std/assert";
import { test } from "../../../testing/mod.ts";
import type {
  ConfirmOptions,
  DataTableProps,
  FieldProps,
  IconLike,
  IconName,
  InputProps,
  Tab,
  TabsProps,
  TextProps,
  ToolbarProps,
} from "../mod.ts";
import { loadTsx } from "./load-tsx.ts";

const { ICONS } = await loadTsx(() => import("../mod.ts"));

test("the web entry exports each piece's props, its options' types and the icons' names", () => {
  const tabs: TabsProps<"open" | "done">["tabs"] = [{ value: "open", label: "Open" }];
  // @ts-expect-error A tab's key is `value`, not `id`.
  const byId: Tab<"open"> = { id: "open", label: "Open" };
  const ask: ConfirmOptions = { title: "Delete it?", message: "It can't be undone." };
  // @ts-expect-error A confirmation's words under its title are `message`.
  const described: ConfirmOptions = { title: "Delete it?", description: "Gone." };
  const field: FieldProps = { label: "Price", hint: "Before tax", children: null };
  const input: InputProps = { addon: "$", placeholder: "0.00" };
  const text: TextProps = { align: "center", children: "x" };
  const bar: ToolbarProps = { start: "a" };
  const table: Pick<DataTableProps<{ id: string }>, "empty" | "rowKey"> = {
    empty: "No customers yet",
    rowKey: (row) => row.id,
  };
  const icon: IconLike = "trash";
  // @ts-expect-error A name the toolkit doesn't have.
  const guessed: IconName = "receipt-long";
  assert(ICONS.includes("trash") && ICONS.includes("credit-card"));
  assertEquals(new Set(ICONS).size, ICONS.length);
  assert([tabs, byId, ask, described, field, input, text, bar, table, icon, guessed].length);
});
