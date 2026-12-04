"""Pure text-command parsing and formatting for the WhatsApp bridge.

No Home Assistant imports, so it is unit-testable on its own (see tests/test_commands.py).

Message grammar
---------------
* Hakanban only reacts when it is *mentioned*: the message starts with the trigger word
  (default ``kanban``, also ``@kanban`` / ``/kanban``), so other integrations can share the same
  WhatsApp bot: ``kanban buy milk``, ``kanban done 12``, ``kanban list doing``.
* After the trigger: ``/command args`` or a bare command word (COMMANDS, English + German);
  anything else creates one card per non-empty line.
* With an empty trigger (legacy): direct chats take plain text, groups need a ``+`` prefix.
* card tokens: ``#label``  ``@person``  ``due:friday``  ``>list`` (e.g. ``Buy milk #home due:tomorrow >Today``)
"""

from __future__ import annotations

import datetime as dt
import re
from dataclasses import dataclass, field

COMMANDS: dict[str, str] = {
    "help": "help", "hilfe": "help", "?": "help", "h": "help",
    "boards": "boards", "tafeln": "boards",
    "board": "board",
    "list": "list", "liste": "list", "l": "list", "ls": "list",
    "today": "today", "heute": "today",
    "overdue": "overdue", "ueberfaellig": "overdue", "überfällig": "overdue",
    "add": "add", "neu": "add", "new": "add",
    "done": "done", "erledigt": "done", "fertig": "done", "d": "done",
    "undone": "undone", "reopen": "undone", "wieder": "undone",
    "move": "move", "mv": "move", "verschieben": "move",
    "comment": "comment", "kommentar": "comment", "c": "comment",
    "due": "due", "faellig": "due", "fällig": "due",
    "show": "show", "info": "show", "zeige": "show",
}

WEEKDAYS: dict[str, int] = {
    "mon": 0, "monday": 0, "mo": 0, "montag": 0,
    "tue": 1, "tuesday": 1, "di": 1, "dienstag": 1,
    "wed": 2, "wednesday": 2, "mi": 2, "mittwoch": 2,
    "thu": 3, "thursday": 3, "do": 3, "donnerstag": 3,
    "fri": 4, "friday": 4, "fr": 4, "freitag": 4,
    "sat": 5, "saturday": 5, "sa": 5, "samstag": 5,
    "sun": 6, "sunday": 6, "so": 6, "sonntag": 6,
}


@dataclass
class Command:
    name: str
    args: str = ""


@dataclass
class NewCard:
    title: str
    labels: list[str] = field(default_factory=list)
    people: list[str] = field(default_factory=list)
    due: str | None = None
    column: str | None = None


_TOKEN = re.compile(
    r"(?:(?<=\s)|^)(?:"
    r"(?P<label>#[\w\-äöüÄÖÜß]+)|"
    r"(?P<person>@[\w.\-äöüÄÖÜß]+)|"
    r"(?P<due>(?:due|fällig|faellig|bis):\S+)|"
    r"(?P<col>>[^\s>]+)"
    r")(?=\s|$)",
)


def parse_due(spec: str, today: dt.date) -> str | None:
    """Return an ISO date for a human date spec, or None if it is not understood."""
    s = spec.strip().lower().rstrip(".,")
    if s in ("today", "heute", "tod"):
        return today.isoformat()
    if s in ("tomorrow", "tmr", "morgen"):
        return (today + dt.timedelta(days=1)).isoformat()
    if s in ("übermorgen", "uebermorgen"):
        return (today + dt.timedelta(days=2)).isoformat()
    m = re.fullmatch(r"\+(\d{1,3})([dw]?)", s)
    if m:
        n = int(m.group(1)) * (7 if m.group(2) == "w" else 1)
        return (today + dt.timedelta(days=n)).isoformat()
    if s in WEEKDAYS:
        delta = (WEEKDAYS[s] - today.weekday()) % 7 or 7
        return (today + dt.timedelta(days=delta)).isoformat()
    m = re.fullmatch(r"(\d{4})-(\d{2})-(\d{2})", s)
    if m:
        try:
            return dt.date(int(m[1]), int(m[2]), int(m[3])).isoformat()
        except ValueError:
            return None
    m = re.fullmatch(r"(\d{1,2})\.(\d{1,2})\.?(?:(\d{2}|\d{4}))?", s)
    if m:
        year = int(m[3]) if m[3] else today.year
        year += 2000 if year < 100 else 0
        try:
            date = dt.date(year, int(m[2]), int(m[1]))
        except ValueError:
            return None
        if not m[3] and date < today:
            date = date.replace(year=year + 1)
        return date.isoformat()
    return None


