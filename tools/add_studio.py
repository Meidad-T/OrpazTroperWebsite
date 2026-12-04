"""Add (or remove with --remove) the Studio look + settings gear to the mirrored pages.

Usage: python3 -I tools/add_studio.py site [--remove]
Safe to run repeatedly: it replaces its own marked blocks.
"""
import hashlib
import os
import re
import sys

PAGES = {
    "index.html": "home",
    "projects/index.html": "projects",
    "resume/index.html": "resume",
    "analytics-reports/index.html": "analytics",
}
BLOCK = re.compile(r"\s*<!-- studio:(head|body) -->.*?<!-- /studio:\1 -->", re.S)

site = os.path.abspath(sys.argv[1])


def v(rel):
    """short content hash, so browsers fetch a file again only when it changed"""
    return hashlib.sha1(open(os.path.join(site, rel), "rb").read()).hexdigest()[:8]

remove = "--remove" in sys.argv
for rel, page in PAGES.items():
    path = os.path.join(site, rel)
    html = BLOCK.sub("", open(path, encoding="utf-8").read())
    if not remove:
        p = "../" * rel.count("/")
        head = (f'\n<!-- studio:head --><script src="{p}site-config.js?v={v("site-config.js")}"></script><script src="{p}studio/boot.js?v={v("studio/boot.js")}"></script>'
                f'<link rel="stylesheet" href="{p}studio/studio.css?v={v("studio/studio.css")}"><!-- /studio:head -->\n')
        body = (f'\n<!-- studio:body --><script src="{p}studio/content.js?v={v("studio/content.js")}"></script>'
                f'<script src="{p}studio/studio.js?v={v("studio/studio.js")}" data-page="{page}"></script><!-- /studio:body -->\n')
        assert html.count("</head>") == 1 and html.count("</body>") == 1, rel
        html = html.replace("</head>", head + "</head>").replace("</body>", body + "</body>")
        fonts = all(f in html for f in ("Italiana", "Didact+Gothic", "Raleway"))
        print(f"{rel}: added ({'fonts ok' if fonts else 'MISSING Google Fonts'})")
    else:
        print(f"{rel}: removed")
    open(path, "w", encoding="utf-8").write(html)
