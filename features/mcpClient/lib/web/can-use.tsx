/**
 * What a message can use, over the box where it's typed (chat's
 * `composerNotes`): one chip, "Can use N", for the integrations ready here
 * and the skills here, which opens the whole list, searchable; and a chip
 * for each integration that needs the person here (at most two; the rest
 * counted), which connects it. Where each stands is the one rule
 * (lib/status.ts, through `mcp.here`); the skills are the skills feature's
 * own list, read through the runtime.
 */
import { type ReactNode, useState } from "react";
import { Button, Chip, Dialog, Icon, Input, Notice } from "../../../../hosts/web/mod.ts";
import type { McpIntegration } from "../../contract.ts";
import { type Call, follow, problemOf, type Started, useHere } from "./here.ts";
import { say } from "./words.ts";

/** A skill as the skills feature lists it. */
export type SkillShown = { _id: string; name: string; description?: string };

/** Most chips shown for what needs the person; the rest are counted, and in the list. */
const NEEDS_SHOWN = 2;

/** A ready integration's words: its name, and as whom it acts. */
const readyText = (row: McpIntegration) =>
  row.as ? say("chipAs", { name: row.name, as: row.as.mine ? say("you") : row.as.name }) : row.name;

export function CanUse(
  { call, space, where, skills }: {
    call: Call;
    space?: string;
    where?: string;
    skills: SkillShown[];
  },
): ReactNode {
  const { here, load } = useHere(call, space);
  const [open, setOpen] = useState(false);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState<string>();
  const [problem, setProblem] = useState<string>();
  if (!here) return null;
  const rows = here.integrations;
  const ready = rows.filter((row) => row.state === "ready");
  // What the person can do something about here: connect theirs, or (a manager) the space's.
  // One nobody signs in to is its installer's to check again, in Integrations: not a chip here.
  const needs = rows.filter((row) =>
    row.state === "needs_you" && row.server && row.mode !== "none"
  );
  if (!ready.length && !needs.length && !skills.length) return null;
  const connect = async (row: McpIntegration) => {
    setBusy(row.server);
    setProblem(undefined);
    try {
      const started = await call<Started>("mcp.connect", { server: row.server });
      if (started.status === "pending") setProblem(say("pendingNote"));
      else if (!follow(started)) await load();
    } catch (error) {
      setProblem(problemOf(error, say("failedAction")));
    } finally {
      setBusy(undefined);
    }
  };
  const needle = words.trim().toLowerCase();
  const match = (name: string) => !needle || name.toLowerCase().includes(needle);
  const count = ready.length + skills.length;
  const group = (title: string, items: ReactNode[]) =>
    items.length
      ? (
        <section className="mcp-can-group" aria-label={title}>
          <h4 className="mcp-section-title">{title}</h4>
          <ul className="mcp-can">{items}</ul>
        </section>
      )
      : null;
  const needsShown = needs.filter((row) => match(row.name));
  const readyShown = ready.filter((row) => match(row.name));
  const skillsShown = skills.filter((skill) => match(skill.name));
  return (
    <>
      <div className="mcp-chips" aria-label={say("canUseTitle")}>
        <Chip size="sm" icon="tool" variant="outline" onClick={() => setOpen(true)}>
          {say("canUse", { count })}
        </Chip>
        {needs.slice(0, NEEDS_SHOWN).map((row) => (
          <Chip
            key={row.server}
            size="sm"
            icon="plus"
            variant="primary"
            title={say("connectYours")}
            onClick={() => void connect(row)}
          >
            {say("connectChip", { name: row.name })}
          </Chip>
        ))}
        {needs.length > NEEDS_SHOWN
          ? (
            <Chip size="sm" onClick={() => setOpen(true)}>
              {say("needYou", { count: needs.length - NEEDS_SHOWN })}
            </Chip>
          )
          : null}
      </div>
      {problem && !open ? <Notice tone="warning" role="status">{problem}</Notice> : null}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={where ? say("canUseTitleIn", { space: where }) : say("canUseTitle")}
        description={say("canUseNote")}
        footer={<Button variant="primary" onClick={() => setOpen(false)}>{say("done")}</Button>}
      >
        <div className="mcp-can-body">
          {problem ? <Notice tone="warning" role="status">{problem}</Notice> : null}
          <Input
            type="search"
            aria-label={say("canUseSearch")}
            placeholder={say("canUseSearch")}
            value={words}
            onChange={(event) => setWords(event.currentTarget.value)}
            autoFocus
          />
          {group(
            say("stateNeedsYou"),
            needsShown.map((row) => (
              <li key={row.server} className="mcp-can-item">
                <Icon name="server" size={15} />
                <span className="mcp-can-text">{row.name}</span>
                <Button
                  size="sm"
                  variant="primary"
                  loading={busy === row.server}
                  onClick={() => void connect(row)}
                >
                  {say("connect")}
                </Button>
              </li>
            )),
          )}
          {group(
            say("integrations"),
            readyShown.map((row) => (
              <li key={row.server ?? row.connection} className="mcp-can-item">
                <Icon name="server" size={15} />
                <span className="mcp-can-text">{readyText(row)}</span>
              </li>
            )),
          )}
          {group(
            say("skills"),
            skillsShown.map((skill) => (
              <li key={skill._id} className="mcp-can-item">
                <Icon name="sparkles" size={15} />
                <span className="mcp-can-text">{skill.name}</span>
              </li>
            )),
          )}
          {!needsShown.length && !readyShown.length && !skillsShown.length
            ? <p className="mcp-intro">{say("noMatch", { words })}</p>
            : null}
        </div>
      </Dialog>
    </>
  );
}
