// console-payouts.css's text, generated from it: edit console-payouts.css.
export default `.payouts-head { font-size: 16px; }
.payouts-row { grid-template-columns: minmax(0, 1.4fr) 110px minmax(0, 1fr) auto; min-height: 58px;
  font-size: 13.5px; line-height: 1.45; }
.payouts-who { display: grid; gap: 1px; min-width: 0; }
.payouts-row small { color: var(--muted-foreground); font-size: 12.5px; }
.payouts-amount { font-variant-numeric: tabular-nums; font-weight: 620; }
.payouts-sum { display: grid; gap: 6px; margin: 0; }
.payouts-sum > div { display: flex; justify-content: space-between; gap: 16px; font-size: 14px; }
.payouts-sum dd { margin: 0; font-variant-numeric: tabular-nums; }
.payouts-sum > div:last-child { padding-top: 6px; border-top: 1px solid var(--border); font-weight: 650; }
@container console-tab (max-width: 640px) {
  .payouts-row { grid-template-columns: minmax(0, 1fr) auto; }
  .payouts-about { grid-column: 1 / -1; grid-row: 2; }
}
`;
