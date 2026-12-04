"""WhatsApp bridge: control Hakanban from WhatsApp and get notifications back.

Glue between the ``whatsapp`` custom integration (events + ``whatsapp.send_message``) and
``HakanbanData``. Parsing lives in ``commands.py`` (pure, unit tested). Disabled by default;
enable it in the Hakanban integration options. Only chats on the allow-list are served.
"""

from __future__ import annotations

import datetime as dt
import logging
import mimetypes
import os
import re
import uuid
from typing import Any

from homeassistant.config_entries import ConfigEntry
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.helpers.event import async_track_time_change, async_track_time_interval
from homeassistant.util import dt as dt_util

from . import commands as cmd
from .data import HakanbanData, HakanbanError

_LOGGER = logging.getLogger(__name__)

EVENT_MESSAGE_RECEIVED = "whatsapp_message_received"

CONF_ENABLED = "whatsapp_enabled"
CONF_ACCOUNT = "whatsapp_account"
CONF_ALLOWED = "whatsapp_allowed"
CONF_BOARD = "whatsapp_board"
CONF_COLUMN = "whatsapp_column"
CONF_DIGEST = "whatsapp_digest_time"
CONF_REMINDERS = "whatsapp_reminders"
CONF_REMINDER_MIN = "whatsapp_reminder_minutes"
CONF_TRIGGER = "whatsapp_trigger"
CONF_DIRECT_PLAIN = "whatsapp_direct_without_trigger"
DEFAULT_TRIGGER = "kanban"

MEDIA_DIR = "www/hakanban"
MEDIA_URL = "/local/hakanban"
MAX_MEDIA_BYTES = 15 * 1024 * 1024


def _digits(value: Any) -> str:
    return re.sub(r"\D", "", str(value or ""))


def _split_allowed(raw: str) -> tuple[set[str], set[str]]:
    """Return (phone-number digit strings, group JIDs) from a comma/space separated list."""
    numbers: set[str] = set()
    groups: set[str] = set()
    for item in re.split(r"[,;\n]+", raw or ""):
        item = item.strip()
        if not item:
            continue
        if "@g.us" in item:
            groups.add(item)
        elif _digits(item):
            numbers.add(_digits(item))
    return numbers, groups


