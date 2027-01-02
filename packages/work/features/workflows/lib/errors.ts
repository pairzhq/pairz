/**
 * What workflows' Actions refuse with, in words for whoever called, a model
 * included (public failures): something asked that can't be (`invalid`),
 * something that isn't there or isn't reached (`not_found`: the rules keep
 * what someone can't read out of sight, so the two are one), and a change
 * the rules turned down (`forbidden`: they may read it there, not change it).
 */
import { failure } from "pairz";

export const invalid = (message: string) => failure("invalid", message, { public: true });

export const notFound = (message: string) => failure("not_found", message, { public: true });

export const forbidden = (message: string) => failure("forbidden", message, { public: true });

/** A change to a workflow or its cards that the rules turned down. */
export const READ_ONLY = "You can read this workflow, but only its space's editors change it.";

/** A change the rules turned down, said in words. */
export const readOnly = (message = READ_ONLY) => forbidden(message);

/** A refusal by the rules, said in words (`message`); anything else, as it was. */
export const said = (message = READ_ONLY) => (error: unknown): never => {
  if ((error as { code?: string }).code === "forbidden") throw forbidden(message);
  throw error;
};
