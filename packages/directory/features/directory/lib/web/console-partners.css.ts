// console-partners.css's text, generated from it: edit console-partners.css.
export default `.partners-row { grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr) 92px auto; min-height: 64px; }
.partners-who, .partners-what { display: grid; gap: 1px; min-width: 0; font-size: 13.5px; line-height: 1.45; }
.partners-who small, .partners-what small { overflow: hidden; color: var(--muted-foreground); font-size: 12.5px;
  text-overflow: ellipsis; white-space: nowrap; }
.partners-end { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 6px; }
@container console-tab (max-width: 700px) {
  .partners-row { grid-template-columns: minmax(0, 1fr) auto; }
  .partners-what { grid-column: 1 / -1; grid-row: 2; }
  .partners-end { grid-column: 1 / -1; justify-content: flex-start; }
}
`;
