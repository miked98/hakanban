// <hakanban-panel> — the full-page sidebar app. Home Assistant injects `hass`, `narrow`, `panel`.

import { STYLES } from "./styles.js";
import { HakanbanApi } from "./api.js";
import { icon } from "./icons.js";
import { logo } from "./logo.js";
import { openPopover, closePopovers, confirmDialog } from "./ui.js";
import {
  escapeHtml,
  contrastText,
  debounce,
  isDark,
  listPeople,
  avatarHtml,
  BACKGROUNDS,
  DEFAULT_BACKGROUND,
} from "./util.js";
import "./board-view.js";

export class HakanbanPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._activeBoardId = localStorage.getItem("hakanban_active_board") || null;
    this._query = "";
    this._labels = new Set();
    this._members = new Set();
    this._due = "";
    this._drawer = false;
    this._narrow = false;
    this._built = false;
    this._renamingBoard = false;
  }

  set hass(hass) {
    this._hass = hass;
    this.dataset.theme = isDark(hass, this) ? "dark" : "light";
    if (!this._api) {
      this._api = new HakanbanApi(hass);
      this._start();
    } else {
      this._api.setHass(hass);
      if (this._boardEl) this._boardEl.hass = hass;
    }
  }

  set narrow(v) {
    this._narrow = !!v;
    if (this._built) this._renderHeader();
  }

  set panel(_) {}
  set route(_) {}

  connectedCallback() {
    if (this._hass && !this._api) {
      this._api = new HakanbanApi(this._hass);
      this._start();
    }
  }

  disconnectedCallback() {
    if (this._unsub) this._unsub.then((u) => u && u()).catch(() => {});
    if (this._onKeydown) {
      window.removeEventListener("keydown", this._onKeydown);
      this._onKeydown = null;
    }
    this._teardownInsets();
  }

  // Ctrl/⌘+Z undo, Ctrl/⌘+Shift+Z or Ctrl+Y redo, "/" focus search, "f" filter, "n" new card.
  _setupKeyboard() {
    if (this._onKeydown) return;
    this._onKeydown = (e) => {
      const target = (e.composedPath && e.composedPath()[0]) || e.target;
      const tag = (target && target.tagName) || "";
      const typing = target && (target.isContentEditable || /^(input|textarea|select)$/i.test(tag));
      if (typing || document.querySelector("hakanban-card-detail")) return;
      if (e.ctrlKey || e.metaKey) {
        const key = (e.key || "").toLowerCase();
        if (key !== "z" && key !== "y") return;
        e.preventDefault();
        if (key === "y" || (key === "z" && e.shiftKey)) {
          if (this._data?.can_redo) this._api.redo();
        } else if (this._data?.can_undo) {
          this._api.undo();
        }
        return;
      }
      if (e.altKey) return;
      if (e.key === "/") {
        e.preventDefault();
        this.shadowRoot.getElementById("search")?.focus();
      } else if (e.key === "f") {
        e.preventDefault();
        this._filterPop(this.shadowRoot.getElementById("filter-btn"));
      } else if (e.key === "n") {
        e.preventDefault();
        this._boardEl?.openComposer();
      }
    };
    window.addEventListener("keydown", this._onKeydown);
  }

  async _start() {
    this._build();
    this._setupKeyboard();
    this._unsub = this._api.subscribe((payload) => {
      this._data = payload;
      if (!this._activeBoardId || !payload.boards.find((b) => b.id === this._activeBoardId)) {
        this._activeBoardId = payload.boards[0]?.id || null;
      }
      this._renderHeader();
      this._renderSwitcher();
      this._renderBoard();
      this._renderDrawer();
    });
  }

  _activeBoard() {
    return (this._data?.boards || []).find((b) => b.id === this._activeBoardId) || null;
  }

  _filterCount() {
    return this._labels.size + this._members.size + (this._due ? 1 : 0);
  }

  _build() {
    this.shadowRoot.innerHTML = `<style>${STYLES}</style>
      <div class="hk-app" id="app">
        <header class="hk-topbar" id="topbar"></header>
        <div class="hk-boardbar" id="boardbar"></div>
        <div class="hk-host" id="host"></div>
        <div class="hk-switcher-wrap" id="switcher"></div>
        <aside class="hk-drawer" id="drawer" hidden></aside>
      </div>
      <div id="layer"></div>
      <div id="probe" style="position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;padding-top:max(env(safe-area-inset-top,0px),var(--safe-area-inset-top,0px));padding-bottom:max(env(safe-area-inset-bottom,0px),var(--safe-area-inset-bottom,0px))"></div>`;
    this._layer = this.shadowRoot.getElementById("layer");
    this._boardEl = document.createElement("hakanban-board");
    this._boardEl.setAttribute("bare", "");
    this._boardEl.api = this._api;
    this._boardEl.hass = this._hass;
    this._boardEl.insets = this._insets;
    this.shadowRoot.getElementById("host").appendChild(this._boardEl);
    this._built = true;
    this._setupInsets();

    const root = this.shadowRoot;
    root.addEventListener("click", (e) => this._onClick(e));
    root.addEventListener("input", (e) => this._onInput(e));
    root.getElementById("switcher").addEventListener("wheel", (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.currentTarget.querySelector(".hk-switcher").scrollLeft += e.deltaY;
      }
    }, { passive: true });
  }

  // ---------------------------------------------------------- phone insets
  // Edge-to-edge apps (HA companion app) draw the page behind the status and gesture bars. Instead of
  // assuming a fixed inset, measure where this panel really sits: keep clear only of the part of the
  // system bars that still overlaps it, and size the panel to the visible area below its own top.
  _setupInsets() {
    this._onResize = () => this._applyInsets();
    window.addEventListener("resize", this._onResize);
    window.addEventListener("orientationchange", this._onResize);
    window.visualViewport?.addEventListener("resize", this._onResize);
    this._applyInsets();
    requestAnimationFrame(() => this._applyInsets());
    setTimeout(() => this._applyInsets(), 400);
  }

  _teardownInsets() {
    window.removeEventListener("resize", this._onResize);
    window.removeEventListener("orientationchange", this._onResize);
    window.visualViewport?.removeEventListener("resize", this._onResize);
  }

  _override(side) {
    const v = localStorage.getItem(`hakanban_inset_${side}`);
    return v === null || v === "" || Number.isNaN(Number(v)) ? null : Math.max(0, Number(v));
  }

  _applyInsets() {
    const probe = this.shadowRoot.getElementById("probe");
    if (!probe) return;
    const cs = getComputedStyle(probe);
    const raw = { top: parseFloat(cs.paddingTop) || 0, bottom: parseFloat(cs.paddingBottom) || 0 };
    const viewH = window.visualViewport?.height || window.innerHeight;
    const offTop = Math.max(0, this.getBoundingClientRect().top);
    const ovTop = this._override("top");
    const ovBottom = this._override("bottom");
    const top = ovTop ?? Math.max(0, raw.top - offTop);
    const bottom = ovBottom ?? raw.bottom;
    this.style.height = `${Math.max(240, Math.round(viewH - offTop))}px`;
    this.style.setProperty("--hk-safe-top", `${Math.round(top)}px`);
    this.style.setProperty("--hk-safe-bottom", `${Math.round(bottom)}px`);
    // Full-screen overlays (card back) start at the very top of the screen.
    this._insets = { top: ovTop ?? raw.top, bottom };
    this._detected = { top: Math.round(Math.max(0, raw.top - offTop)), bottom: Math.round(raw.bottom), offTop: Math.round(offTop) };
    if (this._boardEl) this._boardEl.insets = this._insets;
  }

  _applyBackground() {
    const app = this.shadowRoot.getElementById("app");
    const b = this._activeBoard();
    app.style.background = b?.background || DEFAULT_BACKGROUND;
  }

  // ---------------------------------------------------------- header
  _renderHeader() {
    const board = this._activeBoard();
    const canUndo = !!this._data?.can_undo;
    const canRedo = !!this._data?.can_redo;
    const fc = this._filterCount();
    this._applyBackground();

    const top = this.shadowRoot.getElementById("topbar");
    const hadFocus = this.shadowRoot.activeElement?.id === "search";
    top.innerHTML = `
      ${
        customElements.get("ha-menu-button")
          ? '<ha-menu-button class="hk-menubtn"></ha-menu-button>'
          : `<button class="hk-gbtn icon" data-act="toggle-menu" title="Sidebar toggle" aria-label="Sidebar toggle">${icon("menu", 20)}</button>`
      }
      <div class="hk-brand">${logo(22)}<span>Hakanban</span></div>
      <div class="hk-spacer"></div>
      <label class="hk-search">${icon("search", 16)}<input id="search" type="search" placeholder="Search cards" value="${escapeHtml(this._query)}" autocomplete="off"></label>
      <button class="hk-gbtn icon" id="undo-btn" data-act="undo" title="Undo (Ctrl+Z)" aria-label="Undo" ${canUndo ? "" : "disabled"}>${icon("undo", 18)}</button>
      <button class="hk-gbtn icon" id="redo-btn" data-act="redo" title="Redo (Ctrl+Shift+Z)" aria-label="Redo" ${canRedo ? "" : "disabled"}>${icon("redo", 18)}</button>`;
    const menuBtn = top.querySelector("ha-menu-button");
    if (menuBtn) {
      menuBtn.hass = this._hass;
      menuBtn.narrow = this._narrow;
    }
    const search = top.querySelector("#search");
    if (hadFocus) {
      search.focus();
      search.setSelectionRange(search.value.length, search.value.length);
    }
    search.addEventListener(
      "input",
      debounce(() => {
        this._query = search.value;
        this._applyFilter();
      }, 120)
    );

    const bar = this.shadowRoot.getElementById("boardbar");
    if (!board) {
      bar.innerHTML = "";
      return;
    }
    const people = Object.fromEntries(listPeople(this._hass).map((p) => [p.id, p]));
    const assigned = new Set();
    (board.columns || []).forEach((col) => (col.cards || []).forEach((c) => (c.assignees || []).forEach((a) => assigned.add(a))));
    const avatars = [...assigned]
      .slice(0, 5)
      .map((id) => avatarHtml(people[id] || { id, name: id.replace(/^person\./, "") }, 28))
      .join("");

    bar.innerHTML = `
      ${
        this._renamingBoard
          ? `<input class="hk-title-input" id="board-title-input" value="${escapeHtml(board.title)}" maxlength="120">`
          : `<button class="hk-board-title" data-act="rename-board" title="Rename board">${escapeHtml(board.title)}</button>`
      }
      <div class="hk-spacer"></div>
      ${avatars ? `<div class="hk-avatars bar">${avatars}</div>` : ""}
      <button class="hk-gbtn" id="filter-btn" data-act="filter">${icon("filter", 16)}<span class="lbl">Filters</span>${fc ? `<span class="hk-count">${fc}</span>` : ""}</button>
      ${fc ? `<button class="hk-gbtn" data-act="clear-filters">${icon("x", 14)}<span class="lbl">Clear</span></button>` : ""}
      <button class="hk-gbtn icon" id="menu-btn" data-act="drawer" aria-label="Board menu">${icon("more", 20)}</button>`;

    const input = bar.querySelector("#board-title-input");
    if (input) {
      input.focus();
      input.select();
      const done = (save) => {
        if (!this._renamingBoard) return;
        this._renamingBoard = false;
        const v = input.value.trim();
        if (save && v && v !== board.title) this._api.updateBoard(board.id, { title: v });
        this._renderHeader();
      };
      input.addEventListener("keydown", (e) => {
        if (e.key === "Enter") done(true);
        else if (e.key === "Escape") done(false);
      });
      input.addEventListener("blur", () => done(true));
    }
  }

  // ---------------------------------------------------------- switcher
  _renderSwitcher() {
    const boards = this._data?.boards || [];
    const el = this.shadowRoot.getElementById("switcher");
    const tabs = boards
      .map(
        (b) =>
          `<button class="hk-switch-tab ${b.id === this._activeBoardId ? "active" : ""}" data-act="switch" data-id="${b.id}"><i style="background:${escapeHtml(b.background || DEFAULT_BACKGROUND)}"></i><span>${escapeHtml(b.title)}</span></button>`
      )
      .join("");
    el.innerHTML = `<div class="hk-switcher">${tabs}<button class="hk-switch-tab add" id="new-board-btn" data-act="new-board" aria-label="Create board">${icon("plus", 16)}<span>New board</span></button></div>`;
    const active = el.querySelector(".active");
    if (active) active.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  // ---------------------------------------------------------- drawer
  _renderDrawer() {
    const d = this.shadowRoot.getElementById("drawer");
    const board = this._activeBoard();
    d.hidden = !this._drawer || !board;
    if (d.hidden) return;
    const cards = (board.columns || []).reduce((n, c) => n + (c.cards || []).length, 0);
    d.innerHTML = `
      <div class="hk-drawer-head"><h3>Menu</h3><button class="hk-icon-sm" data-act="drawer" aria-label="Close menu">${icon("x", 18)}</button></div>
      <div class="hk-drawer-body">
        <section>
          <h4>${icon("palette", 16)}Change background</h4>
          <div class="hk-bg-grid">${BACKGROUNDS.map(
            (bg) => `<button class="hk-bg ${bg === (board.background || DEFAULT_BACKGROUND) ? "on" : ""}" data-act="bg" data-bg="${escapeHtml(bg)}" style="background:${escapeHtml(bg)}" aria-label="Background"></button>`
          ).join("")}</div>
        </section>
        <section>
          <h4>${icon("list", 16)}About this board</h4>
          <p class="hk-muted">${(board.columns || []).length} lists · ${cards} cards</p>
          <button class="hk-side-btn" data-act="rename-board">${icon("edit", 16)}<span>Rename board</span></button>
        </section>
        <section>
          <h4>${icon("menu", 16)}Phone spacing</h4>
          <p class="hk-muted">Detected: top ${this._detected?.top ?? 0}px · bottom ${this._detected?.bottom ?? 0}px. Leave empty for automatic, or enter your own values.</p>
          <div class="hk-inset-row">
            <label class="hk-field">Top (px)<input class="hk-input" type="number" min="0" max="200" data-inset="top" placeholder="auto" value="${this._override("top") ?? ""}"></label>
            <label class="hk-field">Bottom (px)<input class="hk-input" type="number" min="0" max="200" data-inset="bottom" placeholder="auto" value="${this._override("bottom") ?? ""}"></label>
          </div>
        </section>
        <section>
          <h4>${icon("trash", 16)}Danger zone</h4>
          <button class="hk-side-btn danger" data-act="delete-board">${icon("trash", 16)}<span>Delete board…</span></button>
        </section>
      </div>`;
  }

  // ---------------------------------------------------------- filter popover
  _filterPop(anchor) {
    const board = this._activeBoard();
    if (!board || !anchor) return;
    const draw = (body) => {
      const labels = (board.labels || [])
        .map(
          (l) => `<button class="hk-label-pick sm ${this._labels.has(l.id) ? "on" : ""}" data-fl="${l.id}" style="background:${l.color};color:${contrastText(l.color)}">${escapeHtml(l.name || "\u00a0")}${this._labels.has(l.id) ? icon("check", 14) : ""}</button>`
        )
        .join("");
      const people = listPeople(this._hass);
      const members = people
        .map(
          (p) => `<button class="hk-pick-row" data-fm="${escapeHtml(p.id)}">${avatarHtml(p, 24)}<span>${escapeHtml(p.name)}</span>${this._members.has(p.id) ? icon("check", 16) : ""}</button>`
        )
        .join("");
      const dueOpts = [
        ["", "Any"], ["overdue", "Overdue"], ["soon", "Due in the next day"], ["has", "Has a due date"], ["none", "No due date"],
      ]
        .map(([v, t]) => `<button class="hk-pick-row" data-fd="${v}"><span>${t}</span>${this._due === v ? icon("check", 16) : ""}</button>`)
        .join("");
      body.innerHTML = `
        <div class="hk-field">Labels</div><div class="hk-pick">${labels || '<p class="hk-muted">No labels</p>'}</div>
        ${members ? `<div class="hk-field">Members</div><div class="hk-pick">${members}</div>` : ""}
        <div class="hk-field">Due date</div><div class="hk-pick">${dueOpts}</div>`;
      body.querySelectorAll("[data-fl]").forEach((b) =>
        b.addEventListener("click", () => {
          const id = b.dataset.fl;
          this._labels.has(id) ? this._labels.delete(id) : this._labels.add(id);
          this._afterFilter(draw, body);
        })
      );
      body.querySelectorAll("[data-fm]").forEach((b) =>
        b.addEventListener("click", () => {
          const id = b.dataset.fm;
          this._members.has(id) ? this._members.delete(id) : this._members.add(id);
          this._afterFilter(draw, body);
        })
      );
      body.querySelectorAll("[data-fd]").forEach((b) =>
        b.addEventListener("click", () => {
          this._due = b.dataset.fd;
          this._afterFilter(draw, body);
        })
      );
    };
    openPopover(this._layer, anchor, {
      title: "Filter",
      width: 320,
      align: "right",
      render: (body, close, place) => {
        this._redrawFilter = () => { draw(body); place(); };
        draw(body);
      },
      onClose: () => (this._redrawFilter = null),
    });
  }

  _afterFilter(draw, body) {
    this._applyFilter();
    draw(body);
    this._renderHeaderKeepPop();
  }

  _renderHeaderKeepPop() {
    // Re-render only the board bar so the open popover (and its anchor) survive.
    const prev = this.shadowRoot.getElementById("filter-btn");
    const fc = this._filterCount();
    if (!prev) return;
    let badge = prev.querySelector(".hk-count");
    if (fc && !badge) {
      badge = document.createElement("span");
      badge.className = "hk-count";
      prev.appendChild(badge);
    }
    if (badge) {
      if (fc) badge.textContent = fc;
      else badge.remove();
    }
  }

  // ---------------------------------------------------------- new board popover
  _newBoardPop(anchor) {
    let bg = BACKGROUNDS[Math.floor(Math.random() * 8)];
    openPopover(this._layer, anchor, {
      title: "Create board",
      width: 320,
      render: (body, close) => {
        const draw = () => {
          body.innerHTML = `
            <div class="hk-bg-preview" style="background:${escapeHtml(bg)}"><div class="mini"><i></i><i></i><i></i></div></div>
            <div class="hk-field">Background</div>
            <div class="hk-bg-grid small">${BACKGROUNDS.map(
              (b) => `<button class="hk-bg ${b === bg ? "on" : ""}" data-bg="${escapeHtml(b)}" style="background:${escapeHtml(b)}" aria-label="Background"></button>`
            ).join("")}</div>
            <label class="hk-field">Board title<input class="hk-input" data-t placeholder="e.g. Groceries" maxlength="120"></label>
            <button class="hk-btn block" data-go>Create</button>`;
          body.querySelectorAll("[data-bg]").forEach((b) =>
            b.addEventListener("click", () => {
              const val = body.querySelector("[data-t]").value;
              bg = b.dataset.bg;
              draw();
              body.querySelector("[data-t]").value = val;
              body.querySelector("[data-t]").focus();
            })
          );
          const input = body.querySelector("[data-t]");
          const go = async () => {
            const title = input.value.trim();
            if (!title) return input.focus();
            const board = await this._api.createBoard(title, bg);
            await this._api.createColumn(board.id, "To Do");
            await this._api.createColumn(board.id, "Doing");
            await this._api.createColumn(board.id, "Done");
            this._activeBoardId = board.id;
            localStorage.setItem("hakanban_active_board", board.id);
            close();
          };
          body.querySelector("[data-go]").addEventListener("click", go);
          input.addEventListener("keydown", (e) => e.key === "Enter" && go());
        };
        draw();
        setTimeout(() => body.querySelector("[data-t]")?.focus(), 0);
      },
    });
  }

  // ---------------------------------------------------------- events
  async _onClick(e) {
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const api = this._api;
    const board = this._activeBoard();
    switch (el.dataset.act) {
      case "toggle-menu":
        this.dispatchEvent(new CustomEvent("hass-toggle-menu", { bubbles: true, composed: true }));
        break;
      case "undo": api.undo(); break;
      case "redo": api.redo(); break;
      case "filter": this._filterPop(el); break;
      case "clear-filters":
        this._labels.clear(); this._members.clear(); this._due = "";
        this._applyFilter();
        this._renderHeader();
        break;
      case "drawer":
        this._drawer = !this._drawer;
        this._renderDrawer();
        break;
      case "rename-board":
        if (!board) break;
        this._renamingBoard = true;
        this._renderHeader();
        break;
      case "delete-board": {
        if (!board) break;
        const ok = await confirmDialog(this._layer, {
          title: `Delete “${board.title}”?`,
          message: "The board and all its lists and cards will be permanently deleted.",
          confirmLabel: "Delete board",
        });
        if (ok) {
          this._drawer = false;
          api.deleteBoard(board.id);
        }
        break;
      }
      case "bg":
        if (board) api.updateBoard(board.id, { background: el.dataset.bg });
        break;
      case "switch":
        if (el.dataset.id === this._activeBoardId) break;
        this._activeBoardId = el.dataset.id;
        localStorage.setItem("hakanban_active_board", el.dataset.id);
        this._labels.clear(); this._members.clear(); this._due = "";
        closePopovers(this._layer);
        this._renderHeader();
        this._renderSwitcher();
        this._renderBoard();
        this._renderDrawer();
        break;
      case "new-board":
        this._drawer = false;
        this._renderDrawer();
        this._newBoardPop(el);
        break;
    }
  }

  _onInput(e) {
    const el = e.target.closest?.("[data-inset]");
    if (!el) return;
    localStorage.setItem(`hakanban_inset_${el.dataset.inset}`, el.value);
    this._applyInsets();
  }

  _applyFilter() {
    if (this._boardEl)
      this._boardEl.filter = { query: this._query, labels: this._labels, members: this._members, due: this._due };
  }

  _renderBoard() {
    if (!this._boardEl) return;
    const board = this._activeBoard();
    this._boardEl.filter = { query: this._query, labels: this._labels, members: this._members, due: this._due };
    this._boardEl.allBoards = this._data?.boards || [];
    this._boardEl.board = board;
  }
}

if (!customElements.get("hakanban-panel")) {
  customElements.define("hakanban-panel", HakanbanPanel);
}
