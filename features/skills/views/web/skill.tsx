/**
 * A skill's page (kind `skill`, at `/skill/<id>`; the app's are
 * `app:<name>`): its name, who sees it and what it's for, then what it
 * says: its instructions, and each of its files a tab (`?file=`), read as
 * a page (Markdown) or as it's written. Those who manage every space that sees
 * it change it in place (`?edit=1`), delete it, and say who sees it; anyone
 * downloads or copies its SKILL.md. The app's skills are read only.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Badge,
  Button,
  bytes,
  Card,
  CodeBlock,
  CopyButton,
  EmptyState,
  go,
  IconButton,
  Markdown,
  Menu,
  type MenuItem,
  Notice,
  Page,
  Skeleton,
  Tabs,
  Time,
  Title,
} from "../../../../hosts/web/mod.ts";
import { SKILL_MD } from "../../lib/check.ts";
import { formatSkillMd } from "../../lib/skill-md.ts";
import type { Shown } from "../../lib/skills.ts";
import { DeleteSkill } from "../../lib/web/delete.tsx";
import { SkillForm } from "../../lib/web/form.tsx";
import {
  markdownish,
  type Place,
  placeName,
  skillPath,
  skillsTab,
  theirs,
} from "../../lib/web/skills.ts";
import STYLE from "../../lib/web/style.css.ts";
import { nameOf, namesIn, only, ORG } from "../../../spaces/contract.ts";
import { SeenBy } from "../../../spaces/contract.web.ts";
import { runs, useStanding } from "../../../web-shell/contract.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;
type Read = { skill: Shown; file: string; text?: string; missing?: true } | null;

/** Saves text as a file, in the browser. */
function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const skillView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const id = item._id ?? "";
  const query = (ctx.hints.query ?? {}) as Record<string, string>;
  const file = query.file || SKILL_MD;
  const main = ctx.db.collection("skill").query<Read>("read", { skill: id }).value;
  const shownFile = file === SKILL_MD
    ? main
    : ctx.db.collection("skill").query<Read>("read", { skill: id, file }).value;
  const places = ctx.db.collection("space").query<Place[]>("reached", {}).value;
  // Its files' text, only to change them.
  const editing = query.edit === "1";
  const files = editing
    ? ctx.db.collection("skill").query<{ path: string; text: string }[]>("files", { skill: id })
      .value
    : undefined;
  const style = <style href="skills-web" precedence="pairz">{STYLE}</style>;
  if (main === undefined || shownFile === undefined || !places) {
    return (
      <Page title={<Skeleton width={220} height={30} />} icon="tool">
        {style}
        <div className="skill-loading" aria-busy="true">
          <Skeleton height={36} width="50%" />
          <Skeleton height={280} radius="xl" />
        </div>
      </Page>
    );
  }
  if (!main) {
    return (
      <div className="skill-missing">
        {style}
        <Title text="No such skill" />
        <EmptyState
          icon="tool"
          heading="h1"
          title="No skill here by that name"
          action={<Button variant="primary" icon="home" href="/">Go home</Button>}
        >
          It may have been deleted, or it's in a space you're not in.
        </EmptyState>
      </div>
    );
  }
  // Where it was opened from; else the one space that sees it.
  const space = typeof ctx.hints.in === "string"
    ? ctx.hints.in
    : main.skill.in && only(main.skill.in);
  // Who made it, by name (`person:<id>`, or an agent).
  const by = main.skill.by;
  const maker = by ? nameOf(by, namesIn(ctx, [by])) : undefined;
  return (
    <>
      {style}
      <SkillPage
        key={id}
        ctx={ctx}
        skill={main.skill}
        instructions={main.text ?? ""}
        file={file}
        shown={shownFile}
        space={space}
        places={places}
        editing={editing}
        files={files}
        {...(maker ? { maker } : {})}
      />
    </>
  );
};

