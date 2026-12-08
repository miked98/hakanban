// <hakanban-card-detail> — the card "back": two-pane modal (content + action sidebar) with
// popovers for members, labels, checklist, dates, cover and move. Self-contained; it talks to the
// API directly and refreshes from the live subscription.

import { STYLES } from "./styles.js";
import { icon } from "./icons.js";
import { openPopover, openMenu, closePopovers, confirmDialog } from "./ui.js";
import {
  escapeHtml,
  renderMarkdown,
  formatDue,
  dueState,
  contrastText,
  isDark,
  listPeople,
  avatarHtml,
  LABEL_COLORS,
  COVER_COLORS,
  coverStyle,
} from "./util.js";

export class HakanbanCardDetail extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this.shadowRoot.innerHTML = `<style>${STYLES}</style><div id="content"></div><div id="layer"></div>`;
    this._content = this.shadowRoot.getElementById("content");
    this._layer = this.shadowRoot.getElementById("layer");
    this._editingDesc = false;
    this._descDraft = null;
    this._commentDraft = "";
    this._addingItemFor = null;
    this._popRefresh = null;
    this._lastKey = null;
    this._content.addEventListener("click", (e) => this._onClick(e));
    this._content.addEventListener("change", (e) => this._onChange(e));
    this._content.addEventListener("input", (e) => this._onInput(e));
    this._content.addEventListener("keydown", (e) => this._onKey(e));
    this._escape = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (this._layer.querySelector(".hk-pop,.hk-modal-back")) return;
      this._close();
    };
    document.addEventListener("keydown", this._escape);
  }

  disconnectedCallback() {
    document.removeEventListener("keydown", this._escape);
  }

  setContext({ card, board, boards, api, hass, insets, onClose }) {
    this._card = card;
    this._board = board;
    this._boards = boards || [board];
    this._api = api;
    this._hass = hass;
    this._onClose = onClose;
    this.dataset.theme = isDark(hass, this) ? "dark" : "light";
    this.style.setProperty("--hk-safe-top", `${Math.round(insets?.top || 0)}px`);
    this.style.setProperty("--hk-safe-bottom", `${Math.round(insets?.bottom || 0)}px`);
    this._people = listPeople(hass);
    this._lastKey = null;
    this.render();
  }

  update(card, board, boards) {
    this._card = card;
    this._board = board;
    if (boards) this._boards = boards;
    if (!card) return this._close();
    this.render();
    if (this._popRefresh) this._popRefresh();
  }

  _close() {
    document.removeEventListener("keydown", this._escape);
    if (this._onClose) this._onClose();
    this.remove();
  }

  _person(id) {
    return this._people.find((p) => p.id === id) || { id, name: String(id).replace(/^person\./, "") };
  }

  // ------------------------------------------------------------- render
  render() {
    const c = this._card;
    const b = this._board;
    if (!c || !b) return;
    const key = JSON.stringify([c, b.labels, b.columns.map((x) => [x.id, x.title]), this._editingDesc, this._addingItemFor]);
    if (key === this._lastKey) return;
    this._lastKey = key;

    const back = this._content.querySelector(".hk-modal-back");
    const scroll = back ? back.scrollTop : 0;
    const col = b.columns.find((x) => x.id === c.column_id);
    const labelById = Object.fromEntries((b.labels || []).map((l) => [l.id, l]));
    const done = c.status === "completed";
    const ds = dueState(c.due, c.due_complete || done);

    const cover = c.cover
      ? `<div class="hk-cb-cover" style="${coverStyle(c.cover)}"></div>`
      : "";

    const members = (c.assignees || [])
      .map((id) => {
        const p = this._person(id);
        return `<span class="hk-chip-avatar">${avatarHtml(p, 32)}</span>`;
      })
      .join("");
    const labels = (c.labels || [])
      .map((id) => labelById[id])
      .filter(Boolean)
      .map((l) => `<button class="hk-label big" data-act="labels" style="background:${l.color};color:${contrastText(l.color)}">${escapeHtml(l.name || "\u00a0")}</button>`)
      .join("");

    const metaBlocks = [];
    if (members)
      metaBlocks.push(`<div class="hk-meta-block"><h4>Members</h4><div class="hk-meta-row">${members}<button class="hk-plus" data-act="members" aria-label="Add member">${icon("plus", 16)}</button></div></div>`);
    if (labels)
      metaBlocks.push(`<div class="hk-meta-block"><h4>Labels</h4><div class="hk-meta-row">${labels}<button class="hk-plus" data-act="labels" aria-label="Add label">${icon("plus", 16)}</button></div></div>`);
    if (c.due)
      metaBlocks.push(`<div class="hk-meta-block"><h4>Due date</h4><div class="hk-meta-row">
        <label class="hk-duechip due-${ds || "none"}">
          <input type="checkbox" data-act-change="due-complete" ${c.due_complete || done ? "checked" : ""}>
          <button data-act="dates">${escapeHtml(formatDue(c.due))}${c.due_complete || done ? '<span class="hk-tag done">Complete</span>' : ds === "overdue" ? '<span class="hk-tag overdue">Overdue</span>' : ds === "soon" ? '<span class="hk-tag soon">Due soon</span>' : ""}${icon("chevronDown", 14)}</button>
        </label></div></div>`);

    const checklists = (c.checklists || [])
      .map((cl) => {
        const total = cl.items.length;
        const dn = cl.items.filter((i) => i.done).length;
        const pct = total ? Math.round((dn / total) * 100) : 0;
        const items = cl.items
          .map(
            (i) => `<label class="hk-check-item ${i.done ? "done" : ""}"><input type="checkbox" data-check="${cl.id}:${i.id}" ${i.done ? "checked" : ""}><span>${escapeHtml(i.text)}</span></label>`
          )
          .join("");
        const adding = this._addingItemFor === cl.id;
        return `
          <section class="hk-sec">
            <div class="hk-sec-head">${icon("checkSquare", 20)}<h3>${escapeHtml(cl.title)}</h3></div>
            <div class="hk-progress"><span class="pct">${pct}%</span><div class="bar"><i class="${pct === 100 ? "full" : ""}" style="width:${pct}%"></i></div></div>
            <div class="hk-sec-body">${items}
              ${
                adding
                  ? `<div class="hk-additem"><textarea class="hk-input" data-additem="${cl.id}" rows="2" placeholder="Add an item"></textarea>
                      <div class="hk-row"><button class="hk-btn" data-act="save-item" data-id="${cl.id}">Add</button><button class="hk-btn subtle" data-act="cancel-item">Cancel</button></div></div>`
                  : `<button class="hk-btn secondary sm" data-act="add-item" data-id="${cl.id}">Add an item</button>`
              }
            </div>
          </section>`;
      })
      .join("");

    const isImg = (a) => /^image\//.test(a.mime || "") || /\.(png|jpe?g|gif|webp|avif)(\?|$)/i.test(a.url);
    const attachments = (c.attachments || [])
      .map(
        (a) => `
        <div class="hk-attach">
          <a class="hk-attach-thumb" href="${escapeHtml(a.url)}" target="_blank" rel="noopener" style="${isImg(a) ? `background-image:url('${escapeHtml(a.url)}')` : ""}">${isImg(a) ? "" : icon("paperclip", 20)}</a>
          <div class="hk-attach-main">
            <a href="${escapeHtml(a.url)}" target="_blank" rel="noopener">${escapeHtml(a.name || a.url)}</a>
            <div class="hk-muted">Added ${escapeHtml(formatDue(a.ts))}</div>
            <div class="hk-attach-actions">
              ${isImg(a) ? `<button class="hk-linkbtn" data-act="attach-cover" data-url="${escapeHtml(a.url)}">${c.cover === a.url ? "Cover ✓" : "Make cover"}</button>` : ""}
              <button class="hk-linkbtn" data-act="attach-remove" data-id="${a.id}">Remove</button>
            </div>
          </div>
        </div>`
      )
      .join("");

    const comments = (c.comments || [])
      .slice()
      .reverse()
      .map(
        (cm) => `
        <div class="hk-comment">
          ${avatarHtml({ id: cm.author, name: cm.author }, 32)}
          <div class="hk-comment-main">
            <div class="hk-comment-meta"><strong>${escapeHtml(cm.author)}</strong><span>${escapeHtml(formatDue(cm.ts))}</span></div>
            <div class="hk-comment-text">${renderMarkdown(cm.text)}</div>
          </div>
        </div>`
      )
      .join("");

    const side = (act, ic, label) => `<button class="hk-side-btn" data-act="${act}">${icon(ic, 16)}<span>${label}</span></button>`;

    this._content.innerHTML = `
      <div class="hk-modal-back" data-back>
        <div class="hk-modal hk-cardback" role="dialog" aria-modal="true" aria-label="Card">
          ${cover}
          <button class="hk-cb-close" data-act="close" aria-label="Close">${icon("x", 18)}</button>
          <div class="hk-cb-head">
            ${icon("board", 20)}
            <div class="hk-cb-titlewrap">
              <textarea class="hk-cb-title" rows="1" data-title spellcheck="false">${escapeHtml(c.title)}</textarea>
              <div class="hk-cb-sub">in list <button class="hk-linkbtn" data-act="move">${escapeHtml(col?.title || "")}</button> · #${c.number}</div>
            </div>
          </div>
          <div class="hk-cb-grid">
            <div class="hk-cb-main">
              ${metaBlocks.length ? `<div class="hk-meta">${metaBlocks.join("")}</div>` : ""}
              <section class="hk-sec">
                <div class="hk-sec-head">${icon("alignLeft", 20)}<h3>Description</h3>${!this._editingDesc && c.description ? '<button class="hk-btn secondary sm push" data-act="edit-desc">Edit</button>' : ""}</div>
                <div class="hk-sec-body">${
                  this._editingDesc
                    ? `<textarea class="hk-input hk-desc-edit" data-desc rows="6" placeholder="Add a more detailed description… (Markdown supported)"></textarea>
                       <div class="hk-row"><button class="hk-btn" data-act="save-desc">Save</button><button class="hk-btn subtle" data-act="cancel-desc">Cancel</button></div>`
                    : c.description
                      ? `<div class="hk-desc-render" data-act="edit-desc">${renderMarkdown(c.description)}</div>`
                      : `<button class="hk-desc-empty" data-act="edit-desc">Add a more detailed description…</button>`
                }</div>
              </section>
              ${attachments ? `<section class="hk-sec"><div class="hk-sec-head">${icon("paperclip", 20)}<h3>Attachments</h3></div><div class="hk-sec-body">${attachments}</div></section>` : ""}
              ${checklists}
              <section class="hk-sec">
                <div class="hk-sec-head">${icon("message", 20)}<h3>Comments and activity</h3></div>
                <div class="hk-sec-body">
                  <div class="hk-comment-box">
                    <textarea class="hk-input" data-comment rows="1" placeholder="Write a comment…"></textarea>
                    <button class="hk-btn sm hidden" data-act="comment">Save</button>
                  </div>
                  ${comments}
                  <div class="hk-activity-row">${escapeHtml(`Created ${formatDue(c.created)}`)}</div>
                </div>
              </section>
            </div>
            <aside class="hk-cb-side">
              <h4>Add to card</h4>
              ${side("members", "user", "Members")}
              ${side("labels", "tag", "Labels")}
              ${side("checklist", "checkSquare", "Checklist")}
              ${side("dates", "clock", "Dates")}
              ${side("attach", "paperclip", "Attachment")}
              ${side("cover", "image", "Cover")}
              <h4>Actions</h4>
              ${side("complete", "check", done ? "Mark incomplete" : "Mark complete")}
              ${side("move", "arrowRight", "Move")}
              ${side("copy", "copy", "Copy")}
              ${side("archive", "archive", c.archived ? "Unarchive" : "Archive")}
              <button class="hk-side-btn danger" data-act="delete">${icon("trash", 16)}<span>Delete</span></button>
            </aside>
          </div>
        </div>
      </div>`;

    const nb = this._content.querySelector(".hk-modal-back");
    nb.scrollTop = scroll;
    const t = this._content.querySelector("[data-title]");
    this._autoGrow(t);
    const commentEl = this._content.querySelector("[data-comment]");
    commentEl.value = this._commentDraft;
    this._syncCommentBtn(commentEl);
    if (this._editingDesc) {
      const d = this._content.querySelector("[data-desc]");
      d.value = this._descDraft ?? c.description ?? "";
      d.focus();
      d.setSelectionRange(d.value.length, d.value.length);
    }
    if (this._addingItemFor) this._content.querySelector(`[data-additem="${this._addingItemFor}"]`)?.focus();
  }

  _autoGrow(t) {
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${t.scrollHeight}px`;
  }

  _syncCommentBtn(el) {
    const btn = this._content.querySelector('[data-act="comment"]');
    if (btn) btn.classList.toggle("hidden", !el.value.trim());
    el.rows = el.value ? 3 : 1;
  }

  // ------------------------------------------------------------- events
  _onInput(e) {
    const t = e.target;
    if (t.matches("[data-comment]")) {
      this._commentDraft = t.value;
      this._syncCommentBtn(t);
    } else if (t.matches("[data-desc]")) {
      this._descDraft = t.value;
    } else if (t.matches("[data-title]")) {
      this._autoGrow(t);
    }
  }

  _onKey(e) {
    const t = e.target;
    if (t.matches("[data-title]")) {
      if (e.key === "Enter") {
        e.preventDefault();
        t.blur();
      } else if (e.key === "Escape") {
        t.value = this._card.title;
        t.blur();
        e.stopPropagation();
      }
    } else if (t.matches("[data-additem]")) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this._saveItem(t.dataset.additem, t.value);
      } else if (e.key === "Escape") {
        this._addingItemFor = null;
        this._lastKey = null;
        this.render();
      }
    } else if (t.matches("[data-comment]") && e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      this._sendComment();
    }
  }

  _onChange(e) {
    const t = e.target;
    const c = this._card;
    if (t.matches("[data-title]")) {
      const v = t.value.trim();
      if (v && v !== c.title) this._api.updateCard(c.id, { title: v });
      else t.value = c.title;
    } else if (t.matches("input[data-check]")) {
      const [clId, itemId] = t.dataset.check.split(":");
      this._api.toggleCheckItem(c.id, clId, itemId, t.checked);
    } else if (t.matches('[data-act-change="due-complete"]')) {
      this._api.updateCard(c.id, { due_complete: t.checked });
    }
  }

  _sendComment() {
    const v = this._commentDraft.trim();
    if (!v) return;
    this._commentDraft = "";
    this._api.addComment(this._card.id, v);
  }

  _saveItem(clId, text) {
    const v = text.trim();
    if (!v) return;
    this._api.addCheckItem(this._card.id, clId, v);
    this._addingItemFor = clId;
    this._lastKey = null;
  }

  async _onClick(e) {
    if (e.target.matches("[data-back]")) return this._close();
    if (e.target.closest("a[href]")) return;
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const c = this._card;
    const api = this._api;
    switch (el.dataset.act) {
      case "close": return this._close();
      case "members": return this._membersPop(el);
      case "labels": return this._labelsPop(el);
      case "checklist": return this._checklistPop(el);
      case "dates": return this._datesPop(el);
      case "cover": return this._coverPop(el);
      case "attach": return this._attachPop(el);
      case "attach-cover": return api.updateCard(c.id, { cover: el.dataset.url });
      case "attach-remove": return api.removeAttachment(c.id, el.dataset.id);
      case "move": return this._movePop(el);
      case "complete": {
        const done = c.status !== "completed";
        return api.updateCard(c.id, { status: done ? "completed" : "needs_action", due_complete: done });
      }
      case "copy": return this._copy();
      case "archive":
        api.updateCard(c.id, { archived: !c.archived });
        if (!c.archived) this._close();
        return;
      case "delete": {
        const ok = await confirmDialog(this._layer, { title: "Delete card?", message: `“${c.title}” will be deleted permanently.` });
        if (ok) {
          api.deleteCard(c.id);
          this._close();
        }
        return;
      }
      case "edit-desc":
        this._editingDesc = true;
        this._descDraft = c.description || "";
        this.render();
        return;
      case "save-desc": {
        const v = this._content.querySelector("[data-desc]").value;
        this._editingDesc = false;
        this._descDraft = null;
        api.updateCard(c.id, { description: v });
        this._lastKey = null;
        this.render();
        return;
      }
      case "cancel-desc":
        this._editingDesc = false;
        this._descDraft = null;
        this.render();
        return;
      case "add-item":
        this._addingItemFor = el.dataset.id;
        this._lastKey = null;
        this.render();
        return;
      case "save-item": {
        const ta = this._content.querySelector(`[data-additem="${el.dataset.id}"]`);
        this._saveItem(el.dataset.id, ta.value);
        return;
      }
      case "cancel-item":
        this._addingItemFor = null;
        this._lastKey = null;
        this.render();
        return;
      case "comment": return this._sendComment();
    }
  }

  // ------------------------------------------------------------- popovers
  _pop(anchor, opts) {
    return openPopover(this._layer, anchor, {
      ...opts,
      onClose: () => {
        this._popRefresh = null;
      },
      render: (body, close, place) => {
        const draw = () => {
          opts.draw(body, close);
          place();
        };
        this._popRefresh = () => {
          if (!opts.noRefresh) draw();
        };
        draw();
      },
    });
  }

  _membersPop(anchor) {
    this._pop(anchor, {
      title: "Members",
      draw: (body) => {
        const sel = new Set(this._card.assignees || []);
        const people = this._people.length ? this._people : [];
        body.innerHTML = people.length
          ? `<div class="hk-pick">${people
              .map(
                (p) => `<button class="hk-pick-row" data-p="${escapeHtml(p.id)}">${avatarHtml(p, 28)}<span>${escapeHtml(p.name)}</span>${sel.has(p.id) ? icon("check", 16) : ""}</button>`
              )
              .join("")}</div>`
          : '<p class="hk-muted">No Home Assistant <code>person</code> entities found.</p>';
        body.querySelectorAll("[data-p]").forEach((b) =>
          b.addEventListener("click", () => {
            const s = new Set(this._card.assignees || []);
            s.has(b.dataset.p) ? s.delete(b.dataset.p) : s.add(b.dataset.p);
            this._api.updateCard(this._card.id, { assignees: [...s] });
          })
        );
      },
    });
  }

  _labelsPop(anchor) {
    let mode = { kind: "list" };
    this._pop(anchor, {
      title: "Labels",
      draw: (body) => {
        const labels = this._board.labels || [];
        const sel = new Set(this._card.labels || []);
        if (mode.kind === "list") {
          body.innerHTML = `
            <div class="hk-pick">${labels
              .map(
                (l) => `<div class="hk-label-row">
                  <button class="hk-label-pick" data-l="${l.id}" style="background:${l.color};color:${contrastText(l.color)}">${escapeHtml(l.name || "\u00a0")}${sel.has(l.id) ? icon("check", 16) : ""}</button>
                  <button class="hk-icon-sm" data-edit="${l.id}" aria-label="Edit label">${icon("edit", 14)}</button></div>`
              )
              .join("")}</div>
            <button class="hk-btn secondary block" data-new>Create a new label</button>`;
          body.querySelectorAll("[data-l]").forEach((b) =>
            b.addEventListener("click", () => {
              const s = new Set(this._card.labels || []);
              s.has(b.dataset.l) ? s.delete(b.dataset.l) : s.add(b.dataset.l);
              this._api.updateCard(this._card.id, { labels: [...s] });
            })
          );
          body.querySelectorAll("[data-edit]").forEach((b) =>
            b.addEventListener("click", () => {
              mode = { kind: "edit", id: b.dataset.edit };
              this._popRefresh();
            })
          );
          body.querySelector("[data-new]").addEventListener("click", () => {
            mode = { kind: "edit", id: null };
            this._popRefresh();
          });
        } else {
          const existing = labels.find((l) => l.id === mode.id);
          mode.color = mode.color || existing?.color || LABEL_COLORS[5];
          mode.name = mode.name ?? existing?.name ?? "";
          body.innerHTML = `
            <div class="hk-label-preview" style="background:${mode.color};color:${contrastText(mode.color)}">${escapeHtml(mode.name) || "\u00a0"}</div>
            <label class="hk-field">Title<input class="hk-input" data-name value="${escapeHtml(mode.name)}"></label>
            <div class="hk-field">Select a color<div class="hk-swatches">${LABEL_COLORS.map(
              (c) => `<button class="hk-swatch ${c === mode.color ? "on" : ""}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`
            ).join("")}</div></div>
            <div class="hk-row between">
              <button class="hk-btn" data-save>${existing ? "Save" : "Create"}</button>
              ${existing ? '<button class="hk-btn danger" data-del>Delete</button>' : '<button class="hk-btn subtle" data-back>Back</button>'}
            </div>`;
          const nameEl = body.querySelector("[data-name]");
          nameEl.addEventListener("input", () => {
            mode.name = nameEl.value;
            const pv = body.querySelector(".hk-label-preview");
            pv.textContent = nameEl.value || "\u00a0";
          });
          body.querySelectorAll("[data-c]").forEach((b) =>
            b.addEventListener("click", () => {
              mode.name = nameEl.value;
              mode.color = b.dataset.c;
              this._popRefresh();
            })
          );
          body.querySelector("[data-save]").addEventListener("click", async () => {
            const name = nameEl.value.trim();
            if (existing) await this._api.updateLabel(this._board.id, existing.id, { name, color: mode.color });
            else {
              const created = await this._api.createLabel(this._board.id, name, mode.color);
              if (created?.id) await this._api.updateCard(this._card.id, { labels: [...(this._card.labels || []), created.id] });
            }
            mode = { kind: "list" };
            this._popRefresh();
          });
          body.querySelector("[data-back]")?.addEventListener("click", () => {
            mode = { kind: "list" };
            this._popRefresh();
          });
          body.querySelector("[data-del]")?.addEventListener("click", async () => {
            await this._api.deleteLabel(this._board.id, existing.id);
            mode = { kind: "list" };
            this._popRefresh();
          });
        }
      },
    });
  }

  _checklistPop(anchor) {
    this._pop(anchor, {
      title: "Add checklist",
      noRefresh: true,
      draw: (body, close) => {
        body.innerHTML = `<label class="hk-field">Title<input class="hk-input" data-t value="Checklist"></label><button class="hk-btn" data-go>Add</button>`;
        const input = body.querySelector("[data-t]");
        const go = () => {
          this._api.addChecklist(this._card.id, input.value.trim() || "Checklist");
          close();
        };
        body.querySelector("[data-go]").addEventListener("click", go);
        input.addEventListener("keydown", (e) => e.key === "Enter" && go());
        setTimeout(() => { input.focus(); input.select(); }, 0);
      },
    });
  }

  _datesPop(anchor) {
    this._pop(anchor, {
      title: "Dates",
      noRefresh: true,
      draw: (body, close) => {
        const due = this._card.due ? String(this._card.due) : "";
        const [d, t] = due.split("T");
        body.innerHTML = `
          <label class="hk-field">Due date<input class="hk-input" type="date" data-d value="${escapeHtml(d || "")}"></label>
          <label class="hk-field">Time<input class="hk-input" type="time" data-t value="${escapeHtml((t || "").slice(0, 5))}"></label>
          <div class="hk-row"><button class="hk-btn" data-save>Save</button><button class="hk-btn secondary" data-clear>Remove</button></div>`;
        body.querySelector("[data-save]").addEventListener("click", () => {
          const dv = body.querySelector("[data-d]").value;
          const tv = body.querySelector("[data-t]").value;
          if (!dv) return;
          this._api.updateCard(this._card.id, { due: tv ? `${dv}T${tv}:00` : dv });
          close();
        });
        body.querySelector("[data-clear]").addEventListener("click", () => {
          this._api.updateCard(this._card.id, { due: null, due_complete: false });
          close();
        });
      },
    });
  }

  _coverPop(anchor) {
    this._pop(anchor, {
      title: "Cover",
      draw: (body) => {
        const cur = this._card.cover || "";
        body.innerHTML = `
          <div class="hk-field">Colors<div class="hk-swatches wide">${COVER_COLORS.map(
            (c) => `<button class="hk-swatch ${c === cur ? "on" : ""}" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`
          ).join("")}</div></div>
          <label class="hk-field">Image URL<input class="hk-input" data-url placeholder="https://… or /local/…" value="${/^#/.test(cur) ? "" : escapeHtml(cur)}"></label>
          <div class="hk-row"><button class="hk-btn" data-url-save>Use image</button>${cur ? '<button class="hk-btn secondary" data-remove>Remove cover</button>' : ""}</div>`;
        body.querySelectorAll("[data-c]").forEach((b) =>
          b.addEventListener("click", () => this._api.updateCard(this._card.id, { cover: b.dataset.c }))
        );
        body.querySelector("[data-url-save]").addEventListener("click", () => {
          const v = body.querySelector("[data-url]").value.trim();
          if (v) this._api.updateCard(this._card.id, { cover: v });
        });
        body.querySelector("[data-remove]")?.addEventListener("click", () => this._api.updateCard(this._card.id, { cover: "" }));
      },
    });
  }

  _attachPop(anchor) {
    this._pop(anchor, {
      title: "Attach",
      noRefresh: true,
      draw: (body, close) => {
        body.innerHTML = `
          <label class="hk-field">Link<input class="hk-input" data-url placeholder="https://… or /local/photo.jpg"></label>
          <label class="hk-field">Name (optional)<input class="hk-input" data-name></label>
          <button class="hk-btn block" data-go>Attach</button>`;
        const go = () => {
          const url = body.querySelector("[data-url]").value.trim();
          if (!url) return;
          this._api.addAttachment(this._card.id, url, body.querySelector("[data-name]").value.trim());
          close();
        };
        body.querySelector("[data-go]").addEventListener("click", go);
        body.querySelector("[data-url]").addEventListener("keydown", (e) => e.key === "Enter" && go());
        setTimeout(() => body.querySelector("[data-url]").focus(), 0);
      },
    });
  }

  _movePop(anchor) {
    // Destination picker: board, list and position (like Trello). Other boards are supported.
    const sel = { board: this._board.id, col: this._card.column_id, pos: null };
    this._pop(anchor, {
      title: "Move card",
      noRefresh: true,
      draw: (body, close) => {
        const render = () => {
          const boards = this._boards?.length ? this._boards : [this._board];
          const board = boards.find((b) => b.id === sel.board) || this._board;
          const cols = board.columns || [];
          if (!cols.find((x) => x.id === sel.col)) sel.col = cols[0]?.id;
          const col = cols.find((x) => x.id === sel.col);
          const sameList = sel.col === this._card.column_id && board.id === this._board.id;
          const count = (col?.cards || []).filter((x) => x.id !== this._card.id).length + 1;
          const current = sameList ? Math.max(1, (col.cards || []).findIndex((x) => x.id === this._card.id) + 1) : count;
          if (sel.pos == null || sel.pos > count) sel.pos = current;
          const opt = (value, label, on) => `<option value="${escapeHtml(value)}" ${on ? "selected" : ""}>${escapeHtml(label)}</option>`;
          body.innerHTML = `
            <label class="hk-field">Board
              <select class="hk-input" data-board>${boards.map((b) => opt(b.id, b.id === this._board.id ? `${b.title} (current)` : b.title, b.id === sel.board)).join("")}</select>
            </label>
            <div class="hk-row-2">
              <label class="hk-field">List
                <select class="hk-input" data-col>${cols.map((x) => opt(x.id, x.title, x.id === sel.col)).join("")}</select>
              </label>
              <label class="hk-field">Position
                <select class="hk-input" data-pos>${Array.from({ length: count }, (_, i) => opt(String(i + 1), String(i + 1), i + 1 === sel.pos)).join("")}</select>
              </label>
            </div>
            <button class="hk-btn block" data-go ${cols.length ? "" : "disabled"}>Move</button>
            ${cols.length ? "" : '<p class="hk-muted">That board has no lists yet.</p>'}`;
          body.querySelector("[data-board]").addEventListener("change", (e) => {
            sel.board = e.target.value;
            sel.col = null;
            sel.pos = null;
            render();
          });
          body.querySelector("[data-col]").addEventListener("change", (e) => {
            sel.col = e.target.value;
            sel.pos = null;
            render();
          });
          body.querySelector("[data-pos]").addEventListener("change", (e) => (sel.pos = Number(e.target.value)));
          body.querySelector("[data-go]").addEventListener("click", () => {
            const otherBoard = sel.board !== this._board.id;
            this._api.moveCard(this._card.id, sel.col, sel.pos - 1, otherBoard ? sel.board : undefined);
            close();
          });
        };
        render();
      },
    });
  }

  async _copy() {
    const c = this._card;
    const copy = await this._api.createCard(this._board.id, c.column_id, `${c.title} (copy)`, {
      description: c.description || "",
      labels: c.labels || [],
      due: c.due || null,
    });
    const extra = {};
    if ((c.assignees || []).length) extra.assignees = c.assignees;
    if (c.cover) extra.cover = c.cover;
    if (copy?.id && Object.keys(extra).length) await this._api.updateCard(copy.id, extra);
  }
}

if (!customElements.get("hakanban-card-detail")) {
  customElements.define("hakanban-card-detail", HakanbanCardDetail);
}
