import type { ReactNode } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { go, Skeleton } from "../../../../hosts/web/mod.ts";
import { SkillForm } from "../../lib/web/form.tsx";
import { blank, skillPath } from "../../lib/web/skills.ts";
import STYLE from "../../lib/web/style.css.ts";

/** A new skill in a space (kind `skill.new`, item `{ _id }`): the form, in the palette's dialog. */
const newSkillView = (item: { _id?: string }, ctx: ViewContext<ReactNode>): ReactNode => {
  const space = item._id ?? (typeof ctx.hints.in === "string" ? ctx.hints.in : "");
  const places = ctx.db.collection("space").query<{ _id: string }[]>("reached", {}).value;
  const style = <style href="skills-web" precedence="pairz">{STYLE}</style>;
  if (!places) return <Skeleton height={320} radius="xl" />;
  return (
    <>
      {style}
      <SkillForm
        space={space}
        was={blank()}
        call={ctx.call}
        compact
        done={(skill) => {
          document.querySelector<HTMLDialogElement>("dialog[open]")?.close();
          go(skillPath(skill, space));
        }}
      />
    </>
  );
};

export default newSkillView;
