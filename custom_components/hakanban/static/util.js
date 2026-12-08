// Small dependency-free helpers shared across the panel and card.

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Tiny, safe-ish markdown subset: bold, italic, code, links, line breaks, bullets.
export function renderMarkdown(text) {
  if (!text) return "";
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*]+)\*/g, "$1<em>$2</em>");
  html = html.replace(
    /\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/(?:[^\s<&"']|&amp;)+)/g,
    (m, text, href, bare) => {
      if (href) return `<a href="${href}" target="_blank" rel="noopener noreferrer">${text || href}</a>`;
      const url = bare.replace(/[.,;:!?)]+$/, "");
      return `<a href="${url}" target="_blank" rel="noopener noreferrer">${url}</a>${bare.slice(url.length)}`;
    }
  );
  // unordered lists
  html = html.replace(/(?:^|\n)[-*] (.+)/g, "\n<li>$1</li>");
  html = html.replace(/(<li>[\s\S]*?<\/li>)/g, "<ul>$1</ul>");
  html = html.replace(/\n/g, "<br>");
  return html;
}

// Date-only values ("2026-12-04") are local calendar days that end at 23:59:59, not UTC midnight.
export function parseDue(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  return m ? new Date(+m[1], +m[2] - 1, +m[3], 23, 59, 59) : new Date(iso);
}

export function formatDue(iso) {
  if (!iso) return "";
  const d = parseDue(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hasTime = iso.includes("T");
  const opts = hasTime
    ? { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
    : { month: "short", day: "numeric" };
  return d.toLocaleString(undefined, opts);
}

export function dueState(iso, complete) {
  if (!iso || complete) return complete ? "done" : "";
  const now = new Date();
  const d = parseDue(iso);
  const soon = new Date(now.getTime() + 24 * 3600 * 1000);
  if (d < now) return "overdue";
  if (d < soon) return "soon";
  return "";
}

// Pick a readable text colour for a label background.
export function contrastText(hex) {
  if (!hex || hex[0] !== "#") return "#fff";
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? "#172b4d" : "#fff";
}

export function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

// ---- theme / people / palettes (v0.2) ----

export function isDark(hass, el) {
  if (hass?.themes && typeof hass.themes.darkMode === "boolean") return hass.themes.darkMode;
  const raw = el ? getComputedStyle(el).getPropertyValue("--primary-background-color").trim() : "";
  const m = raw.match(/^#([0-9a-f]{6})$/i);
  if (!m) return window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;
  const n = parseInt(m[1], 16);
  return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) < 128;
}

// People that can be assigned to cards: HA `person.*` entities.
export function listPeople(hass) {
  return Object.values(hass?.states || {})
    .filter((s) => s.entity_id.startsWith("person."))
    .map((s) => ({
      id: s.entity_id,
      name: s.attributes.friendly_name || s.entity_id.slice(7),
      picture: s.attributes.entity_picture || null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function initials(name) {
  const parts = String(name || "?").trim().split(/\s+/);
  return ((parts[0]?.[0] || "?") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const AVATAR_COLORS = ["#0c66e4", "#1f845a", "#c9372c", "#946f00", "#6e5dc6", "#cd519d", "#206a83", "#a54800"];
export function avatarHtml(person, size = 24) {
  const p = person || { name: "?" };
  const color = AVATAR_COLORS[[...String(p.id || p.name)].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_COLORS.length];
  const style = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`;
  if (p.picture) {
    return `<span class="hk-avatar" style="${style}" title="${escapeHtml(p.name)}"><img src="${escapeHtml(p.picture)}" alt=""></span>`;
  }
  return `<span class="hk-avatar" style="${style};background:${color}" title="${escapeHtml(p.name)}">${escapeHtml(initials(p.name))}</span>`;
}

// Trello's label palette.
export const LABEL_COLORS = [
  "#4bce97", "#f5cd47", "#fea362", "#f87168", "#9f8fef",
  "#579dff", "#6cc3e0", "#94c748", "#e774bb", "#8590a2",
];

export const COVER_COLORS = [
  "#4bce97", "#f5cd47", "#fea362", "#f87168", "#9f8fef",
  "#579dff", "#6cc3e0", "#94c748", "#e774bb", "#8590a2",
];

// Board backgrounds: gradient "photo-like" scenes plus flat colours.
export const BACKGROUNDS = [
  "linear-gradient(135deg,#0c66e4 0%,#6e5dc6 100%)",
  "linear-gradient(135deg,#1f845a 0%,#206a83 100%)",
  "linear-gradient(135deg,#c9372c 0%,#a54800 100%)",
  "linear-gradient(135deg,#cd519d 0%,#6e5dc6 100%)",
  "radial-gradient(at 20% 15%,#7ee8fa 0,transparent 50%),radial-gradient(at 85% 10%,#80ff72 0,transparent 45%),radial-gradient(at 50% 95%,#5f6bff 0,transparent 55%),#14213d",
  "radial-gradient(at 15% 20%,#ffb88c 0,transparent 55%),radial-gradient(at 90% 30%,#de6262 0,transparent 50%),radial-gradient(at 40% 100%,#6a4c93 0,transparent 55%),#2b1b3d",
  "radial-gradient(at 80% 10%,#f9d423 0,transparent 45%),radial-gradient(at 10% 80%,#ff4e50 0,transparent 55%),#3a1c71",
  "radial-gradient(at 25% 10%,#c6ffdd 0,transparent 50%),radial-gradient(at 80% 80%,#2193b0 0,transparent 55%),#0b3d4f",
  "#0c66e4", "#1f845a", "#6e5dc6", "#cd519d", "#206a83", "#505f79",
];

export const DEFAULT_BACKGROUND = BACKGROUNDS[0];

export function coverStyle(cover) {
  if (!cover) return "";
  if (/^(https?:)?\/\/|^\//.test(cover)) return `background-image:url('${escapeHtml(cover)}')`;
  return `background:${escapeHtml(cover)}`;
}
