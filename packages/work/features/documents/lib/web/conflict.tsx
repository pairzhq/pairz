/**
 * When two saves changed the same lines: who saved what's there now, and
 * when, what yours would change in theirs (a diff), and three ways on:
 * keep yours (saved as a new version over theirs, which stays in History),
 * take theirs (yours put aside, to bring back), or merge by hand: each
 * place you both changed, side by side, to keep theirs, yours, both, or
 * lines of your own; the rest is merged already. Nothing of yours is lost
 * on the way: until it's saved, it's still your draft.
 */
import { type ReactNode, useMemo, useState } from "react";
import { Badge, Button, Card, CodeBlock, Icon, Notice, Tabs, Textarea, Time } from "pairz/web";
import { type Chunk, merge, mergeField, type Pick, textOf } from "../merge.ts";
import { Diff } from "./changes.tsx";
import { Face, type Shown } from "./people.tsx";
import { say } from "./words.ts";

/** What's there now, as the conflict screen shows it. */
export type Theirs = { text: string; title: string; version: number; at: string; by: Shown };

/** A version of the text and title. */
export type Sides = { text: string; title: string };

export function Conflict(
  { base, mine, theirs, busy, error, onKeep, onTake, onSave, onEdit }: {
    /** What both started from. */
    base: Sides & { version: number };
    mine: Sides;
    theirs: Theirs;
    busy: boolean;
    error?: string;
    onKeep(): void;
    onTake(): void;
    onSave(merged: Sides): void;
    onEdit(merged: Sides): void;
  },
): ReactNode {
  const [by, setBy] = useState<"choose" | "hand">("choose");
  const [view, setView] = useState<"both" | "theirs" | "mine">("both");
  const who = theirs.by.name;
  return (
    <section className="doc-conflict" aria-labelledby="doc-conflict-title">
      <div className="doc-conflict-head">
        <span className="doc-conflict-icon" aria-hidden="true">
          <Icon name="branch" size={18} />
        </span>
        <div>
          <h2 id="doc-conflict-title">
            {say("clashTitle", { who, version: theirs.version, base: base.version })}
          </h2>
          <p>
            <Face who={theirs.by} size={18} /> {who} · <Time at={theirs.at} long />.{" "}
            {say("clashAbout")}
          </p>
        </div>
      </div>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      {by === "choose"
        ? (
          <>
            <div className="doc-choices">
              <button type="button" className="doc-choice" disabled={busy} onClick={onKeep}>
                <span className="doc-choice-name">
                  <Icon name="check" size={15} /> {say("keepMine")}
                </span>
                <span className="doc-choice-says">
                  {say("keepMineAbout", { version: theirs.version + 1, who })}
                </span>
              </button>
              <button type="button" className="doc-choice" disabled={busy} onClick={onTake}>
                <span className="doc-choice-name">
                  <Icon name="download" size={15} /> {say("takeTheirs")}
                </span>
                <span className="doc-choice-says">
                  {say("takeTheirsAbout", { who, version: theirs.version })}
                </span>
              </button>
              <button
                type="button"
                className="doc-choice doc-choice-primary"
                disabled={busy}
                onClick={() => setBy("hand")}
              >
                <span className="doc-choice-name">
                  <Icon name="branch" size={15} /> {say("mergeByHand")}
                </span>
                <span className="doc-choice-says">
                  {say("mergeByHandAbout")}
                </span>
              </button>
            </div>
            <div className="doc-conflict-diff">
              <Tabs
                label={say("whichChanges")}
                variant="line"
                value={view}
                onChange={setView}
                tabs={[
                  { value: "both", label: say("yoursTheirs") },
                  { value: "theirs", label: say("whoseChanges", { who }) },
                  { value: "mine", label: say("yourChanges") },
                ]}
              />
              {view === "both"
                ? (
                  <Diff
                    before={theirs.text}
                    after={mine.text}
                    title={say("bothTitle", { who, version: theirs.version })}
                    empty={say("onlyTitles")}
                  />
                )
                : view === "theirs"
                ? (
                  <Diff
                    before={base.text}
                    after={theirs.text}
                    title={say("whatTheyChanged", { who, version: base.version })}
                  />
                )
                : (
                  <Diff
                    before={base.text}
                    after={mine.text}
                    title={say("whatYouChanged", { version: base.version })}
                  />
                )}
              {mine.title !== theirs.title
                ? (
                  <p className="doc-conflict-titles">
                    {say.nodes("bothTitles", {
                      who,
                      theirs: <b>“{theirs.title}”</b>,
                      mine: <b>“{mine.title}”</b>,
                    })}
                  </p>
                )
                : null}
            </div>
          </>
        )
        : (
          <ByHand
            base={base}
            mine={mine}
            theirs={theirs}
            busy={busy}
            back={() => setBy("choose")}
            onSave={onSave}
            onEdit={onEdit}
          />
        )}
    </section>
  );
}