def parse_card_line(line: str, today: dt.date) -> NewCard | None:
    card = NewCard(title="")

    def take(m: re.Match) -> str:
        if m.group("label"):
            card.labels.append(m.group("label")[1:])
        elif m.group("person"):
            card.people.append(m.group("person")[1:])
        elif m.group("due"):
            due = parse_due(m.group("due").split(":", 1)[1], today)
            if due:
                card.due = due
            else:
                return m.group(0)  # not a date: keep it in the title
        elif m.group("col"):
            card.column = m.group("col")[1:]
        return ""

    title = _TOKEN.sub(take, line.strip())
    card.title = re.sub(r"\s+", " ", title).strip()
    return card if card.title else None


# Words that count as a command without a leading slash (after the trigger). Short or
# ambiguous aliases ("d", "c", "l", "new", "add") need the slash form.
BARE_COMMANDS = {
    "help", "hilfe", "boards", "tafeln", "board", "list", "liste", "today", "heute",
    "overdue", "done", "erledigt", "fertig", "undone", "reopen", "move", "verschieben",
    "comment", "kommentar", "due", "show", "zeige",
}
_NEEDS_NUMBER = {"done", "erledigt", "fertig", "undone", "reopen", "move", "verschieben", "comment", "kommentar", "due", "show", "zeige"}


def strip_trigger(text: str, trigger: str) -> str | None:
    """Return the text after a leading trigger word, or None if the message does not mention it."""
    if not trigger:
        return None
    m = re.match(rf"^\s*[@/!]?{re.escape(trigger.strip().lstrip('@/!'))}(?![\w])[\s:,\-]*", text or "", re.I)
    return text[m.end():] if m else None


def _slash_command(text: str) -> Command:
    head, _, rest = text[1:].partition(" ")
    name = COMMANDS.get(head.strip().lower())
    return Command(name or "unknown", rest.strip() if name else head)


def parse(
    text: str,
    today: dt.date,
    in_group: bool = False,
    trigger: str = "",
    require_trigger: bool = True,
    group_prefix: str = "+",
) -> Command | list[NewCard] | None:
    """Parse one incoming message. Returns a Command, a list of NewCard, or None to ignore."""
    text = (text or "").strip()
    if not text:
        return None
    rest = strip_trigger(text, trigger)
    if rest is not None:
        rest = rest.strip()
        if not rest:
            return Command("help")
        if rest[0] in "/!":
            return _slash_command(rest)
        word, _, args = rest.partition(" ")
        word_l = word.lower()
        if word_l in BARE_COMMANDS and "\n" not in word:
            if word_l not in _NEEDS_NUMBER or re.match(r"\s*#?\d+\b", args):
                return Command(COMMANDS[word_l], args.strip())
        lines = [ln for ln in rest.splitlines() if ln.strip()]
    elif trigger and require_trigger:
        return None  # not addressed to Hakanban
    elif text[0] in "/!":
        return _slash_command(text)
    else:
        lines = [ln for ln in text.splitlines() if ln.strip()]
        if in_group:
            lines = [ln.strip()[len(group_prefix):] for ln in lines if ln.strip().startswith(group_prefix)]
    cards = [c for c in (parse_card_line(ln, today) for ln in lines) if c]
    return cards or None


def split_number(args: str) -> tuple[int | None, str]:
    """'12 doing' / '#12 doing' -> (12, 'doing')."""
    m = re.match(r"\s*#?(\d+)\s*(.*)$", args, re.S)
    return (int(m[1]), m[2].strip()) if m else (None, args.strip())


def match_name(query: str, names: dict[str, str]) -> str | None:
    """Find an id by (case-insensitive) exact, prefix, then substring match on its name."""
    q = query.strip().lower()
    if not q:
        return None
    for test in (lambda n: n == q, lambda n: n.startswith(q), lambda n: q in n):
        hits = [i for i, n in names.items() if test(n.lower())]
        if len(hits) == 1:
            return hits[0]
        if len(hits) > 1:
            return None
    return None


