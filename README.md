# troperorpaz.com — local copy

Static copy of https://troperorpaz.com (WordPress 7.1.5, Silverstorm theme + Colibri page builder).

- `site/` — the website. Open `site/index.html` directly, or preview with a local server (below).
- `tools/mirror.py` — re-downloads the live site: `python3 -I tools/mirror.py site.new`
- `tools/check_links.py` — checks that every local image/CSS/JS/page link exists: `python3 -I tools/check_links.py site`


## Preview

```
cd ~/Desktop/troperorpaz-site/site
python3 -m http.server 8000
```
Then open http://localhost:8000

## Pages
| Live URL | Local |
|---|---|
| / | site/index.html |
| /?page_id=62 | site/projects/ |
| /?page_id=64 | site/resume/ |
| /?page_id=66 | site/analytics-reports/ |
| /p1/, /p2/ | hand-coded HTML sites uploaded outside WordPress |
| /?p=1 | default WordPress "Hello world!" post (not linked from the site) |

Google Fonts still load from fonts.googleapis.com, and PDFs/prototypes link out to Adobe Acrobat, Figma, YouTube, etc.
