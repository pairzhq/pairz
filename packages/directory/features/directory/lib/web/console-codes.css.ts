// console-codes.css's text, generated from it: edit console-codes.css.
export default `.codes-row { grid-template-columns: 96px minmax(0, 1fr) minmax(120px, .8fr) 104px; }
.codes-amount { font-family: var(--font-display); font-size: 17px; font-weight: 650; letter-spacing: -.01em;
  font-variant-numeric: tabular-nums; }
.codes-what { display: grid; gap: 1px; min-width: 0; font-size: 13.5px; line-height: 1.4; }
.codes-what code { color: var(--secondary-foreground); font-size: 12px; }
.codes-what small { color: var(--muted-foreground); font-size: 12.5px; }
.codes-note { overflow: hidden; font-weight: 560; text-overflow: ellipsis; white-space: nowrap; }
.codes-end { display: flex; justify-content: flex-end; }
.codes-status { display: grid; justify-items: start; gap: 2px; min-width: 0; color: var(--muted-foreground); font-size: 12.5px; }
.codes-status span:last-child { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.codes-money::before { content: "$"; color: var(--muted-foreground); font-size: 14.5px; }
.codes-shown { display: flex; align-items: center; gap: 6px; padding: 12px 8px 12px 14px; border: 1px solid var(--border);
  border-radius: var(--radius-lg); background: var(--muted); }
.codes-shown code { flex: 1; min-width: 0; font-family: var(--font-mono); font-size: 14.5px; font-weight: 600; line-height: 1.5;
  overflow-wrap: anywhere; user-select: all; }
.codes-once { display: grid; gap: 12px; }
@container console-tab (max-width: 620px) {
  .codes-row { grid-template-columns: minmax(0, 1fr) auto; min-height: 0; }
  .codes-what { grid-column: 1 / -1; grid-row: 2; }
  .codes-status { grid-column: 1; grid-row: 3; }
  .codes-end { grid-column: 2; grid-row: 1; }
}
`;
