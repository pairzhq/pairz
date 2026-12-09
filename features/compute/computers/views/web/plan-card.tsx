/**
 * One plan on Your AI, as a row of its list (`planItem`): its name; what it
 * pays for ("Pays for Claude models", from `models.plans`); how it stands,
 * at its end (Connected, or Connect, or Fix when it needs the person), with
 * a menu to sign out of each place it's signed in; and how it runs, only
 * where that matters, a line each: that it needs one of their computers on,
 * that its account needs them to sign in again, a model at its limit until
 * it resets, and what a cloud computer it works through costs an hour (the
 * `computer.cost` View, in `plan` mode). On the server or a computer of
 * their own, nothing more.
 *
 * `sentence` says how a plan stands in a line, where it runs and its backup
 * included: the palette's.
 */
import type { ReactNode } from "react";
import {
  Badge,
  Button,
  formatDateTime,
  Icon,
  LazyView,
  type ListGroupItem,
  Menu,
  sayText,
  Time,
} from "../../../../../hosts/web/mod.ts";
import type { Account } from "../../../../access/accounts/contract.ts";
import {
  type Card as Standing,
  cardOf,
  listed,
  type Machine,
  type PlanShown,
  servingOn,
  type Way,
} from "./plan-states.ts";
import { say } from "./words.ts";

/** A place it's signed in, to sign out of: a computer, or the server (an account). */
export type SignedIn = { way: Way; computer?: string; account?: string };

/** One plan's row: see the module's doc. */
export function planItem(
  { plan, pays, machines, accounts, connect, signOut }: {
    plan: PlanShown;
    /** What it pays for, as people call those models ("Claude"): its ways' (`models.plans`). */
    pays: string[];
    machines: Machine[];
    accounts: Account[];
    /** Opens the connect flow for this plan, or one of its ways. */
    connect(provider?: string): void;
    signOut(where: SignedIn): void;
  },
): ListGroupItem {
  const card = cardOf(plan, machines, accounts);
  const places: SignedIn[] = plan.ways.flatMap((way): SignedIn[] =>
    way.engine
      ? servingOn(machines, way.engine).map((m) => ({ way, computer: m.computer._id }))
      : accounts.some((a) => a.provider === way.account)
      ? [{ way, account: way.account! }]
      : []
  );
  const nameOf = (id: string) => machines.find((m) => m.computer._id === id)?.name ?? id;
  const ready = card.state === "ready" ? card : undefined;
  const line = (key: string, said: ReactNode, tone?: "warning") => (
    <span key={key} className="plan-line" data-tone={tone}>{said}</span>
  );
  const lines = [
    ...(pays.length ? [line("pays", say("planPays", { models: listed(pays) }))] : []),
    ...(card.state === "away" ? [line("away", say("planAway"), "warning")] : []),
    ...(card.state === "reconnect"
      ? [line("reconnect", say("cardReconnect", { plan: sayText(card.way.title) }), "warning")]
      : []),
    ...(ready?.resets
      ? ready.resets.map((limit) =>
        line(
          `limit-${limit.model}`,
          say("cardLimitedUntil", {
            model: limit.model,
            time: formatDateTime(new Date(limit.until)),
          }),
          "warning",
        )
      )
      : ready?.limited
      ? [line("limit", say.nodes("cardLimited", { time: <Time at={ready.limited} /> }), "warning")]
      : []),
    // Through a cloud computer: what its time costs, while it works (nothing, unpriced).
    ...(ready?.on?.kind
      ? [line(
        "cost",
        <LazyView
          kind="computer.cost"
          item={{ computer: ready.on.computer._id }}
          hints={{ mode: "plan" }}
          fallback={null}
        />,
      )]
      : []),
  ];
  return {
    key: plan.plan,
    label: sayText(plan.plan),
    ...(lines.length ? { description: <>{lines}</> } : {}),
    end: (
      <>
        {ready
          ? (
            <Badge tone="success">
              <Icon name="check" size={12} />
              {say("flowConnected")}
            </Badge>
          )
          : (
            <Button
              size="sm"
              variant="primary"
              onClick={() => connect(card.state === "off" ? undefined : card.way.provider)}
            >
              {card.state === "off" ? say("connect") : say("fix")}
            </Button>
          )}
        {places.length
          ? (
            <Menu
              label={say("moreFor", { plan: sayText(plan.plan) })}
              variant="ghost"
              size="sm"
              align="end"
              items={places.map((p) => ({
                label: p.computer
                  ? say("signOutOn", { computer: nameOf(p.computer) })
                  : say("signOutServer", { plan: sayText(p.way.title) }),
                icon: "signout" as const,
                onSelect: () => signOut(p),
              }))}
            />
          )
          : null}
      </>
    ),
  };
}

/** Who an account is, with its plan: "ana@example.com (Plus)". */
const whoOf = (account: Account) =>
  account.plan ? `${account.label} (${account.plan})` : account.label;

/** A card's sentence: how the plan stands, in a line. */
export function sentence(card: Standing): string {
  switch (card.state) {
    case "ready":
      if (card.account) return say("cardReadyServer", { account: whoOf(card.account) });
      return card.backup
        ? say("cardReadyBackup", {
          computer: card.on!.name,
          state: stateOf(card.on!),
          backup: card.backup.name,
        })
        : say("cardReady", { computer: card.on!.name, state: stateOf(card.on!) });
    case "away":
      return say("cardAway", {
        computers: listed(card.on.map((m) => m.name)),
        count: card.on.length,
      });
    case "reconnect":
      return say("cardReconnect", { plan: sayText(card.way.title) });
    case "off":
      return say("cardOff");
  }
}

/** A computer that serves a plan now: online, or asleep (it wakes). */
const stateOf = (m: Machine) => m.computer.online ? say("cardOnline") : say("cardAsleep");