function SkillPage(
  { ctx, skill, instructions, file, shown, space, places, editing: asked, files, maker }: {
    ctx: ViewContext<ReactNode>;
    skill: Shown;
    instructions: string;
    file: string;
    shown: Read;
    /** The place it was opened from. */
    space?: string;
    /** The spaces the person is in. */
    places: Place[];
    /** The address asks for it changed (`?edit=1`). */
    editing: boolean;
    /** Its files' text, while it's being changed. */
    files?: { path: string; text: string }[];
    /** Who made it, by name. */
    maker?: string;
  },
): ReactNode {
  const call: Call = ctx.call;
  const app = skill.source === "app";
  const standing = useStanding(call, !app);
  const manage = !!skill.in && theirs(skill.in, places, !!standing && runs(standing));
  const place = places.find((p) => p._id === space);
  const editing = asked && manage;
  const [deleting, setDeleting] = useState(false);
  const [source, setSource] = useState(false);
  const md = formatSkillMd({ name: skill.name, description: skill.description, instructions });
  const here = (to: string) =>
    `${skillPath(skill._id, space)}${
      to === SKILL_MD ? "" : `${space ? "&" : "?"}file=${encodeURIComponent(to)}`
    }`;
  // Changing it is an address of its own, so its files are read only then.
  const edit = () => go(skillPath(skill._id, space, true));
  const stop = () => go(skillPath(skill._id, space));
  const more: (MenuItem | "separator")[] = [
    { label: "Download SKILL.md", icon: "download", onSelect: () => save(`${skill.name}.md`, md) },
    ...(manage
      ? [
        "separator" as const,
        {
          label: `Delete ${skill.name}…`,
          icon: "trash" as const,
          tone: "destructive" as const,
          onSelect: () => setDeleting(true),
        },
      ]
      : []),
  ];
  const text = shown?.text;
  const isMd = markdownish(file);
  return (
    <Page
      icon={app ? "lock" : "tool"}
      title={skill.name}
      back={space && (place || space === ORG)
        ? { href: skillsTab(space), label: place ? `${placeName(place)} · Skills` : "Skills" }
        : undefined}
      badges={app ? <Badge>Part of the app</Badge> : skill.in
        ? (
          <SeenBy
            ctx={ctx}
            on="skill"
            id={skill._id}
            name={skill.name}
            value={skill.in}
            guests="Agents follow it when they work for guests, in any of your spaces, and guests can read it."
          />
        )
        : null}
      description={skill.description}
      actions={editing ? null : (
        <>
          {manage
            ? (
              <>
                <Button icon="pencil" className="skill-wide" onClick={edit}>
                  Edit
                </Button>
                <IconButton
                  icon="pencil"
                  label={`Edit ${skill.name}`}
                  variant="outline"
                  className="skill-narrow"
                  onClick={edit}
                />
              </>
            )
            : null}
          <Menu label={`${skill.name}: more`} align="end" items={more} />
        </>
      )}
    >
      <Title text={skill.name} />
      {editing
        ? (
          <Card className="skill-edit-card">
            <EditSkill
              skill={skill}
              instructions={instructions}
              files={files}
              ctx={ctx}
              done={stop}
            />
          </Card>
        )
        : (
          <div className="skill-page">
            {app
              ? (
                <Notice tone="neutral" icon="lock">
                  Part of the app: it's set up in code, so it isn't changed here. Every agent that
                  may use it sees it, wherever it works.
                </Notice>
              )
              : null}
            {skill.files.length
              ? (
                <div className="skill-files">
                  <Tabs
                    label={`${skill.name}'s files`}
                    value={file}
                    onChange={(to) => go(here(to))}
                    tabs={[SKILL_MD, ...skill.files.map((f) => f.path)].map((path) => ({
                      value: path,
                      label: <span className="skill-file-tab">{path}</span>,
                      href: here(path),
                    }))}
                  />
                </div>
              )
              : null}
            {text === undefined
              ? (
                <Notice tone="warning" title={`${skill.name} has no ${file}`}>
                  It may have been renamed or removed.{" "}
                  <Button variant="link" size="sm" href={here(SKILL_MD)}>
                    See its instructions
                  </Button>
                </Notice>
              )
              : isMd && !source
              ? (
                <Card className="skill-doc">
                  <span className="skill-doc-tools">
                    <IconButton
                      icon="file"
                      label="Show it as it's written"
                      size="sm"
                      onClick={() => setSource(true)}
                    />
                    <CopyButton text={file === SKILL_MD ? md : text} />
                  </span>
                  {text.trim()
                    ? <Markdown text={text} />
                    : <p className="skill-note">It's empty.</p>}
                </Card>
              )
              : (
                <CodeBlock
                  code={file === SKILL_MD ? md : text}
                  title={file}
                  copy
                  wrap
                  numbers
                  actions={isMd
                    ? (
                      <Button size="sm" variant="ghost" onClick={() => setSource(false)}>
                        Read it
                      </Button>
                    )
                    : undefined}
                />
              )}
            <p className="skill-meta">
              {maker ? <span>Made by {maker}</span> : null}
              {skill.updated ?? skill.at
                ? (
                  <span>
                    {skill.updated ? "Changed" : "Made"}{" "}
                    <Time at={(skill.updated ?? skill.at)!} long />
                  </span>
                )
                : null}
              <span>
                {bytes(new Blob([instructions]).size)} of instructions
                {skill.files.length
                  ? `, ${skill.files.length} file${skill.files.length === 1 ? "" : "s"}`
                  : ""}
              </span>
            </p>
          </div>
        )}
      {manage
        ? (
          <DeleteSkill
            open={deleting}
            onClose={() => setDeleting(false)}
            skill={skill._id}
            name={skill.name}
            call={call}
            deleted={() => go(space ? skillsTab(space) : "/")}
          />
        )
        : null}
    </Page>
  );
}

/** Changing it, in place: the form with what it says now, its files read first (`files`). */
function EditSkill(
  { skill, instructions, files, ctx, done }: {
    skill: Shown;
    instructions: string;
    files?: { path: string; text: string }[];
    ctx: ViewContext<ReactNode>;
    done(): void;
  },
): ReactNode {
  if (!files) return <Skeleton height={320} radius="xl" />;
  return (
    <SkillForm
      skill={skill._id}
      was={{ name: skill.name, description: skill.description, instructions, files }}
      ctx={ctx}
      done={done}
      cancel={done}
    />
  );
}

export default skillView;
