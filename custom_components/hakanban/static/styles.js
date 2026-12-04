// Shared CSS (Trello-cloud inspired). Light/dark follow Home Assistant's theme mode
// (`data-theme` is set on each host from hass.themes.darkMode). Accent follows the HA primary
// colour unless --hakanban-accent is set.

export const STYLES = `
:host {
  --hk-accent: var(--hakanban-accent, #0c66e4);
  --hk-accent-hover: color-mix(in srgb, var(--hk-accent) 85%, #000);
  --hk-text: #172b4d;
  --hk-subtle: #626f86;
  --hk-surface: #ffffff;
  --hk-list: #f1f2f4;
  --hk-card: #ffffff;
  --hk-card-hover: #f7f8f9;
  --hk-input: #ffffff;
  --hk-border: rgba(9,30,66,.14);
  --hk-hover: rgba(9,30,66,.08);
  --hk-hover-strong: rgba(9,30,66,.14);
  --hk-shadow-card: 0 1px 1px rgba(9,30,66,.25), 0 0 1px rgba(9,30,66,.31);
  --hk-shadow-pop: 0 8px 12px rgba(9,30,66,.15), 0 0 1px rgba(9,30,66,.31);
  --hk-danger: #c9372c;
  --hk-gap: 8px;
  /* Space to keep clear of system bars. 0 by default; the panel measures its real position and
     sets the actual values inline (see hakanban-panel.js _applyInsets). */
  --hk-safe-top: 0px;
  --hk-safe-bottom: 0px;
  --hk-safe-left: 0px;
  --hk-safe-right: 0px;
  display: block;
  color: var(--hk-text);
  font-family: Roboto, "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif;
  font-size: 14px;
  line-height: 20px;
  box-sizing: border-box;
}
:host([data-theme="dark"]) {
  --hk-accent: var(--hakanban-accent, #579dff);
  --hk-text: #b6c2cf;
  --hk-subtle: #9fadbc;
  --hk-surface: #282e33;
  --hk-list: #161a1d;
  --hk-card: #22272b;
  --hk-card-hover: #2c333a;
  --hk-input: #22272b;
  --hk-border: rgba(166,197,226,.24);
  --hk-hover: rgba(255,255,255,.08);
  --hk-hover-strong: rgba(255,255,255,.16);
  --hk-shadow-card: 0 1px 1px rgba(3,4,4,.5), 0 0 1px rgba(3,4,4,.6);
  --hk-shadow-pop: 0 8px 12px rgba(3,4,4,.36), 0 0 1px rgba(3,4,4,.5);
  --hk-danger: #f87168;
}
*, *::before, *::after { box-sizing: border-box; }
button { font: inherit; color: inherit; cursor: pointer; }
.hk-ic { flex: none; display: block; }
.hidden { display: none !important; }
.hk-muted { color: var(--hk-subtle); font-size: 13px; }
.hk-spacer { flex: 1; }

:host(hakanban-panel) { height: 100vh; height: 100dvh; overflow: hidden; }
:host(hakanban-board) { height: 100%; min-height: 0; }
:host(hakanban-board) .hk-surface { height: 100%; display: flex; flex-direction: column; min-height: 0; }

/* ---------------- app shell ---------------- */
.hk-app { position: relative; display: flex; flex-direction: column; height: 100%; min-height: 0; color: #fff; background-size: cover; }
.hk-topbar {
  flex: none; height: calc(48px + var(--hk-safe-top)); display: flex; align-items: center; gap: 8px;
  padding: var(--hk-safe-top) max(12px, var(--hk-safe-right)) 0 max(12px, var(--hk-safe-left));
  background: rgba(0,0,0,.32); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
  border-bottom: 1px solid rgba(255,255,255,.12);
}
.hk-menubtn { color: #fff; --icon-primary-color: #fff; --primary-text-color: #fff; --mdc-icon-button-size: 40px; flex: none; margin-left: -4px; }
.hk-brand { display: flex; align-items: center; gap: 8px; font-weight: 700; font-size: 17px; letter-spacing: -.01em; padding: 0 6px; }
.hk-search {
  display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 10px; width: min(360px, 40vw);
  border-radius: 4px; background: rgba(255,255,255,.2); color: #fff; transition: background .15s, width .15s;
}
.hk-search:focus-within { background: var(--hk-surface); color: var(--hk-text); width: min(480px, 60vw); box-shadow: 0 0 0 2px var(--hk-accent); }
.hk-search input { all: unset; flex: 1; min-width: 0; color: inherit; font-size: 14px; }
.hk-search input::placeholder { color: inherit; opacity: .8; }

.hk-gbtn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 10px;
  border: 0; border-radius: 4px; background: rgba(255,255,255,.2); color: #fff; font-weight: 500; white-space: nowrap;
  transition: background .12s;
}
.hk-gbtn.icon { width: 32px; padding: 0; }
.hk-gbtn:hover:not(:disabled) { background: rgba(255,255,255,.32); }
.hk-gbtn:disabled { opacity: .45; cursor: default; }
.hk-count { background: #fff; color: #172b4d; border-radius: 10px; min-width: 18px; height: 18px; padding: 0 5px; font-size: 11px; font-weight: 700; display: inline-flex; align-items: center; justify-content: center; }

.hk-boardbar {
  flex: none; display: flex; align-items: center; gap: 8px; min-height: 56px;
  padding: 10px max(16px, var(--hk-safe-right)) 10px max(16px, var(--hk-safe-left));
  background: rgba(0,0,0,.14); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px);
}
.hk-board-title {
  border: 0; background: transparent; color: #fff; font-size: 18px; font-weight: 700; line-height: 24px;
  padding: 4px 10px; border-radius: 4px; max-width: 60vw; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.hk-board-title:hover { background: rgba(255,255,255,.2); }
.hk-title-input {
  font: inherit; font-size: 18px; font-weight: 700; padding: 3px 9px; border-radius: 4px; border: 0; outline: 2px solid var(--hk-accent);
  background: var(--hk-surface); color: var(--hk-text); min-width: 220px;
}
.hk-avatars { display: inline-flex; flex-direction: row; margin-left: auto; }
.hk-avatars .hk-avatar + .hk-avatar { margin-left: -4px; }
.hk-avatars.bar { margin-left: 0; margin-right: 6px; }
.hk-avatars.bar .hk-avatar { box-shadow: 0 0 0 2px rgba(0,0,0,.35); }

.hk-host { flex: 1; min-height: 0; display: flex; position: relative; }
.hk-host > hakanban-board { flex: 1; min-width: 0; }

.hk-switcher-wrap { flex: none; display: flex; justify-content: center; padding: 8px 12px calc(12px + var(--hk-safe-bottom)); }
.hk-switcher {
  display: flex; gap: 4px; padding: 4px; max-width: 100%; overflow-x: auto; scrollbar-width: none;
  background: rgba(0,0,0,.55); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
  border-radius: 12px; box-shadow: 0 4px 16px rgba(0,0,0,.35);
}
.hk-switcher::-webkit-scrollbar { display: none; }
.hk-switch-tab {
  flex: none; display: inline-flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px 0 8px;
  border: 0; border-radius: 8px; background: transparent; color: rgba(255,255,255,.85); font-weight: 500; max-width: 200px;
}
.hk-switch-tab i { width: 22px; height: 16px; border-radius: 3px; flex: none; box-shadow: 0 0 0 1px rgba(255,255,255,.3); }
.hk-switch-tab span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.hk-switch-tab:hover { background: rgba(255,255,255,.14); }
.hk-switch-tab.active { background: rgba(255,255,255,.95); color: #172b4d; }
.hk-switch-tab.add { padding-left: 10px; }
.hk-row-2 { display: grid; grid-template-columns: 1fr 88px; gap: 8px; }
select.hk-input { appearance: auto; padding: 6px 8px; height: 34px; }
.hk-inset-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.hk-inset-row .hk-input { padding: 4px 8px; }

/* ---------------- board ---------------- */
.hk-board {
  flex: 1; min-height: 0; display: flex; align-items: flex-start; gap: 12px;
  padding: 12px max(16px, var(--hk-safe-right)) 8px max(16px, var(--hk-safe-left));
  overflow-x: auto; overflow-y: hidden; background-size: cover; background-position: center;
  scrollbar-color: rgba(255,255,255,.45) rgba(0,0,0,.2); scrollbar-width: thin;
}
.hk-surface.bare .hk-board { background: transparent; }

.hk-col {
  flex: 0 0 272px; width: 272px; max-height: 100%; display: flex; flex-direction: column;
  background: var(--hk-list); color: var(--hk-text); border-radius: 12px; box-shadow: var(--hk-shadow-card);
}
.hk-col-head { display: flex; align-items: center; gap: 4px; padding: 8px 8px 4px 8px; cursor: grab; touch-action: pan-x pan-y; }
.hk-col-head:active { cursor: grabbing; }
.hk-col-title {
  flex: 1; margin: 0; font-size: 14px; line-height: 20px; font-weight: 600; padding: 6px 8px; border-radius: 6px;
  min-width: 0; overflow-wrap: anywhere; cursor: text;
}
.hk-col-title[contenteditable="true"] { outline: 2px solid var(--hk-accent); background: var(--hk-input); cursor: text; }
.hk-col-count { color: var(--hk-subtle); font-size: 12px; padding: 0 2px; }
.hk-icon-sm {
  display: inline-flex; align-items: center; justify-content: center; width: 32px; height: 32px; border: 0;
  background: transparent; border-radius: 6px; color: var(--hk-subtle); flex: none;
}
.hk-icon-sm:hover { background: var(--hk-hover); color: var(--hk-text); }

.hk-cards { padding: 2px 8px; overflow-y: auto; flex: 1 1 auto; min-height: 8px; scrollbar-width: thin; }
.hk-col-foot { padding: 4px 8px 8px; }
.hk-addcard {
  display: flex; align-items: center; gap: 6px; width: 100%; height: 32px; padding: 0 8px;
  border: 0; background: transparent; border-radius: 8px; color: var(--hk-subtle); text-align: left;
}
.hk-addcard:hover { background: var(--hk-hover); color: var(--hk-text); }

.hk-col.hk-collapsed { flex: 0 0 48px; width: 48px; }
.hk-col-expand {
  display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 12px 0; border: 0; background: transparent;
  width: 100%; color: var(--hk-text); border-radius: 12px;
}
.hk-col-expand:hover { background: var(--hk-hover); }
.hk-col-vtitle { writing-mode: vertical-rl; font-weight: 600; max-height: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* ---------------- cards ---------------- */
.hk-card {
  position: relative; background: var(--hk-card); color: var(--hk-text); border-radius: 8px; margin-bottom: 8px;
  box-shadow: var(--hk-shadow-card); cursor: pointer; overflow: hidden; touch-action: pan-x pan-y; user-select: none;
  -webkit-user-select: none;
}
.hk-card:hover { background: var(--hk-card-hover); }
.hk-card-cover { height: 32px; background-size: cover; background-position: center; }
.hk-card-cover.image { height: 120px; }
.hk-card-body { padding: 8px 12px 10px; }
.hk-card-labels { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 6px; }
.hk-label { display: inline-flex; align-items: center; min-height: 16px; padding: 0 8px; border-radius: 4px; font-size: 12px; line-height: 16px; font-weight: 600; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; border: 0; }
.hk-label.bar { width: 40px; min-height: 8px; height: 8px; padding: 0; border-radius: 4px; }
.hk-label.big { height: 32px; min-width: 48px; padding: 0 12px; font-size: 14px; cursor: pointer; }
.hk-card-title-row { display: flex; align-items: flex-start; }
.hk-card-title { font-size: 14px; line-height: 20px; white-space: pre-wrap; word-break: break-word; flex: 1; min-width: 0; padding-right: 18px; }
.hk-card.completed .hk-card-title { color: var(--hk-subtle); }

.hk-circle {
  flex: none; width: 0; height: 16px; margin: 2px 0 0; padding: 0; border: 2px solid var(--hk-subtle); border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center; color: transparent; background: transparent;
  opacity: 0; overflow: hidden; transition: width .12s, margin .12s, opacity .12s;
}
.hk-card:hover .hk-circle, .hk-circle.on, .hk-card:focus-within .hk-circle { width: 16px; margin-right: 6px; opacity: 1; }
.hk-circle:hover { border-color: var(--hk-accent); }
.hk-circle.on { background: #1f845a; border-color: #1f845a; color: #fff; }
.hk-circle .hk-ic { stroke-width: 3; }

.hk-card-edit {
  position: absolute; top: 4px; right: 4px; width: 28px; height: 28px; display: inline-flex; align-items: center; justify-content: center;
  border: 0; border-radius: 6px; background: var(--hk-card-hover); color: var(--hk-subtle); opacity: 0; transition: opacity .12s;
}
.hk-card:hover .hk-card-edit { opacity: 1; }
.hk-card-edit:hover { background: var(--hk-hover-strong); color: var(--hk-text); }
@media (hover: none) { .hk-card-edit { opacity: .8; } .hk-circle { width: 16px; margin-right: 6px; opacity: 1; } }

.hk-badges { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 6px; color: var(--hk-subtle); font-size: 12px; min-height: 24px; }
.hk-badge { display: inline-flex; align-items: center; gap: 4px; border-radius: 4px; padding: 0 2px; line-height: 20px; }
.hk-badge.due-overdue { background: #ffd5d2; color: #ae2e24; padding: 0 4px; }
.hk-badge.due-soon { background: #f5cd47; color: #172b4d; padding: 0 4px; }
.hk-badge.due-done { background: #4bce97; color: #164b35; padding: 0 4px; }
:host([data-theme="dark"]) .hk-badge.due-overdue { background: #5d1f1a; color: #fd9891; }
.hk-card-number { font-size: 11px; opacity: .8; }
.hk-badges .hk-avatars { margin-left: auto; }

.hk-avatar {
  display: inline-flex; align-items: center; justify-content: center; border-radius: 50%; color: #fff; font-weight: 600;
  overflow: hidden; flex: none; box-shadow: 0 0 0 2px var(--hk-card); background: #626f86;
}
.hk-avatar img { width: 100%; height: 100%; object-fit: cover; }
.hk-avatar.more { width: 24px; height: 24px; font-size: 10px; background: var(--hk-hover-strong); color: var(--hk-text); margin-left: -4px; }

/* composer */
.hk-composer { padding: 0 8px 8px; }
.hk-composer-input, .hk-input {
  width: 100%; font: inherit; color: var(--hk-text); background: var(--hk-input); border: 0; border-radius: 8px; padding: 8px 12px;
  box-shadow: inset 0 0 0 1px var(--hk-border); resize: vertical; outline: none; line-height: 20px;
}
.hk-composer-input { box-shadow: var(--hk-shadow-card); resize: none; min-height: 56px; }
.hk-composer-input:focus, .hk-input:focus { box-shadow: inset 0 0 0 2px var(--hk-accent); }
.hk-composer-actions, .hk-row { display: flex; align-items: center; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
.hk-row { margin-top: 0; }
.hk-row.between { justify-content: space-between; margin-top: 8px; }

.hk-add-col { flex: 0 0 272px; width: 272px; border-radius: 12px; }
.hk-add-col > button {
  display: flex; align-items: center; gap: 8px; width: 100%; height: 44px; padding: 0 14px; border: 0; border-radius: 12px;
  background: rgba(255,255,255,.24); color: #fff; font-weight: 500; backdrop-filter: blur(4px);
}
.hk-add-col > button:hover { background: rgba(255,255,255,.34); }
.hk-add-col.open { background: var(--hk-list); padding: 8px; box-shadow: var(--hk-shadow-card); }
.hk-add-col.open .hk-composer-input { min-height: 40px; }

/* drag */
.hk-ghost { position: fixed !important; z-index: 1000; pointer-events: none; margin: 0 !important; box-shadow: 0 12px 28px rgba(0,0,0,.4) !important; opacity: .96; will-change: transform; cursor: grabbing; }
.hk-ghost .hk-card-edit { display: none; }
.hk-placeholder { background: var(--hk-hover-strong); border-radius: 8px; margin-bottom: 8px; }
.hk-col-placeholder { flex: 0 0 272px; background: rgba(0,0,0,.24); border-radius: 12px; }
:host(.hk-is-dragging) * { cursor: grabbing !important; }

/* empty */
.hk-empty { margin: auto; text-align: center; padding: 48px 24px; color: var(--hk-subtle); }
.hk-empty h3 { margin: 12px 0 4px; color: inherit; }
.hk-empty .hk-ic { margin: 0 auto; }

/* ---------------- buttons / inputs ---------------- */
.hk-btn {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px; height: 32px; padding: 0 12px;
  border: 0; border-radius: 4px; background: var(--hk-accent); color: #fff; font-weight: 500; white-space: nowrap;
}
:host([data-theme="dark"]) .hk-btn:not(.secondary):not(.subtle):not(.danger) { color: #1d2125; }
.hk-btn:hover { background: var(--hk-accent-hover); }
.hk-btn.sm { height: 28px; padding: 0 10px; }
.hk-btn.block { width: 100%; margin-top: 8px; }
.hk-btn.icon { width: 32px; padding: 0; }
.hk-btn.secondary { background: var(--hk-hover); color: var(--hk-text); }
.hk-btn.secondary:hover { background: var(--hk-hover-strong); }
.hk-btn.subtle { background: transparent; color: var(--hk-subtle); }
.hk-btn.subtle:hover { background: var(--hk-hover); color: var(--hk-text); }
.hk-btn.danger { background: var(--hk-danger); color: #fff; }
.hk-btn.danger:hover { filter: brightness(.92); }
.hk-btn.push { margin-left: auto; }
.hk-field { display: block; font-size: 12px; font-weight: 700; color: var(--hk-subtle); margin: 12px 0 4px; }
.hk-field .hk-input { margin-top: 4px; font-weight: 400; color: var(--hk-text); font-size: 14px; }
.hk-linkbtn { border: 0; background: none; padding: 0; color: var(--hk-text); text-decoration: underline; }
.hk-linkbtn:hover { color: var(--hk-accent); }

/* ---------------- popover / menus / dialog ---------------- */
.hk-pop {
  position: fixed; z-index: 500; background: var(--hk-surface); color: var(--hk-text); border-radius: 8px; box-shadow: var(--hk-shadow-pop);
  max-height: calc(100vh - 16px); overflow-y: auto; max-width: calc(100vw - 16px);
}
.hk-pop-head { display: flex; align-items: center; justify-content: center; position: relative; padding: 10px 12px 6px; }
.hk-pop-title { font-size: 13px; font-weight: 600; color: var(--hk-subtle); }
.hk-pop-x { position: absolute; right: 8px; top: 6px; width: 28px; height: 28px; border: 0; background: transparent; border-radius: 6px; color: var(--hk-subtle); display: flex; align-items: center; justify-content: center; }
.hk-pop-x:hover { background: var(--hk-hover); }
.hk-pop-body { padding: 4px 12px 12px; }
.hk-menu { display: flex; flex-direction: column; margin: 0 -12px -4px; }
.hk-menu-item { display: flex; align-items: center; gap: 10px; height: 36px; padding: 0 16px; border: 0; background: transparent; text-align: left; }
.hk-menu-item:hover { background: var(--hk-hover); }
.hk-menu-item.danger { color: var(--hk-danger); }
.hk-menu-sep { height: 1px; background: var(--hk-border); margin: 4px 0; }
.hk-pick { display: flex; flex-direction: column; gap: 4px; margin-bottom: 8px; }
.hk-pick-row { display: flex; align-items: center; gap: 10px; min-height: 36px; padding: 4px 8px; border: 0; border-radius: 6px; background: transparent; text-align: left; }
.hk-pick-row > span:not(.hk-avatar) { flex: 1; }
.hk-pick-row:hover { background: var(--hk-hover); }
.hk-label-row { display: flex; align-items: center; gap: 4px; }
.hk-label-pick { flex: 1; display: flex; align-items: center; justify-content: space-between; height: 32px; padding: 0 12px; border: 0; border-radius: 4px; font-weight: 600; text-align: left; }
.hk-label-pick:hover { filter: brightness(.92); }
.hk-label-pick.sm { flex: none; height: 28px; margin: 0; gap: 6px; }
.hk-label-pick.sm.on { box-shadow: 0 0 0 2px var(--hk-surface), 0 0 0 4px var(--hk-accent); }
#layer .hk-pick:has(.hk-label-pick.sm) { flex-direction: row; flex-wrap: wrap; }
.hk-label-preview { height: 56px; border-radius: 4px; display: flex; align-items: center; justify-content: center; font-weight: 600; margin: 4px -12px 0; }
.hk-swatches { display: grid; grid-template-columns: repeat(5, 1fr); gap: 6px; margin-top: 6px; }
.hk-swatch { height: 32px; border: 0; border-radius: 4px; }
.hk-swatch.on { box-shadow: 0 0 0 2px var(--hk-surface), 0 0 0 4px var(--hk-accent); }
.hk-swatch:hover { filter: brightness(.9); }

.hk-modal-back { position: fixed; inset: 0; z-index: 400; background: rgba(9,30,66,.65); overflow-y: auto; padding: calc(48px + var(--hk-safe-top)) 12px calc(24px + var(--hk-safe-bottom)); display: flex; justify-content: center; align-items: flex-start; }
.hk-modal-back.hk-center { align-items: center; z-index: 600; }
.hk-dialog { background: var(--hk-surface); color: var(--hk-text); border-radius: 12px; width: min(400px, 100%); padding: 20px; box-shadow: var(--hk-shadow-pop); }
.hk-dialog h3 { margin: 0 0 8px; font-size: 18px; }
.hk-dialog p { margin: 0 0 16px; color: var(--hk-subtle); }
.hk-dialog-actions { display: flex; justify-content: flex-end; gap: 8px; }

/* quick edit */
.hk-qe-back { position: fixed; inset: 0; z-index: 450; background: rgba(0,0,0,.55); }
.hk-qe { position: absolute; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.hk-qe-input { width: 100%; font: inherit; line-height: 20px; border: 0; border-radius: 8px; padding: 8px 12px; background: var(--hk-card); color: var(--hk-text); box-shadow: var(--hk-shadow-card); resize: none; outline: 2px solid var(--hk-accent); }
.hk-qe-menu { position: absolute; left: calc(100% + 8px); top: 40px; display: flex; flex-direction: column; gap: 4px; width: 150px; }
.hk-qe-menu button { display: flex; align-items: center; gap: 8px; height: 32px; padding: 0 10px; border: 0; border-radius: 4px; background: rgba(0,0,0,.65); color: #fff; text-align: left; }
.hk-qe-menu button:hover { background: rgba(0,0,0,.85); }

/* ---------------- drawer ---------------- */
.hk-drawer { position: absolute; top: calc(48px + var(--hk-safe-top)); right: 0; bottom: 0; width: min(340px, 100%); z-index: 300; background: var(--hk-surface); color: var(--hk-text); box-shadow: -8px 0 24px rgba(0,0,0,.25); display: flex; flex-direction: column; animation: hk-slide .18s ease-out; }
.hk-drawer[hidden] { display: none; }
@keyframes hk-slide { from { transform: translateX(24px); opacity: 0; } to { transform: none; opacity: 1; } }
.hk-drawer-head { display: flex; align-items: center; justify-content: space-between; padding: 12px 12px 12px 16px; border-bottom: 1px solid var(--hk-border); }
.hk-drawer-head h3 { margin: 0; font-size: 16px; }
.hk-drawer-body { padding: 8px 16px 24px; overflow-y: auto; }
.hk-drawer-body section { margin-top: 16px; }
.hk-drawer-body h4 { display: flex; align-items: center; gap: 8px; margin: 0 0 8px; font-size: 14px; }
.hk-bg-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.hk-bg-grid.small { grid-template-columns: repeat(7, 1fr); gap: 6px; }
.hk-bg { height: 56px; border: 0; border-radius: 8px; box-shadow: inset 0 0 0 1px rgba(0,0,0,.15); }
.hk-bg-grid.small .hk-bg { height: 32px; border-radius: 6px; }
.hk-bg.on { box-shadow: 0 0 0 2px var(--hk-surface), 0 0 0 4px var(--hk-accent); }
.hk-bg:hover { filter: brightness(1.1); }
.hk-bg-preview { height: 100px; border-radius: 8px; margin: 4px 0; display: flex; align-items: center; justify-content: center; }
.hk-bg-preview .mini { display: flex; gap: 6px; }
.hk-bg-preview .mini i { width: 40px; height: 56px; border-radius: 4px; background: rgba(255,255,255,.6); }
.hk-side-btn { display: flex; align-items: center; gap: 8px; width: 100%; height: 32px; padding: 0 12px; margin-bottom: 8px; border: 0; border-radius: 4px; background: var(--hk-hover); color: var(--hk-text); text-align: left; font-weight: 500; }
.hk-side-btn:hover { background: var(--hk-hover-strong); }
.hk-side-btn.danger:hover { background: var(--hk-danger); color: #fff; }

/* ---------------- card back ---------------- */
.hk-cardback { position: relative; width: min(768px, 100%); background: var(--hk-surface); color: var(--hk-text); border-radius: 12px; box-shadow: var(--hk-shadow-pop); padding-bottom: 24px; overflow: hidden; }
.hk-cb-cover { height: 116px; background-size: cover; background-position: center; }
.hk-cb-close { position: absolute; top: 10px; right: 10px; width: 32px; height: 32px; border: 0; border-radius: 50%; background: rgba(0,0,0,.25); color: #fff; display: flex; align-items: center; justify-content: center; z-index: 2; }
.hk-cb-close:hover { background: rgba(0,0,0,.45); }
.hk-cardback > .hk-cb-head { display: flex; gap: 12px; padding: 20px 56px 8px 20px; color: var(--hk-text); }
.hk-cb-head > .hk-ic { margin-top: 8px; }
.hk-cb-titlewrap { flex: 1; min-width: 0; }
.hk-cb-title { width: 100%; resize: none; overflow: hidden; border: 0; background: transparent; color: inherit; font: inherit; font-size: 20px; font-weight: 600; line-height: 28px; padding: 2px 8px; margin-left: -8px; border-radius: 6px; outline: none; }
.hk-cb-title:focus { background: var(--hk-input); box-shadow: inset 0 0 0 2px var(--hk-accent); }
.hk-cb-sub { color: var(--hk-subtle); font-size: 13px; padding-left: 0; }
.hk-cb-grid { display: grid; grid-template-columns: minmax(0, 1fr) 168px; gap: 16px; padding: 4px 20px 0 52px; }
.hk-cb-side h4 { margin: 8px 0 8px; font-size: 12px; color: var(--hk-subtle); }
.hk-cb-side h4:first-child { margin-top: 0; }
.hk-meta { display: flex; flex-wrap: wrap; gap: 16px; margin-bottom: 8px; }
.hk-meta-block h4 { margin: 0 0 4px; font-size: 12px; color: var(--hk-subtle); }
.hk-meta-row { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
.hk-plus { width: 32px; height: 32px; border: 0; border-radius: 4px; background: var(--hk-hover); display: inline-flex; align-items: center; justify-content: center; }
.hk-plus:hover { background: var(--hk-hover-strong); }
.hk-chip-avatar .hk-avatar { box-shadow: none; }
.hk-duechip { display: inline-flex; align-items: center; gap: 8px; height: 32px; padding: 0 8px; border-radius: 4px; background: var(--hk-hover); }
.hk-duechip button { display: inline-flex; align-items: center; gap: 6px; border: 0; background: none; padding: 0; font-weight: 500; }
.hk-tag { font-size: 11px; font-weight: 700; padding: 0 4px; border-radius: 3px; line-height: 16px; }
.hk-tag.done { background: #4bce97; color: #164b35; }
.hk-tag.overdue { background: #c9372c; color: #fff; }
.hk-tag.soon { background: #f5cd47; color: #172b4d; }

.hk-sec { margin: 20px 0; position: relative; }
.hk-sec-head { display: flex; align-items: center; gap: 12px; margin-left: -32px; }
.hk-sec-head h3 { margin: 0; font-size: 16px; line-height: 24px; flex: 1; }
.hk-sec-head .hk-ic { width: 20px; }
.hk-sec-body { margin-top: 8px; }
.hk-desc-render { padding: 6px 0; cursor: pointer; line-height: 22px; overflow-wrap: anywhere; }
.hk-desc-render ul { margin: 4px 0; padding-left: 20px; }
.hk-desc-render code { background: var(--hk-hover-strong); padding: 1px 5px; border-radius: 4px; font-size: 13px; }
.hk-desc-render a { color: var(--hk-accent); }
.hk-desc-empty { width: 100%; min-height: 56px; padding: 8px 12px; border: 0; border-radius: 4px; background: var(--hk-hover); color: var(--hk-subtle); text-align: left; }
.hk-desc-empty:hover { background: var(--hk-hover-strong); }
.hk-desc-edit { min-height: 120px; margin-bottom: 8px; }

.hk-attach { display: flex; gap: 12px; margin: 8px 0; }
.hk-attach-thumb { flex: none; width: 112px; height: 80px; border-radius: 4px; background: var(--hk-hover) center/cover no-repeat; display: flex; align-items: center; justify-content: center; color: var(--hk-subtle); text-decoration: none; }
.hk-attach-main { min-width: 0; }
.hk-attach-main a { color: var(--hk-text); font-weight: 600; overflow-wrap: anywhere; }
.hk-attach-actions { display: flex; gap: 12px; margin-top: 4px; font-size: 13px; }
.hk-progress { display: flex; align-items: center; gap: 10px; margin: 4px 0 8px; }
.hk-progress .pct { width: 34px; font-size: 11px; color: var(--hk-subtle); }
.hk-progress .bar { flex: 1; height: 8px; border-radius: 4px; background: var(--hk-hover-strong); overflow: hidden; }
.hk-progress .bar i { display: block; height: 100%; background: var(--hk-accent); transition: width .2s; }
.hk-progress .bar i.full { background: #1f845a; }
.hk-check-item { display: flex; align-items: flex-start; gap: 10px; padding: 6px 4px; border-radius: 6px; cursor: pointer; }
.hk-check-item:hover { background: var(--hk-hover); }
.hk-check-item input { margin: 3px 0 0; width: 16px; height: 16px; accent-color: var(--hk-accent); flex: none; }
.hk-check-item.done span { text-decoration: line-through; color: var(--hk-subtle); }
.hk-additem, .hk-sec-body > .hk-btn { margin-top: 8px; }

.hk-comment-box { display: flex; flex-direction: column; gap: 8px; align-items: flex-start; margin-bottom: 12px; }
.hk-comment-box .hk-input { resize: none; }
.hk-comment { display: flex; gap: 12px; margin: 14px 0; }
.hk-comment .hk-avatar { box-shadow: none; }
.hk-comment-main { min-width: 0; flex: 1; }
.hk-comment-meta { display: flex; gap: 8px; align-items: baseline; }
.hk-comment-meta span { font-size: 12px; color: var(--hk-subtle); }
.hk-comment-text { margin-top: 4px; padding: 8px 12px; border-radius: 8px; background: var(--hk-card); box-shadow: var(--hk-shadow-card); overflow-wrap: anywhere; }
.hk-activity-row { margin-top: 8px; color: var(--hk-subtle); font-size: 12px; }

/* ---------------- responsive ---------------- */
@media (max-width: 720px) {
  .hk-brand span { display: none; }
  .hk-search { width: auto; flex: 1; }
  .hk-search:focus-within { width: auto; }
  .hk-gbtn .lbl { display: none; }
  .hk-board { scroll-snap-type: x proximity; padding: 8px 12px; gap: 8px; }
  .hk-col, .hk-add-col { flex-basis: 82vw; width: 82vw; scroll-snap-align: center; }
  .hk-col-placeholder { flex-basis: 82vw; }
  .hk-modal-back { padding: 0; }
  .hk-cb-close { top: calc(10px + var(--hk-safe-top)); }
  .hk-cardback:not(:has(.hk-cb-cover)) > .hk-cb-head { padding-top: calc(20px + var(--hk-safe-top)); }
  .hk-cb-cover { height: calc(96px + var(--hk-safe-top)); }
  .hk-cardback { border-radius: 0; min-height: 100%; width: 100%; }
  .hk-cb-grid { grid-template-columns: 1fr; padding: 4px 16px 0 16px; }
  .hk-sec-head { margin-left: 0; }
  .hk-cb-side { order: -1; display: grid; grid-template-columns: 1fr 1fr; gap: 0 8px; }
  .hk-cb-side h4 { grid-column: 1 / -1; }
  .hk-qe-menu { position: static; flex-direction: row; width: auto; flex-wrap: wrap; }
}
@media (prefers-reduced-motion: reduce) { * { transition: none !important; animation: none !important; } }
`;