/** A conflict's lines, as a block: whose, and what. */
function Side(
  { lines, title, tone }: { lines: string[]; title: ReactNode; tone: "theirs" | "mine" },
): ReactNode {
  return (
    <CodeBlock
      className={`doc-side doc-side-${tone}`}
      title={title}
      code={lines.join("\n")}
      empty={say("takenOut")}
      wrap
      lines={14}
    />
  );
}

/** The lines just before a conflict, for where it is. */
const before = (chunks: Chunk[], at: number) => {
  const prev = chunks[at - 1];
  return prev?.kind === "same" ? prev.lines.slice(-2).filter((l) => l.trim()) : [];
};

function ByHand(
  { base, mine, theirs, busy, back, onSave, onEdit }: {
    base: Sides;
    mine: Sides;
    theirs: Theirs;
    busy: boolean;
    back(): void;
    onSave(merged: Sides): void;
    onEdit(merged: Sides): void;
  },
): ReactNode {
  const merged = useMemo(() => merge(base.text, mine.text, theirs.text), [
    base.text,
    mine.text,
    theirs.text,
  ]);
  const clashes = merged.chunks.flatMap((c, i) => c.kind === "conflict" ? [{ c, i }] : []);
  const [picks, setPicks] = useState<(Pick | undefined)[]>([]);
  const [editing, setEditing] = useState<number>();
  const titled = mergeField(base.title, mine.title, theirs.title);
  const [title, setTitle] = useState<string | undefined>(titled);
  const settled = picks.filter(Boolean).length;
  const ready = settled === clashes.length && title !== undefined;
  const result = (): Sides => ({
    text: textOf(merged.chunks, clashes.map((_, n) => picks[n] ?? "mine")),
    title: title ?? mine.title,
  });
  const pick = (n: number, p: Pick) => {
    const next = [...picks];
    next[n] = p;
    setPicks(next);
  };
  const who = theirs.by.name;
  return (
    <div className="doc-hand">
      <div className="doc-hand-head">
        <Button variant="ghost" size="sm" icon="chevron-left" onClick={back}>{say("back")}</Button>
        <p role="status">
          {clashes.length
            ? say("settledOf", { done: settled, count: clashes.length })
            : say("noClashes")}
          {title === undefined ? say("titleToo") : ""}
        </p>
      </div>
      {clashes.map(({ c, i }, n) => {
        if (c.kind !== "conflict") return null;
        const p = picks[n];
        const near = before(merged.chunks, i);
        return (
          <Card
            key={i}
            as="section"
            padding="none"
            className="doc-clash"
            data-settled={!!p || undefined}
          >
            <header className="doc-clash-head">
              <b>{say("clashOf", { n: n + 1, count: clashes.length })}</b>
              {near.length
                ? (
                  <span className="doc-clash-near">
                    {say("clashNear", { line: near.at(-1)! })}
                  </span>
                )
                : null}
              {p
                ? (
                  <Badge tone="success">
                    {p === "mine"
                      ? say("yours")
                      : p === "theirs"
                      ? say("whose", { who })
                      : p === "both"
                      ? say("both")
                      : say("yourOwn")}
                  </Badge>
                )
                : <Badge tone="warning">{say("toChoose")}</Badge>}
            </header>
            <div className="doc-clash-sides">
              <Side lines={c.theirs} title={say("whose", { who })} tone="theirs" />
              <Side lines={c.mine} title={say("yours")} tone="mine" />
            </div>
            {editing === n
              ? (
                <OwnLines
                  start={typeof p === "object" ? p.lines : [...c.theirs, ...c.mine]}
                  done={(lines) => {
                    if (lines) pick(n, { lines });
                    setEditing(undefined);
                  }}
                />
              )
              : (
                <div
                  className="doc-clash-picks"
                  role="group"
                  aria-label={say("clashKeep", { n: n + 1 })}
                >
                  <Button
                    size="sm"
                    variant={p === "theirs" ? "primary" : "outline"}
                    aria-pressed={p === "theirs"}
                    onClick={() => pick(n, "theirs")}
                  >
                    {say("useTheirs", { who })}
                  </Button>
                  <Button
                    size="sm"
                    variant={p === "mine" ? "primary" : "outline"}
                    aria-pressed={p === "mine"}
                    onClick={() => pick(n, "mine")}
                  >
                    {say("useYours")}
                  </Button>
                  <Button
                    size="sm"
                    variant={p === "both" ? "primary" : "outline"}
                    aria-pressed={p === "both"}
                    onClick={() => pick(n, "both")}
                  >
                    {say("bothFirst", { who })}
                  </Button>
                  <Button
                    size="sm"
                    variant={typeof p === "object" ? "primary" : "ghost"}
                    icon="pencil"
                    onClick={() => setEditing(n)}
                  >
                    {say("writeIt")}
                  </Button>
                </div>
              )}
          </Card>
        );
      })}
      {titled === undefined
        ? (
          <Card
            as="section"
            padding="none"
            className="doc-clash"
            data-settled={title !== undefined || undefined}
          >
            <header className="doc-clash-head">
              <b>{say("theTitle")}</b>
              {title !== undefined
                ? <Badge tone="success">{say("chosen")}</Badge>
                : <Badge tone="warning">{say("toChoose")}</Badge>}
            </header>
            <div className="doc-clash-picks" role="group" aria-label={say("titleKeep")}>
              <Button
                size="sm"
                variant={title === theirs.title ? "primary" : "outline"}
                onClick={() => setTitle(theirs.title)}
              >
                {say("theirTitle", { who, title: theirs.title })}
              </Button>
              <Button
                size="sm"
                variant={title === mine.title ? "primary" : "outline"}
                onClick={() => setTitle(mine.title)}
              >
                {say("yourTitle", { title: mine.title })}
              </Button>
            </div>
          </Card>
        )
        : null}
      <div className="doc-hand-foot">
        <Button
          variant="primary"
          icon="check"
          loading={busy}
          disabled={!ready}
          onClick={() => onSave(result())}
        >
          {say("saveMerge", { version: theirs.version + 1 })}
        </Button>
        <Button disabled={!ready || busy} icon="pencil" onClick={() => onEdit(result())}>
          {say("editFirst")}
        </Button>
      </div>
    </div>
  );
}

/** Lines of one's own for a clash: a field with both sides to start from. */
function OwnLines(
  { start, done }: { start: string[]; done(lines?: string[]): void },
): ReactNode {
  const [text, setText] = useState(start.join("\n"));
  return (
    <div className="doc-own">
      <Textarea
        autoGrow
        maxHeight={360}
        value={text}
        aria-label={say("ownLines")}
        onChange={(event) => setText(event.target.value)}
        autoFocus
      />
      <div className="doc-clash-picks">
        <Button size="sm" variant="primary" onClick={() => done(text.split("\n"))}>
          {say("useLines")}
        </Button>
        <Button size="sm" variant="ghost" onClick={() => done()}>{say("cancel")}</Button>
      </div>
    </div>
  );
}
