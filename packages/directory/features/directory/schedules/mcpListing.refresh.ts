// The MCP registry's list: a run every few minutes until it's whole, and then what changed, each hour.
export default { every: "5m", call: "mcpListing.refresh", input: {} };
