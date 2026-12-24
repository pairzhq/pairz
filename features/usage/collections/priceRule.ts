/**
 * Price rules: what plugins charge, as data the runtime applies to each
 * event as it's saved (runtime/prices.ts, which says how). Only an install
 * writes them, as its own grant (`plugins`), once what it brings has been
 * checked: no Action here does, nor may any feature's as whoever called it.
 * Each says what a use costs too, so only the system reads them.
 */
import { defineCollection, type Json, type PriceRule } from "../../../runtime/mod.ts";

// A rule as the runtime reads it; its formulas nest, which no schema of a type can say.
type Fields = Omit<PriceRule, "_id" | "cost" | "price"> & { cost?: Json; price?: Json };

export default defineCollection<Fields>({ prices: "plugins" });
