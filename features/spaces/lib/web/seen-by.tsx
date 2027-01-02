/**
 * Seen by: who sees something, said in a few words (`SeenTag`, in lists), changed (`SeenBy`,
 * where it's open) and chosen as it's made (`SeenPick`; `SeenNew`, with its name), the same for
 * everything that keeps a list of it (seen.ts). What each says and offers is in seeing.ts and seen-choices.tsx.
 *
 * ```tsx
 * <SeenTag ctx={ctx} value={doc.in} here={hints.space ?? hints.in} />
 * <SeenBy ctx={ctx} on="document" id={doc._id} name={doc.title} value={doc.in} />
 * <SeenPick ctx={ctx} on="document" value={seen} onChange={setSeen} />
 * ```
 */
import { type ReactNode, useEffect, useId, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Button,
  Checkbox,
  Dialog,
  Field,
  Icon,
  Input,
  message,
  Notice,
  Skeleton,
} from "../../../../hosts/web/mod.ts";
import { ALL, leaving, only, type Seen, sees } from "../seen.ts";
import {
  alone,
  changesOf,
  type Draft,
  draftOf,
  listOfDraft,
  openTo,
  seenWords,
  type Spaces,
  theirs,
  type Told,
  useSeeing,
} from "./seeing.ts";
import { type Guests, Said, SeenChange, SeenChoices } from "./seen-choices.tsx";
import STYLE from "./style.css.ts";
import { say } from "./words.ts";

const style = <style href="spaces-web" precedence="pairz">{STYLE}</style>;

/**
 * What a list row says of who sees it, from a page at `here` (a space's id, or `"*"`, the org):
 * nothing when it's that space alone. A space the reader can't see is counted, never named, but
 * for those the page tells them of (`told`: a workflow's spaces, to who sees its every card).
 */
export function SeenTag(
  { value, here, told }: {
    ctx: ViewContext<ReactNode>;
    value: Seen;
    here?: string;
    told?: Told;
  },
): ReactNode {
  const known = useSeeing(told);
  if (!known || !value.length || (here !== undefined && only(value) === here)) return null;
  if (alone(value, known)) return null;
  const { short, full } = seenWords(value, known);
  return (
    <span className="seen-tag" title={say("seenByWho", { who: full })}>
      {style}
      <Icon name={value.includes(ALL) ? "building" : "users"} size={12} />
      <span className="pairz-sr">{say("seenBy")}:</span>
      <span className="seen-tag-who">{short}</span>
    </span>
  );
}

/**
 * A button that says who sees something and changes it (`seen.set`): `on` its collection, `id`
 * itself, `name` as people call it. To whoever may change nothing of it, the words alone; in an
 * org with one space to show it to, nothing.
 */
export function SeenBy(
  { ctx, on, id, name, value, about, guests, told, always }: {
    ctx: ViewContext<ReactNode>;
    on: string;
    id: string;
    name: string;
    value: Seen;
    /** What else opening it to more shows them (`12 messages and 3 files`): asked as someone adds to who sees it. */
    about?: (list: Seen) => Promise<ReactNode>;
    /** Whether guests may see it under all spaces: false for what never goes to them, or what it means, in words. */
    guests?: Guests;
    /** Spaces they're told the names of, though they're not in them (as `SeenTag`'s). */
    told?: Told;
    /** Shown though the org has one space: where it's all there is to say (an agent's page). */
    always?: boolean;
  },
): ReactNode {
  const known = useSeeing(told);
  const [open, setOpen] = useState(false);
  if (!known) return <Skeleton width={120} height={30} />;
  if (!always && alone(value, known)) return null;
  const { short, full } = seenWords(value, known);
  const { whole, leaves } = theirs(value, on, known);
  const said = say("seenByWho", { who: full });
  const icon = value.includes(ALL) ? "building" : "users";
  if (!whole && !leaves.length) {
    return (
      <span className="seen-by-text" title={said}>
        {style}
        <Icon name={icon} size={14} />
        <span className="pairz-sr">{say("seenBy")}:</span>
        {short}
      </span>
    );
  }
  return (
    <>
      {style}
      <Button
        size="sm"
        icon={icon}
        className="seen-by"
        aria-haspopup="dialog"
        aria-label={say("seenByChange", { who: full })}
        title={said}
        onClick={() => setOpen(true)}
      >
        {short}
      </Button>
      {open
        ? (
          <SeenDialog
            {...{ ctx, on, id, name, value, known, leaves }}
            {...(about ? { about } : {})}
            {...(guests === undefined ? {} : { guests })}
            whole={whole}
            close={() => setOpen(false)}
          />
        )
        : null}
    </>
  );
}

