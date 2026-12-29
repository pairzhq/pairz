/**
 * What people said to you in the conversation shown (`mention`) is seen once
 * it's on the page, in view: it no longer waits for you elsewhere.
 */
import { useEffect } from "react";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** Drawn while something said to you there waits: `latest`, the newest of them. */
export function Seen({ thread, latest, call }: { thread: string; latest: string; call: Call }) {
  useEffect(() => {
    const seen = () => {
      if (!document.hidden) void call("chat.seen", { thread }).catch(() => {});
    };
    seen();
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [thread, latest]);
  return null;
}
