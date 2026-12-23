/**
 * What was said, scrolled: it opens at the latest, and keeps to the bottom
 * while you're there, as replies grow. Scrolled up to read, you stay put,
 * and a button takes you back down (saying when there's something new).
 * What you send takes you down too. Opened at a message's address
 * (`#m-<id>`, `messageAnchor`: where a file it carried was listed), it goes
 * to that message once it's shown, and marks it a moment, if it's among
 * those loaded; else it opens at the latest, as always.
 */
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "../../../../hosts/web/mod.ts";
import { say } from "./words.ts";

/** How close to the bottom still counts as there. */
const NEAR = 80;

/** A message's address in its conversation: `<thread path>#m-<id>`, its element's id. */
export const messageAnchor = (message: string): string => `m-${message}`;

/** The message the address points at, if it does. */
const pointed = (): string | undefined => {
  // Drawn on a server too, where there's no address.
  const hash = globalThis.location?.hash ?? "";
  return hash.startsWith("#m-") ? decodeURIComponent(hash.slice(1)) : undefined;
};

export function Transcript(
  { last, mine, children }: {
    /** The latest message: when it changes and it's yours, back to the bottom. */
    last?: string;
    mine?: boolean;
    children: ReactNode;
  },
): ReactNode {
  const box = useRef<HTMLDivElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  const [away, setAway] = useState(false);
  const [fresh, setFresh] = useState(false);
  // The message the address points at, until it's shown and gone to.
  const target = useRef(pointed());

  /** Goes to the message pointed at, once it's shown: true when it did. */
  const reach = (): boolean => {
    const id = target.current;
    const el = id ? document.getElementById(id) : null;
    if (!el || !log.current?.contains(el)) return false;
    target.current = undefined;
    stuck.current = false;
    el.scrollIntoView({ block: "center", behavior: "instant" });
    el.classList.add("msg-pointed");
    setTimeout(() => el.classList.remove("msg-pointed"), 2400);
    return true;
  };

  const bottom = (smooth = false) => {
    const el = box.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "instant" });
  };

  useLayoutEffect(() => {
    if (!reach()) bottom();
  }, []);
  useLayoutEffect(() => {
    if (!mine) return;
    stuck.current = true;
    setAway(false);
    bottom();
  }, [last]);
  useEffect(() => {
    // Whatever changes size (a reply growing, the composer saying who works), the bottom stays.
    const watch = new ResizeObserver((changed) => {
      if (target.current && reach()) return;
      if (stuck.current) bottom();
      else if (changed.some((c) => c.target === log.current)) setFresh(true);
    });
    watch.observe(log.current!);
    watch.observe(box.current!);
    // A message not among those loaded isn't gone to later, while you read.
    const late = setTimeout(() => target.current = undefined, 4000);
    return () => {
      watch.disconnect();
      clearTimeout(late);
    };
  }, []);

  const scrolled = () => {
    const el = box.current!;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR;
    stuck.current = near;
    setAway(!near);
    if (near) setFresh(false);
  };

  return (
    <div className="chat-body">
      <div className="chat-transcript" ref={box} onScroll={scrolled}>
        <div className="chat-log" ref={log} role="log" aria-label={say("messages")}>
          {children}
        </div>
      </div>
      {away
        ? (
          <Button
            size="sm"
            variant={fresh ? "primary" : "outline"}
            icon="down"
            className="chat-jump"
            onClick={() => {
              stuck.current = true;
              bottom(true);
            }}
          >
            {fresh ? say("newMessages") : say("jumpToLatest")}
          </Button>
        )
        : null}
    </div>
  );
}
