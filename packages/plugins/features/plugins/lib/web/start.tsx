/**
 * What a new space starts with, asked over its page once it's named (spaces'
 * `spaceStarts`): the plugins it may have, each installed after the dialog
 * that says what it brings and charges, its agent answering the space's new
 * chats; or none, in one press. Nothing shows where there's nothing to
 * install, or for someone who couldn't.
 */
import { type ReactNode, useEffect, useState } from "react";
import { Button, Card, Dialog, go, Notice } from "pairz/web";
import { sayText } from "pairz/web/words";
import type { Listed, Shown } from "../../contract.ts";
import { type Call, useList, wordsOf } from "./load.ts";
import { InstallDialog, Mark } from "./plugins.tsx";
import { counted, whereOf } from "./said.ts";
import { say } from "./words.ts";

/** A plugin's own screen, in a space's Toolbox. */
export const screenOf = (space: string, plugin: string): string =>
  `/space/${encodeURIComponent(space)}?tab=plugins&item=${encodeURIComponent(plugin)}`;

export function StartWith(
  { call, space, done }: { call: Call; space: string; done(): void },
): ReactNode {
  const { answer, failed } = useList(call, space, "");
  const [asked, setAsked] = useState<Shown>();
  const [refused, setRefused] = useState<string>();
  const offered = answer?.manage ? answer.plugins.filter((one) => one.state === "offered") : [];
  const nothing = !!failed || !!answer && !offered.length;
  useEffect(() => {
    if (nothing) done();
  }, [nothing]);
  if (!offered.length) return null;
  if (asked) {
    return (
      <InstallDialog
        shown={asked}
        where={whereOf(space, asked)}
        onInstall={async (running) => {
          await call("plugin.install", { plugin: asked.plugin, space, running, answers: true });
          go(screenOf(space, asked.plugin));
        }}
        onClose={() => setAsked(undefined)}
      />
    );
  }
  const ask = async (plugin: string) => {
    setRefused(undefined);
    try {
      const shown = await call<Shown>("plugin.get", { plugin, space });
      // One that can't be installed says why on its own screen.
      if (shown.problems.length) go(screenOf(space, plugin));
      else setAsked(shown);
    } catch (error) {
      setRefused(wordsOf(error));
    }
  };
  return (
    <Dialog
      open
      onClose={done}
      size="md"
      focus="dialog"
      title={say("startTitle")}
      description={say("startNote")}
      footer={<Button onClick={done}>{say("startWithout")}</Button>}
    >
      {refused ? <Notice tone="destructive">{refused}</Notice> : null}
      <Choices plugins={offered} onPick={ask} />
    </Dialog>
  );
}

/** The plugins to start with, a row each. */
export const Choices = (
  { plugins, onPick }: { plugins: Listed[]; onPick(plugin: string): Promise<void> },
): ReactNode => (
  <Card as="div" padding="none">
    <ul className="plugins-list" aria-label={say("tab")}>
      {plugins.map((one) => (
        <li key={one.plugin} className="plugins-row">
          <Mark icon={one.icon} size={18} />
          <div className="plugins-text">
            <span className="plugins-name">{one.title}</span>
            {one.description ? <p className="plugins-about">{sayText(one.description)}</p> : null}
            <span className="plugins-meta">
              <span>{counted(one.adds)}</span>
              {one.charges ? <span>{say("hasPrices")}</span> : null}
            </span>
          </div>
          <Button
            size="sm"
            aria-label={say("startWith", { name: one.title })}
            onClick={() => void onPick(one.plugin)}
          >
            {say("choose")}
          </Button>
        </li>
      ))}
    </ul>
  </Card>
);
