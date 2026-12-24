/**
 * What plugins charged this month, for those who run the org: each by name,
 * with how many of what it charged for ("4 cards"), and its sum. An org whose
 * plugins charged nothing has no such card.
 */
import type { ReactNode } from "react";
import { Card } from "pairz/web";
import type { PluginCharges } from "../charged.ts";
import { countSaid, money } from "./numbers.ts";

const detailOf = ({ counts, work }: PluginCharges): string =>
  [
    ...counts.map(({ of, count }) => countSaid(count, of)),
    ...(work ? [`${money(work)} of its agents' work`] : []),
  ].join(" · ");

export function PluginsCard({ charged }: { charged?: PluginCharges[] }): ReactNode {
  if (!charged?.length) return null;
  return (
    <Card as="section" className="billing-card" aria-labelledby="billing-plugins">
      <header className="billing-card-head">
        <h3 id="billing-plugins">Plugins this month</h3>
      </header>
      <ul className="billing-rows">
        {charged.map((one) => (
          <li key={one.plugin} className="billing-row">
            <span className="billing-row-text">
              <b>{one.title}</b>
              <span className="billing-row-note">{detailOf(one)}</span>
            </span>
            <span className="billing-row-end">
              <span className="billing-row-amount">{money(one.price)}</span>
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
