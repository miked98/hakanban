// A tiny in-browser mock of the Home Assistant websocket connection that emulates
// the hakanban/* backend, so we can smoke-test the real frontend modules without HA.

function uid() {
  uid.n = (uid.n || 0) + 1;
  return "id" + uid.n;
}

function makeSeed() {
  const labels = [
    { id: "green", name: "Home", color: "#4bce97" },
    { id: "yellow", name: "", color: "#f5cd47" },
    { id: "orange", name: "Urgent", color: "#fea362" },
    { id: "red", name: "Bug", color: "#f87168" },
    { id: "purple", name: "Idea", color: "#9f8fef" },
    { id: "blue", name: "", color: "#579dff" },
  ];
  const board = {
    id: "b1",
    title: "Family Board",
    background: "linear-gradient(135deg,#0c66e4 0%,#6e5dc6 100%)",
    archived: false,
    labels,
    columns: ["To Do", "Doing", "Waiting", "Done"].map((t, i) => ({ id: "c" + (i + 1), title: t, order: i * 1000, archived: false, cards: [] })),
  };
  let n = 0;
  const mk = (col, title, extra = {}) => ({
    id: uid(), board_id: "b1", column_id: col, order: 0, number: ++n, title,
    description: extra.description || "", labels: extra.labels || [],
    assignees: extra.assignees || [], due: extra.due || null, due_complete: !!extra.due_complete,
    status: extra.status || "needs_action", checklists: extra.checklists || [],
    comments: extra.comments || [], cover: extra.cover || null, archived: false, created: "2026-06-01T10:00:00",
  });
  const cl = (title, items) => ({ id: uid(), title, items: items.map(([t, d]) => ({ id: uid(), text: t, done: d })) });
  const d = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  board.columns[0].cards = [
    mk("c1", "Buy groceries for the weekend", { labels: ["green"], assignees: ["person.alex"], due: d(0), checklists: [cl("Shopping", [["Milk", true], ["Eggs", true], ["Bread", false], ["Coffee", false]])] }),
    mk("c1", "Fix the leaking tap in the bathroom", { labels: ["orange", "red"], due: d(-2), description: "Needs a new washer.\n\n- measure\n- buy part" , assignees: ["person.sam"]}),
    mk("c1", "Plan summer holiday", { labels: ["purple", "blue"], cover: "#9f8fef", description: "Look at **flights** and hotels", comments: [{ id: "x1", author: "Alex", ts: "2026-06-02T09:00:00", text: "Maybe Italy?" }] }),
  ];
  board.columns[1].cards = [
    mk("c2", "Renew car insurance", { labels: ["yellow"], due: d(3), assignees: ["person.alex", "person.sam"] }),
    mk("c2", "Paint the guest room", { cover: "linear-gradient(135deg,#f093fb,#f5576c)", checklists: [cl("Steps", [["Tape", true], ["Prime", true], ["Paint", true]])] }),
  ];
  board.columns[2].cards = [mk("c3", "Wait for parcel from DHL")];
  board.columns[3].cards = [mk("c4", "Set up Home Assistant dashboard", { status: "completed", labels: ["blue"], due: d(-5), due_complete: true })];
  board.columns.forEach((col) => col.cards.forEach((cd, i) => (cd.order = i * 1000)));
  const b2 = { id: "b2", title: "Groceries", background: "radial-gradient(at 25% 10%,#c6ffdd 0,transparent 50%),radial-gradient(at 80% 80%,#2193b0 0,transparent 55%),#0b3d4f", archived: false, labels: [], columns: [{ id: "g1", title: "Needed", order: 0, archived: false, cards: [] }] };
  return { boards: [board, b2], can_undo: false, can_redo: false };
}

const state = makeSeed();
const subscribers = new Set();

function findBoard(id) {
  return state.boards.find((b) => b.id === id);
}
function allCards() {
  const out = [];
  state.boards.forEach((b) => b.columns.forEach((c) => c.cards.forEach((cd) => out.push([b, c, cd]))));
  return out;
}
function findCard(id) {
  return allCards().find(([, , cd]) => cd.id === id);
}
function notify() {
  const payload = JSON.parse(JSON.stringify(state));
  subscribers.forEach((cb) => cb(payload));
}
function reindex(cards) {
  cards.forEach((c, i) => (c.order = i * 1000));
}

