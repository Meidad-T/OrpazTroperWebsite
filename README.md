# troperorpaz.com — local copy

Static copy of https://troperorpaz.com (WordPress 7.1.5, Silverstorm theme + Colibri page builder).

- `site/` — the website. Open `site/index.html` directly, or preview with a local server (below).
- `tools/mirror.py` — re-downloads the live site: `python3 -I tools/mirror.py site.new`
- `tools/check_links.py` — checks that every local image/CSS/JS/page link exists: `python3 -I tools/check_links.py site`
- `tools/add_studio.py` — adds the Studio look + settings gear to the 4 main pages (`--remove` takes it out again)

## Studio look (preview)
A second design you can switch to with the gear button (bottom-right). The choice is saved in the browser.
`?look=studio` or `?look=classic` on any URL also switches it.

- `site/studio/content.js` — all Studio text/images/links (data only; edited by the site editor)
- `site/studio/studio.css` — styling (his palette: charcoal/slate/mist + cyan `#00EFE1`; fonts Italiana + Didact Gothic)
- `site/studio/studio.js` — renders the pages, gear, animations, lightbox, page transitions
- `site/studio/boot.js` — applies the saved look before the page paints (no flash)

To remove it entirely: `python3 -I tools/add_studio.py site --remove` and delete `site/studio/`.
After re-mirroring with `mirror.py`, copy `site/studio/` into the new folder and re-run `add_studio.py`.

## Site editor (/admin)
A no-code editor for both designs. Open the pencil (site footer, or the gear panel) or go to `/admin/`.

- **Security:** the admin password is never stored. It encrypts a GitHub fine-grained token that lives only in
  that browser. Each device is set up once (repo, branch, site folder `site`, token, password).
  Token: GitHub → Settings → Developer settings → Fine-grained tokens → only this repo → Contents: Read and write.
- **Edits:** Studio = click text to type, click cards/images to edit in the sidebar, hover toolbars to move/copy/delete,
  "+ Add" under lists, Page tab for section order. Classic = click text to type, click images/links, hover
  sections/columns to move/duplicate/hide/delete. Settings tab = designs on/off, default design, gear, pencil.
- **Push** = one git commit through the GitHub API (message lists what changed). **History** = every version,
  with "Restore this version" (saved as a new commit). Unpushed work is kept in the browser (IndexedDB).
- Needs http(s): use Live Server locally (`http://127.0.0.1:…/site/admin/`) or the live site.
- After pushes from the editor, run `git pull` before changing code locally.
- Files: `site/admin/` (editor), `site/site-config.js` (settings), `site/studio/content.js` (Studio data, JSON only).
- Tests: `jsc tools/test_admin_core.js`, `jsc tools/smoke_studio.js -- <page> [edit]`
  (jsc = /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc)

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
