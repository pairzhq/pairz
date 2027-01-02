/**
 * Variables and secrets (kind `env.space`: Computers' Variables, spaces'
 * `tabs`; item `{ _id }`, a space, or `"*"`, the org; the page's filter,
 * `hints.space`): those a space has, or all the org's its reader sees
 * (`envVar.here`), by name, each with its value (a secret's never: that it's
 * there, sealed, and a long one's last characters), which spaces have it,
 * whether their computers' jobs and shells get it (their published apps
 * always do, started again with each change), who set it and when. Who
 * manages every space that has one changes it and removes it (`env.set`,
 * `env.unset`) and says which have it (spaces' `SeenBy`); a secret given to
 * computers, or to more spaces, says what that means: anything that runs
 * there can read it. Under a space's, what other front ends add
 * (`envActions`). In a side panel, the same, compact.
 */
import { type ReactNode, useId, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  addedOf,
  Button,
  Card,
  Checkbox,
  CopyButton,
  Dialog,
  EmptyState,
  Field,
  Icon,
  IconButton,
  Input,
  LazyView,
  message,
  Notice,
  Skeleton,
  Textarea,
  Time,
} from "../../../../hosts/web/mod.ts";
import { ALL, isPersonal, only, type Reached, type Seen, tabOf } from "../../../spaces/contract.ts";
import { SeenBy, SeenPick, SeenTag } from "../../../spaces/contract.web.ts";
import type { EnvVar } from "../../collections/envVar.ts";
import type { EnvChanged } from "../../contract.ts";
import { nameProblem, oneLine, typedName } from "./environment.ts";
import type { EnvAction } from "./kinds.ts";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export const envSpaceView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const { from: place } = tabOf(item, ctx);
  const vars = ctx.db.collection("envVar").query<EnvVar[]>("here", { in: place }).value;
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const org = ctx.db.collection("space").query<{ all: boolean }>("seeing", {}).value;
  const compact = ctx.hints.mode === "panel";
  const style = <style href="computers-web" precedence="pairz">{STYLE}</style>;
  if (vars === undefined || spaces === undefined || org === undefined) {
    return (
      <div className="env" aria-busy="true">
        {style}
        <Skeleton height={40} radius="lg" width={compact ? "100%" : 420} />
        <Skeleton height={compact ? 160 : 220} radius="xl" />
      </div>
    );
  }
  const space = spaces.find((s) => s._id === place);
  if (!space && place !== ALL) return null;
  return (
    <>
      {style}
      <Environment
        key={place}
        ctx={ctx}
        {...(space ? { space } : {})}
        vars={vars}
        manages={managing(spaces, org.all)}
        compact={compact}
        actions={space ? addedOf<EnvAction>(ctx.resources.envActions) : []}
      />
    </>
  );
};

/** Whether the reader may change what has a list: they manage each space on it, or run the org. */
const managing = (spaces: Reached[], runsOrg: boolean) => {
  const theirs = new Set(spaces.filter((s) => s.can.includes("manage")).map((s) => s._id));
  return {
    all: runsOrg,
    /** None chosen yet: whether there's any they may make one for. */
    of: (list?: Seen) =>
      runsOrg ||
      (list
        ? !list.includes(ALL) && list.every((one) => theirs.has(one))
        : spaces.some((s) => s.kind !== "personal" && !s.archived && theirs.has(s._id))),
  };
};

/** A space as its environment's words say it. */
const whereOf = (space: Reached) => space.kind === "personal" ? say("envPersonal") : space.name;

/** Whose computers and apps a variable is for, in words: this space's, or those of its list. */
const whose = (list: Seen | undefined, where?: string) =>
  list && only(list) !== undefined && where
    ? say("envWhose", { space: where })
    : say(list?.includes(ALL) ? "envWhoseAll" : "envWhoseTheirs");

/** Which one is being changed (none: a new one), opened afresh each time. */
type Editing = { var?: EnvVar; at: number };

