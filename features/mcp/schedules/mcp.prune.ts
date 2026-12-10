// What's past goes: counters, receipts, openings (see actions/mcp.prune.ts).
export default { every: "10m", call: "mcp.prune", input: {} };
