/** For tests: an app whose Action says it used something (`use.say`), rated as any use. */
import { defineAction, defineFeature, type Use } from "../../../runtime/mod.ts";
import { use } from "../contract.ts";

export const says = defineFeature({
  name: "says",
  actions: {
    "use.say": defineAction({
      input: { type: "object" },
      run: (ctx, input) => use(ctx, input as unknown as Use),
    }),
  },
});
