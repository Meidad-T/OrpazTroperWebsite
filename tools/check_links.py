"""Report local file references (images, CSS, JS, pages) that don't exist.

Usage: python3 -I check_links.py <site_dir>
"""
import html
import os
import re
import sys
import urllib.parse

root = os.path.abspath(sys.argv[1])
REF = re.compile(r"""(?:src|href|srcset|data-[a-z-]+)\s*=\s*["']([^"']+)["']|url\(\s*['"]?([^'")]+)""", re.I)
PATHLIKE = re.compile(
    r"""(?:^|["\s,])((?:\.{0,2}/)?[\w./%-]+\.(?:jpe?g|png|gif|svg|webp|css|js|pdf|html?|woff2?|ttf|eot|mp4|ico))\b""",
    re.I,
)

missing, checked = set(), 0
for d, _, files in os.walk(root):
    for f in files:
        if not f.endswith((".html", ".css")):
            continue
        p = os.path.join(d, f)
        text = open(p, encoding="utf-8", errors="replace").read()
        for m in REF.finditer(text):
            v = html.unescape(next(filter(None, m.groups())))
            if v.startswith(("data:", "http:", "https:", "//", "mailto:")):
                continue
            for u in PATHLIKE.findall(v):
                path = urllib.parse.unquote(u)
                full = os.path.join(root, path.lstrip("/")) if path.startswith("/") else os.path.normpath(os.path.join(d, path))
                checked += 1
                if not os.path.exists(full):
                    missing.add((os.path.relpath(p, root), u))

print(f"{checked} file refs checked; {len(missing)} missing")
for m in sorted(missing):
    print("  ", *m)
sys.exit(1 if missing else 0)
