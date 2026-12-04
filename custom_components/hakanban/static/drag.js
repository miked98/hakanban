// Pointer-based drag & drop for cards and lists (works with mouse, pen and touch).
// A "ghost" clone follows the pointer (slightly tilted, like Trello) while a placeholder
// marks the drop position. On drop the original node is moved into place immediately and the
// owner is told where it landed; the next websocket push reconciles the real state.

const MOUSE_THRESHOLD = 5;
const TOUCH_MOVE_CANCEL = 9;
const TOUCH_HOLD_MS = 230;
const EDGE = 56;

const INTERACTIVE = "input,textarea,select,button,a,[contenteditable='true'],[data-nodrag]";

export class DragController {
  // root: ShadowRoot that contains the board; layer: element ghosts are appended to.
  constructor({ root, layer, onCardDrop, onColDrop }) {
    this.root = root;
    this.layer = layer;
    this.onCardDrop = onCardDrop;
    this.onColDrop = onColDrop;
    this.st = null;
    this._down = this._down.bind(this);
    root.addEventListener("pointerdown", this._down);
  }

  destroy() {
    this.root.removeEventListener("pointerdown", this._down);
    this._teardown();
  }

  get dragging() {
    return !!this.st?.active;
  }

  _down(e) {
    if (this.st) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const path = e.composedPath();
    const interactive = path.find((n) => n instanceof Element && n.matches?.(INTERACTIVE));
    if (interactive) return;
    const cardEl = path.find((n) => n instanceof Element && n.classList?.contains("hk-card"));
    const headEl = !cardEl && path.find((n) => n instanceof Element && n.classList?.contains("hk-col-head"));
    if (!cardEl && !headEl) return;

    const kind = cardEl ? "card" : "col";
    const el = cardEl || headEl.closest(".hk-col");
    this.st = {
      kind, el, pointerId: e.pointerId, type: e.pointerType,
      sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY,
      active: false, timer: null, raf: 0,
    };
    if (e.pointerType !== "mouse") {
      this.st.timer = setTimeout(() => this._begin(), TOUCH_HOLD_MS);
      this._touchBlock = (ev) => { if (this.st?.active) ev.preventDefault(); };
      document.addEventListener("touchmove", this._touchBlock, { passive: false });
    }
    this._move = (ev) => this._onMove(ev);
    this._up = (ev) => this._onUp(ev);
    this._cancelKey = (ev) => { if (ev.key === "Escape") this._cancel(); };
    document.addEventListener("pointermove", this._move, true);
    document.addEventListener("pointerup", this._up, true);
    document.addEventListener("pointercancel", this._up, true);
    document.addEventListener("keydown", this._cancelKey, true);
  }

  _onMove(e) {
    const st = this.st;
    if (!st || e.pointerId !== st.pointerId) return;
    st.x = e.clientX;
    st.y = e.clientY;
    if (!st.active) {
      const dist = Math.hypot(st.x - st.sx, st.y - st.sy);
      if (st.type === "mouse") {
        if (dist > MOUSE_THRESHOLD) this._begin();
      } else if (dist > TOUCH_MOVE_CANCEL) {
        this._teardown();
      }
      return;
    }
    e.preventDefault();
    this._update();
  }

  _begin() {
    const st = this.st;
    if (!st || st.active) return;
    clearTimeout(st.timer);
    st.active = true;
    const rect = st.el.getBoundingClientRect();
    st.offX = st.sx - rect.left;
    st.offY = st.sy - rect.top;

    st.ghost = st.el.cloneNode(true);
    st.ghost.classList.add("hk-ghost");
    st.ghost.style.width = `${rect.width}px`;
    st.ghost.style.height = `${rect.height}px`;
    st.ghost.style.left = "0px";
    st.ghost.style.top = "0px";
    this.layer.appendChild(st.ghost);

    st.placeholder = document.createElement("div");
    st.placeholder.className = st.kind === "card" ? "hk-placeholder" : "hk-col-placeholder";
    st.placeholder.style.height = `${rect.height}px`;
    if (st.kind === "col") st.placeholder.style.width = `${rect.width}px`;
    st.origNext = st.el.nextElementSibling;
    st.origParent = st.el.parentElement;
    st.el.after(st.placeholder);
    st.el.style.display = "none";

    this.root.host.classList.add("hk-is-dragging");
    this._noSelect = (ev) => ev.preventDefault();
    document.addEventListener("selectstart", this._noSelect, true);
    this._update();
    const tick = () => {
      if (!this.st?.active) return;
      this._autoscroll();
      this.st.raf = requestAnimationFrame(tick);
    };
    this.st.raf = requestAnimationFrame(tick);
  }

  _hit(x, y, selector) {
    const stack = this.root.elementsFromPoint ? this.root.elementsFromPoint(x, y) : [];
    return stack.find((n) => n.matches?.(selector) && !n.classList.contains("hk-ghost")) || null;
  }

