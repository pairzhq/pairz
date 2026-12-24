/**
 * What the console's tabs have in common, and the org page's Partner section:
 * asking the directory for what one lists (`useAsked`), doing something and
 * saying why it failed (`useAct`), a list with its wait, its retry and its
 * empty state (`ConsoleList`), and a small form in a dialog (`FormDialog`).
 */
import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { Button, Dialog, EmptyState, type IconName, message, Notice, Skeleton } from "pairz/web";
import { say } from "./words.ts";

/** What's asked once it's `ready`, and again with `load`, as after a change; what was there stays meanwhile. */
export function useAsked<T>(ready: boolean, ask: () => Promise<T>) {
  const [answer, setAnswer] = useState<T>();
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);
  const load = async () => {
    setLoading(true);
    try {
      setAnswer(await ask());
      setError(undefined);
    } catch (e) {
      setError(message(e));
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (ready) void load();
  }, [ready]);
  return { answer, error, loading, load, setError };
}

/**
 * Doing something in a dialog: busy while it goes, and why it failed if it does (`said` puts it in
 * words). Another `subject` (what the dialog is about, or whether it's open) starts afresh.
 */
export function useAct(subject: unknown, said: (error: unknown) => string = message) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  useEffect(() => {
    setBusy(false);
    setError(undefined);
  }, [subject]);
  const act = async (run: () => Promise<unknown>, then: () => void) => {
    setBusy(true);
    setError(undefined);
    try {
      await run();
      then();
    } catch (e) {
      setError(said(e));
      setBusy(false);
    }
  };
  return { busy, error, act };
}

/** Why something failed, where it was tried. */
export const Failed = ({ error }: { error?: string }): ReactNode =>
  error ? <Notice tone="destructive" role="alert">{error}</Notice> : null;

/** Why something couldn't be read, with a way to ask again. */
export const Retry = ({ error, load }: { error?: string; load(): void }): ReactNode =>
  error
    ? (
      <Notice
        tone="destructive"
        role="alert"
        action={<Button size="sm" onClick={load}>{say("tryAgain")}</Button>}
      >
        {error}
      </Notice>
    )
    : null;

/** A list on its way: its rows are this tall. */
export const Waiting = ({ height }: { height: number }): ReactNode => (
  <div className="console-items" aria-busy="true">
    {[0, 1, 2].map((i) => <Skeleton key={i} height={height} radius="sm" />)}
  </div>
);

/** A tab's list: how many there are and what adds one, over its rows; `children` draws one. */
export function ConsoleList<T>(
  { rows, error, load, count, add, height, empty, children }: {
    /** None yet: it's waited for, or `error` says why there are none. */
    rows?: T[];
    error?: string;
    load(): void;
    count(rows: T[]): string;
    add: ReactNode;
    height: number;
    empty: { icon: IconName; title: string; about: string; action: ReactNode };
    children(row: T): ReactNode;
  },
): ReactNode {
  return (
    <>
      <div className="console-tab-tools">
        <p>{rows ? count(rows) : " "}</p>
        {add}
      </div>
      {rows
        ? rows.length
          ? <ul className="console-items">{rows.map(children)}</ul>
          : (
            <EmptyState icon={empty.icon} title={empty.title} action={empty.action}>
              {empty.about}
            </EmptyState>
          )
        : error
        ? <Retry error={error} load={load} />
        : <Waiting height={height} />}
    </>
  );
}

/** A form in a dialog: Cancel and `label`, which Enter presses too, once what's typed is `ready`. */
export function FormDialog(
  { open, close, title, description, size, label, ready, why, busy, error, onSubmit, children }: {
    open: boolean;
    close(): void;
    title: string;
    description?: string;
    size?: "sm";
    label: string;
    ready: boolean;
    /** Why it isn't ready, on its button. */
    why?: string;
    busy: boolean;
    error?: string;
    onSubmit(): void;
    children: ReactNode;
  },
): ReactNode {
  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    if (ready && !busy) onSubmit();
  };
  return (
    <Dialog
      open={open}
      onClose={close}
      size={size}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!ready}
            title={why}
            onClick={() => submit()}
          >
            {label}
          </Button>
        </>
      }
    >
      <form className="console-form" onSubmit={submit}>
        {children}
        <button type="submit" hidden />
        <Failed error={error} />
      </form>
    </Dialog>
  );
}
