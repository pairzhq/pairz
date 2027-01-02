// Who manages every space that sees an integration changes it; its people's sign-ins are their own.
export default {
  mcpServer: { write: "manage", list: true, seen: "mcp.seen" },
};
