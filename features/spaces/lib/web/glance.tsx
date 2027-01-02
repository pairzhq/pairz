/**
 * What a front end shows at a glance on the org's Overview (`overview`, see
 * contract.ts): a card with a title and how many there are, a few of them,
 * each a link where it has a place of its own, and a way to all of them.
 */
import type { ReactNode } from "react";
import { Card, Icon, type IconName } from "../../../../hosts/web/mod.ts";
import { say } from "./words.ts";

/** One of what a glance shows: its name, and what there is to say of it. */
export type Glanced = { key: string; label: ReactNode; detail?: ReactNode; href?: string };

export function Glance(
  { title, icon, count, href, items }: {
    title: string;
    icon?: IconName;
    /** How many there are in all. */
    count?: number;
    /** Where they all are. */
    href?: string;
    /** A few of them. */
    items: Glanced[];
  },
): ReactNode {
  return (
    <Card as="section" className="glance" aria-label={title}>
      <header className="glance-head">
        {icon ? <Icon name={icon} size={16} /> : null}
        <h3>{title}</h3>
        {count === undefined ? null : <span className="space-count">{count}</span>}
        {href ? <a href={href} aria-label={say("seeAllOf", { title })}>{say("seeAll")}</a> : null}
      </header>
      <ul>
        {items.map(({ key, label, detail, href }) => (
          <li key={key}>
            {href
              ? <a className="glance-label" href={href}>{label}</a>
              : <span className="glance-label">{label}</span>}
            {detail ? <span className="glance-detail">{detail}</span> : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}
