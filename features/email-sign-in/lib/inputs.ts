/**
 * What email sign-in's Actions take, read one way everywhere: an address
 * (trimmed, lowercased, shaped like one), a password (taken as typed; a new
 * one's length is password sign-in's `passwordIn`), a code (its six digits,
 * whatever spaces or dashes came with them), and the caller's network
 * address as the route counted it.
 */
import { failure } from "../../../runtime/mod.ts";

const SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** An address as it's kept: trimmed and lowercased; refused when it isn't one. */
export function emailIn(text: string): string {
  const email = text.trim().toLowerCase();
  if (!SHAPE.test(email)) {
    throw failure("invalid", "Enter an email address, such as ana@example.com.", {
      public: true,
    });
  }
  return email;
}

/** A code's six digits, whatever spaces or dashes came with them; else none. */
export const codeIn = (text: string): string | undefined => {
  const digits = text.replace(/[\s-]/g, "");
  return /^\d{6}$/.test(digits) ? digits : undefined;
};
