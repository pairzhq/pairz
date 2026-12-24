// style.css's text, generated from it: edit style.css.
export default `.mcp { display: grid; gap: 16px; min-width: 0; }
.mcp-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
.mcp-intro { margin: 0; max-width: 62ch; color: var(--muted-foreground); line-height: 1.55; }
.mcp-section { display: grid; gap: 8px; }
.mcp-section-title { margin: 4px 0 0; font-size: 13px; font-weight: 650; color: var(--muted-foreground);
  text-transform: none; letter-spacing: 0; }
.mcp-list { list-style: none; margin: 0; padding: 0; }
.mcp-row { display: grid; gap: 10px; padding: 14px 16px; }
.mcp-row + .mcp-row { border-top: 1px solid var(--border); }
.mcp-row-main { display: flex; align-items: center; gap: 12px; min-width: 0; }
.mcp-mark { display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: var(--radius-lg);
  background: var(--primary-soft); color: var(--primary-text); }
.mcp-row-text { display: grid; gap: 4px; flex: 1; min-width: 0; }
.mcp-row-name { display: inline-flex; align-items: center; gap: 8px; font-weight: 650; overflow-wrap: anywhere; }
.mcp-row-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 10px; font-size: 13px;
  color: var(--muted-foreground); }
.mcp-row-actions { display: flex; align-items: center; gap: 6px; flex: none; }
.mcp-row-note { margin: 0 0 0 48px; font-size: 13px; line-height: 1.5; color: var(--muted-foreground); }
.mcp-tools { list-style: none; margin: 0 0 0 48px; padding: 4px 0 0; display: grid; border-top: 1px dashed var(--border); }
.mcp-tool { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 0; }
.mcp-tool + .mcp-tool { border-top: 1px solid color-mix(in oklab, var(--border) 60%, transparent); }
.mcp-tool-text { display: grid; gap: 2px; min-width: 0; }
.mcp-tool-name { font-size: 14px; font-weight: 500; overflow-wrap: anywhere; }
.mcp-tool-about { font-size: 13px; color: var(--muted-foreground); overflow-wrap: anywhere; }
.mcp-tool-kind { font-size: 12px; color: var(--muted-foreground); }
.mcp-tool-changes { color: var(--warning-text, var(--muted-foreground)); }

/* One integration's screen, opened from its row: where it stands, how it's used, its tools. */
.mcp-row-name a, a.mcp-row-name { color: inherit; text-decoration: none; }
a.mcp-row-name:hover { text-decoration: underline; }
.mcp-row-open { display: grid; place-items: center; width: 28px; height: 28px; border-radius: var(--radius-md);
  color: var(--muted-foreground); }
.mcp-row-open:hover { background: var(--accent); color: var(--foreground); }
.mcp-item { display: grid; gap: 14px; min-width: 0; }
.mcp-item-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
.mcp-item-name { margin: 0; font-size: 18px; font-weight: 650; overflow-wrap: anywhere; }
.mcp-facts { display: grid; grid-template-columns: max-content 1fr; gap: 8px 16px; margin: 0; font-size: 14px; }
.mcp-facts dt { color: var(--muted-foreground); }
.mcp-facts dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
.mcp-facts-url { font-family: var(--font-mono, ui-monospace, monospace); font-size: 13px; }
.mcp-tools-title { padding: 12px 16px 0; }
.mcp-item .mcp-tools { margin: 0; padding: 4px 16px 8px; border-top: 0; }

/* Installing: how it's used, a choice each with what it lets. */
.mcp-modes { display: grid; gap: 10px; margin: 0; padding: 0; border: 0; }
.mcp-mode { display: grid; gap: 2px; }
.mcp-mode-lets { margin: 0 0 0 28px; font-size: 13px; line-height: 1.45; color: var(--muted-foreground); }

/* The composer: what this message can use. */
.mcp-chips { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 2px 2px 6px; }
.mcp-can-body { display: grid; gap: 14px; }
.mcp-can-group { display: grid; gap: 6px; }
.mcp-can { list-style: none; margin: 0; padding: 0; display: grid; gap: 4px; }
.mcp-can-item { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 4px 2px; }
.mcp-can-item > .pairz-icon { color: var(--muted-foreground); flex: none; }
.mcp-can-text { flex: 1; min-width: 0; overflow-wrap: anywhere; }

/* On an agent's page: which it may use. */
.mcp-agent { display: grid; gap: 8px; min-width: 0; }
.mcp-agent .mcp-head { align-items: center; }
.mcp-agent-card { display: grid; gap: 12px; }

@media (max-width: 560px) {
  .mcp-facts { grid-template-columns: 1fr; gap: 2px; }
  .mcp-facts dd { margin-bottom: 8px; }
}

/* Installing, connecting by address, setting up */
.mcp-form { display: grid; gap: 14px; }
.mcp-advanced { border: 1px solid var(--border); border-radius: var(--radius-lg); }
.mcp-advanced > summary { display: flex; align-items: center; gap: 8px; padding: 9px 12px; cursor: pointer;
  list-style: none; color: var(--muted-foreground); font-size: 13.5px; font-weight: 500; }
.mcp-advanced > summary::-webkit-details-marker { display: none; }
.mcp-advanced > summary:hover { color: var(--foreground); }
.mcp-advanced-chevron { transition: transform .15s; }
.mcp-advanced[open] .mcp-advanced-chevron { transform: rotate(90deg); }
.mcp-advanced-body { display: grid; gap: 12px; padding: 2px 12px 12px; }
.mcp-advanced-body > p { margin: 0; font-size: 13.5px; color: var(--muted-foreground); line-height: 1.5; }
.mcp-callback { display: flex; align-items: center; gap: 6px; min-width: 0; }
.mcp-callback code { overflow-wrap: anywhere; font-size: 12.5px; color: var(--foreground); }
.mcp-form-foot { display: flex; justify-content: space-between; align-items: center; gap: 8px; margin-top: 4px; }
.mcp .pairz-notice { margin: 0; }

/* Narrow screens and the side panel: actions under the name, tools full width. */
@media (max-width: 560px) {
  .mcp-row-main { flex-wrap: wrap; }
  .mcp-row-actions { width: 100%; justify-content: flex-end; }
  .mcp-row-note, .mcp-tools { margin-left: 0; }
}
.mcp-compact .mcp-row-main { flex-wrap: wrap; }
.mcp-compact .mcp-row-actions { width: 100%; justify-content: flex-end; }
.mcp-compact .mcp-row-note, .mcp-compact .mcp-tools { margin-left: 0; }
`;
