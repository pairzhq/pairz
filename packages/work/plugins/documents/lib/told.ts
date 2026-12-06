/**
 * A tool's call as a model reads it, in a turn or over MCP (its `tool:<name>` View): its
 * answer as said, which the tool wrote as its caller reads.
 */
export default (call: { output: string }): string => call.output;