export function Environment(
  { ctx, space, vars, manages, compact, actions }: {
    ctx: ViewContext<ReactNode>;
    /** None: the org's page. */
    space?: Reached;
    vars: EnvVar[];
    manages: ReturnType<typeof managing>;
    compact: boolean;
    actions: (EnvAction & { key: string })[];
  },
): ReactNode {
  const [editing, setEditing] = useState<Editing>();
  const [removing, setRemoving] = useState<EnvVar>();
  const [changed, setChanged] = useState<string>();
  const adds = manages.of(space ? [space._id] : undefined);
  const where = space ? whereOf(space) : undefined;
  const edit = (found?: EnvVar) => setEditing({ ...(found ? { var: found } : {}), at: Date.now() });
  const done = () => setChanged(new Date().toISOString());
  const secrets = vars.filter((v) => v.secret).length;
  return (
    <div className={`env${compact ? " env-compact" : ""}`}>
      <header className="env-head">
        <p className="env-intro">
          {vars.length
            ? (
              <>
                <strong>
                  {say(
                    !secrets
                      ? "envCount"
                      : secrets === vars.length
                      ? "envCountSecrets"
                      : "envCountSecret",
                    { count: vars.length, secrets },
                  )}
                </strong>
                {" "}
              </>
            )
            : null}
          {where ? say("envAbout", { space: where }) : say("envAboutOrg")}
        </p>
        {adds && vars.length
          ? (
            <Button variant="primary" icon="plus" onClick={() => edit()}>
              {say("envAdd")}
            </Button>
          )
          : null}
      </header>
      {vars.length
        ? (
          <Card
            as="section"
            padding="none"
            className="env-table"
            aria-label={where ? say("envList", { space: where }) : say("envListOrg")}
          >
            <ul className="env-list">
              {vars.map((v) => (
                <EnvRow
                  key={v._id}
                  found={v}
                  me={ctx.viewer?.name}
                  manage={manages.of(v.in)}
                  seen={<WhoHas {...{ ctx, v, manages }} here={space?._id ?? ALL} />}
                  edit={() => edit(v)}
                  remove={() => setRemoving(v)}
                />
              ))}
            </ul>
          </Card>
        )
        : (
          <EmptyState
            icon="lock"
            tone="primary"
            title={say("envNone")}
            className="env-empty"
            action={adds
              ? (
                <Button variant="primary" icon="plus" onClick={() => edit()}>
                  {say("envAdd")}
                </Button>
              )
              : undefined}
          >
            {say(where ? "envNoneAbout" : "envNoneAboutOrg")}
          </EmptyState>
        )}
      {adds ? null : (
        <Notice tone="neutral" icon="lock">
          {where ? say("envReads", { space: where }) : say("envReadsOrg")}
        </Notice>
      )}
      {space
        ? actions.map((a) => (
          <LazyView
            key={a.key}
            kind={a.view}
            item={{ _id: space._id, ...(changed ? { changed } : {}) } satisfies EnvChanged}
            fallback={null}
          />
        ))
        : null}
      <EnvDialog
        key={editing?.at ?? 0}
        open={!!editing}
        ctx={ctx}
        {...(space ? { space: space._id, where: where! } : {})}
        {...(editing?.var ? { editing: editing.var } : {})}
        taken={space ? vars.map((v) => v.name) : []}
        onClose={() => setEditing(undefined)}
        saved={done}
      />
      <RemoveDialog
        found={removing}
        {...(where ? { where } : {})}
        call={ctx.call}
        onClose={() => setRemoving(undefined)}
        removed={done}
      />
    </div>
  );
}

/**
 * Which spaces have it: said where that's more than the one shown, and changed there by who may
 * (every space that has it, or a manager's own off it).
 */
function WhoHas(
  { ctx, v, manages, here }: {
    ctx: ViewContext<ReactNode>;
    v: EnvVar;
    manages: ReturnType<typeof managing>;
    here: string;
  },
): ReactNode {
  if (v.in.every(isPersonal)) return null;
  return only(v.in) === here && !manages.of(v.in) ? <SeenTag value={v.in} here={here} /> : (
    <SeenBy
      ctx={ctx}
      on="envVar"
      id={v._id}
      name={v.name}
      value={v.in}
      guests={false}
      about={() => Promise.resolve(say("envSeenAbout"))}
    />
  );
}

