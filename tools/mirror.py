"""Mirror troperorpaz.com into a local static folder.

Usage: python3 -I mirror.py <output_dir>
"""
import os
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request

ORIGIN = "https://troperorpaz.com"
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

# WordPress page URL -> local path (from the site's REST API page list)
PAGES = {
    "/": "index.html",
    "/?page_id=62": "projects/index.html",
    "/?page_id=64": "resume/index.html",
    "/?page_id=66": "analytics-reports/index.html",
    "/?p=1": "hello-world/index.html",
}
LINK_MAP = {k: "/" + v[: -len("index.html")] for k, v in PAGES.items()}
LINK_MAP.update({"/p1/": "/p1/", "/p2/": "/p2/"})
# canonical/shortlink forms of the pages
LINK_MAP.update({"/?p=62": "/projects/", "/?p=64": "/resume/", "/?p=66": "/analytics-reports/"})

ASSET_RE = re.compile(
    r"https?:(?://|\\/\\/)troperorpaz\.com(?:/|\\/)((?:wp-content|wp-includes)(?:/|\\/)[^\"'\s)<>&]+)"
)
CSS_URL_RE = re.compile(r"url\(\s*['\"]?([^'\")]+)['\"]?\s*\)")
CSS_IMPORT_RE = re.compile(r"@import\s+['\"]([^'\"]+)['\"]")

out_dir = os.path.abspath(sys.argv[1])
done = set()
failed = []


def fetch(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            if e.code in (404, 403):
                raise
            time.sleep(2 * (attempt + 1))
        except Exception:
            time.sleep(2 * (attempt + 1))
    raise RuntimeError("failed after retries")


def save(rel_path, data):
    path = os.path.normpath(os.path.join(out_dir, rel_path))
    if not path.startswith(out_dir + os.sep):
        raise ValueError("path escapes output dir: " + rel_path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        f.write(data)


def asset_path(url_path):
    """Server path (no query) -> decoded local relative path."""
    p = url_path.replace("\\/", "/").split("?")[0].split("#")[0]
    p = p.replace("&#038;", "&").replace("&amp;", "&")
    return urllib.parse.unquote(p).lstrip("/")


def download_asset(rel):
    if rel in done or not rel:
        return
    done.add(rel)
    url = ORIGIN + "/" + urllib.parse.quote(rel)
    try:
        data = fetch(url)
    except Exception as e:
        failed.append((rel, str(e)))
        return
    save(rel, data)
    time.sleep(0.15)
    if rel.endswith(".css"):
        process_css(rel, data)


def process_css(rel, data):
    text = data.decode("utf-8", "replace")
    base = ORIGIN + "/" + urllib.parse.quote(rel)
    for ref in CSS_URL_RE.findall(text) + CSS_IMPORT_RE.findall(text):
        ref = ref.strip()
        if ref.startswith(("data:", "#")):
            continue
        absu = urllib.parse.urljoin(base, ref)
        u = urllib.parse.urlparse(absu)
        if u.netloc != "troperorpaz.com":
            continue
        download_asset(asset_path(u.path))


WP_HEAD_LINK_RE = re.compile(
    r"<link[^>]+(?:feed=|rest_route=|xmlrpc\.php|rel=['\"]shortlink['\"])[^>]*/?>\s*", re.I
)


def rewrite_html(html, local):
    """Rewrite live-site URLs to paths relative to the page's own location,
    so the copy works from any server root and when opened via file://."""
    prefix = "../" * local.count("/")
    html = WP_HEAD_LINK_RE.sub("", html)
    # Internal page links -> local pages (longest keys first)
    for src in sorted(LINK_MAP, key=len, reverse=True):
        dst = prefix + LINK_MAP[src].lstrip("/") + "index.html"
        for variant in (ORIGIN + src, ORIGIN + src.replace("/", "\\/")):
            if src == "/":
                html = re.sub(re.escape(variant) + r"(?=[\"'])", dst, html)
            else:
                html = html.replace(variant + '"', dst + '"').replace(variant + "'", dst + "'")
    # Asset URLs -> relative local paths
    def repl(m):
        if "\\/" in m.group(0):  # JSON-escaped URL inside inline script
            return prefix.replace("/", "\\/") + m.group(1)
        return prefix + m.group(1)
    return ASSET_RE.sub(repl, html)


STATIC_DIRS = ["/p1/", "/p2/"]  # hand-coded HTML sites uploaded outside WordPress
REF_RE = re.compile(r"(?:href|src)\s*=\s*[\"']\s*([^\"'#]+)", re.I)


def crawl_static(root):
    queue = [ORIGIN + root]
    seen = set()
    while queue:
        url = queue.pop()
        u = urllib.parse.urlparse(url)
        if u.path in seen:
            continue
        seen.add(u.path)
        rel = asset_path(u.path)
        if rel.endswith("/") or rel == root.strip("/"):
            rel = rel.rstrip("/") + "/index.html"
        try:
            data = fetch(url)
        except Exception as e:
            failed.append((rel, str(e)))
            continue
        save(rel, data)
        done.add(rel)
        time.sleep(0.15)
        if rel.endswith((".html", ".htm", ".css")):
            text = data.decode("utf-8", "replace")
            refs = REF_RE.findall(text) + CSS_URL_RE.findall(text)
            for ref in refs:
                ref = ref.strip()
                if ref.startswith(("mailto:", "tel:", "javascript:", "data:")):
                    continue
                nxt = urllib.parse.urljoin(url, ref)
                n = urllib.parse.urlparse(nxt)
                if n.netloc == "troperorpaz.com" and n.path.startswith(root):
                    queue.append(ORIGIN + n.path)


def main():
    os.makedirs(out_dir, exist_ok=True)
    for root in STATIC_DIRS:
        print("static", root)
        crawl_static(root)
    for src, local in PAGES.items():
        print("page", src, "->", local)
        html = fetch(ORIGIN + src).decode("utf-8")
        for m in ASSET_RE.finditer(html):
            download_asset(asset_path(m.group(1)))
        save(local, rewrite_html(html, local).encode("utf-8"))
    print(f"\n{len(done)} assets referenced, {len(failed)} failed")
    for rel, err in failed:
        print("  FAILED", rel, err)


main()
