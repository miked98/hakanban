# Hakanban

> **Fork notice:** this is a fork of [neilellis/hakanban](https://github.com/neilellis/hakanban) (MIT) with a Trello-cloud style UI, attachments, phone support and a WhatsApp bridge (v0.2).

**A Trello-style Kanban board that lives *inside* Home Assistant.**

[![HACS Custom](https://img.shields.io/badge/HACS-Custom-41BDF5.svg)](https://hacs.xyz)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

Hakanban is a fast, drag-and-drop Kanban board — but instead of wrapping an external
service like Todoist or Kanboard, it stores and manages everything **natively in Home
Assistant** and reuses HA's own concepts:

- a **board** is a hub **device**,
- a **column** is a native **`todo` list entity**,
- a **card** is a **`todo` item**, enriched with labels, due dates, comments and a markdown
  description.

Because boards are built from real HA primitives, the board is **scriptable**,
**voice-addressable via Assist** ("add milk to the Groceries list"), and **reacts to and from
automations** — the one thing Trello can't do. Move a card to *Done* and fire a notification;
ring the doorbell and drop a card into *Follow up*. It's a board and an automation surface at
the same time.

![A Hakanban board running inside the Home Assistant panel](docs/example-board.jpg)

---

## Features

**Board**
- **Boards** with their own background (gradient presets) and label palette; a bottom board switcher; board menu (background, rename, delete).
- **Lists** — create, rename (click the title), reorder by dragging, collapse, delete.
- **Pointer-based drag & drop** for cards and lists — works with mouse, pen and touch, with a tilted ghost card, a placeholder and edge auto-scroll. No build step, no external library.
- **Quick edit** (pencil on hover): rename, open, archive or delete a card in place.
- **Multi-line paste → many cards**: paste newline-separated text into the composer to get one card per line.
- **Search** and **filters** by label, member and due date; **undo / redo** (`Ctrl`/`⌘`+`Z`, `Ctrl`/`⌘`+`Shift`+`Z`) across the whole store, including changes made via services or Assist.
- Keyboard shortcuts: `/` search · `f` filters · `n` new card · `Esc` close.

**Cards**
- Covers (colour or image), **labels** (create/edit/delete per board), **members** (Home Assistant `person` entities, shown as avatars), **due dates** with complete checkbox and overdue/soon states.
- **Markdown description**, **checklists** with progress bar, **comments & activity**, **attachments**, copy, archive.
- **Move** a card to any list, position or **another board** (Trello-style picker). Moving to another board renumbers the card and carries its labels over by name, creating missing ones.
- Cards with a due date also surface on the board's native HA **`calendar` entity**.

**Look & feel**
- Trello-cloud style UI: translucent header, rounded lists, label chips, icon badges, covers, avatars.
- **Light / dark** follows Home Assistant's theme mode; accent colour can be overridden with `--hakanban-accent`.
- **Phone friendly**: snap-scrolling lists, touch dragging, and automatic spacing for the status and gesture bars (measured at runtime; manual override in the board menu → *Phone spacing*).
- A full-page **sidebar panel** (auto-registered) **+** an **embeddable Lovelace card**.

**Home Assistant native**
- One `todo` entity per list, one `calendar` per board — works with the To-do card, Assist and `todo.*` services.
- `hakanban.*` services and bus events for automations (see below).
- Optional **WhatsApp bridge** (see below).

---

## WhatsApp

Uses your existing [`whatsapp` integration](https://github.com/FaserF/ha-whatsapp) (its `whatsapp_message_received` event and `whatsapp.send_message` service) — no second connection.

Hakanban only reacts to messages that **mention it**: they must start with `/kanban` (the trigger word is configurable; `kanban` and `@kanban` work too). Everything else is ignored, so you can run other integrations on the same WhatsApp bot without them stepping on each other. `/kanban help` shows all commands.

Open **Settings → Devices & Services → Hakanban → Configure**, enable the bridge, set the trigger word, and list the allowed numbers (comma separated, with country code) and/or group IDs (`…@g.us`). Optional: default board/list, morning digest time (`HH:MM`), due reminders, and "also accept messages without the mention word in direct chats".

```
/kanban Buy milk #home @alex due:friday >Doing      add a card (more lines = more cards)
/kanban list                                          all lists
/kanban list doing                                    one list
/kanban list #home @alex due:overdue                  filter: #label @person due:overdue|today|week|none|<date> is:done|open|all, or words
/kanban find milk                                     search title/description
/kanban today · overdue · show 12
/kanban done 12 · undone 12 · move 12 doing · due 12 friday|none · comment 12 text
/kanban boards · board <name> · labels · help
```
A photo with the caption `/kanban <title>` becomes a card with the picture attached (stored in `/config/www/hakanban/`). German aliases (`heute`, `erledigt`, `liste`, `suche`, …) work too.

Notes:
- Only the numbers / group IDs you list are served; messages from anyone else are ignored.
- Replies go to the chat the message came from; the morning digest and due reminders go to the listed phone numbers.
- The text of an incoming message is read from the event's `content` field (older versions of the WhatsApp integration used `text`/`message`; both work).

## Installation

### Via HACS (recommended)

Hakanban is distributed as a **custom repository**:

1. Open **HACS** in Home Assistant.
2. Click the **three-dot menu** (top right) → **Custom repositories**.
3. Add the repository URL `https://github.com/miked98/hakanban`, choose category
   **Integration**, and click **Add**.
4. Find **Hakanban** in the list and click **Install**.
5. **Restart** Home Assistant.
6. Go to **Settings → Devices & Services → Add Integration**, search for **Hakanban**, and add
   it.

The **Hakanban** item now appears in your sidebar.

### Manual install

1. Copy the `custom_components/hakanban` folder into your Home Assistant `/config/custom_components`
   directory.
2. **Restart** Home Assistant.
3. Go to **Settings → Devices & Services → Add Integration** and add **Hakanban**.

---

## Using it

Open the **Hakanban** panel from the sidebar:

- **Create a board**, then add **columns** (lists) to it.
- **Add cards** to a column with the composer. Open a card to edit its **markdown
  description**, attach **labels**, set a **due date**, and leave **comments**.
- **Drag** cards within a column, between columns, and **reorder** columns by dragging their
  headers.
- **Bulk-create:** paste a multi-line block (e.g. a shopping list) into the card composer —
  each non-empty line becomes its own card, in order.
- **Filter** by label, member or due date and **search** to find cards quickly.
- Use the **⋯** menu for the background, renaming and the phone spacing override.

### Embeddable Lovelace card

Drop a board onto any dashboard with the bundled card. The card is **auto-registered by the
integration** — you do **not** need to add a Lovelace resource manually.

```yaml
type: custom:hakanban-card
board: <board_id>      # the id of the board to embed
```

---

## Home Assistant integration

This is where Hakanban earns its keep. Every column is a real HA entity, so everything that
works on a `todo` list works on your Kanban board:

- **Native To-do card** — point Home Assistant's built-in To-do List card at a column's
  `todo.*` entity.
- **Assist / voice** — "add milk to the Groceries list" adds a card to that column.
- **`todo.*` services** — `todo.add_item`, `todo.update_item`, `todo.remove_item` etc. operate
  on the same data the panel shows (no sync layer — the JSON store is the single source of
  truth).

### Entities & devices

- **One device per board** (`identifiers={("hakanban", board_id)}`, named after the board).
- **One `todo` list entity per column**, attached to its board device
  (`unique_id = "{board_id}_{column_id}"`).
- **One `calendar` entity per board** (`unique_id = "{board_id}_calendar"`), attached to its
  board device, surfacing every card with a due date as an event — point the built-in Calendar
  card at it or open the **Calendar** panel to see your dated cards.

List the column entities with `./scripts/ha states todo` and inspect one with
`./scripts/ha get todo.<board>_<column>`.

### Services (`hakanban.*`)

| Service | Fields | Description |
|---------|--------|-------------|
| `hakanban.add_card` | `board_id`, `column_id`, `title`, `description?`, `labels?`, `due?` | Create a card in a column. |
| `hakanban.move_card` | `card_id`, `to_column`, `position?` | Move a card to another column (optionally at a position). |
| `hakanban.update_card` | `card_id`, … | Update card fields (title, description, labels, due, status, …). |
| `hakanban.add_comment` | `card_id`, `text` | Add a comment to a card. |
| `hakanban.create_board` | `title` | Create a board. |
| `hakanban.create_column` | `board_id`, `title` | Create a column on a board. |

The native `todo.*` services are also available on every column entity (great for Assist and
voice).

### Bus events (for automations)

Every mutation fires a Home Assistant event you can trigger automations on:

| Event | Data |
|-------|------|
| `hakanban_card_created` | `board_id`, `column_id`, `card_id`, `title` |
| `hakanban_card_updated` | `board_id`, `card_id`, `column_id?`, `action?` |
| `hakanban_card_moved` | `board_id`, `card_id`, `from_column`, `to_column` |
| `hakanban_card_completed` | `board_id`, `card_id`, `column_id` |
| `hakanban_card_deleted` | `board_id`, `card_id` |
| `hakanban_board_changed` | `board_id`, `action` |

---

## Example automations

**Notify when a card lands in a "Done" column.** Trigger on the move event and match the
target column id:

```yaml
automation:
  - alias: "Hakanban: notify on card done"
    triggers:
      - trigger: event
        event_type: hakanban_card_moved
        event_data:
          to_column: <done_column_id>
    actions:
      - action: notify.mobile_app_<your_phone>
        data:
          title: "Kanban"
          message: "A card was moved to Done."
```

**Create a card from another automation.** When the doorbell rings, drop a card into a
"Follow up" list:

```yaml
automation:
  - alias: "Doorbell → add a Follow up card"
    triggers:
      - trigger: state
        entity_id: binary_sensor.front_doorbell
        to: "on"
    actions:
      - action: hakanban.add_card
        data:
          board_id: <board_id>
          column_id: <follow_up_column_id>
          title: "Someone rang the doorbell"
          description: "Check the Ring snapshot and follow up if needed."
```

More recipes — nightly shopping-list population, chore-complete on motion, building a column
from a script — are in **[docs/automations.md](docs/automations.md)**.

---

## Architecture

A **single JSON store** (`.storage/hakanban.json`, schema `version: 1`) is the **source of
truth** for the entire board model — boards, columns, cards, labels, comments, checklists, attachments. A central
`HakanbanData` manager owns every mutation: it persists the change, fires the relevant HA
event, pushes a live update to connected panels over the websocket, and writes state on the
affected `todo` entities.

The **`todo` entities** and the **websocket API** are thin **views** over that store — they
read and write the same data, so the native HA todo card, Assist, the `todo.*` services, the
`hakanban.*` services and the panel all stay in sync with **no sync layer**.

The full data model, websocket command schemas, event payloads and service signatures are
documented in **[docs/PROTOCOL.md](docs/PROTOCOL.md)**.

The frontend files are served by a small view with `Cache-Control: no-cache` and content-fingerprinted
imports (`assets.py`), so an update is picked up without clearing browser or app caches.

---

## Roadmap

- [x] Checklists UI
- [x] Attachments (links and WhatsApp photos)
- [x] Members (Home Assistant `person` entities)
- [x] Calendar — boards expose dated cards as a native HA `calendar` entity
- [x] WhatsApp bridge
- [ ] File upload for attachments
- [ ] Card / board templates
- [ ] Swimlanes
- [ ] In-panel calendar / table / timeline views
- [ ] Custom fields
- [ ] Butler-style automation rules (in-board "when X, do Y")
- [ ] Archived items view

---

## Troubleshooting

- **The panel looks old or is empty after an update** — restart Home Assistant once (the integration serves the new files with versioned URLs) and reload the page. In the companion app: Settings → Companion app → Troubleshooting → *Reset frontend cache*.
- **Too much / too little space at the top or bottom on a phone** — open the board menu (⋯) → *Phone spacing* and enter your own values, or clear them for automatic.
- **WhatsApp does not answer** — check that the bridge is enabled and your number is in the allow-list, that the message starts with `/kanban`, and enable debug logging for `custom_components.hakanban.whatsapp_bridge`.

---

## Development

No build step. Run the tests with plain Python:

```bash
python3 tests/test_logic.py      # store / manager
python3 tests/test_calendar.py   # calendar entity
python3 tests/test_commands.py   # WhatsApp command parser
python3 tests/test_bridge.py     # WhatsApp bridge against the real manager (HA stubbed)
```

Browser smoke tests (Chromium via Playwright; they use a mock Home Assistant, see `tests/browser/`):

```bash
python3 -m venv /tmp/pw && /tmp/pw/bin/pip install playwright aiohttp && /tmp/pw/bin/playwright install chromium
/tmp/pw/bin/python tests/browser/smoke.py        # UI flows + screenshots
/tmp/pw/bin/python tests/browser/served_check.py # module cache-busting as served by Home Assistant
```

---

## Contributing

Issues and pull requests are welcome at
[`miked98/hakanban`](https://github.com/miked98/hakanban) (this fork) and at the original
[`neilellis/hakanban`](https://github.com/neilellis/hakanban). Please open an issue to discuss
larger changes first, and keep frontend/backend changes consistent with
[docs/PROTOCOL.md](docs/PROTOCOL.md), which is the shared contract between the integration, the
websocket API and the frontend.

## License

[MIT](LICENSE) © Neil Ellis. Changes in this fork are released under the same licence.
