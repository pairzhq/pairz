// What a model reads of a call, in a turn or over MCP: its answer, as the tool said it.
export default (call: { output: string }): string => call.output;
