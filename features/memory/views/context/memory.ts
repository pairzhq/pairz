// In the system text: how to use memory. The same everywhere, so cached.
import type { ViewContext } from "../../../../runtime/mod.ts";
import type { Thread } from "../../../agents/chat/contract.ts";
import { GUIDE } from "../../lib/scope.ts";
import { applies } from "../../lib/settings.ts";

export default (_thread: Thread, ctx: ViewContext) =>
  applies(ctx, ctx.viewer?.name ?? "") ? GUIDE : undefined;
