/**
 * Billing's contract (`@pairz/billing/contract`): credits', what a payment
 * provider tells it (`PaymentFact`, `PeriodFact`, `PlanFact`), a plan's terms
 * and how they're read, for features built on it. The rest is reached by name,
 * through the runtime (`billing.apply`, `billing.state`…).
 */
export * from "./features/credits/contract.ts";
