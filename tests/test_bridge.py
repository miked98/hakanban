"""Tests for the WhatsApp bridge against the real HakanbanData (Home Assistant stubbed).

Run:  python3 tests/test_bridge.py
"""
import asyncio
import datetime
import os
import sys
import types

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import test_logic as T  # noqa: E402  (reuses the HA stubs + fakes)

RESULTS = T.RESULTS
check = T.check


def stub_more():
    T._stub_homeassistant()
    dt = sys.modules["homeassistant.util.dt"]
    dt.now = lambda: datetime.datetime(2026, 12, 4, 8, 0, 0, tzinfo=datetime.timezone.utc)
    dt.parse_datetime = lambda s: datetime.datetime.fromisoformat(s)

    ce = types.ModuleType("homeassistant.config_entries")
    ce.ConfigEntry = type("ConfigEntry", (), {})
    sys.modules["homeassistant.config_entries"] = ce
    core = sys.modules["homeassistant.core"]
    core.Event = type("Event", (), {})
    ah = types.ModuleType("homeassistant.helpers.aiohttp_client")
    ah.async_get_clientsession = lambda hass: None
    sys.modules["homeassistant.helpers.aiohttp_client"] = ah
    ev = types.ModuleType("homeassistant.helpers.event")
    ev.async_track_time_change = lambda *a, **k: (lambda: None)
    ev.async_track_time_interval = lambda *a, **k: (lambda: None)
    sys.modules["homeassistant.helpers.event"] = ev


class State:
    def __init__(self, entity_id, name):
        self.entity_id, self.attributes = entity_id, {"friendly_name": name}


class Hass(T.FakeHass):
    def __init__(self):
        super().__init__()
        self.sent = []
        self.config = types.SimpleNamespace(language="en", path=lambda p: "/tmp/" + p)
        self.states = types.SimpleNamespace(async_all=lambda domain: [State("person.mike", "Mike")])
        outer = self

        class Services:
            async def async_call(self, domain, service, data, blocking=False):
                outer.sent.append((service, data))

        self.services = Services()


