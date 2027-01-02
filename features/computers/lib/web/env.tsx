/**
 * Variables and secrets (kind `env.space`: Computers' Environments, spaces'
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
import { ALL, only, type Reached, type Seen } from "../../../spaces/contract.ts";
import { SeenBy, SeenPick, SeenTag } from "../../../spaces/contract.web.ts";
import type { EnvVar } from "../../collections/envVar.ts";
import type { EnvChanged } from "../../contract.ts";
import { nameProblem, oneLine, typedName } from "./environment.ts";
import { type EnvAction, envActionsOf } from "./kinds.ts";
import STYLE from "./style.css.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export const envSpaceView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  // The space picked on the org's page, when one is: its own, as on its page.
  const { space: picked, in: at, mode } = ctx.hints;
  const place = typeof picked === "string"
    ? picked
    : item._id ?? (typeof at === "string" ? at : "");
  const vars = ctx.db.collection("envVar").query<EnvVar[]>("here", { in: place }).value;
  const spaces = ctx.db.collection("space").query<Reached[]>("reached", {}).value;
  const org = ctx.db.collection("space").query<{ all: boolean }>("seeing", {}).value;
  const compact = mode === "panel";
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
        actions={space ? envActionsOf(ctx.resources.envActions) : []}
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
const whereOf = (space: Reached) => space.kind === "personal" ? "your personal space" : space.name;

/** Whose computers and apps a variable is for, in words: this space's, or those of its list. */
const whose = (list: Seen | undefined, where?: string) =>
  list && only(list) !== undefined && where
    ? `${where}'s`
    : list?.includes(ALL)
    ? "every space's"
    : "its spaces'";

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
                  {vars.length === 1 ? "One variable" : `${vars.length} variables`}
                  {secrets ? `, ${secrets === vars.length ? "all" : secrets} secret` : ""}.
                </strong>
                {" "}
              </>
            )
            : null}
          {where
            ? `Jobs and shells on ${where}'s computers start with those given to computers, the ` +
              "agents' too; its published apps get them all."
            : "Jobs and shells on a space's computers, the agents' too, and its published apps " +
              "start with what that space has. Personal spaces have only their own."}
        </p>
        {adds && vars.length
          ? (
            <Button variant="primary" icon="plus" onClick={() => edit()}>
              Add a variable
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
            aria-label={where ? `${where}'s environment` : "Every space's environment"}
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
            title="No variables yet"
            className="env-empty"
            action={adds
              ? (
                <Button variant="primary" icon="plus" onClick={() => edit()}>
                  Add a variable
                </Button>
              )
              : undefined}
          >
            Give {where ? "this space's" : "every space's"}{" "}
            jobs, shells and apps what they need to run: an API's address, a key. Secrets are sealed
            when they're saved and never shown again, not even to you; agents see only their names.
          </EmptyState>
        )}
      {adds ? null : (
        <Notice tone="neutral" icon="lock">
          {where
            ? `You can see ${where}'s variables, and which secrets it has; those who manage it ` +
              "change them."
            : "You can see your spaces' variables, and which secrets they have; those who manage " +
              "each space change its own, and the org's owners and admins, what all spaces have."}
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
  if (only(v.in)?.startsWith("personal:")) return null;
  return only(v.in) === here && !manages.of(v.in)
    ? <SeenTag ctx={ctx} value={v.in} here={here} />
    : (
      <SeenBy
        ctx={ctx}
        on="envVar"
        id={v._id}
        name={v.name}
        value={v.in}
        guests={false}
        about={() =>
          Promise.resolve("its value, which anything that runs in those spaces can read")}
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
  const those = only(found.in) === undefined ? "its spaces'" : "this space's";
  return (
    <li className="env-row" data-secret={found.secret || undefined}>
      <div className="env-key">
        <code className="env-name">{found.name}</code>
        <span className="env-meta">
          {found.by === me ? "you" : found.by} · <Time at={found.at} />
        </span>
      </div>
      <div className="env-value">
        {found.secret
          ? (
            <span className="env-sealed" title="A secret: sealed, never shown">
              <Icon name="lock" size={13} />
              <span aria-hidden="true">{found.hint ?? "••••••••"}</span>
              <span className="pairz-sr">
                A secret{found.hint ? `, ending ${found.hint.slice(-4)}` : ""}
              </span>
            </span>
          )
          : found.value
          ? (
            <>
              <code className="env-text" title={found.value}>{oneLine(found.value)}</code>
              <CopyButton text={found.value} label={`Copy ${found.name}'s value`} />
            </>
          )
          : <span className="env-blank">empty</span>}
      </div>
      <span
        className="env-where"
        data-exposed={exposed || undefined}
        title={exposed
          ? `Any process on ${those} computers can read it`
          : found.computers
          ? `Jobs and shells on ${those} computers get it, and their apps`
          : "Only published apps get it"}
      >
        <Icon name={exposed ? "alert" : found.computers ? "computer" : "globe"} size={13} />
        {found.computers ? "Computers and apps" : "Apps only"}
      </span>
      <span className="env-seen">{seen}</span>
      {manage
        ? (
          <span className="env-actions">
            <IconButton icon="pencil" size="sm" label={`Change ${found.name}`} onClick={edit} />
            <IconButton icon="trash" size="sm" label={`Remove ${found.name}`} onClick={remove} />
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
    (taken.includes(name) ? `There's a ${name} already: change that one.` : undefined);
  const needsValue = (secret && !editing) || (flipped && !secret);
  const unvalued = needsValue && value === "" ? "Type its value." : undefined;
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
      title={editing ? `Change ${editing.name}` : "New variable"}
      {...(where || editing ? { description: `For ${theirs} computers and apps.` } : {})}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" form={`${id}-form`} variant="primary" icon="check" loading={busy}>
            {editing ? "Save" : "Add it"}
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
          label="Name"
          error={tried ? named : undefined}
          hint={editing
            ? "Its name stays as it is: to rename it, add it again under the new one."
            : (
              <>
                As programs read it: <code>${name || "API_URL"}</code>
              </>
            )}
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
          label="Value"
          error={tried ? unvalued : undefined}
          hint={keeps
            ? (
              <>
                Sealed{editing?.hint
                  ? (
                    <>
                      , ending <code>{editing.hint.slice(-4)}</code>
                    </>
                  )
                  : null}
                : leave this empty to keep it, or type a new one.
              </>
            )
            : secret
            ? "Sealed when it's saved: no one sees it again, not even you."
            : space || (editing && only(editing.in) !== undefined)
            ? "Anyone in the space can see it."
            : "Anyone in the spaces that have it can see it."}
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
                ? "•••••••• (kept as it is)"
                : secret
                ? "Paste the secret"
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
          <div className="env-form-spaces">
            <p>
              <span className="env-form-option">Which spaces have it</span>
              <span className="env-form-option-note">
                Anything that runs in those spaces can read it, secret or not.
              </span>
            </p>
            <SeenPick ctx={ctx} on="envVar" onChange={setList} guests={false} />
          </div>
        )}
        <div className="env-form-options">
          <Checkbox
            checked={secret}
            onChange={(event) => setSecret(event.target.checked)}
            label={
              <>
                <span className="env-form-option">Secret</span>
                <span className="env-form-option-note">
                  Sealed, never shown again; agents see only its name.
                </span>
              </>
            }
          />
          <Checkbox
            checked={computers}
            onChange={(event) => setComputers(event.target.checked)}
            label={
              <>
                <span className="env-form-option">Give it to {theirs} computers</span>
                <span className="env-form-option-note">
                  Jobs and shells started there get it, the agents' too. Published apps always do,
                  and start again with each change.
                </span>
              </>
            }
          />
        </div>
        {secret && computers
          ? (
            <Notice tone="warning" icon="shield" className="env-form-limit">
              Any process on {theirs}{" "}
              computers can read it, an agent's command too, and could print it. Leave it off the
              computers if only apps need it.
            </Notice>
          )
          : null}
        {secret && !computers
          ? (
            <Notice className="env-form-limit">
              Only published apps are given it. They run on {theirs}{" "}
              computers, so a command there that goes looking for it can still find it.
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
      title={found ? `Remove ${found.name}?` : ""}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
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
            Remove
          </Button>
        </>
      }
    >
      <p className="env-dialog-text">
        {found && only(found.in) === undefined
          ? `It goes from ${
            whose(found.in, where)
          } computers and apps. To take it off one space, ` +
            "change who sees it instead. "
          : ""}
        Jobs and shells started from now on won't have it; those running keep it. Published apps
        that had it start again without it.
      </p>
      {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
    </Dialog>
  );
}
