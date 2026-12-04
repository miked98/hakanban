"""Serve the frontend through custom_components/hakanban/assets.py (as Home Assistant does) and load
it in Chromium: every nested module must be requested with a versioned URL, and the panel must render.

    /tmp/pw/bin/pip install aiohttp playwright
    /tmp/pw/bin/python tests/browser/served_check.py
"""
import asyncio, importlib.util, pathlib, sys, threading
from aiohttp import web
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
STATIC = ROOT / "custom_components" / "hakanban" / "static"
spec = importlib.util.spec_from_file_location("assets", ROOT / "custom_components" / "hakanban" / "assets.py")
assets = importlib.util.module_from_spec(spec); spec.loader.exec_module(assets)

PAGE = """<!doctype html><html><body style="margin:0;height:100vh"><script type="module">
import "/mock-hass.js"; import "/hakanban_static/hakanban-panel.js?v=boot";
const p = document.createElement("hakanban-panel"); document.body.appendChild(p); p.hass = window.__mockHass; window.__panel = p;
</script></body></html>"""

async def static(request):
    return await assets.serve(str(STATIC), request.match_info["filename"], asyncio.get_running_loop())

app = web.Application()
app.router.add_get("/hakanban_static/{filename}", static)
app.router.add_get("/", lambda r: web.Response(text=PAGE, content_type="text/html"))
app.router.add_get("/mock-hass.js", lambda r: web.FileResponse(ROOT / "tests" / "browser" / "mock-hass.js"))

loop = asyncio.new_event_loop()
runner = web.AppRunner(app)
loop.run_until_complete(runner.setup())
site = web.TCPSite(runner, "127.0.0.1", 0)
loop.run_until_complete(site.start())
port = site._server.sockets[0].getsockname()[1]
threading.Thread(target=loop.run_forever, daemon=True).start()

fails = []
def check(name, cond):
    print(("ok   " if cond else "FAIL ") + name)
    if not cond: fails.append(name)

# pure function checks
v = assets.version_imports('import "./a.js";\nimport { x } from "./b.js";\nexport * from \'./c.js?old=1\';', "H")
check("imports rewritten", './a.js?v=H"' in v and './b.js?v=H"' in v and "./c.js?v=H'" in v)

with sync_playwright() as pw:
    br = pw.chromium.launch()
    pg = br.new_page(viewport={"width": 1200, "height": 800})
    urls, heads, errs = [], {}, []
    pg.on("request", lambda r: urls.append(r.url))
    pg.on("response", lambda r: heads.__setitem__(r.url, r.headers) if "/hakanban_static/" in r.url else None)
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{port}/")
    pg.wait_for_selector("hakanban-panel >> .hk-card", timeout=8000)
    mods = [u for u in urls if "/hakanban_static/" in u]
    check("loads all modules", len(mods) >= 9)
    check("all modules carry ?v=", all("?v=" in u for u in mods))
    check("nested modules share one fingerprint", len({u.split("?v=")[1] for u in mods if not u.endswith("?v=boot")}) == 1)
    check("no-cache + etag headers", all(h.get("cache-control") == "no-cache" and h.get("etag") for h in heads.values()))
    check("panel renders cards", pg.locator("hakanban-panel >> .hk-card").count() == 7)
    check("no page errors", not errs)
    br.close()
print("FAILED" if fails else "all ok")
sys.exit(1 if fails else 0)
