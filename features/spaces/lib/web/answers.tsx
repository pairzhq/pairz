/**
 * A place's default responder (`space.agent`), in its Settings: a space's, or
 * the org's, which answers where several spaces see a conversation and in
 * the spaces that chose nobody. One of the agents that work there, no agent,
 * or, for a space, whoever the org's is; chosen by those who manage it. Every
 * chat there goes by it, except those with one of their own
 * (`chat.answering`). Where no agent works, they add one here.
 */
import { type ReactNode, useState } from "react";
import { Button, message, Select } from "../../../../hosts/web/mod.ts";
import { AddAgent } from "./invite-dialog.tsx";
import { ORG } from "../reach.ts";
import { ALL } from "../seen.ts";
import { useAlone } from "./seeing.ts";
import type { Roster } from "./who.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What's chosen besides an agent, as the list keeps it: no agent is called so. */
const NONE = ":none";
const AS_ORG = ":org";

/** What the setting says of itself, before anything's chosen. */
export const answersText = (roster: Roster | undefined, place: string): string =>
  !roster?.here.length
    ? say("answersNone")
    : say(place === ORG ? "answersAboutOrg" : "answersAbout");

export function Answers(
  { place, name, roster, chosen, manage, adder, call }: {
    /** A space's id, or `*`, the org. */
    place: string;
    name: string;
    roster?: Roster;
    /** What the space says: an agent, null for none; nothing said, it follows the org. */
    chosen?: string | null;
    manage: boolean;
    /** The View that adds an agent, where they can be. */
    adder?: string;
    call: Call;
  },
): ReactNode {
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ error?: string; saved?: boolean }>({});
  // With one space, the org's is that one's: nothing to follow.
  const org = !useAlone([ALL]) && place !== ORG;
  const here = roster?.here ?? [];
  const current = roster?.default[0];
  const named = (id: string) => roster?.agents[id]?.name || id;
  const choose = async (value: string) => {
    setBusy(true);
    setSaid({});
    try {
      await call("space.agent", {
        space: place,
        ...(value === AS_ORG ? {} : { agent: value === NONE ? null : value }),
      });
      setSaid({ saved: true });
    } catch (e) {
      setSaid({ error: message(e) });
    } finally {
      setBusy(false);
    }
  };
  if (!here.length) {
    return manage && adder
      ? (
        <>
          <Button icon="plus" onClick={() => setAdding(true)}>{say("addAgent")}</Button>
          <AddAgent
            view={adder}
            open={adding}
            onClose={() => setAdding(false)}
            place={place}
            name={name}
          />
        </>
      )
      : null;
  }
  const follows = org && chosen === undefined;
  return (
    <div className="space-setting-form">
      <Select
        value={follows ? AS_ORG : current ?? NONE}
        disabled={!manage || busy}
        aria-label={say(place === ORG ? "answersLabelOrg" : "answersLabel")}
        onChange={(event) => void choose(event.target.value)}
      >
        {org
          ? (
            <option value={AS_ORG}>
              {follows && current ? say("asOrgNow", { name: named(current) }) : say("asOrg")}
            </option>
          )
          : null}
        {here.map((id) => (
          <option key={id} value={id}>
            {roster?.agents[id]?.icon ? `${roster.agents[id].icon}  ` : ""}
            {named(id)}
          </option>
        ))}
        <option value={NONE}>{say("noAgent")}</option>
      </Select>
      {said.error
        ? <p role="alert" className="space-setting-note space-invite-error">{said.error}</p>
        : said.saved
        ? (
          <p role="status" className="space-setting-note space-invite-done">
            {current ? say("answersNow", { name: named(current) }) : say("answersNowNone")}
          </p>
        )
        : null}
    </div>
  );
}
