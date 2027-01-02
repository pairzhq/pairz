/**
 * What the org is (kind `org.about`, a section of its Settings): its name, which
 * its owners change (`org.rename`; the switcher follows), its default
 * responder (answers.tsx), your role there and what it lets you do, and, said
 * calmly once, what its owners and admins can see: everything in it, Personal
 * spaces included, so they can help and hand work over when someone leaves. Staff are told what being here as
 * staff means. Where the app serves one org, it's named as the app is, and
 * someone may have no role in it.
 */
import { type FormEvent, type ReactNode, useEffect, useId, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import {
  Badge,
  Button,
  Card,
  CopyButton,
  Icon,
  Input,
  lang,
  message,
  Notice,
} from "../../../../hosts/web/mod.ts";
import {
  ORG_ROLES,
  type OrgHere,
  orgRoleName,
  orgsChanged,
  runs,
  type Standing,
} from "../../../web-shell/contract.ts";
import { ORG } from "../reach.ts";
import { Answers, answersText } from "./answers.tsx";
import { useAlone } from "./seeing.ts";
import { ALL } from "../seen.ts";
import STYLE from "./style.css.ts";
import { type Roster, worked } from "./who.ts";
import { say } from "./words.ts";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

export const orgAboutView = (_: unknown, ctx: ViewContext<ReactNode>): ReactNode => {
  const org = ctx.hints.org as OrgHere | undefined;
  if (!org) return null;
  const standing = {
    role: (ctx.hints.role as string | null | undefined) ?? null,
    staff: ctx.hints.staff === true,
  };
  const roster = worked(ctx)
    ? ctx.db.collection("thread").query<Roster>("agents", { in: ORG }).value
    : undefined;
  return (
    <>
      <style href="spaces-web" precedence="pairz">{STYLE}</style>
      <About org={org} standing={standing} roster={roster} call={ctx.call} />
    </>
  );
};

function About(
  { org, standing, roster, call }: {
    org: OrgHere;
    standing: Standing;
    /** Who works in all its spaces, where the app has agents: with one, its own Settings say who answers. */
    roster?: Roster;
    call: Call;
  },
): ReactNode {
  const alone = useAlone([ALL]);
  const personal = org.kind === "personal";
  const app = org.kind === "app";
  const owner = standing.staff || standing.role === "owner";
  const role = ORG_ROLES.find((r) => r.value === standing.role);
  // In an app of one org, nobody need have a role in it.
  const placed = !!standing.role || standing.staff;
  return (
    <div className="space-settings org-about">
      <Card
        as="section"
        padding="none"
        className="space-setting-list"
        aria-label={say("aboutLabel")}
      >
        <Setting
          title={say("name")}
          text={personal
            ? say("orgNamePersonal")
            : app
            ? say("orgNameApp")
            : owner
            ? say("orgNameOwner")
            : say("orgNameOthers")}
        >
          {personal
            ? <Input value={say("personal")} disabled aria-label={say("orgNameLabel")} />
            : app
            ? <Input value={org.name} disabled aria-label={say("orgNameLabel")} />
            : <Rename org={org} owner={owner} call={call} />}
        </Setting>
        {roster?.here.length && !alone
          ? (
            <Setting title={say("responder")} text={answersText(roster, ORG)}>
              <Answers
                place={ORG}
                name={org.name}
                roster={roster}
                manage={runs(standing)}
                call={call}
              />
            </Setting>
          )
          : null}
        {placed
          ? (
            <Setting
              title={say("yourRole")}
              text={standing.staff ? say("staffRole") : role?.lets ?? ""}
            >
              <span className="org-about-role">
                {standing.role
                  ? (
                    <Badge tone={runs(standing) ? "primary" : "neutral"}>
                      {orgRoleName(standing.role)}
                    </Badge>
                  )
                  : (
                    <Badge tone="warning">
                      <Icon name="shield" size={12} />
                      {say("staff")}
                    </Badge>
                  )}
              </span>
            </Setting>
          )
          : null}
      </Card>
      {personal || !placed ? null : <WhoSees org={org} standing={standing} />}
      <Card as="section" className="space-setting-about" aria-labelledby="org-facts">
        <h3 id="org-facts" className="space-section-title">{say("details")}</h3>
        <dl className="space-facts">
          <dt>{say("kind")}</dt>
          <dd>{say(personal ? "kindPersonal" : app ? "kindApp" : "kindTeam")}</dd>
          {placed
            ? (
              <>
                <dt>{say("roles")}</dt>
                <dd className="org-about-roles">
                  {ORG_ROLES.map((r) => (
                    <span key={r.value}>
                      {say.nodes("orgRoleLine", {
                        role: <b>{r.label}</b>,
                        lets: r.lets.charAt(0).toLocaleLowerCase(lang()) + r.lets.slice(1),
                      })}
                    </span>
                  ))}
                </dd>
              </>
            )
            : null}
          {app ? null : (
            <>
              <dt>{say("id")}</dt>
              <dd className="space-facts-id">
                <code>{org.id}</code>
                <CopyButton text={org.id} label={say("copyOrgId")} />
              </dd>
            </>
          )}
        </dl>
      </Card>
    </div>
  );
}

/** What its owners and admins reach, said once, calmly, as it applies to whoever reads it. */
function WhoSees({ org, standing }: { org: OrgHere; standing: Standing }): ReactNode {
  const them = runs(standing) && !standing.staff;
  return (
    <Notice
      tone="neutral"
      icon="eye"
      className="org-about-sees"
      title={them ? say("seesYou") : say("seesOwners")}
    >
      {them
        ? say(standing.role === "owner" ? "seesAsOwner" : "seesAsAdmin", { org: org.name })
        : say("seesTheirs", { org: org.name })}
    </Notice>
  );
}

function Setting(
  { title, text, children }: { title: string; text: ReactNode; children: ReactNode },
): ReactNode {
  const id = useId();
  return (
    <div className="space-setting" role="group" aria-labelledby={id}>
      <div className="space-setting-about-it">
        <h3 id={id}>{title}</h3>
        <p className="space-setting-text">{text}</p>
      </div>
      <div className="space-setting-control">{children}</div>
    </div>
  );
}

/** The org's name, changed in place by its owners (and staff): the switcher follows. */
function Rename({ org, owner, call }: { org: OrgHere; owner: boolean; call: Call }): ReactNode {
  const [name, setName] = useState(org.name);
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<{ error?: string; saved?: boolean }>({});
  useEffect(() => setName(org.name), [org.name]);
  const changed = !!name.trim() && name.trim() !== org.name;
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!changed || busy) return;
    setBusy(true);
    try {
      await call("org.rename", { name: name.trim() });
      // The switcher (the shell's `orgs` slot) follows.
      orgsChanged();
      setSaid({ saved: true });
    } catch (e) {
      setSaid({ error: message(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="space-setting-form" onSubmit={save}>
      <div className="space-setting-inline">
        <Input
          value={name}
          maxLength={80}
          disabled={!owner}
          autoComplete="off"
          aria-label={say("orgNameLabel")}
          invalid={!!said.error}
          onChange={(event) => {
            setName(event.target.value);
            setSaid({});
          }}
        />
        {owner
          ? (
            <Button type="submit" variant="primary" loading={busy} disabled={!changed}>
              {say("save")}
            </Button>
          )
          : null}
      </div>
      {said.error
        ? <p className="space-setting-note space-invite-error" role="alert">{said.error}</p>
        : said.saved
        ? (
          <p className="space-setting-note space-invite-done" role="status">
            <Icon name="check" size={14} />
            {say("orgSaved")}
          </p>
        )
        : null}
    </form>
  );
}
