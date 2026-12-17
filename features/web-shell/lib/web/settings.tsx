/**
 * The person's Settings (`/settings`, a tab under it: `/settings/notifications`):
 * Profile first (how they show: their name, which they change here, and their
 * email), then a tab for each `userMenu` entry marked `tab`, in its order,
 * drawing the page its `href` names, as a panel (Notifications, Your AI,
 * Computers). An address naming no tab there opens Profile. The pages' own
 * addresses go on working.
 */
import { type ReactNode, useState } from "react";
import type { ViewContext } from "../../../../runtime/mod.ts";
import { Button, Page, Tabs } from "../../../../hosts/web/mod.ts";
import { SETTINGS, tabView, userMenuOf } from "../menu.ts";
import { NameDialog, Who } from "./me.tsx";
import { say } from "./words.ts";

const PROFILE = "profile";

export const settingsView = (
  given: { _id?: string },
  ctx: ViewContext<ReactNode>,
): ReactNode => {
  const tabs = userMenuOf(ctx.resources.userMenu).filter((entry) => entry.tab && entry.key);
  const chosen = tabs.find((entry) => entry.key === given._id);
  const value = chosen?.key ?? PROFILE;
  const panel = "pairz-settings-panel";
  return (
    <Page title={say("settings")} icon="settings">
      <Tabs
        variant="line"
        label={say("settingsTabs")}
        value={value}
        panel={panel}
        onChange={() => {}}
        tabs={[
          { value: PROFILE, label: say("profile"), icon: "person", href: SETTINGS },
          ...tabs.map((entry) => ({
            value: entry.key!,
            label: entry.label,
            ...(entry.icon ? { icon: entry.icon } : {}),
            href: `${SETTINGS}/${encodeURIComponent(entry.key!)}`,
          })),
        ]}
      />
      <div id={panel} role="tabpanel" className="pairz-settings-panel">
        {chosen ? ctx.show(tabView(chosen), {}, { ...ctx.hints, mode: "panel" }) : (
          <Profile
            name={ctx.viewer?.label}
            email={ctx.viewer?.email}
            call={ctx.call}
          />
        )}
      </div>
    </Page>
  );
};

/** How they show, and their name to change (the menu's dialog). */
function Profile(
  { name, email, call }: {
    name?: string;
    email?: string | null;
    call: ViewContext<ReactNode>["call"];
  },
): ReactNode {
  const [naming, setNaming] = useState(false);
  const [opened, setOpened] = useState(0);
  return (
    <section className="pairz-settings-profile" aria-label={say("profile")}>
      <p className="pairz-settings-about">{say("profileAbout")}</p>
      <div className="pairz-me-preview">
        <Who name={name} email={email} />
      </div>
      <Button
        icon="pencil"
        onClick={() => {
          setOpened((n) => n + 1);
          setNaming(true);
        }}
      >
        {name ? say("changeName") : say("addYourName")}
      </Button>
      <NameDialog
        key={opened}
        open={naming}
        {...(name ? { name } : {})}
        email={email}
        call={call as never}
        onClose={() => setNaming(false)}
      />
    </section>
  );
}
