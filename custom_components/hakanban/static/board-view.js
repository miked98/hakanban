// <hakanban-board> — renders one board (lists + cards). Used by the full-page panel and by the
// embeddable Lovelace card. Pointer-based drag & drop, inline editing, quick edit, list menu.

import { STYLES } from "./styles.js";
import { HakanbanCardDetail } from "./card-detail.js";
import { DragController } from "./drag.js";
import { icon } from "./icons.js";
import { logo } from "./logo.js";
import { openMenu, closePopovers, confirmDialog } from "./ui.js";
import {
  escapeHtml,
  formatDue,
  dueState,
  contrastText,
  isDark,
  listPeople,
  avatarHtml,
  DEFAULT_BACKGROUND,
  coverStyle,
} from "./util.js";

const COLLAPSED_KEY = "hakanban_collapsed_lists";

function loadCollapsed() {
  try {
    return new Set(JSON.parse(localStorage.getItem(COLLAPSED_KEY) || "[]"));
  } catch (_) {
    return new Set();
  }
}

export class HakanbanBoard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>${STYLES}</style><div id="surface" class="hk-surface"></div><div id="layer"></div>`;
    this._surface = this.shadowRoot.getElementById("surface");
    this._layer = this.shadowRoot.getElementById("layer");
    this._composer = { openCol: null, value: "" };
    this._addCol = { open: false, value: "" };
    this._filter = { query: "", labels: new Set(), members: new Set(), due: "" };
    this._collapsed = loadCollapsed();
    this._openCardId = null;
    this._modal = null;
    this._lastKey = null;
    this._people = {};

    this._surface.addEventListener("click", (e) => this._onClick(e));
    this._surface.addEventListener("keydown", (e) => this._onKey(e));
    this._surface.addEventListener("input", (e) => this._onInput(e));
    this._surface.addEventListener("paste", (e) => this._onPaste(e));
    this._drag = new DragController({
      root: this.shadowRoot,
      layer: this._layer,
      onCardDrop: (r) => this._dropCard(r),
      onColDrop: (r) => this._dropCol(r),
    });
  }

  connectedCallback() {
    if (this.hasAttribute("bare")) this._surface.classList.add("bare");
  }

  set api(api) {
    this._api = api;
  }
  set hass(hass) {
    this._hass = hass;
    this.dataset.theme = isDark(hass, this) ? "dark" : "light";
    this._people = Object.fromEntries(listPeople(hass).map((p) => [p.id, p]));
  }
  set filter(f) {
    this._filter = {
      query: (f.query || "").toLowerCase(),
      labels: f.labels || new Set(),
      members: f.members || new Set(),
      due: f.due || "",
    };
    this.render();
  }
  set board(b) {
    this._board = b;
    this.render();
    this._syncModal();
  }
  get board() {
    return this._board;
  }

  // ------------------------------------------------------------- rendering
  _person(id) {
    return this._people[id] || { id, name: String(id).replace(/^person\./, "") };
  }

  _cardVisible(card) {
    const { query, labels, members, due } = this._filter;
    if (labels.size && !(card.labels || []).some((l) => labels.has(l))) return false;
    if (members.size) {
      const has = (card.assignees || []).some((a) => members.has(a));
      if (!has && !(members.has("__none") && !(card.assignees || []).length)) return false;
    }
    if (due) {
      const s = dueState(card.due, card.due_complete);
      if (due === "none" && card.due) return false;
      if (due === "overdue" && s !== "overdue") return false;
      if (due === "soon" && s !== "soon" && s !== "overdue") return false;
      if (due === "has" && !card.due) return false;
    }
    if (query) {
      const hay = `${card.title} ${card.description || ""} #${card.number}`.toLowerCase();
      if (!hay.includes(query)) return false;
    }
    return true;
  }

  _cardHtml(card, labelById) {
    const labels = (card.labels || [])
      .map((id) => labelById[id])
      .filter(Boolean)
      .map((l) =>
        l.name
          ? `<span class="hk-label" style="background:${l.color};color:${contrastText(l.color)}">${escapeHtml(l.name)}</span>`
          : `<span class="hk-label bar" style="background:${l.color}"></span>`
      )
      .join("");
    const done = card.status === "completed";
    const ds = dueState(card.due, card.due_complete || done);
    const badges = [];
    if (card.due)
      badges.push(
        `<span class="hk-badge due-${ds || "none"}" title="Due date">${icon("clock", 12)}${escapeHtml(formatDue(card.due))}</span>`
      );
    if (card.description) badges.push(`<span class="hk-badge" title="Has a description">${icon("alignLeft", 14)}</span>`);
    const nComments = (card.comments || []).length;
    if (nComments) badges.push(`<span class="hk-badge" title="Comments">${icon("message", 13)}${nComments}</span>`);
    if ((card.attachments || []).length)
      badges.push(`<span class="hk-badge" title="Attachments">${icon("paperclip", 13)}${card.attachments.length}</span>`);
    const checks = (card.checklists || []).reduce(
      (a, cl) => ({ done: a.done + cl.items.filter((i) => i.done).length, total: a.total + cl.items.length }),
      { done: 0, total: 0 }
    );
    if (checks.total)
      badges.push(
        `<span class="hk-badge ${checks.done === checks.total ? "due-done" : ""}" title="Checklist items">${icon("checkSquare", 13)}${checks.done}/${checks.total}</span>`
      );
    const people = (card.assignees || [])
      .slice(0, 4)
      .map((id) => avatarHtml(this._person(id), 24))
      .join("");
    const extra = (card.assignees || []).length > 4 ? `<span class="hk-avatar more">+${card.assignees.length - 4}</span>` : "";

    const cover = card.cover ? `<div class="hk-card-cover ${/^#|^rgb|^linear|^radial/.test(card.cover) ? "color" : "image"}" style="${coverStyle(card.cover)}"></div>` : "";
    const hasMeta = badges.length || people;

    return `
      <div class="hk-card ${done ? "completed" : ""}" data-card="${card.id}" data-col="${card.column_id}">
        ${cover}
        <div class="hk-card-body">
          ${labels ? `<div class="hk-card-labels">${labels}</div>` : ""}
          <div class="hk-card-title-row">
            <button class="hk-circle ${done ? "on" : ""}" data-act="complete" data-id="${card.id}" aria-label="${done ? "Mark incomplete" : "Mark complete"}">${icon("check", 11)}</button>
            <span class="hk-card-title">${escapeHtml(card.title)}</span>
          </div>
          ${
            hasMeta
              ? `<div class="hk-badges"><span class="hk-card-number">#${card.number}</span>${badges.join("")}<span class="hk-avatars">${people}${extra}</span></div>`
              : ""
          }
        </div>
        <button class="hk-card-edit" data-act="quickedit" data-id="${card.id}" aria-label="Edit card">${icon("edit", 14)}</button>
      </div>`;
  }

  _columnHtml(col, labelById) {
    const cards = (col.cards || []).filter((c) => this._cardVisible(c));
    const total = (col.cards || []).length;
    const count = cards.length === total ? `${total}` : `${cards.length}/${total}`;

    if (this._collapsed.has(col.id)) {
      return `
        <div class="hk-col hk-collapsed" data-col="${col.id}">
          <button class="hk-col-expand" data-act="expand" data-id="${col.id}" title="Expand list">
            ${icon("expand", 16)}
            <span class="hk-col-vtitle">${escapeHtml(col.title)}</span>
            <span class="hk-col-count">${count}</span>
          </button>
        </div>`;
    }

    const cardsHtml = cards.map((c) => this._cardHtml(c, labelById)).join("");
    const open = this._composer.openCol === col.id;
    const footer = open
      ? `<div class="hk-composer">
           <textarea class="hk-composer-input" data-composer="${col.id}" rows="3" placeholder="Enter a title or paste a list — one card per line"></textarea>
           <div class="hk-composer-actions">
             <button class="hk-btn" data-act="add-card" data-id="${col.id}">Add card</button>
             <button class="hk-btn subtle icon" data-act="cancel-composer" aria-label="Cancel">${icon("x", 18)}</button>
           </div>
         </div>`
      : `<div class="hk-col-foot"><button class="hk-addcard" data-act="open-composer" data-id="${col.id}">${icon("plus", 16)}<span>Add a card</span></button></div>`;

    return `
      <div class="hk-col" data-col="${col.id}">
        <div class="hk-col-head">
          <h2 class="hk-col-title" data-coltitle="${col.id}" title="Click to rename">${escapeHtml(col.title)}</h2>
          <span class="hk-col-count" title="Cards">${count}</span>
          <button class="hk-icon-sm" data-act="colmenu" data-id="${col.id}" aria-label="List actions">${icon("more", 16)}</button>
        </div>
        <div class="hk-cards" data-cards="${col.id}">${cardsHtml}</div>
        ${footer}
      </div>`;
  }

  render() {
    const b = this._board;
    const filterKey = [this._filter.query, [...this._filter.labels], [...this._filter.members], this._filter.due];
    const key = JSON.stringify([b, filterKey, this._composer.openCol, this._addCol.open, [...this._collapsed], this._people]);
    if (key === this._lastKey) return;
    this._lastKey = key;
    if (this._drag?.dragging) {
      this._pendingRender = true;
      this._lastKey = null;
      setTimeout(() => this._pendingRender && this.render(), 120);
      return;
    }
    this._pendingRender = false;

    const prev = this._surface.querySelector(".hk-board");
    const scrollLeft = prev ? prev.scrollLeft : 0;
    const listScroll = {};
    this._surface.querySelectorAll(".hk-cards").forEach((el) => (listScroll[el.dataset.cards] = el.scrollTop));

    if (!b) {
      this._surface.innerHTML = `<div class="hk-empty">${logo(44)}<h3>No board selected</h3><p>Create or pick a board to get started.</p></div>`;
      return;
    }
    const labelById = Object.fromEntries((b.labels || []).map((l) => [l.id, l]));
    const cols = (b.columns || []).map((c) => this._columnHtml(c, labelById)).join("");
    const addCol = this._addCol.open
      ? `<div class="hk-add-col open"><textarea class="hk-composer-input" data-addcol rows="1" placeholder="Enter list name…"></textarea>
           <div class="hk-composer-actions"><button class="hk-btn" data-act="add-col">Add list</button>
           <button class="hk-btn subtle icon" data-act="cancel-col" aria-label="Cancel">${icon("x", 18)}</button></div></div>`
      : `<div class="hk-add-col"><button data-act="open-col">${icon("plus", 16)}<span>${(b.columns || []).length ? "Add another list" : "Add a list"}</span></button></div>`;

    const bg = this.hasAttribute("bare") ? "" : `style="background:${escapeHtml(b.background || DEFAULT_BACKGROUND)}"`;
    this._surface.innerHTML = `<div class="hk-board" ${bg}>${cols}${addCol}</div>`;

    const board = this._surface.querySelector(".hk-board");
    board.scrollLeft = scrollLeft;
    this._surface.querySelectorAll(".hk-cards").forEach((el) => {
      if (listScroll[el.dataset.cards]) el.scrollTop = listScroll[el.dataset.cards];
    });
    this._restoreComposer();
  }

  _restoreComposer() {
    if (this._composer.openCol) {
      const ta = this._surface.querySelector(`textarea[data-composer="${this._composer.openCol}"]`);
      if (ta) {
        ta.value = this._composer.value;
        ta.focus();
        ta.setSelectionRange(ta.value.length, ta.value.length);
        ta.scrollIntoView({ block: "nearest" });
      }
    }
    if (this._addCol.open) {
      const ta = this._surface.querySelector("textarea[data-addcol]");
      if (ta) {
        ta.value = this._addCol.value;
        ta.focus();
      }
    }
  }

  _forceRender() {
    this._lastKey = null;
    this.render();
  }

  // ------------------------------------------------------------- events
  _onInput(e) {
    const t = e.target;
    if (t.matches?.("textarea[data-composer]")) this._composer.value = t.value;
    else if (t.matches?.("textarea[data-addcol]")) this._addCol.value = t.value;
  }

  _onPaste() {}

  _onKey(e) {
    const t = e.target;
    if (t.matches?.("textarea[data-composer]")) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this._submitCards(t.dataset.composer, t.value);
      } else if (e.key === "Escape") {
        this._composer = { openCol: null, value: "" };
        this._forceRender();
      }
    } else if (t.matches?.("textarea[data-addcol]")) {
      if (e.key === "Enter") {
        e.preventDefault();
        this._submitColumn(t.value);
      } else if (e.key === "Escape") {
        this._addCol = { open: false, value: "" };
        this._forceRender();
      }
    } else if (t.matches?.("[data-coltitle]")) {
      if (e.key === "Enter") {
        e.preventDefault();
        t.blur();
      } else if (e.key === "Escape") {
        t.dataset.cancel = "1";
        t.blur();
      }
    }
  }

  _onClick(e) {
    const actEl = e.target.closest("[data-act]");
    const api = this._api;
    const board = this._board;
    if (actEl) {
      const id = actEl.dataset.id;
      switch (actEl.dataset.act) {
        case "complete": {
          e.stopPropagation();
          const card = this._findCard(id);
          if (!card) return;
          const done = card.status !== "completed";
          api.updateCard(id, { status: done ? "completed" : "needs_action", due_complete: done });
          return;
        }
        case "quickedit":
          e.stopPropagation();
          this._quickEdit(id);
          return;
        case "open-composer":
          this._composer = { openCol: id, value: "" };
          this._addCol = { open: false, value: "" };
          this._forceRender();
          return;
        case "cancel-composer":
          this._composer = { openCol: null, value: "" };
          this._forceRender();
          return;
        case "add-card": {
          const ta = this._surface.querySelector(`textarea[data-composer="${id}"]`);
          this._submitCards(id, ta.value);
          return;
        }
        case "open-col":
          this._addCol = { open: true, value: "" };
          this._composer = { openCol: null, value: "" };
          this._forceRender();
          return;
        case "cancel-col":
          this._addCol = { open: false, value: "" };
          this._forceRender();
          return;
        case "add-col":
          this._submitColumn(this._surface.querySelector("textarea[data-addcol]").value);
          return;
        case "expand":
          this._setCollapsed(id, false);
          return;
        case "colmenu":
          this._colMenu(actEl, id);
          return;
      }
    }
    const title = e.target.closest("[data-coltitle]");
    if (title && title.getAttribute("contenteditable") !== "true") {
      this._editColTitle(title);
      return;
    }
    const cardEl = e.target.closest(".hk-card");
    if (cardEl && board) this._openCard(cardEl.dataset.card);
  }

  _editColTitle(el) {
    const colId = el.dataset.coltitle;
    const original = el.textContent;
    el.setAttribute("contenteditable", "true");
    el.focus();
    const sel = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(el);
    sel.removeAllRanges();
    sel.addRange(range);
    const finish = () => {
      el.removeEventListener("blur", finish);
      el.removeAttribute("contenteditable");
      if (el.dataset.cancel) {
        delete el.dataset.cancel;
        el.textContent = original;
        return;
      }
      const v = el.textContent.trim();
      if (v && v !== original) this._api.updateColumn(this._board.id, colId, { title: v });
      else el.textContent = original;
    };
    el.addEventListener("blur", finish);
  }

  _setCollapsed(colId, on) {
    if (on) this._collapsed.add(colId);
    else this._collapsed.delete(colId);
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...this._collapsed]));
    } catch (_) {}
    this._forceRender();
  }

  _colMenu(anchor, colId) {
    const col = (this._board.columns || []).find((c) => c.id === colId);
    if (!col) return;
    openMenu(this._layer, anchor, "List actions", [
      {
        icon: "plus", label: "Add card…",
        onClick: () => {
          this._composer = { openCol: colId, value: "" };
          this._forceRender();
        },
      },
      {
        icon: "edit", label: "Rename list",
        onClick: () => {
          const el = this._surface.querySelector(`[data-coltitle="${colId}"]`);
          if (el) this._editColTitle(el);
        },
      },
      { icon: "collapse", label: "Collapse list", onClick: () => this._setCollapsed(colId, true) },
      { divider: true },
      {
        icon: "trash", label: "Delete list…", danger: true,
        onClick: async () => {
          const n = (col.cards || []).length;
          const ok = await confirmDialog(this._layer, {
            title: `Delete “${col.title}”?`,
            message: n ? `This list and its ${n} card${n === 1 ? "" : "s"} will be deleted.` : "This list will be deleted.",
          });
          if (ok) this._api.deleteColumn(this._board.id, colId);
        },
      },
    ]);
  }

  _quickEdit(cardId) {
    const card = this._findCard(cardId);
    const el = this._surface.querySelector(`.hk-card[data-card="${cardId}"]`);
    if (!card || !el) return;
    const r = el.getBoundingClientRect();
    const back = document.createElement("div");
    back.className = "hk-qe-back";
    back.innerHTML = `
      <div class="hk-qe" style="left:${r.left}px;top:${r.top}px;width:${r.width}px">
        <textarea class="hk-qe-input" rows="3">${escapeHtml(card.title)}</textarea>
        <button class="hk-btn" data-qe="save">Save</button>
        <div class="hk-qe-menu">
          <button data-qe="open">${icon("alignLeft", 14)}Open card</button>
          <button data-qe="archive">${icon("archive", 14)}Archive</button>
          <button data-qe="delete">${icon("trash", 14)}Delete</button>
        </div>
      </div>`;
    this._layer.appendChild(back);
    const ta = back.querySelector("textarea");
    ta.focus();
    ta.select();
    const close = () => back.remove();
    const save = () => {
      const v = ta.value.trim();
      if (v && v !== card.title) this._api.updateCard(cardId, { title: v });
      close();
    };
    back.addEventListener("mousedown", (e) => { if (e.target === back) close(); });
    ta.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); save(); }
      else if (e.key === "Escape") close();
    });
    back.querySelectorAll("[data-qe]").forEach((b) =>
      b.addEventListener("click", async () => {
        const a = b.dataset.qe;
        if (a === "save") save();
        else if (a === "open") { close(); this._openCard(cardId); }
        else if (a === "archive") { close(); this._api.updateCard(cardId, { archived: true }); }
        else if (a === "delete") {
          close();
          const ok = await confirmDialog(this._layer, { title: "Delete card?", message: `“${card.title}” will be deleted permanently.` });
          if (ok) this._api.deleteCard(cardId);
        }
      })
    );
  }

  // ------------------------------------------------------------- mutations
  _dropCard({ cardId, toColId, beforeCardId }) {
    const col = (this._board.columns || []).find((c) => c.id === toColId);
    if (!col) return;
    const ids = (col.cards || []).filter((c) => c.id !== cardId).map((c) => c.id);
    let pos = beforeCardId ? ids.indexOf(beforeCardId) : ids.length;
    if (pos < 0) pos = ids.length;
    this._api.moveCard(cardId, toColId, pos);
  }

  _dropCol({ colId, beforeColId }) {
    const ids = (this._board.columns || []).filter((c) => c.id !== colId).map((c) => c.id);
    let pos = beforeColId ? ids.indexOf(beforeColId) : ids.length;
    if (pos < 0) pos = ids.length;
    this._api.moveColumn(this._board.id, colId, pos);
  }

  _submitCards(colId, value) {
    const lines = value.split("\n").map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    if (lines.length === 1) this._api.createCard(this._board.id, colId, lines[0]);
    else this._api.pasteCards(this._board.id, colId, lines);
    this._composer = { openCol: colId, value: "" };
    this._forceRender();
  }

  _submitColumn(value) {
    const title = value.trim();
    if (title) this._api.createColumn(this._board.id, title);
    this._addCol = { open: true, value: "" };
    this._forceRender();
  }

  // ------------------------------------------------------------- card detail
  _openCard(cardId) {
    const card = this._findCard(cardId);
    if (!card) return;
    this._openCardId = cardId;
    closePopovers(this._layer);
    if (!this._modal) {
      this._modal = new HakanbanCardDetail();
      document.body.appendChild(this._modal);
    }
    this._modal.setContext({
      card,
      board: this._board,
      api: this._api,
      hass: this._hass,
      boards: this.allBoards,
      insets: this.insets,
      onClose: () => {
        this._openCardId = null;
        this._modal = null;
      },
    });
  }

  openComposer(colId) {
    const col = (this._board?.columns || []).find((c) => c.id === colId) || this._board?.columns?.[0];
    if (!col) return;
    this._collapsed.delete(col.id);
    this._composer = { openCol: col.id, value: "" };
    this._forceRender();
  }

  openCard(cardId) {
    this._openCard(cardId);
  }

  _findCard(cardId) {
    for (const col of this._board?.columns || []) {
      const found = (col.cards || []).find((c) => c.id === cardId);
      if (found) return found;
    }
    return null;
  }

  _syncModal() {
    if (!this._openCardId || !this._modal) return;
    this._modal.update(this._findCard(this._openCardId), this._board, this.allBoards);
  }
}

if (!customElements.get("hakanban-board")) {
  customElements.define("hakanban-board", HakanbanBoard);
}
