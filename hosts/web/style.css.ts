// style.css's text, generated from it: edit style.css.
export default `
@layer pairz-base, pairz-toolkit;
@layer pairz-base {
:root {
  font: 15px/1.55 var(--font-sans);
  -webkit-font-smoothing: antialiased;
  -moz-osx-font-smoothing: grayscale;
  text-rendering: optimizeLegibility;
  -webkit-text-size-adjust: 100%;
  text-size-adjust: 100%;
}
*, *::before, *::after { box-sizing: border-box; }
html, body, #app { height: 100%; }
/* An app's page: it never scrolls sideways or bounces as a whole (its panes scroll); a tap is a
   tap (no double-tap zoom, no grey flash), and pinching still zooms. */
html, body { overflow-x: clip; overscroll-behavior: none; }
html { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
body { margin: 0; background: var(--background); color: var(--foreground); }
button, input, textarea, select { font: inherit; color: inherit; letter-spacing: inherit; }
a { color: inherit; }
code, kbd, pre, samp { font-family: var(--font-mono); font-variant-ligatures: none; }
:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
::selection { background: color-mix(in oklab, var(--primary-text) 28%, transparent); }
/* \`hidden\` hides every toolkit piece, whatever display its own rule gives it. */
:where([class*="pairz-"])[hidden] { display: none !important; }
.pairz-sr { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px;
  overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
/* Touch screens: text a little larger, and fields at 16px at least, so phones never zoom in on
   one you type in (Safari does under 16px). Important, so every field's size gives way. */
@media (pointer: coarse) {
  :root { font-size: 16px; }
  input, textarea, select { font-size: max(16px, 1em) !important; }
}
@media (prefers-reduced-motion: reduce) {
  *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important;
    transition-duration: .01ms !important; scroll-behavior: auto !important; }
}
/* Printed: all of the page, without what's for working the screen. */
@media print {
  html, body, #app { height: auto !important; overflow: visible !important; }
  .pairz-page-full { height: auto !important; overflow: visible !important; }
  .pairz-page-head:not(.pairz-page-head-print), .pairz-no-print, .pairz-appbar, .pairz-topbar, .pairz-toolbar, .pairz-toasts,
  .pairz-table-toolbar, .pairz-table-control, .pairz-pagination,
  .pairz-button, .pairz-icon-button, .pairz-popover, .pairz-menu, .pairz-tooltip,
  .pairz-autocomplete, .pairz-going, .pairz-skip { display: none !important; }
  .pairz-table-box { overflow: visible !important; }
}
@media not print { .pairz-print-only { display: none !important; } }
}
`;
