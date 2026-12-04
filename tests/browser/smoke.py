"""Browser smoke test + screenshots for the Hakanban frontend (mock HA, no Home Assistant needed).

    python3 -m venv /tmp/pw && /tmp/pw/bin/pip install playwright && /tmp/pw/bin/playwright install chromium
    /tmp/pw/bin/python tests/browser/smoke.py [outdir]
"""
import functools, http.server, sys, threading, pathlib
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/opencode/shots")
OUT.mkdir(parents=True, exist_ok=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a, **k):
        pass

handler = functools.partial(Quiet, directory=str(ROOT))

srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{srv.server_port}/tests/browser/index.html"

fails = []
def check(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

def deep(page, expr):  # evaluate inside the board shadow root
    return page.evaluate(f"(() => {{ const p = window.__panel; const b = p.shadowRoot.querySelector('hakanban-board'); return {expr}; }})()")

with sync_playwright() as pw:
    br = pw.chromium.launch()
    for theme in ("light", "dark"):
        pg = br.new_page(viewport={"width": 1400, "height": 850})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: m.type == "error" and errs.append(m.text))
        pg.goto(BASE + f"?theme={theme}")
        pg.wait_for_function("window.__panel && window.__panel.shadowRoot.querySelector('hakanban-board')?.shadowRoot.querySelector('.hk-card')")
        pg.screenshot(path=str(OUT / f"board-{theme}.png"))
        n_cards = deep(pg, "b.shadowRoot.querySelectorAll('.hk-card').length")
        check(f"{theme}: renders 7 cards", n_cards == 7)
        if theme == "light":
            # drag card 'Renew car insurance' (Doing) to Waiting column
            card = pg.locator("hakanban-panel >> hakanban-board >> .hk-card", has_text="Renew car insurance")
            target = pg.locator("hakanban-panel >> hakanban-board >> .hk-col", has_text="Waiting").locator(".hk-cards")
            cb, tb = card.bounding_box(), target.bounding_box()
            pg.mouse.move(cb["x"] + 60, cb["y"] + 20)
            pg.mouse.down()
            pg.mouse.move(cb["x"] + 100, cb["y"] + 40, steps=4)
            pg.mouse.move(tb["x"] + 80, tb["y"] + 70, steps=12)
            pg.screenshot(path=str(OUT / "dragging.png"))
            pg.mouse.up()
            pg.wait_for_timeout(200)
            cols = deep(pg, "[...b.shadowRoot.querySelectorAll('.hk-col')].map(c => [c.dataset.col, c.querySelectorAll('.hk-card').length])")
            check("drag card to another list", dict(cols).get("c3") == 2 and dict(cols).get("c2") == 1)
            check("drag did not open modal", pg.locator("hakanban-card-detail").count() == 0)
            # open card back
            pg.locator("hakanban-panel >> hakanban-board >> .hk-card", has_text="Buy groceries").click()
            pg.wait_for_selector("hakanban-card-detail >> .hk-cardback")
            pg.screenshot(path=str(OUT / "cardback-light.png"))
            pg.locator("hakanban-card-detail >> [data-act=labels].hk-side-btn").click()
            pg.screenshot(path=str(OUT / "labels-pop.png"))
            pg.keyboard.press("Escape")
            pg.locator("hakanban-card-detail >> [data-act=members].hk-side-btn").click()
            pg.locator("hakanban-card-detail >> .hk-pick-row").first.click()
            pg.wait_for_timeout(150)
            pg.keyboard.press("Escape"); pg.keyboard.press("Escape")
            check("card back closes on Escape", pg.locator("hakanban-card-detail").count() == 0)
            # attachments, collapse, quick edit
            pg.locator("hakanban-panel >> hakanban-board >> .hk-card", has_text="Plan summer").click()
            pg.locator("hakanban-card-detail >> .hk-side-btn[data-act=attach]").click()
            pg.locator("hakanban-card-detail >> [data-url]").fill("https://example.com/a.jpg")
            pg.keyboard.press("Enter")
            pg.wait_for_selector("hakanban-card-detail >> .hk-attach")
            pg.screenshot(path=str(OUT / "attachments.png"))
            check("attachment added", pg.locator("hakanban-card-detail >> .hk-attach").count() == 1)
            pg.keyboard.press("Escape")
            pg.locator("hakanban-panel >> hakanban-board >> .hk-card", has_text="Paint the guest").hover()
            pg.locator("hakanban-panel >> hakanban-board >> .hk-card", has_text="Paint the guest").locator(".hk-card-edit").click()
            pg.screenshot(path=str(OUT / "quickedit.png"))
            pg.keyboard.press("Control+A"); pg.keyboard.type("Paint the guest room (blue)"); pg.keyboard.press("Enter")
            pg.wait_for_timeout(150)
            check("quick edit renames", deep(pg, "b.shadowRoot.textContent.includes('(blue)')"))
            pg.locator("hakanban-panel >> hakanban-board >> [data-act=colmenu]").nth(1).click()
            pg.screenshot(path=str(OUT / "listmenu.png"))
            pg.get_by_text("Collapse list").click()
            check("list collapses", deep(pg, "b.shadowRoot.querySelectorAll('.hk-collapsed').length") == 1)
            pg.screenshot(path=str(OUT / "collapsed.png"))
            pg.locator("hakanban-panel >> hakanban-board >> [data-act=expand]").click()
            # move a card to the other board through the card back
            pg.locator("hakanban-panel >> hakanban-board >> .hk-card", has_text="Wait for parcel").click()
            pg.wait_for_selector("hakanban-card-detail >> .hk-cardback")
            pg.locator("hakanban-card-detail >> .hk-side-btn[data-act=move]").click()
            pg.locator("hakanban-card-detail >> select[data-board]").select_option(label="Groceries")
            pg.screenshot(path=str(OUT / "move-board.png"))
            check("move popover lists the other board's lists", pg.locator("hakanban-card-detail >> select[data-col] option").all_inner_texts() == ["Needed"])
            pg.locator("hakanban-card-detail >> [data-go]").click()
            pg.wait_for_timeout(200)
            state = pg.evaluate("window.__mockHass.connection.sendMessagePromise({type:'hakanban/get'})")
            groceries = [b for b in state["boards"] if b["title"] == "Groceries"][0]
            check("card moved to the other board", [c["title"] for c in groceries["columns"][0]["cards"]] == ["Wait for parcel from DHL"])
            check("card back closes after moving away", pg.locator("hakanban-card-detail").count() == 0)
            # add card via composer, with multi-line paste
            pg.locator("hakanban-panel >> hakanban-board >> .hk-addcard").first.click()
            pg.keyboard.type("Call the plumber")
            pg.keyboard.press("Enter")
            pg.wait_for_timeout(150)
            check("add card via composer", deep(pg, "b.shadowRoot.textContent.includes('Call the plumber')"))
            # filters
            pg.locator("hakanban-panel >> #filter-btn").click()
            pg.screenshot(path=str(OUT / "filter-pop.png"))
            pg.keyboard.press("Escape")
            pg.locator("hakanban-panel >> [data-act=drawer]").first.click()
            pg.screenshot(path=str(OUT / "drawer.png"))
            pg.locator("hakanban-panel >> [data-act=new-board]").click()
            pg.screenshot(path=str(OUT / "newboard.png"))
        else:
            pg.locator("hakanban-panel >> hakanban-board >> .hk-card", has_text="Buy groceries").click()
            pg.wait_for_selector("hakanban-card-detail >> .hk-cardback")
            pg.screenshot(path=str(OUT / "cardback-dark.png"))
        check(f"{theme}: no console errors", not errs)
        if errs: print(errs)
    # with HA's own <ha-menu-button> defined, the panel uses it and hands it hass/narrow
    pg = br.new_page(viewport={"width": 1000, "height": 700})
    pg.add_init_script("customElements.define('ha-menu-button', class extends HTMLElement { constructor(){ super(); this.attachShadow({mode:'open'}).innerHTML='<button title=\"Sidebar toggle\">=</button>'; } })")
    pg.goto(BASE)
    pg.wait_for_selector("hakanban-panel >> .hk-card")
    check("uses ha-menu-button when available", pg.locator("hakanban-panel >> ha-menu-button").count() == 1
          and pg.evaluate("!!window.__panel.shadowRoot.querySelector('ha-menu-button').hass"))
    pg.screenshot(path=str(OUT / "menubtn.png"))
    # Pixel-style phone with an edge-to-edge status bar (HA app exposes the inset as a CSS variable)
    pg = br.new_page(viewport={"width": 412, "height": 915}, has_touch=True, is_mobile=True)
    pg.add_init_script("document.addEventListener('DOMContentLoaded',()=>{document.documentElement.style.setProperty('--safe-area-inset-top','44px');document.documentElement.style.setProperty('--safe-area-inset-bottom','24px')})")
    pg.goto(BASE)
    pg.wait_for_selector("hakanban-panel >> .hk-card")
    top = pg.evaluate("window.__panel.shadowRoot.querySelector('[data-act=toggle-menu], ha-menu-button').getBoundingClientRect().top")
    check("menu button sits below the status bar", top >= 44)
    check("no page overflow on phone", pg.evaluate("document.documentElement.scrollHeight <= window.innerHeight + 1"))
    sw = pg.evaluate("window.__panel.shadowRoot.querySelector('.hk-switcher').getBoundingClientRect().bottom")
    check("board switcher clears the gesture bar", sw <= 915 - 24 + 1)
    pg.screenshot(path=str(OUT / "mobile-safe-area.png"))
    det = pg.evaluate("window.__panel._detected")
    check("measured insets: top 44, bottom 24", det["top"] == 44 and det["bottom"] == 24 and det["offTop"] == 0)
    # Host app already reserves the status bar above the panel -> no double spacing, panel fits below it
    pg.evaluate("document.body.style.paddingTop='44px'; window.dispatchEvent(new Event('resize'))")
    pg.wait_for_timeout(100)
    top2 = pg.evaluate("window.__panel.shadowRoot.querySelector('[data-act=toggle-menu], ha-menu-button').getBoundingClientRect().top")
    check("no double spacing when the host already offsets the panel", top2 < 44 + 20)
    check("panel fits the visible area below its offset", pg.evaluate("window.__panel.getBoundingClientRect().bottom <= window.innerHeight + 1"))
    # manual override from the board menu
    pg.evaluate("localStorage.setItem('hakanban_inset_top','10'); window.__panel._applyInsets()")
    top3 = pg.evaluate("window.__panel.shadowRoot.querySelector('[data-act=toggle-menu], ha-menu-button').getBoundingClientRect().top")
    check("manual top override applies", abs(top3 - top2 - 10) <= 2 and pg.evaluate("window.__panel.style.getPropertyValue('--hk-safe-top')") == "10px")
    pg.evaluate("localStorage.clear(); document.body.style.paddingTop=''; window.dispatchEvent(new Event('resize'))")
    pg.locator("hakanban-panel >> hakanban-board >> .hk-card").first.click()
    pg.wait_for_selector("hakanban-card-detail >> .hk-cardback")
    ctop = pg.evaluate("document.querySelector('hakanban-card-detail').shadowRoot.querySelector('.hk-cb-close').getBoundingClientRect().top")
    check("card back close button below status bar", ctop >= 44)
    pg.screenshot(path=str(OUT / "mobile-cardback.png"))
    # logo: registered as HA icon set (sidebar uses `hakanban:logo`) and shown in the top bar
    pg = br.new_page(viewport={"width": 1000, "height": 700})
    pg.goto(BASE)
    pg.wait_for_selector("hakanban-panel >> .hk-card")
    icon = pg.evaluate("window.customIconsets.hakanban('logo').then(i => [i.path.slice(0, 12), i.viewBox, (i.path.match(/M/g) || []).length])")
    check("hakanban:logo icon set registered", icon == ["M32,17.5c0-0", "0 0 52 52", 4])
    check("top bar shows the logo", pg.locator("hakanban-panel >> .hk-brand svg[viewBox='0 0 52 52']").count() == 1)
    pg.locator("hakanban-panel >> .hk-brand").screenshot(path=str(OUT / "brand.png"))
    # mobile
    pg = br.new_page(viewport={"width": 390, "height": 800}, has_touch=True, is_mobile=True)
    pg.goto(BASE)
    pg.wait_for_function("window.__panel && window.__panel.shadowRoot.querySelector('hakanban-board')?.shadowRoot.querySelector('.hk-card')")
    pg.screenshot(path=str(OUT / "mobile.png"))
    br.close()

print("FAILED: %s" % fails if fails else "all ok")
sys.exit(1 if fails else 0)
