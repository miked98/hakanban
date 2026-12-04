// Small UI primitives shared by the panel, board and card detail: popovers and a confirm dialog.

import { escapeHtml } from "./util.js";
import { icon } from "./icons.js";

// Opens a popover anchored to `anchor` inside `layer` (an element inside a shadow root that is
// NOT re-rendered). `render(el, close)` fills the body and wires events. Returns close().
export function openPopover(layer, anchor, { title = "", width = 304, render, onClose, align = "left" }) {
  closePopovers(layer);
  const pop = document.createElement("div");
  pop.className = "hk-pop";
  pop.style.width = `${width}px`;
  pop.innerHTML = `
    <div class="hk-pop-head">
      <span class="hk-pop-title">${escapeHtml(title)}</span>
      <button class="hk-pop-x" data-popx aria-label="Close">${icon("x", 16)}</button>
    </div>
    <div class="hk-pop-body"></div>`;
  layer.appendChild(pop);

  const place = () => {
    const r = anchor.getBoundingClientRect();
    const pw = pop.offsetWidth;
    const ph = pop.offsetHeight;
    let left = align === "right" ? r.right - pw : r.left;
    left = Math.max(8, Math.min(left, window.innerWidth - pw - 8));
    let top = r.bottom + 6;
    if (top + ph > window.innerHeight - 8) top = Math.max(8, window.innerHeight - ph - 8);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  };

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    document.removeEventListener("pointerdown", outside, true);
    document.removeEventListener("keydown", onKey, true);
    pop.remove();
    if (onClose) onClose();
  };
  const outside = (e) => {
    const path = e.composedPath();
    if (path.includes(pop) || path.includes(anchor)) return;
    close();
  };
  const onKey = (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      close();
    }
  };
  pop.querySelector("[data-popx]").addEventListener("click", close);
  pop.__close = close;
  render(pop.querySelector(".hk-pop-body"), close, place);
  place();
  setTimeout(() => {
    if (closed) return;
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("keydown", onKey, true);
  }, 0);
  return close;
}

export function closePopovers(layer) {
  layer.querySelectorAll(".hk-pop").forEach((p) => p.__close && p.__close());
}

// Menu popover helper: items = [{icon, label, danger, onClick, divider}]
export function openMenu(layer, anchor, title, items, opts = {}) {
  return openPopover(layer, anchor, {
    title,
    width: 260,
    ...opts,
    render: (body, close) => {
      body.innerHTML = `<div class="hk-menu">${items
        .map((it, i) =>
          it.divider
            ? '<div class="hk-menu-sep"></div>'
            : `<button class="hk-menu-item ${it.danger ? "danger" : ""}" data-i="${i}">${it.icon ? icon(it.icon, 16) : ""}<span>${escapeHtml(it.label)}</span></button>`
        )
        .join("")}</div>`;
      body.querySelectorAll("[data-i]").forEach((b) =>
        b.addEventListener("click", () => {
          close();
          items[+b.dataset.i].onClick();
        })
      );
    },
  });
}

export function confirmDialog(layer, { title, message, confirmLabel = "Delete", danger = true }) {
  return new Promise((resolve) => {
    const back = document.createElement("div");
    back.className = "hk-modal-back hk-center";
    back.innerHTML = `
      <div class="hk-dialog" role="alertdialog" aria-modal="true">
        <h3>${escapeHtml(title)}</h3>
        <p>${escapeHtml(message)}</p>
        <div class="hk-dialog-actions">
          <button class="hk-btn subtle" data-no>Cancel</button>
          <button class="hk-btn ${danger ? "danger" : ""}" data-yes>${escapeHtml(confirmLabel)}</button>
        </div>
      </div>`;
    layer.appendChild(back);
    const done = (v) => {
      document.removeEventListener("keydown", onKey, true);
      back.remove();
      resolve(v);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); done(false); }
    };
    document.addEventListener("keydown", onKey, true);
    back.addEventListener("mousedown", (e) => { if (e.target === back) done(false); });
    back.querySelector("[data-no]").addEventListener("click", () => done(false));
    back.querySelector("[data-yes]").addEventListener("click", () => done(true));
    back.querySelector("[data-yes]").focus();
  });
}
