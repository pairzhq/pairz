/**
 * The agents theme's contracts, for features built on it, in Pairz or
 * outside it (`pairz/features/agents/contract`): each feature's contract.ts,
 * the shapes of its documents and resource kinds and the little code that
 * goes with them (`tool()`, `agentsOf`, `SEND`…), and nothing else. Safe in
 * the browser; features reach the rest by name, through the runtime.
 */
export * from "./chat/contract.ts";
export * from "./skills/contract.ts";
export * from "./routines/contract.ts";
export * from "./openapi/contract.ts";
export * from "./webtools/contract.ts";
