"""Tests for the WhatsApp command parser (pure module, no Home Assistant needed).

Run:  python3 tests/test_commands.py
"""
import datetime as dt
import importlib.util
import os
import sys

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
spec = importlib.util.spec_from_file_location("hk_commands", os.path.join(REPO, "custom_components", "hakanban", "commands.py"))
C = importlib.util.module_from_spec(spec)
sys.modules["hk_commands"] = C
spec.loader.exec_module(C)

TODAY = dt.date(2026, 12, 4)  # a Friday
RESULTS = []


def check(name, cond):
    RESULTS.append((name, bool(cond)))
    print(("PASS" if cond else "FAIL"), "-", name)


def run():
    p = lambda t, **k: C.parse(t, TODAY, **k)

    r = p("Buy milk #home @mike due:tomorrow >Doing")
    check("card tokens parsed", r[0].title == "Buy milk" and r[0].labels == ["home"] and r[0].people == ["mike"]
          and r[0].due == "2026-12-05" and r[0].column == "Doing")
    check("multi-line -> multi cards", [c.title for c in p("Eggs\nBread\n\nButter")] == ["Eggs", "Bread", "Butter"])
    check("invalid due stays in title", p("Pay due:soonish")[0].title == "Pay due:soonish" and p("Pay due:soonish")[0].due is None)
    check("#12 inside text is a label token only when separate", p("fix item#3")[0].title == "fix item#3")
    check("empty ignored", p("   ") is None and p(None) is None)

    check("slash command", p("/done 12") == C.Command("done", "12"))
    check("german alias", p("/erledigt 7") == C.Command("done", "7") and p("!heute") == C.Command("today", ""))
    check("unknown command", p("/wat").name == "unknown")
    check("case insensitive", p("/LIST Doing") == C.Command("list", "Doing"))

    check("group ignores chatter", p("hello everyone", in_group=True) is None)
    check("group + adds card", p("+Call plumber", in_group=True)[0].title == "Call plumber")
    check("group commands still work", p("/today", in_group=True) == C.Command("today", ""))

    d = lambda s: C.parse_due(s, TODAY)
    check("today/heute", d("today") == "2026-12-04" and d("heute") == "2026-12-04")
    check("tomorrow/morgen/übermorgen", d("morgen") == "2026-12-05" and d("übermorgen") == "2026-12-06")
    check("+3d, +2w", d("+3d") == "2026-12-07" and d("+2w") == "2026-12-18" and d("+5") == "2026-12-09")
    check("weekday is next occurrence", d("friday") == "2026-12-11" and d("montag") == "2026-12-07")
    check("ISO date", d("2027-01-31") == "2027-01-31" and d("2027-02-30") is None)
    check("german dates", d("24.12.") == "2026-12-24" and d("1.1.") == "2027-01-01" and d("5.3.27") == "2027-03-05")
    check("garbage date", d("whenever") is None)

    check("split number", C.split_number("#12 doing") == (12, "doing") and C.split_number("doing") == (None, "doing"))
    names = {"a": "To Do", "b": "Doing", "c": "Done"}
    check("match exact/prefix", C.match_name("done", names) == "c" and C.match_name("to", names) == "a")
    check("ambiguous prefix -> None", C.match_name("do", names) is None)
    check("substring", C.match_name("oin", names) == "b")

    check("tr falls back to english", "Added" in C.tr("fr", "added_many", count=2, column="x"))
    check("tr german", "Karten" in C.tr("de", "added_many", count=2, column="x"))
    c = {"number": 5, "title": "T", "due": "2026-12-04T09:30:00", "status": "needs_action"}
    check("card_line", C.card_line(c) == "▫️ #5 T 📅 04.12. 09:30")
    check("due buckets", C.is_due_today_or_overdue(c, TODAY) == "today"
          and C.is_due_today_or_overdue({**c, "due": "2026-12-01"}, TODAY) == "overdue"
          and C.is_due_today_or_overdue({**c, "status": "completed"}, TODAY) is None)

    failed = [n for n, ok in RESULTS if not ok]
    print(f"\n{len(RESULTS) - len(failed)}/{len(RESULTS)} checks passed")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(run())
