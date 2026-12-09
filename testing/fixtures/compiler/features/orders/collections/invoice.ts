import { defineCollection } from "pairz";
import type { Invoice } from "../contract.ts";

export default defineCollection<Invoice>({
  indexes: [["customerId"]],
  queries: {
    customers: async (invoices) =>
      (await invoices.find({})).map((row) => [
        row.customerId.toUpperCase(),
        row._id.toUpperCase(),
      ]),
    // Typed params give the query its input.
    billed: (invoices, params: Pick<Invoice, "customerId">) =>
      invoices.countDocuments({ customerId: params.customerId }),
  },
});