class WhatsAppBridge:
    """Receives WhatsApp messages as commands/cards and sends digests + reminders."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, manager: HakanbanData) -> None:
        self.hass = hass
        self.entry = entry
        self.manager = manager
        self._unsubs: list[Any] = []
        self._chat_board: dict[str, str] = {}

    # ----------------------------------------------------------------- options
    def _opt(self, key: str, default: Any = None) -> Any:
        return self.entry.options.get(key, default)

    @property
    def enabled(self) -> bool:
        return bool(self._opt(CONF_ENABLED, False))

    @property
    def trigger(self) -> str:
        """Mention word (default "kanban"); empty = legacy mode without a trigger."""
        return str(self._opt(CONF_TRIGGER, DEFAULT_TRIGGER) or "").strip().lstrip("@/!")

    def _require_trigger(self, is_group: bool) -> bool:
        return is_group or not self._opt(CONF_DIRECT_PLAIN, False)

    @property
    def lang(self) -> str:
        return (self.hass.config.language or "en")[:2]

    # --------------------------------------------------------------- lifecycle
    @callback
    def async_start(self) -> None:
        self.async_stop()
        if not self.enabled:
            return
        numbers, groups = _split_allowed(self._opt(CONF_ALLOWED, ""))
        if not numbers and not groups:
            _LOGGER.warning("WhatsApp bridge enabled but the allow-list is empty; ignoring all messages")
        self._unsubs.append(self.hass.bus.async_listen(EVENT_MESSAGE_RECEIVED, self._on_event))

        digest = str(self._opt(CONF_DIGEST, "") or "").strip()
        m = re.fullmatch(r"(\d{1,2}):(\d{2})(?::\d{2})?", digest)
        if m:
            self._unsubs.append(
                async_track_time_change(self.hass, self._on_digest, hour=int(m[1]), minute=int(m[2]), second=0)
            )
        if self._opt(CONF_REMINDERS, True):
            self._unsubs.append(
                async_track_time_interval(self.hass, self._on_reminder_tick, dt.timedelta(minutes=5))
            )
        _LOGGER.info("Hakanban WhatsApp bridge started (%d number(s), %d group(s))", len(numbers), len(groups))

    @callback
    def async_stop(self) -> None:
        for unsub in self._unsubs:
            unsub()
        self._unsubs.clear()

    # ------------------------------------------------------------------ inbound
    @callback
    def _on_event(self, event: Event) -> None:
        self.hass.async_create_task(self._handle(dict(event.data)))

    def _chat(self, data: dict[str, Any]) -> tuple[bool, str, str]:
        """Return (is_group, reply_target, chat_key)."""
        raw_key = (data.get("raw") or {}).get("key", {}) if isinstance(data.get("raw"), dict) else {}
        remote = str(raw_key.get("remoteJid") or data.get("from") or "")
        sender = _digits(data.get("sender_number") or data.get("person_number") or data.get("sender"))
        if "@g.us" in remote or data.get("is_group"):
            group = remote if "@g.us" in remote else str(data.get("group_id") or remote)
            return True, group, group
        return False, sender, sender

    def _is_allowed(self, is_group: bool, chat_key: str, sender: str) -> bool:
        numbers, groups = _split_allowed(self._opt(CONF_ALLOWED, ""))
        if is_group:
            return chat_key in groups
        return bool(sender) and any(sender.endswith(n) or n.endswith(sender) for n in numbers)

    async def _handle(self, data: dict[str, Any]) -> None:
        try:
            if data.get("from_me"):
                return
            is_group, target, chat_key = self._chat(data)
            sender = _digits(data.get("sender_number") or data.get("person_number") or data.get("sender"))
            if not self._is_allowed(is_group, chat_key, sender):
                _LOGGER.debug("Ignoring WhatsApp message from a chat that is not on the allow-list")
                return
            if not str(data.get("content") or data.get("text") or data.get("message") or data.get("caption") or "").strip() and not data.get("media_url"):
                return

            msg_id = str(data.get("id") or data.get("message_id") or "") or None
            # The whatsapp integration puts the message text in "content" (older versions: "text"/"message").
            text = str(data.get("content") or data.get("text") or data.get("message") or data.get("caption") or "")
            media_url = data.get("media_url")
            mime = str(data.get("media_mimetype") or data.get("mimetype") or data.get("mime_type") or "")
            kind = str(data.get("media_type") or data.get("type") or "").lower()
            today = dt_util.now().date()
            _LOGGER.debug("WhatsApp event: group=%s allowed=%s media=%s", is_group, self._is_allowed(is_group, chat_key, sender), bool(media_url))

            if media_url and (kind in ("image", "imagemessage", "photo") or mime.startswith("image/")):
                reply = await self._handle_photo(data, media_url, str(data.get("caption") or text), today, is_group)
            else:
                parsed = cmd.parse(
                    text, today, in_group=is_group, trigger=self.trigger,
                    require_trigger=self._require_trigger(is_group),
                )
                if parsed is None:
                    return
                reply = await self._execute(parsed, chat_key, data, today)
            if reply:
                await self._send(target, reply, quote=msg_id)
                await self._react(target, msg_id, "✅", reply)
        except Exception:  # noqa: BLE001 - never let a bad message break the event loop task
            _LOGGER.exception("Error handling WhatsApp message")

    # ------------------------------------------------------------------ helpers
    def _t(self, key: str, **kw: Any) -> str:
        return cmd.tr(self.lang, key, t=self.trigger or "/", **kw)

    def _board(self, chat_key: str | None = None) -> dict[str, Any] | None:
        boards = {bid: b for bid, b in self.manager.boards.items() if not b.get("archived")}
        if chat_key and self._chat_board.get(chat_key) in boards:
            return boards[self._chat_board[chat_key]]
        want = str(self._opt(CONF_BOARD, "") or "").strip().lower()
        if want:
            for b in boards.values():
                if b["title"].lower() == want:
                    return b
        return next(iter(boards.values()), None)

    @staticmethod
    def _columns(board: dict[str, Any]) -> list[dict[str, Any]]:
        return sorted((c for c in board["columns"] if not c.get("archived")), key=lambda c: c.get("order", 0))

    def _find_column(self, board: dict[str, Any], name: str | None) -> dict[str, Any] | None:
        cols = self._columns(board)
        if not cols:
            return None
        name = (name or "").strip() or str(self._opt(CONF_COLUMN, "") or "").strip()
        if not name:
            return cols[0]
        cid = cmd.match_name(name, {c["id"]: c["title"] for c in cols})
        return next((c for c in cols if c["id"] == cid), None)

    def _find_card(self, board: dict[str, Any], number: int | None) -> dict[str, Any] | None:
        if number is None:
            return None
        return next((c for c in self.manager.cards_in_board(board["id"]) if c["number"] == number), None)

    def _people(self) -> dict[str, str]:
        return {
            s.entity_id: s.attributes.get("friendly_name") or s.entity_id.split(".", 1)[1]
            for s in self.hass.states.async_all("person")
        }

    # ----------------------------------------------------------------- commands
    async def _execute(self, parsed: Any, chat_key: str, data: dict[str, Any], today: dt.date) -> str:
        board = self._board(chat_key)
        if isinstance(parsed, list):
            return self._add_cards(board, parsed)
        name, args = parsed.name, parsed.args
        if name == "help":
            return self._t("help")
        if name == "unknown":
            return self._t("unknown", name=f"/{args}")
        if name == "boards":
            lines = "\n".join(f"• {b['title']}" for b in self.manager.boards.values() if not b.get("archived"))
            return self._t("boards", lines=lines or "–")
        if name == "board":
            names = {bid: b["title"] for bid, b in self.manager.boards.items() if not b.get("archived")}
            bid = cmd.match_name(args, names)
            if not bid:
                return self._t("no_such_board", name=args, boards=", ".join(names.values()) or "–")
            self._chat_board[chat_key] = bid
            return self._t("board_now", title=names[bid])
        if board is None:
            return self._t("no_board")

        try:
            if name == "add":
                cards = [c for c in (cmd.parse_card_line(ln, today) for ln in args.splitlines()) if c]
                return self._add_cards(board, cards) if cards else self._t("usage", usage="add Buy milk #home due:friday")
            if name == "labels":
                return self._labels(board)
            if name in ("list", "find"):
                return self._list(board, args, today, search=name == "find")
            if name in ("today", "overdue"):
                return self._today(board, today, only_overdue=name == "overdue")
            number, rest = cmd.split_number(args)
            card = self._find_card(board, number)
            if name in ("done", "undone", "move", "comment", "due", "show") and number is None:
                return self._t("usage", usage=f"{name} 12")
            if card is None:
                return self._t("no_card", n=number)
            return self._card_command(name, board, card, rest, data, today)
        except HakanbanError as err:
            return f"⚠️ {err}"

    def _card_command(self, name: str, board: dict, card: dict, rest: str, data: dict, today: dt.date) -> str:
        n, title = card["number"], card["title"]
        if name in ("done", "undone"):
            done = name == "done"
            self.manager.update_card(
                card["id"], status="completed" if done else "needs_action", due_complete=done
            )
            return self._t("done" if done else "undone", n=n, title=title)
        if name == "move":
            col = self._find_column(board, rest)
            if not rest or col is None:
                cols = ", ".join(c["title"] for c in self._columns(board))
                return self._t("no_column", name=rest, lists=cols)
            self.manager.move_card(card["id"], col["id"])
            return self._t("moved", n=n, title=title, column=col["title"])
        if name == "comment":
            if not rest:
                return self._t("usage", usage="comment 12 text")
            who = str(data.get("sender_name") or data.get("push_name") or data.get("name") or "").strip()
            author = f"WhatsApp · {who or _digits(data.get('sender_number'))[-4:]}"
            self.manager.add_comment(card["id"], rest, author=author)
            return self._t("commented", n=n)
        if name == "due":
            if rest.lower() in ("none", "off", "-", "clear", "weg", "aus"):
                self.manager.update_card(card["id"], due=None, due_complete=False)
                return self._t("due_cleared", n=n)
            due = cmd.parse_due(rest, today)
            if not due:
                return self._t("bad_date")
            self.manager.update_card(card["id"], due=due)
            return self._t("due_set", n=n, title=title, due=f"{due[8:10]}.{due[5:7]}.{due[:4]}")
        if name == "show":
            col = next((c for c in board["columns"] if c["id"] == card["column_id"]), {"title": ""})
            extra = ""
            if card.get("due"):
                extra += f"\n📅 {card['due']}"
            if card.get("description"):
                extra += f"\n{card['description'][:300]}"
            checks = [i for cl in card.get("checklists", []) for i in cl["items"]]
            if checks:
                extra += f"\n☑️ {sum(1 for i in checks if i['done'])}/{len(checks)}"
            return self._t("show", n=n, title=title, column=col["title"], extra=extra)
        return self._t("unknown", name=name)

    def _add_cards(self, board: dict | None, cards: list[cmd.NewCard]) -> str:
        if board is None:
            return self._t("no_board")
        labels = {l["id"]: l["name"] for l in board.get("label_defs", []) if l.get("name")}
        people = self._people()
        out: list[str] = []
        notes: list[str] = []
        col_title = ""
        for nc in cards:
            col = self._find_column(board, nc.column)
            if col is None:
                cols = ", ".join(c["title"] for c in self._columns(board))
                return self._t("no_column", name=nc.column, lists=cols)
            label_ids, unknown = [], []
            for name in nc.labels:
                lid = cmd.match_name(name, labels)
                (label_ids if lid else unknown).append(lid or name)
            assignees, unknown_p = [], []
            for name in nc.people:
                pid = cmd.match_name(name, people)
                (assignees if pid else unknown_p).append(pid or name)
            card = self.manager.create_card(
                board["id"], col["id"], nc.title, labels=label_ids, due=nc.due
            )
            if assignees:
                self.manager.update_card(card["id"], assignees=assignees)
            out.append(self._t("added", n=card["number"], title=card["title"], column=col["title"]))
            col_title = col["title"]
            if unknown:
                notes.append(self._t("unknown_label", labels=", ".join(unknown)))
            if unknown_p:
                notes.append(self._t("unknown_person", people=", ".join(unknown_p)))
        if len(out) > 3:
            return self._t("added_many", count=len(out), column=col_title)
        return "\n".join(out + notes)

    def _labels(self, board: dict) -> str:
        labels = ", ".join(f"#{l['name']}" for l in board.get("label_defs", []) if l.get("name")) or "–"
        people = ", ".join(f"@{n.split()[0].lower()}" for n in self._people().values()) or "–"
        return self._t("labels", labels=labels, people=people)

    def _list(self, board: dict, args: str, today: dt.date, search: bool = False) -> str:
        cols = self._columns(board)
        q = cmd.parse_list_args(args, today)
        col_names = {c["id"]: c["title"] for c in cols}

        # Free text is a list name first ("list doing"), otherwise a search ("list milk").
        column = None
        text = q.text
        if text and not search:
            cid = cmd.match_name(text, col_names)
            if cid:
                column, text = next(c for c in cols if c["id"] == cid), ""

        if not q.filtered and not text and not search:
            return self._list_overview(board, cols, column)

        labels = {l["id"]: l["name"] for l in board.get("label_defs", []) if l.get("name")}
        label_ids, bad_labels = [], []
        for name in q.labels:
            lid = cmd.match_name(name, labels)
            (label_ids if lid else bad_labels).append(lid or f"#{name}")
        people = self._people()
        first_names = {pid: n.split()[0] for pid, n in people.items()}
        person_ids, bad_people = [], []
        for name in q.people:
            pid = cmd.match_name(name, first_names) or cmd.match_name(name, people)
            (person_ids if pid else bad_people).append(pid or f"@{name}")
        if bad_labels or bad_people:
            return self._t("unknown_filter", kind="label/person", names=", ".join(bad_labels + bad_people))

        status = q.status or ("all" if search or column else "open")
        parts: list[str] = []
        total = 0
        for col in ([column] if column else cols):
            lines = []
            for c in self.manager.cards_in_column(col["id"]):
                done = c.get("status") == "completed"
                if (status == "open" and done) or (status == "done" and not done):
                    continue
                if label_ids and not set(label_ids) & set(c.get("labels", [])):
                    continue
                if person_ids and not set(person_ids) & set(c.get("assignees", [])):
                    continue
                if q.due and not cmd.due_matches(c, q.due, today):
                    continue
                if text and not cmd.text_matches(c, text):
                    continue
                lines.append(cmd.card_line(c))
            if lines:
                total += len(lines)
                shown = lines[:20]
                more = f"\n… +{len(lines) - 20}" if len(lines) > 20 else ""
                parts.append(self._t("list_header", title=col["title"], count=len(lines)) + "\n" + "\n".join(shown) + more)
        return "\n\n".join(parts) if parts else self._t("no_results")

    def _list_overview(self, board: dict, cols: list[dict], column: dict | None) -> str:
        if column:
            cards = self.manager.cards_in_column(column["id"])
            body = "\n".join(cmd.card_line(c) for c in cards[:40]) or self._t("empty")
            return f"*{column['title']}*\n{body}"
        parts = []
        for col in cols:
            cards = self.manager.cards_in_column(col["id"])
            lines = "\n".join(cmd.card_line(c) for c in cards[:15])
            more = f"\n… +{len(cards) - 15}" if len(cards) > 15 else ""
            parts.append(f"*{col['title']}* ({len(cards)})" + (f"\n{lines}{more}" if lines else ""))
        return "\n\n".join(parts) or self._t("empty")

    def _today_lines(self, board: dict, today: dt.date) -> tuple[list[str], list[str]]:
        due_today, overdue = [], []
        for c in self.manager.cards_in_board(board["id"]):
            bucket = cmd.is_due_today_or_overdue(c, today)
            if bucket == "today":
                due_today.append(cmd.card_line(c))
            elif bucket == "overdue":
                overdue.append(cmd.card_line(c))
        return due_today, overdue

    def _today(self, board: dict, today: dt.date, only_overdue: bool = False) -> str:
        due_today, overdue = self._today_lines(board, today)
        parts = []
        if due_today and not only_overdue:
            parts.append(self._t("today_title", board=board["title"]) + "\n" + "\n".join(due_today))
        if overdue:
            parts.append(self._t("overdue_title") + "\n" + "\n".join(overdue))
        return "\n\n".join(parts) or self._t("empty")

    # ------------------------------------------------------------------- photos
    async def _handle_photo(self, data: dict, url: str, caption: str, today: dt.date, is_group: bool) -> str | None:
        rest = cmd.strip_trigger(caption, self.trigger)
        if rest is None:
            if self.trigger and self._require_trigger(is_group):
                return None  # photo not addressed to Hakanban
            rest = caption.strip().lstrip("+") if is_group else caption
        board = self._board()
        if board is None:
            return self._t("no_board")
        nc = cmd.parse_card_line(rest.strip(), today) or cmd.NewCard(title="📷 Photo")
        col = self._find_column(board, nc.column)
        if col is None:
            return self._t("no_column", name=nc.column, lists=", ".join(c["title"] for c in self._columns(board)))
        card = self.manager.create_card(board["id"], col["id"], nc.title, due=nc.due)
        try:
            local_url, mime = await self._download(url, data.get("media_mimetype") or data.get("mimetype") or data.get("mime_type"))
        except Exception:  # noqa: BLE001
            _LOGGER.warning("Could not download WhatsApp media for card %s", card["number"], exc_info=True)
            return self._t("photo_failed", n=card["number"])
        self.manager.add_attachment(card["id"], os.path.basename(local_url), local_url, mime)
        self.manager.update_card(card["id"], cover=local_url)
        return self._t("photo_added", n=card["number"], title=card["title"])

    async def _download(self, url: str, mime: str | None) -> tuple[str, str | None]:
        session = async_get_clientsession(self.hass)
        async with session.get(url) as resp:
            resp.raise_for_status()
            mime = mime or resp.headers.get("Content-Type", "").split(";")[0] or "image/jpeg"
            body = await resp.content.read(MAX_MEDIA_BYTES + 1)
        if len(body) > MAX_MEDIA_BYTES:
            raise ValueError("media too large")
        ext = mimetypes.guess_extension(mime) or ".jpg"
        if ext == ".jpe":
            ext = ".jpg"
        name = f"{uuid.uuid4().hex}{ext}"
        folder = self.hass.config.path(MEDIA_DIR)

        def _write() -> None:
            os.makedirs(folder, exist_ok=True)
            with open(os.path.join(folder, name), "wb") as fh:
                fh.write(body)

        await self.hass.async_add_executor_job(_write)
        return f"{MEDIA_URL}/{name}", mime

    # ----------------------------------------------------------------- outbound
    def _notify_targets(self) -> list[str]:
        raw = [x.strip() for x in re.split(r"[,;\n]+", str(self._opt(CONF_ALLOWED, "") or ""))]
        return [x for x in raw if x and "@g.us" not in x]

    async def _send(self, target: str, message: str, quote: str | None = None) -> None:
        payload: dict[str, Any] = {"target": target, "message": message}
        if account := str(self._opt(CONF_ACCOUNT, "") or "").strip():
            payload["account"] = account
        if quote:
            payload["quote"] = quote
        try:
            await self.hass.services.async_call("whatsapp", "send_message", payload, blocking=False)
        except Exception:  # noqa: BLE001
            _LOGGER.warning("Could not send WhatsApp message", exc_info=True)

    async def _react(self, target: str, msg_id: str | None, emoji: str, reply: str) -> None:
        if not msg_id or not reply.startswith(("✅", "➡️", "💬", "📅", "📷", "↩️")):
            return
        payload: dict[str, Any] = {"target": target, "message_id": msg_id, "reaction": emoji}
        if account := str(self._opt(CONF_ACCOUNT, "") or "").strip():
            payload["account"] = account
        try:
            await self.hass.services.async_call("whatsapp", "send_reaction", payload, blocking=False)
        except Exception:  # noqa: BLE001
            _LOGGER.debug("Could not send WhatsApp reaction", exc_info=True)

    async def _on_digest(self, _now: dt.datetime) -> None:
        board = self._board()
        if board is None:
            return
        due_today, overdue = self._today_lines(board, dt_util.now().date())
        if not due_today and not overdue:
            return
        parts = [self._t("digest_title", board=board["title"])]
        if due_today:
            parts.append("\n".join(due_today))
        if overdue:
            parts.append(self._t("overdue_title") + "\n" + "\n".join(overdue))
        message = "\n\n".join(parts)
        for target in self._notify_targets():
            await self._send(target, message)

    async def _on_reminder_tick(self, _now: dt.datetime) -> None:
        lead = dt.timedelta(minutes=int(self._opt(CONF_REMINDER_MIN, 60) or 0))
        now = dt_util.now()
        for board in self.manager.boards.values():
            if board.get("archived"):
                continue
            for card in self.manager.cards_in_board(board["id"]):
                due = card.get("due")
                if (
                    not due or "T" not in str(due) or card.get("status") == "completed"
                    or card.get("due_complete") or card.get("reminded") == due
                ):
                    continue
                when = dt_util.parse_datetime(str(due))
                if when is None:
                    continue
                if when.tzinfo is None:
                    when = when.replace(tzinfo=dt_util.DEFAULT_TIME_ZONE)
                if when - lead <= now < when + dt.timedelta(hours=2):
                    self.manager.mark_reminded(card["id"], due)
                    msg = self._t("due_soon", title=card["title"], n=card["number"], when=when.astimezone(dt_util.DEFAULT_TIME_ZONE).strftime("%H:%M"))
                    for target in self._notify_targets():
                        await self._send(target, msg)