def run():
    stub_more()
    pkg = types.ModuleType("hkpkg")
    pkg.__path__ = [T.PKG_DIR]
    sys.modules["hkpkg"] = pkg
    T._load_module("hkpkg", "const")
    T._load_module("hkpkg", "store")
    T._load_module("hkpkg", "commands")
    data = T._load_module("hkpkg", "data")
    bridge_mod = T._load_module("hkpkg", "whatsapp_bridge")

    hass = Hass()
    mgr = data.HakanbanData(hass, T.FakeStore())
    board = mgr.create_board("Family", seed=True)
    bid = board["id"]
    label = mgr.create_label(bid, "Home", "#4bce97")
    entry = types.SimpleNamespace(options={
        "whatsapp_enabled": True, "whatsapp_allowed": "+49 170 0000001, 12345@g.us",
    })
    br = bridge_mod.WhatsAppBridge(hass, entry, mgr)

    def say(text, sender="491700000001", group=None, raw=False, **extra):
        hass.sent.clear()
        if not raw:
            text = "kanban " + text
        ev = {"content": text, "sender_number": sender, "id": "m1", **extra}
        if group:
            ev["raw"] = {"key": {"remoteJid": group}}
        asyncio.run(br._handle(ev))
        return [d for s, d in hass.sent if s == "send_message"]

    for other in ("hello there", "/help", "done 1", "weather today?"):
        check(f"ignores message not addressed to kanban: {other!r}", say(other, raw=True) == [] and not mgr.cards_in_board(bid))

    hass.sent.clear()
    asyncio.run(br._handle({"text": "kanban legacy text field", "sender_number": "491700000001", "id": "z"}))
    check("legacy 'text' field still understood", any("legacy text field" in c["title"] for c in mgr.cards_in_board(bid)))
    for c in list(mgr.cards_in_board(bid)):
        mgr.delete_card(c["id"])
    mgr.boards[bid]["card_seq"] = 0

    out = say("Buy milk #home @mike due:tomorrow")
    cards = mgr.cards_in_board(bid)
    check("plain text creates a card", len(cards) == 1 and cards[0]["title"] == "Buy milk")
    check("label, person, due, default list applied", cards[0]["labels"] == [label["id"]] and cards[0]["assignees"] == ["person.mike"]
          and cards[0]["due"] == "2026-12-05" and cards[0]["column_id"] == board["columns"][0]["id"])
    check("reply goes to the sender with quote", out and out[0]["target"] == "491700000001" and out[0]["quote"] == "m1" and "#1" in out[0]["message"])
    check("success reaction sent", any(s == "send_reaction" for s, _ in hass.sent))

    check("unknown sender ignored", say("Hacked", sender="49999999999") == [] and len(mgr.cards_in_board(bid)) == 1)
    check("group not on allow-list ignored", say("+Hi", group="other@g.us") == [] and len(mgr.cards_in_board(bid)) == 1)
    out = say("chatter", group="12345@g.us", raw=True)
    check("group chatter ignored", out == [] and len(mgr.cards_in_board(bid)) == 1)
    out = say("Call plumber", group="12345@g.us")
    check("group mention creates card, replies to group", len(mgr.cards_in_board(bid)) == 2 and out[0]["target"] == "12345@g.us")

    say("Eggs\nBread\nButter\nCoffee")
    check("multi-line creates many cards, one summary", len(mgr.cards_in_board(bid)) == 6)

    out = say("/move 1 doing")
    check("/move by list name", mgr.cards[[c for c in mgr.cards if mgr.cards[c]["number"] == 1][0]]["column_id"] == board["columns"][1]["id"] and "Doing" in out[0]["message"])
    out = say("/done 1")
    c1 = [c for c in mgr.cards.values() if c["number"] == 1][0]
    check("/done completes", c1["status"] == "completed" and c1["due_complete"] is True)
    say("/undone 1")
    check("/undone reopens", c1["status"] == "needs_action")
    say("/due 2 friday")
    c2 = [c for c in mgr.cards.values() if c["number"] == 2][0]
    check("/due sets date", c2["due"] == "2026-12-11")
    say("/due 2 none")
    check("/due none clears", c2["due"] is None)
    say("/comment 2 call before noon")
    check("/comment adds comment", c2["comments"] and c2["comments"][-1]["text"] == "call before noon" and c2["comments"][-1]["author"].startswith("WhatsApp"))
    out = say("/list doing")
    check("/list shows cards", "#1" in out[0]["message"])
    out = say("/done 99")
    check("missing card handled", "not found" in out[0]["message"])
    out = say("/move 3 nowhere")
    check("bad list handled", "not found" in out[0]["message"])
    out = say("/help")
    check("/help shows /kanban commands", "*/kanban*" in out[0]["message"] and "find" in out[0]["message"])
    # list filters / find / labels
    c3 = [c for c in mgr.cards.values() if c["number"] == 3][0]
    mgr.update_card(c3["id"], labels=[label["id"]], assignees=["person.mike"], due="2026-12-03")
    out = say("list #home")
    check("list #label filters", "#3" in out[0]["message"] and "#2" not in out[0]["message"])
    out = say("list @mike due:overdue")
    check("list @person due:overdue", "#3" in out[0]["message"] and "#4" not in out[0]["message"])
    out = say("list is:all Eggs")
    check("list with words searches", "Eggs" in out[0]["message"] and "Bread" not in out[0]["message"])
    out = say("find bread")
    check("find searches all lists", "Bread" in out[0]["message"])
    out = say("list #nope")
    check("unknown label reported", "#nope" in out[0]["message"])
    out = say("list #home due:none")
    check("no results message", "Nothing found" in out[0]["message"] or "Nichts" in out[0]["message"])
    out = say("labels")
    check("labels lists labels and people", "#Home" in out[0]["message"] and "@mike" in out[0]["message"])
    out = say("list doing")
    check("list <name> still lists one list", "*Doing*" in out[0]["message"])
    out = say("add Done with taxes")
    check("add keeps command-like titles", any(c["title"] == "Done with taxes" for c in mgr.cards.values()))

    mgr.update_card(c1["id"], due="2026-12-04")
    mgr.update_card(c2["id"], due="2026-12-01")
    out = say("/today")
    check("/today lists due + overdue", "#1" in out[0]["message"] and "#2" in out[0]["message"] and "Overdue" in out[0]["message"])

    hass.sent.clear()
    asyncio.run(br._on_digest(None))
    check("digest sent to direct numbers only", [d["target"] for s, d in hass.sent] == ["+49 170 0000001"])

    mgr.update_card(c1["id"], due="2026-12-04T09:00:00", status="needs_action", due_complete=False)
    hass.sent.clear()
    asyncio.run(br._on_reminder_tick(None))
    check("due reminder sent once", len([1 for s, d in hass.sent if s == "send_message"]) == 1 and c1["reminded"] == "2026-12-04T09:00:00")
    hass.sent.clear()
    asyncio.run(br._on_reminder_tick(None))
    check("no duplicate reminder", hass.sent == [])

    # Direct chats may opt in to plain messages without the mention word.
    n = len(mgr.cards_in_board(bid))
    say("plain note", raw=True)
    check("plain direct message still ignored by default", len(mgr.cards_in_board(bid)) == n)
    entry.options["whatsapp_direct_without_trigger"] = True
    say("plain note", raw=True)
    check("plain direct message accepted when opted in", len(mgr.cards_in_board(bid)) == n + 1)
    say("chatter", group="12345@g.us", raw=True)
    check("groups always need the mention", len(mgr.cards_in_board(bid)) == n + 1)
    # A custom trigger replaces the default one.
    entry.options["whatsapp_direct_without_trigger"] = False
    entry.options["whatsapp_trigger"] = "@board"
    out = say("board /help", raw=True)
    check("custom trigger", out and "*/board*" in out[0]["message"])
    check("old trigger no longer works", say("kanban hi", raw=True) == [])

    br.entry.options["whatsapp_enabled"] = False
    check("disabled flag", br.enabled is False)

    failed = [n for n, ok in RESULTS if not ok]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    # Only count this file's checks.
    del RESULTS[:]
    sys.exit(run())