function EnvRow(
  { found, me, manage, seen, edit, remove }: {
    found: EnvVar;
    me?: string;
    manage: boolean;
    /** Which spaces have it. */
    seen: ReactNode;
    edit(): void;
    remove(): void;
  },
): ReactNode {
  // A secret its computers get: any process there can read it.
  const exposed = found.secret && found.computers;
  const whose = say(only(found.in) === undefined ? "envWhoseTheirs" : "envWhoseThis");
  return (
    <li className="env-row" data-secret={found.secret || undefined}>
      <div className="env-key">
        <code className="env-name">{found.name}</code>
        <span className="env-meta">
          {found.by === me ? say("envYou") : found.by} · <Time at={found.at} />
        </span>
      </div>
      <div className="env-value">
        {found.secret
          ? (
            <span className="env-sealed" title={say("envSealed")}>
              <Icon name="lock" size={13} />
              <span aria-hidden="true">{found.hint ?? "••••••••"}</span>
              <span className="pairz-sr">
                {found.hint
                  ? say("envSecretEnding", { end: found.hint.slice(-4) })
                  : say("envSecretRead")}
              </span>
            </span>
          )
          : found.value
          ? (
            <>
              <code className="env-text" title={found.value}>{oneLine(found.value)}</code>
              <CopyButton text={found.value} label={say("envCopy", { name: found.name })} />
            </>
          )
          : <span className="env-blank">{say("envEmpty")}</span>}
      </div>
      <span
        className="env-where"
        data-exposed={exposed || undefined}
        title={exposed
          ? say("envExposed", { whose })
          : found.computers
          ? say("envGiven", { whose })
          : say("envAppsOnly")}
      >
        <Icon name={exposed ? "alert" : found.computers ? "computer" : "globe"} size={13} />
        {say(found.computers ? "envBoth" : "envApps")}
      </span>
      <span className="env-seen">{seen}</span>
      {manage
        ? (
          <span className="env-actions">
            <IconButton
              icon="pencil"
              size="sm"
              label={say("envChange", { name: found.name })}
              onClick={edit}
            />
            <IconButton
              icon="trash"
              size="sm"
              label={say("envRemove", { name: found.name })}
              onClick={remove}
            />
          </span>
        )
        : null}
    </li>
  );
}

/**
 * Adding a variable, or changing one: its name (fixed, once it's there),
 * its value (a secret's isn't shown: left empty, it's kept), which spaces
 * have it (on the org's page, a new one's), whether it's a secret, and
 * whether their computers get it, with what that means for a secret.
 */
