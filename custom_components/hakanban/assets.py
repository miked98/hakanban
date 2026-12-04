"""Serving of the bundled frontend modules with cache busting.

Every relative import inside the served JS is rewritten to carry a content fingerprint
(``./util.js`` -> ``./util.js?v=<hash>``), so a browser can never mix a new module with an old
cached sibling. Responses are ``no-cache`` + ETag. Only aiohttp is needed (no Home Assistant).
"""

from __future__ import annotations

import hashlib
import os
import re

from aiohttp import web

_IMPORT = re.compile(r"""((?:\bfrom|\bimport)\s*)(["'])(\./[\w\-]+\.js)(?:\?[^"']*)?\2""")


def fingerprint(static_dir: str) -> str:
    """Hash of all bundled JS (names, sizes, mtimes): changes whenever any module changes."""
    h = hashlib.sha1()
    for name in sorted(os.listdir(static_dir)):
        if name.endswith(".js"):
            st = os.stat(os.path.join(static_dir, name))
            h.update(f"{name}:{st.st_size}:{int(st.st_mtime)}".encode())
    return h.hexdigest()[:12]


def version_imports(source: str, version: str) -> str:
    return _IMPORT.sub(lambda m: f"{m[1]}{m[2]}{m[3]}?v={version}{m[2]}", source)


def _read(path: str, version: str) -> str:
    with open(path, encoding="utf-8") as fh:
        return version_imports(fh.read(), version)


async def serve(static_dir: str, filename: str, loop) -> web.StreamResponse:
    root = os.path.realpath(static_dir)
    path = os.path.realpath(os.path.join(root, filename))
    if not filename.endswith(".js") or not path.startswith(root + os.sep) or not os.path.isfile(path):
        raise web.HTTPNotFound
    version = await loop.run_in_executor(None, fingerprint, root)
    body = await loop.run_in_executor(None, _read, path, version)
    return web.Response(
        text=body,
        content_type="text/javascript",
        charset="utf-8",
        headers={"Cache-Control": "no-cache", "ETag": f'"{version}-{filename}"'},
    )
