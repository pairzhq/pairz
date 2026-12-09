/** Who changes a line's blocks: those who manage its space (`voice.block`, `voice.unblock`). */
import type { Context } from "../../../runtime/mod.ts";
import { must } from "../../access/spaces/contract.ts";

export const manage = (ctx: Context, space: string) =>
  must(ctx, "manage", space, "Only those who manage this space block a caller.");