  _update() {
    const st = this.st;
    const { x, y } = st;
    st.ghost.style.transform = `translate(${x - st.offX}px, ${y - st.offY}px) rotate(${st.kind === "card" ? 3 : 2}deg)`;
    if (st.kind === "card") this._placeCard(x, y);
    else this._placeCol(x);
  }

  _placeCard(x, y) {
    const st = this.st;
    const col = this._hit(x, y, ".hk-col:not(.hk-collapsed)");
    if (!col) return;
    const list = col.querySelector(".hk-cards");
    const cards = [...list.querySelectorAll(".hk-card")].filter((c) => c !== st.el && c.style.display !== "none");
    let before = null;
    for (const c of cards) {
      const r = c.getBoundingClientRect();
      if (y < r.top + r.height / 2) { before = c; break; }
    }
    if (before) {
      if (st.placeholder.nextElementSibling !== before) list.insertBefore(st.placeholder, before);
    } else if (list.lastElementChild !== st.placeholder) {
      list.appendChild(st.placeholder);
    }
  }

  _placeCol(x) {
    const st = this.st;
    const board = st.el.parentElement;
    const cols = [...board.querySelectorAll(":scope > .hk-col")].filter((c) => c !== st.el);
    let before = null;
    for (const c of cols) {
      const r = c.getBoundingClientRect();
      if (x < r.left + r.width / 2) { before = c; break; }
    }
    if (before) {
      if (st.placeholder.nextElementSibling !== before) board.insertBefore(st.placeholder, before);
    } else {
      const tail = board.querySelector(":scope > .hk-add-col");
      if (tail) board.insertBefore(st.placeholder, tail);
      else board.appendChild(st.placeholder);
    }
  }

  _autoscroll() {
    const st = this.st;
    const board = this.root.querySelector(".hk-board");
    if (board) {
      const r = board.getBoundingClientRect();
      if (st.x < r.left + EDGE) board.scrollLeft -= 14;
      else if (st.x > r.right - EDGE) board.scrollLeft += 14;
    }
    if (st.kind === "card") {
      const col = this._hit(st.x, st.y, ".hk-col");
      const list = col?.querySelector(".hk-cards");
      if (list) {
        const r = list.getBoundingClientRect();
        if (st.y < r.top + EDGE * 0.7) list.scrollTop -= 10;
        else if (st.y > r.bottom - EDGE * 0.7) list.scrollTop += 10;
      }
    }
    this._update();
  }

  _onUp(e) {
    const st = this.st;
    if (!st || e.pointerId !== st.pointerId) return;
    if (!st.active) {
      this._teardown();
      return;
    }
    const cancelled = e.type === "pointercancel";
    const { kind, el, placeholder } = st;
    let result = null;
    if (!cancelled) {
      if (kind === "card") {
        const col = placeholder.closest(".hk-col");
        const next = placeholder.nextElementSibling;
        result = {
          cardId: el.dataset.card,
          toColId: col?.dataset.col,
          beforeCardId: next?.classList.contains("hk-card") ? next.dataset.card : null,
          unchanged: placeholder.nextElementSibling === st.origNext && placeholder.parentElement === st.origParent,
        };
      } else {
        const next = placeholder.nextElementSibling;
        result = {
          colId: el.dataset.col,
          beforeColId: next?.classList.contains("hk-col") ? next.dataset.col : null,
          unchanged: placeholder.nextElementSibling === st.origNext,
        };
      }
      placeholder.replaceWith(el);
      el.style.display = "";
    }
    // Swallow the click that follows a drag so the card doesn't open.
    const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    document.addEventListener("click", swallow, true);
    setTimeout(() => document.removeEventListener("click", swallow, true), 0);

    this._teardown(cancelled);
    if (result && !result.unchanged) {
      if (kind === "card") this.onCardDrop(result);
      else this.onColDrop(result);
    }
  }

  _cancel() {
    if (this.st?.active) {
      const st = this.st;
      st.placeholder.remove();
      st.el.style.display = "";
    }
    this._teardown(true);
  }

  _teardown() {
    const st = this.st;
    if (st) {
      clearTimeout(st.timer);
      cancelAnimationFrame(st.raf);
      st.ghost?.remove();
      if (st.active && st.placeholder?.isConnected) {
        st.placeholder.remove();
        st.el.style.display = "";
      }
    }
    document.removeEventListener("pointermove", this._move, true);
    document.removeEventListener("pointerup", this._up, true);
    document.removeEventListener("pointercancel", this._up, true);
    document.removeEventListener("keydown", this._cancelKey, true);
    document.removeEventListener("selectstart", this._noSelect, true);
    if (this._touchBlock) document.removeEventListener("touchmove", this._touchBlock);
    this._touchBlock = null;
    this.root.host?.classList.remove("hk-is-dragging");
    this.st = null;
  }
}
