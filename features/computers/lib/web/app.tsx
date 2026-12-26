/**
 * An app: a preview that's published, on its own screen in its space's Apps.
 * Its name, who published it and when; opening it, unpublishing it (a preview
 * again, on its computer) or taking it away; its addresses and custom domains
 * (publish.tsx); then its Logs, its job's on the computer it runs on (for
 * those who may write in the space; asleep or offline, how to bring it back),
 * and its Variables: its space's environment, which its job starts with.
 */
import { type ReactNode, useId, useMemo, useRef, useState } from "react";
import {
  Button,
  LazyView,
  Menu,
  Notice,
  Skeleton,
  Tabs,
  Time,
  useItems,
} from "../../../../hosts/web/mod.ts";
import { nameOf as personName } from "../../../spaces/contract.ts";
import type { Computer } from "../../collections/computer.ts";
import type { Desk } from "../../collections/desk.ts";
import type { Preview } from "../../collections/preview.ts";
import { JobRow, useJobs } from "./jobs.tsx";
import type { Kind } from "./kinds.ts";
import { type Named, nameOf, workOn } from "./names.ts";
import { portsOf } from "./previews.ts";
import { Published } from "./publish.tsx";
import { useAct } from "./serve.tsx";
import { say } from "./words.ts";
import { Away } from "./workspace.tsx";

type Call = <R = unknown>(action: string, input?: unknown) => Promise<R>;

/** What an app is called: its job's name, else the one it's published under. */
export const appName = (p: Pick<Preview, "_id" | "title" | "name">): string =>
  p.title ?? p.name ?? p._id;

/** Where it is: its first published address, else its preview's. */
export const appUrl = (p: Pick<Preview, "url" | "urls">): string | undefined =>
  p.urls?.[0] ?? p.url;

/** The computer it runs on, as the person sees it; none: it left the space. */
type Machine = { desk?: Desk; computer?: Computer; kind?: Kind; theirs?: string };

type Whose = {
  me?: string;
  /** Agents as they're named, and people: whose its job is. */
  agents?: Record<string, Named>;
  names: Record<string, string>;
};

export function App(
  { app, write, call, desk, computer, kind, theirs, ...whose }:
    & { app: Preview; write: boolean; call: Call }
    & Machine
    & Whose,
): ReactNode {
  const items = useItems();
  const { busy, error, act } = useAct();
  const [tab, setTab] = useState<"logs" | "variables">("logs");
  const id = useId();
  const name = appName(app);
  const url = appUrl(app);
  const leave = (action: string) =>
    act(async () => {
      await call(action, { label: app._id });
      items.back();
    });
  return (
    <section className="app" aria-label={name} aria-busy={busy || undefined}>
      <header className="app-head">
        <div className="preview-text">
          <h2>{name}</h2>
          <p className="preview-meta">
            {say.nodes("appPublished", {
              name: personName(app.by, whose.names),
              time: <Time at={app.published ?? app.at} />,
            })}
          </p>
        </div>
        <div className="preview-actions">
          {url
            ? (
              <Button
                variant="primary"
                icon="external"
                href={url}
                target="_blank"
                rel="noopener noreferrer"
              >
                {say("appOpen")}
              </Button>
            )
            : null}
          <Menu
            label={say("appMore", { name })}
            align="end"
            items={[
              {
                label: say("unpublishMenu"),
                icon: "eye-off",
                onSelect: () => void leave("computer.unpublish"),
              },
              "separator",
              {
                label: say("takeAway"),
                icon: "trash",
                tone: "destructive",
                onSelect: () => void leave("computer.unpreview"),
              },
            ]}
          />
        </div>
      </header>
      {error ? <p role="alert" className="jobs-error">{error}</p> : null}
      <Published preview={app} call={call} />
      <Tabs
        label={say("appParts", { name })}
        variant="line"
        value={tab}
        onChange={setTab}
        panel={`${id}-panel`}
        tabs={[
          { value: "logs", label: say("appLogs"), icon: "activity" },
          { value: "variables", label: say("appVariables"), icon: "lock" },
        ]}
      />
      <div id={`${id}-panel`} role="tabpanel" className="app-panel">
        {tab === "variables"
          ? (
            <>
              <p className="apps-intro">{say("appVariablesAbout")}</p>
              <LazyView kind="env.space" item={{ _id: app.space }} />
            </>
          )
          : !desk || !computer
          ? <Notice tone="neutral" icon="computer">{say("deskGone")}</Notice>
          : !write
          ? <Notice tone="neutral" icon="lock">{say("appLogsEditors")}</Notice>
          : !computer.online
          ? (
            <Away
              computer={computer}
              desk={desk._id}
              {...(kind ? { kind } : {})}
              {...(theirs ? { theirs } : {})}
            />
          )
          : (
            <AppLogs
              app={app}
              desk={desk._id}
              on={nameOf(computer)}
              sleeps={!!kind}
              call={call}
              {...whose}
            />
          )}
      </div>
    </section>
  );
}

/**
 * The job that serves it now, with its logs open: the one running on its port (started again, a
 * job is another), else the one it was published from, as it ended.
 */
function AppLogs(
  { app, desk, on, sleeps, call, me, agents, names }: {
    app: Preview;
    desk: string;
    /** The computer, by name. */
    on: string;
    /** A computer that sleeps: asking for its jobs is using it. */
    sleeps: boolean;
    call: Call;
  } & Whose,
): ReactNode {
  // The View's `call` is new each time it runs: the work goes through the latest.
  const latest = useRef(call);
  latest.current = call;
  const work = useMemo(() => workOn((a, input) => latest.current(a, input), desk), [desk]);
  const jobs = useJobs(work, true, true, sleeps);
  const [open, setOpen] = useState(true);
  if (!jobs.list) {
    return jobs.error
      ? <Notice tone="destructive" role="alert">{jobs.error}</Notice>
      : <Skeleton height={220} radius="xl" />;
  }
  const job = jobs.list.find((j) => j.running && portsOf(j).includes(app.port)) ??
    jobs.list.find((j) => j.id === app.job);
  if (!job) {
    return <Notice tone="neutral" icon="activity">{say("appNoJob", { computer: on })}</Notice>;
  }
  return (
    <ul className="jobs-list" aria-label={say("appLogs")}>
      <JobRow
        job={job}
        me={me}
        agents={agents}
        names={names}
        work={work}
        open={open}
        toggle={() => setOpen(!open)}
        stopped={jobs.refresh}
        active
      />
    </ul>
  );
}