function SeenDialog(
  { ctx, on, id, name, value, about, guests, known, whole, leaves, close }: {
    ctx: ViewContext<ReactNode>;
    on: string;
    id: string;
    name: string;
    value: Seen;
    about?: (list: Seen) => Promise<ReactNode>;
    guests?: Guests;
    known: Spaces;
    whole: boolean;
    leaves: Spaces["spaces"];
    close(): void;
  },
): ReactNode {
  const [draft, setDraft] = useState<Draft>(() => draftOf(value, known));
  const [gone, setGone] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const after = whole ? listOfDraft(draft) : gone ? leaving(value, gone) : value;
  const changed = !!after && after.join() !== value.join();
  const save = async () => {
    if (!after) return;
    setBusy(true);
    setError(undefined);
    try {
      await ctx.call("seen.set", { on, id, in: after });
      close();
    } catch (e) {
      setError(message(e));
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      isolated
      onClose={close}
      busy={busy}
      className="seen-dialog"
      title={say("seenTitle", { name })}
      footer={
        <>
          <Button variant="ghost" onClick={close} disabled={busy}>{say("cancel")}</Button>
          <Button
            variant="primary"
            loading={busy}
            disabled={!changed}
            onClick={() => void save()}
          >
            {say("save")}
          </Button>
        </>
      }
    >
      <div className="seen-body">
        {whole
          ? (
            <SeenChoices
              on={on}
              known={known}
              draft={draft}
              onChange={(next) => {
                setDraft(next);
                setError(undefined);
              }}
              before={value}
              {...(guests === undefined ? {} : { guests })}
            />
          )
          : <Leaving {...{ value, known, leaves, gone, setGone }} />}
        {after
          ? changed
            ? <SeenChange call={ctx.call} known={known} before={value} after={after} />
            : null
          : <p className="seen-change">{say("seenPickOne")}</p>}
        {about && after && changed
          ? <AlsoShown known={known} before={value} after={after} about={about} />
          : null}
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </div>
    </Dialog>
  );
}

/**
 * For a space's admin, of what others see too: where it's seen, each as it is and why it isn't
 * theirs to change, and taking their own space off.
 */
function Leaving(
  { value, known, leaves, gone, setGone }: {
    value: Seen;
    known: Spaces;
    leaves: Spaces["spaces"];
    gone?: string;
    setGone(space?: string): void;
  },
): ReactNode {
  const own = new Set(leaves.map((space) => space._id));
  const all = value.includes(ALL);
  const others = known.spaces.filter((space) =>
    !all && sees(value, space._id) && !own.has(space._id)
  );
  return (
    <div className="seen-choices">
      {all
        ? (
          <Checkbox
            checked
            disabled
            label={<Said what={seenWords(value, known).full} why={say("seenAllWho")} />}
          />
        )
        : null}
      {others.map((space) => (
        <Checkbox
          key={space._id}
          checked
          disabled
          label={<Said what={space.called} why={say("seenLocked")} />}
        />
      ))}
      {leaves.map((space) => (
        <div key={space._id} className="seen-leave">
          <Checkbox checked={gone !== space._id} disabled label={space.called} />
          <Button
            size="sm"
            onClick={() => setGone(gone === space._id ? undefined : space._id)}
          >
            {say(gone === space._id ? "seenKeepOn" : "seenTakeOff", { space: space.called })}
          </Button>
        </div>
      ))}
      {gone ? <p className="seen-note">{say(all ? "seenBackAll" : "seenBack")}</p> : null}
    </div>
  );
}

/** What else opening it shows them (a channel's messages and files), asked as more spaces see it. */
function AlsoShown(
  { known, before, after, about }: {
    known: Spaces;
    before: Seen;
    after: Seen;
    about(list: Seen): Promise<ReactNode>;
  },
): ReactNode {
  const [also, setAlso] = useState<ReactNode>();
  const opens = !!changesOf(before, after, known).gains;
  const key = after.join();
  useEffect(() => {
    let current = true;
    setAlso(undefined);
    if (opens) {
      about(after).then((found) => current && setAlso(found), () => {});
    }
    return () => {
      current = false;
    };
  }, [key, opens]);
  return also
    ? <Notice tone="warning" icon="eye">{say.nodes("seenAlso", { what: also })}</Notice>
    : null;
}

/** What `SeenPick` is given, besides the list: what's being made, and for whom it may be. */
type Picking = {
  ctx: ViewContext<ReactNode>;
  /** The collection of what's made: whether it takes managing a space to make one. */
  on: string;
  guests?: Guests;
  /** Whether it's only for all spaces, or only for some. */
  which?: "all" | "some";
  /** What it starts from for who runs the org: all spaces, unless given. */
  start?: Seen;
};

/**
 * The same choices as `SeenBy`'s, for something being made where no space says whom it's for (on
 * the org's page): `value` is the list chosen so far, and `onChange` hears each choice, undefined
 * while it names nobody. Given none, it starts from all spaces for who runs the org, else the only
 * space that could see it, and says so at once. With one space to be for, that's whom it's for, and
 * nothing is asked.
 */
export function SeenPick(
  { ctx, on, value, onChange, guests, which, start, label = say("seenBy"), note }: Picking & {
    value?: Seen;
    onChange(list: Seen | undefined): void;
    label?: ReactNode;
    note?: ReactNode;
  },
): ReactNode {
  const known = useSeeing();
  const [draft, setDraft] = useState<Draft>();
  const open = known ? openTo(on, known) : [];
  const one = known && !known.several && open.length === 1 ? open[0]._id : undefined;
  useEffect(() => {
    if (!known || draft) return;
    const first = value?.length
      ? value
      : one
      ? [one]
      : known.all && which !== "some"
      ? start ?? [ALL]
      : open.length === 1
      ? [open[0]._id]
      : [];
    setDraft(draftOf(first, known));
    if (!value?.length && first.length) onChange(first);
  }, [known, draft]);
  if (!known || !draft) return <Skeleton height={60} />;
  if (one) return null;
  const list = listOfDraft(draft);
  return (
    <section className="seen-pick">
      {style}
      <p className="seen-pick-label">
        {label}
        {note ? <small>{note}</small> : null}
      </p>
      <SeenChoices
        on={on}
        known={known}
        draft={draft}
        onChange={(next) => {
          setDraft(next);
          onChange(listOfDraft(next));
        }}
        {...(guests === undefined ? {} : { guests })}
        {...(which ? { which } : {})}
      />
      {list
        ? <SeenChange call={ctx.call} known={known} after={list} />
        : <p className="seen-change">{say("seenPickOne")}</p>}
    </section>
  );
}

/**
 * Making something on the org's page that starts from its name alone (a document, a channel): a
 * dialog with the name and who sees it, then `make`, which goes to it.
 */
export function SeenNew(
  {
    title,
    name: called = say("name"),
    value = "",
    placeholder,
    optional = false,
    longest,
    make,
    onClose,
    ...picking
  }:
    & Picking
    & {
      title: string;
      /** What the name is, as it's asked for ("Title"). */
      name?: string;
      /** The name it starts from. */
      value?: string;
      placeholder?: string;
      /** Whether it may be made without a name. */
      optional?: boolean;
      /** The longest a name may be. */
      longest: number;
      make(name: string, list: Seen): Promise<unknown>;
      onClose(): void;
    },
): ReactNode {
  const form = useId();
  const [name, setName] = useState(value);
  const [list, setList] = useState<Seen>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const typed = name.trim();
  const ready = !!list && (optional || !!typed);
  return (
    <Dialog
      open
      onClose={onClose}
      busy={busy}
      title={title}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>{say("cancel")}</Button>
          <Button type="submit" form={form} variant="primary" loading={busy} disabled={!ready}>
            {say("create")}
          </Button>
        </>
      }
    >
      <form
        id={form}
        className="seen-new"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!ready || busy) return;
          setBusy(true);
          setError(undefined);
          try {
            await make(typed, list);
            onClose();
          } catch (e) {
            setError(message(e));
            setBusy(false);
          }
        }}
      >
        <Field label={called}>
          {(control) => (
            <Input
              {...control}
              autoFocus
              autoComplete="off"
              maxLength={longest}
              placeholder={placeholder}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          )}
        </Field>
        <SeenPick {...picking} {...(list ? { value: list } : {})} onChange={setList} />
        {error ? <Notice tone="destructive" role="alert">{error}</Notice> : null}
      </form>
    </Dialog>
  );
}
