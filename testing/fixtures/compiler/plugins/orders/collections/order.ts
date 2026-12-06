import { defineCollection } from "pairz";

export default defineCollection({
  schema: { type: "object", properties: { shipped: { type: "boolean" } } },
  queries: {
    pending: (orders) => orders.countDocuments({ shipped: false }),
    counted: {
      description: "Orders shipped or not.",
      run: (orders, { shipped }: { shipped: boolean }) => orders.countDocuments({ shipped }),
    },
    // A hand-written input wins.
    latest: {
      input: { type: "object", properties: { limit: { type: "integer" } } },
      run: (orders, params: { limit?: number }) => orders.find({}, { limit: params.limit ?? 1 }),
    },
  },
});
