/**
 * What the org used this month that it isn't charged for, against its limit:
 * how much of it, never what it cost (a cost is for platform staff, who see
 * it here too). Nothing at all where there's no limit, or, for its people,
 * before any is used.
 */
import type { ReactNode } from "react";
import { Badge, Card } from "pairz/web";
import { formatNumber } from "pairz/web/words";
import { type BillingState, dayShown, money } from "./numbers.ts";
import { say } from "./words.ts";

export function UnchargedCard({ state }: { state: BillingState }): ReactNode {
  const { uncharged, month } = state;
  if (!uncharged || !month || (!uncharged.share && !state.staff)) return null;
  const { share, cost, limit } = uncharged;
  const day = dayShown(month.end);
  const tone = share >= 1 ? "at" : share >= 0.8 ? "near" : "fine";
  const used = say("unchargedUsed", {
    percent: formatNumber(share, { style: "percent" }),
  });
  return (
    <Card as="section" className="billing-card" aria-labelledby="billing-uncharged">
      <header className="billing-card-head">
        <h3 id="billing-uncharged">{say("uncharged")}</h3>
        {tone === "fine" ? null : (
          <Badge tone="warning">
            {say(tone === "at" ? "unchargedLimitReached" : "unchargedNearLimit")}
          </Badge>
        )}
      </header>
      <p className="billing-spent">{used}</p>
      <div
        className="billing-meter"
        data-tone={tone}
        role="meter"
        aria-label={say("uncharged")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share * 100)}
        aria-valuetext={used}
      >
        <span style={{ width: `${share * 100}%` }} />
      </div>
      <p className="billing-text">
        {say(tone === "at" ? "unchargedReached" : "unchargedAbout", { day })}
      </p>
      {cost !== undefined && limit !== undefined
        ? (
          <p className="billing-small">
            {say("unchargedCost", { cost: money(cost), limit: money(limit) })}
          </p>
        )
        : null}
    </Card>
  );
}
