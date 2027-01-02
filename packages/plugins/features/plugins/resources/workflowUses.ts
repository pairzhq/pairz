import { usesOnBoard } from "../lib/uses.ts";

// The prices that name a board's columns or fields (boards' `boardUses`): whoever takes one off is
// told which plugin charges by it.
export default { prices: { find: usesOnBoard } };
