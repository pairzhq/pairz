import { identity } from "pairz/features/access/identity";
import manual from "./features/manual/mod.ts";
import orders from "#pairz/features/orders/mod.ts";

export function features() {
  return [identity, [orders, manual]];
}