const handlers = {
  get: () => JSON.parse(JSON.stringify(state)),
  create_board: ({ title, background }) => {
    const b = { id: uid(), title, background: background || null, archived: false, labels: [], columns: [] };
    state.boards.push(b);
    return b;
  },
  update_board: ({ board_id, title, background, archived }) => {
    const b = findBoard(board_id);
    if (title != null) b.title = title;
    if (background !== undefined) b.background = background;
    if (archived != null) b.archived = archived;
    return b;
  },
  delete_board: ({ board_id }) => {
    state.boards = state.boards.filter((b) => b.id !== board_id);
    return { deleted: board_id };
  },
  create_column: ({ board_id, title }) => {
    const b = findBoard(board_id);
    const col = { id: uid(), title, order: b.columns.length * 1000, archived: false, cards: [] };
    b.columns.push(col);
    return col;
  },
  update_column: ({ board_id, column_id, title }) => {
    const col = findBoard(board_id).columns.find((c) => c.id === column_id);
    if (title != null) col.title = title;
    return col;
  },
  delete_column: ({ board_id, column_id }) => {
    const b = findBoard(board_id);
    b.columns = b.columns.filter((c) => c.id !== column_id);
    return { deleted: column_id };
  },
  move_column: ({ board_id, column_id, position }) => {
    const b = findBoard(board_id);
    const idx = b.columns.findIndex((c) => c.id === column_id);
    const [col] = b.columns.splice(idx, 1);
    b.columns.splice(position, 0, col);
    b.columns.forEach((c, i) => (c.order = i * 1000));
    return { ok: true };
  },
  create_card: ({ board_id, column_id, title, description, labels }) => {
    const b = findBoard(board_id);
    const col = b.columns.find((c) => c.id === column_id);
    const card = {
      id: uid(), board_id, column_id, order: col.cards.length * 1000,
      number: allCards().length + 1, title, description: description || "",
      labels: labels || [], assignees: [], due: null, due_complete: false,
      status: "needs_action", checklists: [], comments: [], cover: null, archived: false,
    };
    col.cards.push(card);
    return card;
  },
  paste_cards: ({ board_id, column_id, titles }) => {
    const cards = (titles || []).map((t) => handlers.create_card({ board_id, column_id, title: t }));
    return { cards };
  },
  update_card: ({ card_id, ...fields }) => {
    const [, , card] = findCard(card_id);
    Object.entries(fields).forEach(([k, v]) => { if (v !== undefined && k !== "id" && k !== "type") card[k] = v; });
    return card;
  },
  move_card: ({ card_id, to_column, position, to_board }) => {
    const [srcBoard, fromCol, card] = findCard(card_id);
    fromCol.cards = fromCol.cards.filter((c) => c.id !== card_id);
    const board = to_board ? findBoard(to_board) : srcBoard;
    const toCol = board.columns.find((c) => c.id === to_column);
    const siblings = toCol.cards.filter((c) => c.id !== card_id);
    const pos = position == null || position >= siblings.length ? siblings.length : position;
    siblings.splice(pos, 0, card);
    toCol.cards = siblings;
    if (board !== srcBoard) {
      card.board_id = board.id;
      card.number = allCards().length;
    }
    card.column_id = to_column;
    reindex(toCol.cards);
    return card;
  },
  delete_card: ({ card_id }) => {
    const [, col] = findCard(card_id);
    col.cards = col.cards.filter((c) => c.id !== card_id);
    return { deleted: card_id };
  },
  create_label: ({ board_id, name, color }) => {
    const b = findBoard(board_id);
    const l = { id: uid(), name, color };
    b.labels.push(l);
    return l;
  },
  update_label: ({ board_id, label_id, name, color }) => {
    const l = findBoard(board_id).labels.find((x) => x.id === label_id);
    if (name != null) l.name = name;
    if (color != null) l.color = color;
    return l;
  },
  delete_label: ({ board_id, label_id }) => {
    const b = findBoard(board_id);
    b.labels = b.labels.filter((l) => l.id !== label_id);
    return { deleted: label_id };
  },
  add_comment: ({ card_id, text }) => {
    const [, , card] = findCard(card_id);
    const cm = { id: uid(), author: "Tester", ts: "2026-06-16T12:00:00", text };
    card.comments.push(cm);
    return cm;
  },
  add_attachment: ({ card_id, url, name, mime }) => {
    const [, , card] = findCard(card_id);
    const a = { id: uid(), name: name || url, url, mime: mime || null, ts: "2026-06-16T12:00:00" };
    (card.attachments = card.attachments || []).push(a);
    return a;
  },
  remove_attachment: ({ card_id, attachment_id }) => {
    const [, , card] = findCard(card_id);
    card.attachments = (card.attachments || []).filter((a) => a.id !== attachment_id);
    return { ok: true };
  },
  add_checklist: ({ card_id, title }) => {
    const [, , card] = findCard(card_id);
    const cl = { id: uid(), title, items: [] };
    card.checklists.push(cl);
    return cl;
  },
  add_check_item: ({ card_id, checklist_id, text }) => {
    const [, , card] = findCard(card_id);
    const cl = card.checklists.find((x) => x.id === checklist_id);
    const it = { id: uid(), text, done: false };
    cl.items.push(it);
    return it;
  },
  toggle_check_item: ({ card_id, checklist_id, item_id, done }) => {
    const [, , card] = findCard(card_id);
    const cl = card.checklists.find((x) => x.id === checklist_id);
    cl.items.find((i) => i.id === item_id).done = done;
    return { ok: true };
  },
};

window.__hkLog = [];

window.__mockHass = {
  connection: {
    sendMessagePromise(msg) {
      const cmd = msg.type.replace("hakanban/", "");
      window.__hkLog.push(cmd);
      const handler = handlers[cmd];
      if (!handler) return Promise.reject(new Error("unknown " + msg.type));
      const result = handler(msg);
      Promise.resolve().then(notify);
      return Promise.resolve(result);
    },
    subscribeMessage(cb, msg) {
      if (msg.type === "hakanban/subscribe") {
        subscribers.add(cb);
        Promise.resolve().then(() => cb(JSON.parse(JSON.stringify(state))));
        return Promise.resolve(() => subscribers.delete(cb));
      }
      return Promise.resolve(() => {});
    },
  },
  states: {
    "person.alex": { entity_id: "person.alex", state: "home", attributes: { friendly_name: "Alex" } },
    "person.sam": { entity_id: "person.sam", state: "home", attributes: { friendly_name: "Sam Taylor" } },
  },
  themes: { darkMode: new URLSearchParams(location.search).get("theme") === "dark" },
};
