/**
 * What MCP's calls answer, and how long a call that changes things is
 * answered from its receipt (see collections/mcp_receipt.ts).
 */
import type { Thread } from "../../agents/chat/contract.ts";

/**
 * What a call answers: the text the model reads, whether it's an error, whether it ran, and
 * whether it's what an earlier, identical call answered (`again`), not done twice.
 */
export type Called = {
  text: string;
  isError?: true;
  ran: boolean;
  again?: true;
  /** What the tool returned, as it is, for a tool shown through a widget (16 KiB at most). */
  output?: string;
  /** A widget's own call (`app`), admitted: the route makes it. */
  admitted?: true;
};

/** What a public call answers: the text the model reads, and whether it's an error. */
export type PublicCalled = { text: string; isError?: true };

/** What the model is told of a call stopped at the server's timeout. */
export const TOO_LONG = "It took too long, so it was stopped: try again in a moment.";

/** What the `mcp:offered` View is asked: a line's tools, for a conversation's chat and client. */
export type Offering = { tools: string[]; thread: Thread; agent: string };

/** How long after its answer the same call asked again is answered from it, not run again. */
export const RESEND_MS = 120_000;
/** How long a call begun and never done runs again as itself; then its receipt goes. */
export const RERUN_MS = 900_000;
