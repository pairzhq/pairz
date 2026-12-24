/**
 * Work by an agent that came from outside (its `outside`: one made by someone
 * its people don't know, installed rather than written here), which is let
 * reach less than the person it's for:
 *
 * - no Personal space, anyone's, nor what was learned there (reach.ts);
 * - only the integrations it lists (mcpClient);
 * - no tool that says it isn't for one (chat's `Tool.outside`: a computer's);
 * - nowhere but the space it works in (chat's `send_message`).
 *
 * It's a fact of the actor (`outside`), as what set work going is (`origin`),
 * which only code sets: chat's turn does (its `asAgent`), from what the agent
 * is. So it holds for what its code does as its person, or as the system for
 * them, and goes on with the work it hands to another agent: asking a trusted
 * one to do it gets no further.
 */
import type { Actor } from "../../../runtime/mod.ts";

/** What's let of an outside agent's work: the integrations it may use, by their ids. */
export type Outside = { integrations: string[] };

const objectOf = (value: unknown): Actor | undefined =>
  value !== null && typeof value === "object" ? value as Actor : undefined;

/**
 * What an actor's work is held to, when an agent from outside is behind it:
 * the actor itself, whom it works for (as chat keeps them between turns), or
 * who works on their behalf.
 */
export const outsideOf = (actor: Actor | undefined): Outside | undefined =>
  (actor?.outside ?? objectOf(actor?.behalf)?.outside ?? objectOf(actor?.for)?.outside) as
    | Outside
    | undefined;