# ----------------------------------------------------------------------- formatting
STRINGS = {
    "en": {
        "help": (
            "*Hakanban* 📋\n"
            "Start a message with *{t}* to talk to the board:\n"
            "• {t} Buy milk #home @mike due:tomorrow >Doing\n"
            "• {t} list [list] · {t} today · {t} overdue\n"
            "• {t} done 12 · {t} move 12 doing\n"
            "• {t} due 12 friday (or none)\n"
            "• {t} comment 12 text · {t} show 12\n"
            "• {t} boards · {t} board name · {t} help\n"
            "Several lines = several cards. Everything not starting with *{t}* is ignored."
        ),
        "added": "✅ Added #{n} *{title}* → {column}",
        "added_many": "✅ Added {count} cards → {column}",
        "no_board": "No board found. Create one in Hakanban first.",
        "no_column": "List “{name}” not found. Lists: {lists}",
        "no_card": "Card #{n} not found.",
        "done": "✅ Done: #{n} *{title}*",
        "undone": "↩️ Reopened: #{n} *{title}*",
        "moved": "➡️ Moved #{n} *{title}* → {column}",
        "commented": "💬 Comment added to #{n}.",
        "due_set": "📅 #{n} *{title}* is due {due}",
        "due_cleared": "📅 Due date removed from #{n}.",
        "bad_date": "I didn't understand that date. Try: today, tomorrow, friday, +3d, 24.12.",
        "usage": "Usage: {t} {usage}",
        "unknown": "Unknown command “{name}”. Send: {t} help",
        "empty": "Nothing here 🎉",
        "today_title": "*Today* ({board})",
        "overdue_title": "⚠️ Overdue",
        "board_now": "Board: *{title}*",
        "no_such_board": "Board “{name}” not found. Boards: {boards}",
        "boards": "*Boards*\n{lines}",
        "unknown_label": "(unknown label: {labels})",
        "unknown_person": "(unknown person: {people})",
        "digest_title": "☀️ *Good morning!* {board}",
        "due_soon": "⏰ *{title}* (#{n}) is due {when}",
        "photo_added": "📷 Photo saved on card #{n} *{title}*",
        "photo_failed": "I could not download that photo, but I created card #{n}.",
        "show": "*#{n} {title}*\nList: {column}{extra}",
        "not_allowed": "",
        "count_cards": "{count} cards",
    },
    "de": {
        "help": (
            "*Hakanban* 📋\n"
            "Beginne eine Nachricht mit *{t}*, um das Board zu steuern:\n"
            "• {t} Milch kaufen #haushalt @mike due:morgen >Heute\n"
            "• {t} liste [Liste] · {t} heute · {t} overdue\n"
            "• {t} erledigt 12 · {t} move 12 doing\n"
            "• {t} due 12 freitag (oder none)\n"
            "• {t} kommentar 12 Text · {t} zeige 12\n"
            "• {t} boards · {t} board Name · {t} hilfe\n"
            "Mehrere Zeilen = mehrere Karten. Alles ohne *{t}* am Anfang wird ignoriert."
        ),
        "added": "✅ Karte #{n} *{title}* → {column}",
        "added_many": "✅ {count} Karten angelegt → {column}",
        "no_board": "Kein Board gefunden. Lege zuerst eins in Hakanban an.",
        "no_column": "Liste „{name}“ nicht gefunden. Listen: {lists}",
        "no_card": "Karte #{n} nicht gefunden.",
        "done": "✅ Erledigt: #{n} *{title}*",
        "undone": "↩️ Wieder geöffnet: #{n} *{title}*",
        "moved": "➡️ #{n} *{title}* → {column}",
        "commented": "💬 Kommentar zu #{n} hinzugefügt.",
        "due_set": "📅 #{n} *{title}* ist fällig am {due}",
        "due_cleared": "📅 Fälligkeit von #{n} entfernt.",
        "bad_date": "Das Datum habe ich nicht verstanden. Versuch: heute, morgen, freitag, +3d, 24.12.",
        "usage": "Verwendung: {t} {usage}",
        "unknown": "Unbekannter Befehl „{name}“. Sende: {t} hilfe",
        "empty": "Nichts da 🎉",
        "today_title": "*Heute* ({board})",
        "overdue_title": "⚠️ Überfällig",
        "board_now": "Board: *{title}*",
        "no_such_board": "Board „{name}“ nicht gefunden. Boards: {boards}",
        "boards": "*Boards*\n{lines}",
        "unknown_label": "(unbekanntes Label: {labels})",
        "unknown_person": "(unbekannte Person: {people})",
        "digest_title": "☀️ *Guten Morgen!* {board}",
        "due_soon": "⏰ *{title}* (#{n}) ist fällig {when}",
        "photo_added": "📷 Foto an Karte #{n} *{title}* gespeichert",
        "photo_failed": "Das Foto konnte ich nicht laden, aber Karte #{n} ist angelegt.",
        "show": "*#{n} {title}*\nListe: {column}{extra}",
        "not_allowed": "",
        "count_cards": "{count} Karten",
    },
}


def tr(lang: str, key: str, **kw) -> str:
    table = STRINGS.get(lang[:2] if lang else "en", STRINGS["en"])
    return table.get(key, STRINGS["en"].get(key, key)).format(**kw)


def card_line(card: dict, today: dt.date | None = None) -> str:
    due = ""
    if card.get("due"):
        d = str(card["due"])
        due = f" 📅 {d[8:10]}.{d[5:7]}." + (f" {d[11:16]}" if "T" in d else "")
    mark = "✅" if card.get("status") == "completed" else "▫️"
    return f"{mark} #{card['number']} {card['title']}{due}"


def is_due_today_or_overdue(card: dict, today: dt.date) -> str | None:
    """Return 'today' / 'overdue' for open cards with a due date, else None."""
    if card.get("status") == "completed" or card.get("due_complete") or card.get("archived") or not card.get("due"):
        return None
    try:
        d = dt.date.fromisoformat(str(card["due"])[:10])
    except ValueError:
        return None
    if d < today:
        return "overdue"
    return "today" if d == today else None