function EnvDialog(
  { open, ctx, space, where, editing, taken, onClose, saved }: {
    open: boolean;
    ctx: ViewContext<ReactNode>;
    /** Where it's made, and as it's called; none: on the org's page, which asks. */
    space?: string;
    where?: string;
    editing?: EnvVar;
    taken: string[];
    onClose(): void;
    saved(): void;
  },
): ReactNode {
  const [name, setName] = useState(editing?.name ?? "");
  const [value, setValue] = useState(editing && !editing.secret ? editing.value ?? "" : "");
  const [secret, setSecret] = useState(editing?.secret ?? false);
  const [computers, setComputers] = useState(editing?.computers ?? true);
  const [list, setList] = useState<Seen | undefined>(editing?.in ?? (space ? [space] : undefined));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [tried, setTried] = useState(false);
  const id = useId();
  // A secret's value isn't shown: left empty, it stays as it is.
  const keeps = !!editing?.secret && secret && value === "";
  // A variable made a secret, or a secret made a variable, is given its value again.
  const flipped = !!editing && editing.secret !== secret;
  const named = editing ? undefined : nameProblem(name) ??
    (taken.includes(name) ? say("envTaken", { name }) : undefined);
  const needsValue = (secret && !editing) || (flipped && !secret);
  const unvalued = needsValue && value === "" ? say("envValueNeeded") : undefined;
  const theirs = whose(list, where);
  const submit = async () => {
    setTried(true);
    if (named || unvalued || !list || busy) return;
    setBusy(true);
    setError(undefined);
    try {
      await ctx.call("env.set", {
        in: list,
        name,
        ...(keeps ? {} : { value }),
        secret,
        computers,
      });
      saved();
      onClose();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editing ? say("envChange", { name: editing.name }) : say("envNew")}
      {...(where || editing ? { description: say("envFor", { whose: theirs }) } : {})}
      footer={
        <>
          <Button onClick={onClose}>{say("cancel")}</Button>
          <Button type="submit" form={`${id}-form`} variant="primary" icon="check" loading={busy}>
            {say(editing ? "envSave" : "envAddIt")}
          </Button>
        </>
      }
    >
      <form
        id={`${id}-form`}
        className="env-form"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <Field
          label={say("envName")}
          error={tried ? named : undefined}
          hint={editing
            ? say("envNameKept")
            : say.nodes("envNameRead", { name: <code>${name || "API_URL"}</code> })}
        >
          {(control) => (
            <Input
              {...control}
              className="env-form-name"
              value={name}
              placeholder="API_URL"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              disabled={!!editing}
              maxLength={128}
              onChange={(event) => setName(typedName(event.target.value))}
            />
          )}
        </Field>
        <Field
          label={say("envValue")}
          error={tried ? unvalued : undefined}
          hint={keeps
            ? editing?.hint
              ? say.nodes("envKeptEnding", { end: <code>{editing.hint.slice(-4)}</code> })
              : say("envKept")
            : secret
            ? say("envSealing")
            : space || (editing && only(editing.in) !== undefined)
            ? say("envOpen")
            : say("envOpenSpaces")}
        >
          {(control) => (
            <Textarea
              {...control}
              className="env-form-value"
              value={value}
              rows={1}
              autoGrow
              maxHeight={220}
              placeholder={editing?.secret && secret
                ? say("envKeptValue")
                : secret
                ? say("envPaste")
                : "https://api.example.com"}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={32768}
              data-secret={secret || undefined}
              onChange={(event) => setValue(event.target.value)}
            />
          )}
        </Field>
        {space || editing ? null : (
          <SeenPick
            ctx={ctx}
            on="envVar"
            onChange={setList}
            guests={false}
            label={say("envWhich")}
            note={say("envWhichAbout")}
          />
        )}
        <div className="env-form-options">
          <Checkbox
            checked={secret}
            onChange={(event) => setSecret(event.target.checked)}
            label={
              <>
                <span className="env-form-option">{say("envSecret")}</span>
                <span className="env-form-option-note">{say("envSecretAbout")}</span>
              </>
            }
          />
          <Checkbox
            checked={computers}
            onChange={(event) => setComputers(event.target.checked)}
            label={
              <>
                <span className="env-form-option">{say("envGive", { whose: theirs })}</span>
                <span className="env-form-option-note">{say("envGiveAbout")}</span>
              </>
            }
          />
        </div>
        {secret && computers
          ? (
            <Notice tone="warning" icon="shield" className="env-form-limit">
              {say("envRisk", { whose: theirs })}
            </Notice>
          )
          : null}
        {secret && !computers
          ? (
            <Notice className="env-form-limit">
              {say("envLimit", { whose: theirs })}
            </Notice>
          )
          : null}
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}

/** Removing one, once they've said so: what's running keeps it. */
function RemoveDialog(
  { found, where, call, onClose, removed }: {
    found?: EnvVar;
    where?: string;
    call: Call;
    onClose(): void;
    removed(): void;
  },
): ReactNode {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const close = () => {
    setError(undefined);
    onClose();
  };
  return (
    <Dialog
      open={!!found}
      onClose={close}
      size="sm"
      title={found ? say("envRemoveAsk", { name: found.name }) : ""}
      footer={
        <>
          <Button onClick={close}>{say("cancel")}</Button>
          <Button
            variant="destructive"
            icon="trash"
            loading={busy}
            onClick={async () => {
              if (!found) return;
              setBusy(true);
              try {
                await call("env.unset", { in: found.in, name: found.name });
                removed();
                close();
              } catch (e) {
                setError(message(e));
              } finally {
                setBusy(false);
              }
            }}
          >
            {say("envRemoveIt")}
          </Button>
        </>
      }
    >
      <p className="env-dialog-text">
        {found && only(found.in) === undefined
          ? `${say("envRemoveFrom", { whose: whose(found.in, where) })} `
          : ""}
        {say("envRemoveAbout")}
      </p>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}
