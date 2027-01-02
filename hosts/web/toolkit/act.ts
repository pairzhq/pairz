import { useEffect, useState } from "react";
import { message } from "../part.tsx";

/**
 * Doing one thing at a time for whoever asked: whether it's under way, and why the last one failed
 * (`said` puts it in words). Another `subject` (what a dialog is about, or whether it's open)
 * starts afresh, as `clear` does.
 */
export function useAct(subject?: unknown, said: (error: unknown) => string = message): {
  busy: boolean;
  error?: string;
  /** Does it; true once it went. `stay`: busy still, as what shows it is about to go. */
  act(doing: () => unknown, stay?: boolean): Promise<boolean>;
  clear(): void;
} {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const clear = () => {
    setBusy(false);
    setError(undefined);
  };
  useEffect(clear, [subject]);
  const act = async (doing: () => unknown, stay = false) => {
    setBusy(true);
    setError(undefined);
    try {
      await doing();
      if (!stay) setBusy(false);
      return true;
    } catch (e) {
      setError(said(e));
      setBusy(false);
      return false;
    }
  };
  return { busy, error, act, clear };
}
