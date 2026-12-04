/* Site Editor for troperorpaz.com — a small WordPress-like editor that runs entirely in the browser.

   How it stays secure without a server:
   - The admin password is never stored anywhere. It is used (PBKDF2 → AES-GCM) to encrypt a GitHub access token
     that is saved only in this browser. Wrong password = the token can't be decrypted = nothing works.
   - Visitors who open /admin/ have no token in their browser, so even the right password does nothing for them.
   - "Push" commits straight to the GitHub repo through the GitHub API; GitHub Pages then republishes the site.

   What it edits (only data files and the four Classic pages):
   - studio/content.js   (Studio design: all text, images, lists, section order)
   - site-config.js      (which designs exist, default design, gear, pencil)
   - index.html, projects/index.html, resume/index.html, analytics-reports/index.html  (Classic design)
   - media/…             (new uploaded images)
*/
(function () {
  "use strict";

  /* =================================================================== core helpers (no DOM) */
  const CORE = {};
  CORE.splitPath = p => String(p).split(".").filter(s => s !== "").map(s => (/^\d+$/.test(s) ? +s : s));
  CORE.get = (obj, path) => CORE.splitPath(path).reduce((o, k) => (o == null ? undefined : o[k]), obj);
  CORE.set = (obj, path, val) => {
    const ks = CORE.splitPath(path); let o = obj;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null) o[ks[i]] = typeof ks[i + 1] === "number" ? [] : {}; o = o[ks[i]]; }
    o[ks[ks.length - 1]] = val;
  };
  CORE.parent = path => { const ks = String(path).split("."); const last = ks.pop(); return { list: ks.join("."), index: /^\d+$/.test(last) ? +last : last }; };
  CORE.clone = v => JSON.parse(JSON.stringify(v));
  /* data files look like:  /* comment *\/  window.PF = { ...JSON... };  */
  CORE.parseDataFile = (text, name) => {
    const m = new RegExp("^window\\." + name + "\\s*=\\s*", "m").exec(text); // at a line start, so comments mentioning it don't match
    if (!m) throw new Error(`Couldn't find "window.${name} =" in the file.`);
    const start = text.indexOf("{", m.index), end = text.lastIndexOf("}");
    return { header: text.slice(0, m.index), data: JSON.parse(text.slice(start, end + 1)) };
  };
  CORE.writeDataFile = (header, name, data) => header + "window." + name + " = " + JSON.stringify(data, null, 2) + ";\n";
  CORE.pretty = k => String(k).replace(/([a-z])([A-Z])/g, (m, a, b) => a + " " + b.toLowerCase()).replace(/[-_]/g, " ").replace(/^./, c => c.toUpperCase());
  CORE.isImageField = (key, val) => typeof val === "string" && (/^(img|image|thumb|full|src|photo|poster)$/i.test(String(key)) || /\.(jpe?g|png|webp|gif|avif|svg)(\?.*)?$/i.test(val)) && !/^https?:\/\/(www\.)?(youtube|youtu\.be|acrobat)/.test(val);
  CORE.isLongText = (key, val) => typeof val === "string" && (val.length > 70 || /^(text|intro|body|about|process|lead|note|skillsIntro|footerNote)$/i.test(String(key)));
  CORE.itemTitle = (v, i) => {
    if (v && typeof v === "object") return v.title || v.label || v.cap || v.name || (v.src ? String(v.src).split("/").pop() : "") || "Item " + (i + 1);
    return String(v).slice(0, 60) || "Item " + (i + 1);
  };
  /* a fresh item for "Add": copy the last one, reset its words so it is obviously new */
  CORE.freshCopy = (item, noun) => {
    if (typeof item === "string") return /\.(jpe?g|png|webp|gif)$/i.test(item) ? item : "New paragraph";
    if (typeof item === "number") return 0;
    const o = CORE.clone(item);
    const walk = (x, depth) => {
      Object.keys(x).forEach(k => {
        const v = x[k];
        if (k === "title" || k === "label") x[k] = depth ? "New " + k : "New " + noun;
        else if (k === "cap") x[k] = "Caption";
        else if (["text", "intro", "kicker", "tag", "badge", "note", "process", "tools", "when"].includes(k) && typeof v === "string") x[k] = k === "text" || k === "intro" ? "Write about it here." : "";
        else if (k === "body" && Array.isArray(v)) x[k] = ["Write about it here."];
        else if (k === "links") x[k] = [];
        else if (k === "points" && Array.isArray(v)) x[k] = v.length ? [CORE.freshPoint(v[0])] : [];
        else if (["accent", "youtube", "video", "pdf", "process", "note"].includes(k)) delete x[k];
        else if (Array.isArray(v) && v.length && v[0] && typeof v[0] === "object") v.forEach(o => walk(o, depth + 1));
        else if (v && typeof v === "object" && !Array.isArray(v)) walk(v, depth + 1);
      });
      return x;
    };
    return walk(o, 0);
  };
  /* first item of an empty list: shape depends on what the list holds */
  CORE.emptyItem = listPath => {
    const k = String(listPath).split(".").pop();
    return ({
      links: { label: "View project", url: "https://" },
      points: { title: "New point", text: "Write about it here." },
      images: { src: "", cap: "Caption" },
      photos: { src: "", cap: "Caption" }, aboutPhotos: { src: "", cap: "Caption" },
      stats: { value: 0, label: "New stat" },
      skills: { title: "New skill", text: "Write about it here." },
    })[k] || "Write something here.";
  };
  CORE.freshPoint = p => ({ ...CORE.clone(p), title: "New point", text: "Write about it here." });
  CORE.noun = listPath => {
    const k = String(listPath).split(".").pop();
    return ({ featured: "project", coursework: "project", alumni: "project", designs: "design", skills: "skill", jobs: "job", points: "point", stats: "stat", reports: "report", photos: "photo", aboutPhotos: "photo", images: "image", pages: "page", links: "link" })[k] || "item";
  };
  CORE.b64FromBytes = bytes => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
  CORE.bytesFromB64 = b64 => { const s = atob(String(b64).replace(/\s/g, "")); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  CORE.slug = s => String(s).toLowerCase().replace(/\.[a-z0-9]+$/, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "image";
  window.PFCore = CORE;
  if (typeof document === "undefined") return; // loaded in a test runner

  /* =================================================================== constants */
  const D = document, $ = (s, el = D) => el.querySelector(s), $$ = (s, el = D) => Array.from(el.querySelectorAll(s));
  const SITE_ROOT = new URL("../", location.href).href;
  const PAGES = [
    { id: "home", file: "index.html", label: "Home", key: "home", secs: { stats: "Numbers", about: "About Me", skills: "My Skills", jobs: "Past Employments", contact: "Contact" } },
    { id: "projects", file: "projects/index.html", label: "Projects", key: "projects", secs: { featured: "Featured Work", coursework: "Coursework", txst: "TXST Projects", "media-design": "Media Design", video: "Video Projects", contact: "Contact" } },
    { id: "resume", file: "resume/index.html", label: "Resume", key: "resume", secs: { sheet: "Resume", contact: "Contact" } },
    { id: "analytics", file: "analytics-reports/index.html", label: "Analytics Reports", key: "analytics", secs: { about: "About This Page", reports: "Reports", final: "Final Client Portfolio", contact: "Contact" } },
  ];
  const CONTENT = "studio/content.js", CONFIG = "site-config.js";
  const DEFAULT_CONFIG = { looks: { classic: true, studio: true }, defaultLook: "classic", gear: true, editPencil: true };
  const DEVICE_KEY = "pf-admin-device";
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const enc = new TextEncoder(), dec = new TextDecoder();

  /* =================================================================== small UI helpers */
  let toastT;
  function toast(msg, kind = "") {
    const t = $("#toast"); t.textContent = msg; t.className = "toast show " + kind;
    clearTimeout(toastT); toastT = setTimeout(() => (t.className = "toast"), kind === "err" ? 6000 : 2800);
  }
  function modal(html, wire) {
    $("#dialog").innerHTML = html; $("#modal").hidden = false;
    const close = () => { $("#modal").hidden = true; $("#dialog").innerHTML = ""; };
    wire && wire($("#dialog"), close);
    const f = $("#dialog input, #dialog textarea, #dialog button.primary"); if (f) f.focus();
    return close;
  }
  function ask(title, text, okLabel = "OK", danger = false) {
    return new Promise(res => modal(`<h2>${esc(title)}</h2><p>${text}</p><div class="acts-row"><button class="btn" data-x>Cancel</button><button class="btn ${danger ? "danger" : "primary"}" data-ok>${esc(okLabel)}</button></div>`,
      (d, close) => { d.querySelector("[data-x]").onclick = () => { close(); res(false); }; d.querySelector("[data-ok]").onclick = () => { close(); res(true); }; }));
  }

  /* =================================================================== crypto: password → key → token */
  async function deriveKey(password, salt, iterations) {
    const base = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: iterations || 310000, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  }
  async function seal(secret, password, iterations = 310000) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await deriveKey(password, salt, iterations), enc.encode(secret));
    return { v: 1, iter: iterations, salt: CORE.b64FromBytes(salt), iv: CORE.b64FromBytes(iv), ct: CORE.b64FromBytes(new Uint8Array(ct)) };
  }
  async function unseal(box, password) {
    const key = await deriveKey(password, CORE.bytesFromB64(box.salt), box.iter);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: CORE.bytesFromB64(box.iv) }, key, CORE.bytesFromB64(box.ct));
    return dec.decode(pt);
  }
  const device = {
    get() { try { return JSON.parse(localStorage.getItem(DEVICE_KEY) || "null"); } catch (e) { return null; } },
    set(v) { localStorage.setItem(DEVICE_KEY, JSON.stringify(v)); },
    clear() { localStorage.removeItem(DEVICE_KEY); },
  };

  /* ---- optional shared key: the same encrypted token saved in the site (admin/key.json), so any device
     can unlock with just the password. Anyone can download that file and guess passwords offline, so this
     is only as strong as the password: a long passphrase is safe, a short number is not. */
  const KEY_FILE = "admin/key.json", SHARED_ITER = 1000000;
  async function fetchSharedKey() {
    try {
      const r = await fetch(SITE_ROOT + KEY_FILE + "?t=" + Date.now(), { cache: "no-store" });
      if (!r.ok) return null;
      const k = await r.json();
      return k && k.box && k.repo ? k : null;
    } catch (e) { return null; }
  }
  const weakPassword = pw => pw.length < 12 || /^\d+$/.test(pw);

  /* =================================================================== GitHub API */
  function GitHub(token, repo, branch) {
    const api = async (method, path, body) => {
      const res = await fetch("https://api.github.com" + path, {
        method, cache: "no-store",
        headers: Object.assign({ Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" }, body ? { "Content-Type": "application/json" } : {}),
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        let msg = res.statusText; try { msg = (await res.json()).message || msg; } catch (e) {}
        const err = new Error(`GitHub said: ${msg} (${res.status})`); err.status = res.status; throw err;
      }
      return res.status === 204 ? null : res.json();
    };
    const R = "/repos/" + repo;
    return {
      repo, branch,
      info: () => api("GET", R),
      head: async () => (await api("GET", `${R}/git/ref/heads/${encodeURIComponent(branch).replace(/%2F/g, "/")}`)).object.sha,
      commit: sha => api("GET", `${R}/git/commits/${sha}`),
      tree: sha => api("GET", `${R}/git/trees/${sha}?recursive=1`),
      blob: sha => api("GET", `${R}/git/blobs/${sha}`),
      createBlob: b64 => api("POST", `${R}/git/blobs`, { content: b64, encoding: "base64" }),
      createTree: (base, entries) => api("POST", `${R}/git/trees`, base ? { base_tree: base, tree: entries } : { tree: entries }),
      createCommit: (message, tree, parents) => api("POST", `${R}/git/commits`, { message, tree, parents }),
      updateRef: sha => api("PATCH", `${R}/git/refs/heads/${branch}`, { sha, force: false }),
      commits: dir => api("GET", `${R}/commits?sha=${encodeURIComponent(branch)}&per_page=25${dir ? "&path=" + encodeURIComponent(dir) : ""}`),
    };
  }

  /* =================================================================== drafts (IndexedDB, so images fit) */
  const idb = {
    db: null,
    open() {
      if (this.db) return Promise.resolve(this.db);
      return new Promise((res, rej) => {
        const r = indexedDB.open("pf-editor", 1);
        r.onupgradeneeded = () => r.result.createObjectStore("kv");
        r.onsuccess = () => res((this.db = r.result));
        r.onerror = () => rej(r.error);
      });
    },
    async get(k) { const db = await this.open(); return new Promise((res, rej) => { const q = db.transaction("kv").objectStore("kv").get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); }); },
    async put(k, v) { const db = await this.open(); return new Promise((res, rej) => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); }); },
    async del(k) { const db = await this.open(); return new Promise(res => { const t = db.transaction("kv", "readwrite"); t.objectStore("kv").delete(k); t.oncomplete = res; t.onerror = res; }); },
  };

  /* =================================================================== state */
  const S = {
    gh: null, dev: null, dir: "",
    base: null,              // { head, files: { path: { sha, text } } }
    pf: null, pfHeader: "", cfg: null, cfgHeader: "",
    classic: new Map(),      // pageId -> { doc, baseline, uidNext }
    media: new Map(),        // site-relative path -> Blob (new uploads)
    mediaURL: new Map(),     // site-relative path -> blob: URL
    page: "home", look: "studio",
    sel: null,               // { kind: 'studio', item, field } | { kind: 'classic', ... }
    undo: [], redo: [], log: [], ver: Date.now().toString(36),
    tab: "edit", width: "", scroll: 0, win: null, editingSnap: null,
  };
  const repoPath = f => (S.dir ? S.dir.replace(/\/+$/, "") + "/" : "") + f;
  const pageDef = id => PAGES.find(p => p.id === id);

  /* ---- classic documents: parsed once, every element tagged with data-pf-uid so preview and source stay in sync */
  function parseHTML(text) { return new DOMParser().parseFromString(text, "text/html"); }
  function tagUids(doc, start = 1) { let n = start; doc.body.querySelectorAll("*").forEach(el => { if (!el.hasAttribute("data-pf-uid")) el.setAttribute("data-pf-uid", "u" + n++); }); return n; }
  function serializeClassic(doc, keepUids) {
    const c = doc.cloneNode(true);
    if (!keepUids) c.querySelectorAll("[data-pf-uid]").forEach(el => el.removeAttribute("data-pf-uid"));
    c.querySelectorAll("[contenteditable]").forEach(el => el.removeAttribute("contenteditable"));
    return "<!DOCTYPE html>\n" + c.documentElement.outerHTML + "\n";
  }
  function classicFor(id) {
    if (S.classic.has(id)) return S.classic.get(id);
    const text = S.base.files[pageDef(id).file].text;
    const doc = parseHTML(text);
    const baseline = serializeClassic(doc);
    const entry = { doc, baseline, uidNext: tagUids(doc) };
    S.classic.set(id, entry);
    return entry;
  }
  const srcEl = (id, uid) => classicFor(id).doc.querySelector(`[data-pf-uid="${uid}"]`);

  /* =================================================================== undo / redo / dirty state */
  function snapshot() {
    const classic = {};
    S.classic.forEach((c, id) => { classic[id] = c.doc.documentElement.outerHTML; });
    return { pf: JSON.stringify(S.pf), cfg: JSON.stringify(S.cfg), classic };
  }
  function restore(snap) {
    S.pf = JSON.parse(snap.pf); S.cfg = JSON.parse(snap.cfg);
    Object.keys(snap.classic).forEach(id => {
      const c = classicFor(id);
      c.doc = parseHTML("<!DOCTYPE html>" + snap.classic[id]);
      c.uidNext = tagUids(c.doc, c.uidNext);
    });
  }
  function checkpoint(label) {
    S.undo.push(snapshot()); if (S.undo.length > 40) S.undo.shift();
    S.redo = [];
    if (label) S.log.push(label);
    changed();
  }
  function undo() { if (!S.undo.length) return; S.redo.push(snapshot()); restore(S.undo.pop()); changed(); refresh(); renderPanel(); }
  function redo() { if (!S.redo.length) return; S.undo.push(snapshot()); restore(S.redo.pop()); changed(); refresh(); renderPanel(); }

  function changedFiles() {
    const out = [];
    if (JSON.stringify(S.pf) !== JSON.stringify(CORE.parseDataFile(S.base.files[CONTENT].text, "PF").data)) out.push({ path: CONTENT, text: CORE.writeDataFile(S.pfHeader, "PF", S.pf) });
    if (JSON.stringify(S.cfg) !== JSON.stringify(baseConfig())) out.push({ path: CONFIG, text: CORE.writeDataFile(S.cfgHeader, "PF_SITE", S.cfg) });
    // Classic pages: edited ones are re-serialized; when Studio data/settings changed, every page also gets a new
    // ?v= on content.js / site-config.js so visitors' browsers fetch the new data instead of a cached copy.
    const dataChanged = out.length > 0;
    PAGES.forEach(pg => {
      const c = S.classic.get(pg.id), baseText = S.base.files[pg.file].text;
      const edited = c && serializeClassic(c.doc) !== c.baseline;
      let t = edited ? serializeClassic(c.doc) : baseText;
      if (dataChanged) t = t.replace(/((?:studio\/content|site-config)\.js)\?v=[\w-]+/g, "$1?v=" + S.ver);
      if (edited || t !== baseText) out.push({ path: pg.file, text: t });
    });
    const all = out.map(f => f.text).join("\n");
    S.media.forEach((blob, p) => { if (all.indexOf(p) > -1) out.push({ path: p, blob }); });
    return out;
  }
  function baseConfig() { const f = S.base.files[CONFIG]; return f ? CORE.parseDataFile(f.text, "PF_SITE").data : CORE.clone(DEFAULT_CONFIG); }

  let changedT;
  function changed() {
    clearTimeout(changedT);
    changedT = setTimeout(() => {
      const n = changedFiles().length;
      $("#status").textContent = n ? `${n} unpublished change${n > 1 ? "s" : ""}` : "No changes";
      $("#status").classList.toggle("dirty", !!n);
      $("#pushBtn").disabled = !n; $("#discardBtn").disabled = !n && !S.undo.length;
      $("#undoBtn").disabled = !S.undo.length; $("#redoBtn").disabled = !S.redo.length;
      saveDraft();
    }, 250);
  }

  let draftT;
  function saveDraft() {
    clearTimeout(draftT);
    draftT = setTimeout(async () => {
      const files = changedFiles();
      const key = "draft:" + S.gh.repo + "@" + S.gh.branch;
      if (!files.length) { await idb.del(key); return; }
      const classic = {};
      S.classic.forEach((c, id) => { const t = serializeClassic(c.doc); if (t !== c.baseline) classic[id] = t; });
      await idb.put(key, { savedAt: Date.now(), head: S.base.head, pf: S.pf, cfg: S.cfg, classic, media: Array.from(S.media.entries()), log: S.log });
    }, 600);
  }

  /* =================================================================== loading the site from GitHub */
  async function loadBase() {
    const head = await S.gh.head();
    const commit = await S.gh.commit(head);
    const tree = await S.gh.tree(commit.tree.sha);
    const map = {}; tree.tree.forEach(e => { if (e.type === "blob") map[e.path] = e.sha; });
    const files = {};
    const wanted = [CONTENT, CONFIG].concat(PAGES.map(p => p.file));
    await Promise.all(wanted.map(async f => {
      const sha = map[repoPath(f)];
      if (!sha) { if (f === CONFIG) return; throw new Error(`"${repoPath(f)}" isn't in the repo. Check the site folder in the connection settings.`); }
      const b = await S.gh.blob(sha);
      files[f] = { sha, text: dec.decode(CORE.bytesFromB64(b.content)) };
    }));
    S.base = { head, tree: commit.tree.sha, files };
    const pf = CORE.parseDataFile(files[CONTENT].text, "PF"); S.pf = pf.data; S.pfHeader = pf.header;
    if (files[CONFIG]) { const c = CORE.parseDataFile(files[CONFIG].text, "PF_SITE"); S.cfg = c.data; S.cfgHeader = c.header; }
    else { S.cfg = CORE.clone(DEFAULT_CONFIG); S.cfgHeader = "/* Site settings. DATA ONLY: rewritten by the site editor (/admin). */\n"; }
    S.classic.clear(); S.undo = []; S.redo = []; S.log = [];
  }
  async function maybeRestoreDraft() {
    const key = "draft:" + S.gh.repo + "@" + S.gh.branch;
    const d = await idb.get(key);
    if (!d) return;
    const when = new Date(d.savedAt).toLocaleString();
    const ok = await ask("Unpublished changes found", `You have changes from <b>${esc(when)}</b> that were never pushed. Keep working on them?`, "Keep my changes");
    if (!ok) { await idb.del(key); return; }
    S.pf = d.pf; S.cfg = d.cfg; S.log = d.log || [];
    (d.media || []).forEach(([p, blob]) => addMedia(p, blob));
    Object.keys(d.classic || {}).forEach(id => {
      const c = classicFor(id);
      c.doc = parseHTML(d.classic[id]); c.uidNext = tagUids(c.doc);
    });
    if (d.head !== S.base.head) toast("The site changed on GitHub since these edits. Push will check for conflicts.");
  }
  function addMedia(path, blob) {
    S.media.set(path, blob);
    if (!S.mediaURL.has(path)) S.mediaURL.set(path, URL.createObjectURL(blob));
  }

  /* =================================================================== preview */
  const jsonForScript = v => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
  function previewHTML() {
    const def = pageDef(S.page), c = classicFor(S.page);
    const doc = c.doc.cloneNode(true);
    const dir = def.file.includes("/") ? def.file.slice(0, def.file.lastIndexOf("/") + 1) : "";
    const base = doc.createElement("base"); base.href = SITE_ROOT + dir;
    const flags = doc.createElement("script");
    const media = {}; S.mediaURL.forEach((u, p) => { media[p] = u; });
    flags.textContent = `window.PF_EDIT=1;window.PF_FORCE_LOOK=${jsonForScript(S.look)};window.PF_MEDIA=${jsonForScript(media)};`;
    doc.head.insertBefore(flags, doc.head.firstChild);
    doc.head.insertBefore(base, doc.head.firstChild);
    doc.querySelectorAll("script[src]").forEach(s => {
      const src = s.getAttribute("src") || "";
      let inline = null;
      if (/(^|\/)site-config\.js(\?|$)/.test(src)) inline = `window.PF_SITE=${jsonForScript(S.cfg)};`;
      if (/(^|\/)studio\/content\.js(\?|$)/.test(src)) inline = `window.PF=${jsonForScript(S.pf)};`;
      if (inline !== null) { const n = doc.createElement("script"); n.textContent = inline; s.replaceWith(n); }
    });
    const agent = doc.createElement("script"); agent.src = SITE_ROOT + "admin/agent.js?v=" + Date.now();
    doc.body.appendChild(agent);
    return "<!DOCTYPE html>\n" + doc.documentElement.outerHTML;
  }
  let refreshT;
  function refresh(keepScroll = true) {
    clearTimeout(refreshT);
    refreshT = setTimeout(() => {
      const f = $("#preview");
      if (keepScroll && S.win) { try { S.scroll = S.win.scrollY; } catch (e) {} } else S.scroll = 0;
      $("#frameLoading").classList.add("on");
      S.win = null;
      f.srcdoc = previewHTML();
    }, 60);
  }

  /* =================================================================== API used by agent.js inside the preview */
  const ED = window.PFEditor = {
    siteRoot: SITE_ROOT,
    look: () => S.look,
    agentReady(win) {
      S.win = win;
      $("#frameLoading").classList.remove("on");
      try { win.scrollTo(0, S.scroll); } catch (e) {}
      if (S.sel) highlightSelection();
    },
    pageForHref(href) {
      const h = String(href).split("#")[0].split("?")[0];
      const p = PAGES.find(p => h === SITE_ROOT + p.file || (p.file === "index.html" && h === SITE_ROOT));
      return p ? p.id : null;
    },
    openPage(id) { setPage(id); },

    /* ---- Studio */
    editStart() { S.editingSnap = snapshot(); },
    editEnd(label) {
      if (!S.editingSnap) return;
      if (S.editingSnap.pf !== JSON.stringify(S.pf) || Object.keys(S.editingSnap.classic).some(id => S.editingSnap.classic[id] !== classicFor(id).doc.documentElement.outerHTML)) {
        S.undo.push(S.editingSnap); S.redo = []; if (label) S.log.push(label);
      }
      S.editingSnap = null; changed();
    },
    setValue(path, value, inline) {
      if (!inline) checkpoint();
      CORE.set(S.pf, path, value);
      if (!S.log.length || !/edited text/.test(S.log[S.log.length - 1])) S.log.push(`Studio · ${pageDef(S.page).label}: edited text`);
      changed();
      const input = $(`#panel [data-path="${CSS.escape(path)}"]`);
      if (input && D.activeElement !== input && "value" in input) input.value = value;
      if (!inline) refresh();
    },
    select(item, field) { S.sel = { kind: "studio", item: item || null, field: field || null }; S.tab = "edit"; renderPanel(); highlightSelection(); },
    listAction(path, act) { listAction(path, act); },
    sectionAction(id, act) { sectionAction(id, act); },
    refresh() { refresh(); },

    /* ---- Classic */
    classicText(uid, html) {
      const el = srcEl(S.page, uid); if (!el) return;
      el.innerHTML = html;
      const c = classicFor(S.page); c.uidNext = tagUids(c.doc, c.uidNext); // new nodes typed in get ids too
      if (!S.log.length || !/Classic.*edited text/.test(S.log[S.log.length - 1])) S.log.push(`Classic · ${pageDef(S.page).label}: edited text`);
      changed();
    },
    classicSelect(info) { S.sel = Object.assign({ kind: "classic" }, info); S.tab = "edit"; renderPanel(); highlightSelection(); },
    classicBlock(uid, act) { classicBlock(uid, act); },
  };

  function liveDoc() { try { return S.win && S.win.document; } catch (e) { return null; } }
  function highlightSelection() {
    const d = liveDoc(); if (!d) return;
    d.querySelectorAll(".pfa-sel").forEach(el => el.classList.remove("pfa-sel"));
    let el = null;
    if (S.sel && S.sel.kind === "studio" && S.sel.item) el = d.querySelector(`[data-item="${CSS.escape(S.sel.item)}"]`);
    if (S.sel && S.sel.kind === "classic") el = d.querySelector(`[data-pf-uid="${S.sel.block || S.sel.uid}"]`);
    if (el) el.classList.add("pfa-sel");
  }

  /* =================================================================== Studio list / section actions */
  function listAction(path, act) {
    if (act === "add") {
      const arr = CORE.get(S.pf, path); if (!Array.isArray(arr)) return;
      checkpoint(`Studio · added ${CORE.noun(path)}`);
      arr.push(arr.length ? CORE.freshCopy(arr[arr.length - 1], CORE.noun(path)) : CORE.emptyItem(path));
      refresh(); S.sel = { kind: "studio", item: path + "." + (arr.length - 1) }; S.tab = "edit"; renderPanel();
      return;
    }
    const { list, index } = CORE.parent(path);
    const arr = CORE.get(S.pf, list); if (!Array.isArray(arr) || typeof index !== "number") return;
    if (act === "del") {
      ask("Delete this?", `Remove <b>${esc(CORE.itemTitle(arr[index], index))}</b>? You can undo this.`, "Delete", true).then(ok => {
        if (!ok) return;
        checkpoint(`Studio · removed ${CORE.noun(list)} "${CORE.itemTitle(arr[index], index)}"`);
        arr.splice(index, 1); S.sel = null; refresh(); renderPanel();
      });
      return;
    }
    checkpoint(act === "dup" ? `Studio · duplicated ${CORE.noun(list)}` : `Studio · reordered ${CORE.noun(list)}s`);
    if (act === "dup") arr.splice(index + 1, 0, CORE.clone(arr[index]));
    if (act === "up" && index > 0) arr.splice(index - 1, 0, arr.splice(index, 1)[0]);
    if (act === "down" && index < arr.length - 1) arr.splice(index + 1, 0, arr.splice(index, 1)[0]);
    refresh(); renderPanel();
  }
  function sectionAction(id, act) {
    const pg = S.pf[pageDef(S.page).key];
    if (!Array.isArray(pg.sections)) pg.sections = Object.keys(pageDef(S.page).secs);
    const arr = pg.sections, i = arr.indexOf(id);
    checkpoint(`Studio · ${pageDef(S.page).label}: ${act === "hide" ? "hid" : act === "show" ? "showed" : "moved"} a section`);
    if (act === "hide" && i > -1) arr.splice(i, 1);
    if (act === "show" && i < 0) arr.push(id);
    if (act === "up" && i > 0) arr.splice(i - 1, 0, arr.splice(i, 1)[0]);
    if (act === "down" && i > -1 && i < arr.length - 1) arr.splice(i + 1, 0, arr.splice(i, 1)[0]);
    refresh(); renderPanel();
  }

  /* =================================================================== Classic block actions (on the source document) */
  const isContentEl = el => el && !/^(SCRIPT|STYLE|LINK|META|NOSCRIPT)$/.test(el.tagName);
  function siblingOf(el, dir) { let s = el[dir]; while (s && !isContentEl(s)) s = s[dir]; return s; }
  function classicBlock(uid, act) {
    const el = srcEl(S.page, uid); if (!el) return;
    const label = el.matches('[data-colibri-component="section"]') ? "section" : "block";
    if (act === "del") {
      ask("Delete this " + label + "?", "It will be removed from the Classic design. You can undo this.", "Delete", true).then(ok => {
        if (!ok) return;
        checkpoint(`Classic · ${pageDef(S.page).label}: deleted a ${label}`);
        el.remove(); S.sel = null; refresh(); renderPanel();
      });
      return;
    }
    checkpoint(`Classic · ${pageDef(S.page).label}: ${({ up: "moved", down: "moved", dup: "duplicated", hide: "hid/showed" })[act]} a ${label}`);
    if (act === "up") { const p = siblingOf(el, "previousElementSibling"); if (p) p.before(el); }
    if (act === "down") { const n = siblingOf(el, "nextElementSibling"); if (n) n.after(el); }
    if (act === "dup") {
      const c = classicFor(S.page), copy = el.cloneNode(true);
      [copy].concat(Array.from(copy.querySelectorAll("*"))).forEach(n => n.setAttribute("data-pf-uid", "u" + c.uidNext++));
      el.after(copy);
    }
    if (act === "hide") {
      if (el.hasAttribute("data-pf-hidden")) { el.removeAttribute("data-pf-hidden"); el.style.removeProperty("display"); if (!el.getAttribute("style")) el.removeAttribute("style"); }
      else { el.setAttribute("data-pf-hidden", ""); el.style.setProperty("display", "none"); }
    }
    refresh(); renderPanel();
  }
  function relFromPage(sitePath) { const depth = pageDef(S.page).file.split("/").length - 1; return "../".repeat(depth) + sitePath; }

  /* =================================================================== images */
  function pickImage() {
    return new Promise(resolve => {
      const inp = D.createElement("input"); inp.type = "file"; inp.accept = "image/*";
      inp.onchange = async () => {
        const file = inp.files && inp.files[0]; if (!file) return resolve(null);
        try { resolve(await processImage(file)); } catch (e) { toast("Couldn't read that image: " + e.message, "err"); resolve(null); }
      };
      inp.click();
    });
  }
  async function processImage(file) {
    let blob = file, ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) {
      const bmp = await createImageBitmap(file);
      const max = 2000, scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
      const cv = D.createElement("canvas"); cv.width = Math.round(bmp.width * scale); cv.height = Math.round(bmp.height * scale);
      cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
      const keepPng = file.type === "image/png" && file.size < 1500000;
      blob = await new Promise(r => cv.toBlob(r, keepPng ? "image/png" : "image/jpeg", 0.86));
      ext = keepPng ? "png" : "jpg";
    }
    if (blob.size > 20 * 1024 * 1024) throw new Error("image is over 20 MB");
    const d = new Date(), stamp = d.toISOString().replace(/[-:T]/g, "").slice(0, 14);
    const path = `media/${stamp}-${CORE.slug(file.name)}.${ext}`;
    addMedia(path, blob);
    return path;
  }
  async function replaceStudioImage(path) {
    const p = await pickImage(); if (!p) return;
    checkpoint(`Studio · ${pageDef(S.page).label}: replaced an image`);
    CORE.set(S.pf, path, p); refresh(); renderPanel();
  }
  async function replaceClassicImage(uid, isBg) {
    const p = await pickImage(); if (!p) return;
    const el = srcEl(S.page, uid); if (!el) return;
    checkpoint(`Classic · ${pageDef(S.page).label}: replaced an image`);
    const rel = relFromPage(p);
    if (isBg) el.style.setProperty("background-image", `url("${rel}")`);
    else { el.setAttribute("src", rel); el.removeAttribute("srcset"); el.removeAttribute("sizes"); }
    const live = liveDoc() && liveDoc().querySelector(`[data-pf-uid="${uid}"]`);
    if (live) { if (isBg) live.style.backgroundImage = `url("${S.mediaURL.get(p)}")`; else { live.removeAttribute("srcset"); live.src = S.mediaURL.get(p); } }
    changed(); renderPanel();
  }
  const imgURL = p => (S.mediaURL.get(p) || (/^(https?:|blob:|data:)/.test(p) ? p : SITE_ROOT + p));

  /* =================================================================== side panel */
  function setTab(t) { S.tab = t; $$("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === t)); renderPanel(); }
  const narrow = () => matchMedia("(max-width: 760px)").matches;
  function sheet(open) { $(".side").classList.toggle("open", open); }
  function renderPanel() {
    if (narrow() && (S.sel || S.tab !== "edit")) sheet(true);
    $$("#tabs button").forEach(b => b.classList.toggle("on", b.dataset.tab === S.tab));
    const p = $("#panel");
    const fn = { edit: panelEdit, page: panelPage, settings: panelSettings, history: panelHistory }[S.tab];
    p.innerHTML = ""; fn(p);
  }

  function panelEdit(p) {
    if (!S.sel) {
      p.innerHTML = `<div class="empty"><b>Click anything in the preview</b>Text: click and type.<br>Images, projects and cards: click to edit them here.<br>Use the ↑ ↓ ⧉ ✕ buttons that appear on hover to move, copy or delete.</div>`;
      return;
    }
    if (S.sel.kind === "studio") {
      const item = S.sel.item || pageDef(S.page).key;
      const val = CORE.get(S.pf, item);
      if (val === undefined) { S.sel = null; return panelEdit(p); }
      const { list, index } = CORE.parent(item);
      const inList = typeof index === "number" && Array.isArray(CORE.get(S.pf, list));
      p.innerHTML = `<h2>${esc(inList ? CORE.itemTitle(val, index) : CORE.pretty(item.split(".").pop()))}</h2><p class="crumb">Studio · ${esc(item)}</p>`;
      if (inList) {
        const row = D.createElement("div"); row.className = "row"; row.style.marginBottom = "14px";
        row.innerHTML = `<button class="btn sm" data-a="up">↑ Move up</button><button class="btn sm" data-a="down">↓ Down</button><button class="btn sm" data-a="dup">⧉ Duplicate</button><button class="btn sm danger" data-a="del">✕ Delete</button>`;
        row.onclick = e => { const a = e.target.closest("[data-a]"); if (a) listAction(item, a.dataset.a); };
        p.appendChild(row);
      }
      p.appendChild(form(item, val));
      if (S.sel.field) { const f = $(`#panel [data-path="${CSS.escape(S.sel.field)}"]`); if (f) { f.classList.add("hl"); f.scrollIntoView({ block: "center" }); } }
      return;
    }
    // classic selection
    const s = S.sel, el = srcEl(S.page, s.uid);
    p.innerHTML = `<h2>${esc(s.title || "Selected")}</h2><p class="crumb">Classic · ${esc(pageDef(S.page).label)}</p>`;
    if (s.text) p.insertAdjacentHTML("beforeend", `<p class="hint">Type directly in the preview. Formatting shortcuts like Cmd/Ctrl+B work.</p>`);
    if (s.img && el) {
      const cur = el.getAttribute("src") || "";
      const live = liveDoc() && liveDoc().querySelector(`[data-pf-uid="${s.uid}"]`);
      p.insertAdjacentHTML("beforeend", `<h3>Image</h3><div class="imgf"><img src="${esc(live ? live.currentSrc || live.src : cur)}" alt=""><div class="grow"><button class="btn primary" data-img>Replace image…</button></div></div>
        <label class="f" style="margin-top:12px"><span>Alt text</span><input class="in" data-alt value="${esc(el.getAttribute("alt") || "")}"><small>Describes the image for screen readers and search engines.</small></label>`);
      $("[data-img]", p).onclick = () => replaceClassicImage(s.uid, false);
      $("[data-alt]", p).onchange = e => { checkpoint(); el.setAttribute("alt", e.target.value); changed(); };
    }
    if (s.bg) {
      p.insertAdjacentHTML("beforeend", `<h3>Background image</h3><button class="btn primary" data-bg>Replace background…</button>`);
      $("[data-bg]", p).onclick = () => replaceClassicImage(s.bg, true);
    }
    if (s.link) {
      const a = srcEl(S.page, s.link);
      if (a) {
        p.insertAdjacentHTML("beforeend", `<h3>Link</h3><label class="f"><span>Goes to</span><input class="in" data-href value="${esc(a.getAttribute("href") || "")}"><small>A web address (https://…), or a page like ../projects/index.html</small></label>
          <label class="chk"><input type="checkbox" data-blank ${a.getAttribute("target") === "_blank" ? "checked" : ""}> Open in a new tab</label>`);
        const apply = () => {
          checkpoint(`Classic · ${pageDef(S.page).label}: changed a link`);
          const href = $("[data-href]", p).value.trim(), blank = $("[data-blank]", p).checked;
          a.setAttribute("href", href); blank ? (a.setAttribute("target", "_blank"), a.setAttribute("rel", "noopener")) : a.removeAttribute("target");
          const live = liveDoc() && liveDoc().querySelector(`[data-pf-uid="${s.link}"]`);
          if (live) { live.setAttribute("href", href); blank ? live.setAttribute("target", "_blank") : live.removeAttribute("target"); }
          changed();
        };
        $("[data-href]", p).onchange = apply; $("[data-blank]", p).onchange = apply;
      }
    }
    if (s.block) {
      const b = srcEl(S.page, s.block), hidden = b && b.hasAttribute("data-pf-hidden");
      p.insertAdjacentHTML("beforeend", `<h3>${esc(s.blockLabel || "Block")}</h3><div class="row" style="flex-wrap:wrap"><button class="btn sm" data-b="up">↑ Move up</button><button class="btn sm" data-b="down">↓ Down</button><button class="btn sm" data-b="dup">⧉ Duplicate</button><button class="btn sm" data-b="hide">${hidden ? "Show" : "Hide"}</button><button class="btn sm danger" data-b="del">✕ Delete</button></div>
        <p class="hint" style="margin-top:8px">To add a new project in Classic, duplicate a similar section, then change its text and pictures.</p>`);
      $$("[data-b]", p).forEach(x => x.onclick = () => classicBlock(s.block, x.dataset.b));
    }
  }

  /* ---- generic form for any piece of Studio content */
  function form(path, val) {
    const wrap = D.createElement("div");
    if (val && typeof val === "object" && !Array.isArray(val)) Object.keys(val).forEach(k => wrap.appendChild(field(path + "." + k, k, val[k])));
    else wrap.appendChild(field(path, path.split(".").pop(), val));
    return wrap;
  }
  function field(path, key, val) {
    const box = D.createElement("div");
    const label = CORE.pretty(key);
    if (key === "sections" && Array.isArray(val)) return sectionManager(path);
    if (typeof val === "string") {
      if (CORE.isImageField(key, val)) {
        box.className = "f";
        box.innerHTML = `<span>${esc(label)}</span><div class="imgf"><img src="${esc(imgURL(val))}" alt=""><div class="grow"><button class="btn sm primary" type="button">Replace image…</button><input class="in" data-path="${esc(path)}" value="${esc(val)}"></div></div>`;
        $("button", box).onclick = () => replaceStudioImage(path);
        bindInput($("input", box), path);
        return box;
      }
      if (/^(accent|color|colour)$/i.test(key)) {
        box.className = "f";
        box.innerHTML = `<span>${esc(label)}</span><div class="colorf"><input type="color" value="${esc(/^#[0-9a-f]{6}$/i.test(val) ? val : "#00efe1")}"><input class="in" data-path="${esc(path)}" value="${esc(val)}"><button class="btn sm" type="button" title="Remove colour">None</button></div>`;
        const [color, text] = $$("input", box);
        color.oninput = () => { text.value = color.value; text.dispatchEvent(new Event("input")); };
        $("button", box).onclick = () => { checkpoint(); const { list, index } = CORE.parent(path); delete CORE.get(S.pf, list)[index]; refresh(); renderPanel(); };
        bindInput(text, path);
        return box;
      }
      box.className = "f";
      const long = CORE.isLongText(key, val);
      box.innerHTML = `<span>${esc(label)}</span>${long ? `<textarea class="ta" data-path="${esc(path)}">${esc(val)}</textarea>` : `<input class="in" data-path="${esc(path)}" value="${esc(val)}">`}`;
      bindInput($("[data-path]", box), path);
      return box;
    }
    if (typeof val === "number") {
      box.className = "f";
      box.innerHTML = `<span>${esc(label)}</span><input class="in" type="number" step="any" data-path="${esc(path)}" value="${esc(val)}">`;
      bindInput($("input", box), path, v => (v === "" ? 0 : +v));
      return box;
    }
    if (typeof val === "boolean") {
      box.innerHTML = `<label class="chk"><input type="checkbox" ${val ? "checked" : ""}> ${esc(label)}</label>`;
      $("input", box).onchange = e => { ED.setValue(path, e.target.checked); };
      return box;
    }
    if (Array.isArray(val)) return listField(path, key, val);
    if (val && typeof val === "object") {
      const fs = D.createElement("fieldset"); fs.className = "fs";
      fs.innerHTML = `<legend>${esc(label)}</legend>`;
      Object.keys(val).forEach(k => fs.appendChild(field(path + "." + k, k, val[k])));
      return fs;
    }
    return box;
  }
  function bindInput(input, path, cast = v => v) {
    let first = true, t;
    input.addEventListener("input", () => {
      if (first) { checkpoint(); first = false; }
      CORE.set(S.pf, path, cast(input.value));
      changed();
      clearTimeout(t); t = setTimeout(() => refresh(), 500);
    });
    input.addEventListener("blur", () => { first = true; });
  }
  function listField(path, key, arr) {
    const box = D.createElement("div"); box.className = "lst";
    const noun = CORE.noun(path);
    box.innerHTML = `<div class="lst-h"><span>${esc(CORE.pretty(key))} <small style="color:#8c8f94;font-weight:400">(${arr.length})</small></span><button class="btn sm" type="button" data-add>+ Add ${esc(noun)}</button></div>`;
    $("[data-add]", box).onclick = () => { listAction(path, "add"); };
    arr.forEach((v, i) => {
      const ip = path + "." + i;
      const acts = `<span class="acts"><button type="button" title="Move up" data-a="up">↑</button><button type="button" title="Move down" data-a="down">↓</button><button type="button" title="Duplicate" data-a="dup">⧉</button><button type="button" class="del" title="Delete" data-a="del">✕</button></span>`;
      let li;
      if (v && typeof v === "object") {
        li = D.createElement("details"); li.className = "li";
        li.innerHTML = `<summary><span class="t">${esc(CORE.itemTitle(v, i))}</span>${acts}</summary><div class="body"></div>`;
        li.addEventListener("toggle", () => { const b = $(".body", li); if (li.open && !b.childElementCount) b.appendChild(form(ip, v)); });
      } else {
        li = D.createElement("div"); li.className = "li flat";
        const g = D.createElement("div"); g.className = "grow"; g.appendChild(field(ip, CORE.isImageField(key, v) ? "src" : (String(v).length > 60 ? "text" : "item"), v));
        const lbl = g.querySelector(".f > span"); if (lbl) lbl.remove();
        li.appendChild(g); li.insertAdjacentHTML("beforeend", acts);
      }
      $(".acts", li).addEventListener("click", e => { const a = e.target.closest("[data-a]"); if (!a) return; e.preventDefault(); e.stopPropagation(); listAction(ip, a.dataset.a); });
      box.appendChild(li);
    });
    return box;
  }
  function sectionManager(path) {
    const def = pageDef(S.page), arr = CORE.get(S.pf, path) || [];
    const box = D.createElement("div");
    box.innerHTML = `<h3 style="margin-top:0">Sections (Studio)</h3><p class="hint">Turn sections on or off and change their order.</p>`;
    const ul = D.createElement("ul"); ul.className = "ol";
    const all = arr.concat(Object.keys(def.secs).filter(id => !arr.includes(id)));
    all.forEach(id => {
      const on = arr.includes(id);
      const li = D.createElement("li"); if (!on) li.className = "off";
      li.innerHTML = `<label class="chk" style="margin:0"><input type="checkbox" ${on ? "checked" : ""}></label><span class="t">${esc(def.secs[id] || id)}</span><span class="acts"><button type="button" data-a="up" ${on ? "" : "disabled"}>↑</button><button type="button" data-a="down" ${on ? "" : "disabled"}>↓</button></span>`;
      $("input", li).onchange = e => sectionAction(id, e.target.checked ? "show" : "hide");
      $(".acts", li).onclick = e => { const a = e.target.closest("[data-a]"); if (a) sectionAction(id, a.dataset.a); };
      ul.appendChild(li);
    });
    box.appendChild(ul);
    return box;
  }

  function panelPage(p) {
    const def = pageDef(S.page);
    if (S.look === "studio") {
      p.innerHTML = `<h2>${esc(def.label)} · Studio</h2><p class="hint">Everything on this page of the Studio design. Click a heading to open it.</p>`;
      const pg = S.pf[def.key];
      if (!Array.isArray(pg.sections)) pg.sections = Object.keys(def.secs);
      p.appendChild(sectionManager(def.key + ".sections"));
      Object.keys(pg).filter(k => k !== "sections").forEach(k => p.appendChild(field(def.key + "." + k, k, pg[k])));
      return;
    }
    p.innerHTML = `<h2>${esc(def.label)} · Classic</h2><p class="hint">The blocks on this page, top to bottom. Hover a block in the preview for the same buttons.</p>`;
    const doc = classicFor(S.page).doc;
    const secs = Array.from(doc.querySelectorAll('[data-colibri-component="section"]'));
    if (!secs.length) { p.insertAdjacentHTML("beforeend", `<div class="empty">No editable sections found.</div>`); return; }
    const ul = D.createElement("ul"); ul.className = "ol";
    secs.forEach((s, i) => {
      const h = s.querySelector("h1,h2,h3,h4,p");
      const name = h ? h.textContent.trim().replace(/\s+/g, " ").slice(0, 60) : "Section " + (i + 1);
      const uid = s.getAttribute("data-pf-uid"), hidden = s.hasAttribute("data-pf-hidden");
      const li = D.createElement("li"); if (hidden) li.className = "off";
      li.innerHTML = `<span class="t">${esc(name || "Section " + (i + 1))}</span><span class="acts"><button type="button" title="Move up" data-b="up">↑</button><button type="button" title="Move down" data-b="down">↓</button><button type="button" title="Duplicate" data-b="dup">⧉</button><button type="button" title="${hidden ? "Show" : "Hide"}" data-b="hide">${hidden ? "◌" : "◉"}</button><button type="button" class="del" title="Delete" data-b="del">✕</button></span>`;
      $(".acts", li).onclick = e => { const b = e.target.closest("[data-b]"); if (b) classicBlock(uid, b.dataset.b); };
      li.querySelector(".t").onclick = () => { const live = liveDoc() && liveDoc().querySelector(`[data-pf-uid="${uid}"]`); if (live) live.scrollIntoView({ behavior: "smooth", block: "start" }); };
      ul.appendChild(li);
    });
    p.appendChild(ul);
  }

  function panelSettings(p) {
    const c = S.cfg, both = c.looks.classic && c.looks.studio;
    p.innerHTML = `<h2>Site settings</h2><p class="hint">These apply to the whole site after you push.</p>
      <h3>Designs</h3>
      <label class="chk"><input type="checkbox" data-look="classic" ${c.looks.classic ? "checked" : ""}><span>Classic<small>The original WordPress design</small></span></label>
      <label class="chk"><input type="checkbox" data-look="studio" ${c.looks.studio ? "checked" : ""}><span>Studio<small>The new portfolio design</small></span></label>
      <label class="f"><span>Visitors see first</span><select class="sel" data-default>${["classic", "studio"].filter(l => c.looks[l]).map(l => `<option value="${l}" ${c.defaultLook === l ? "selected" : ""}>${l === "classic" ? "Classic" : "Studio"}</option>`).join("")}</select></label>
      <label class="chk"><input type="checkbox" data-gear ${c.gear !== false ? "checked" : ""} ${both ? "" : "disabled"}><span>Show the design-switch gear<small>${both ? "Lets visitors switch between the two designs." : "Only possible while both designs are on."}</small></span></label>
      <label class="chk"><input type="checkbox" data-pencil ${c.editPencil !== false ? "checked" : ""}><span>Show the edit pencil on the site<small>When off, open the editor by going to /admin/ directly.</small></span></label>
      <h3>Site info (Studio)</h3><div id="siteInfo"></div>
      <h3>Access</h3>
      <div id="sharedBox"><p class="hint">Checking…</p></div>
      <h3>This device</h3>
      <p class="hint">Connected to <b>${esc(S.gh.repo)}</b> (${esc(S.gh.branch)}${S.dir ? ", folder " + esc(S.dir) : ""}).</p>
      <div class="row" style="flex-wrap:wrap"><button class="btn" data-lock>Lock editor</button><button class="btn danger" data-forget>Disconnect this device</button></div>`;
    const setCfg = (fn, label) => { checkpoint(label); fn(); refresh(); renderPanel(); };
    $$("[data-look]", p).forEach(cb => cb.onchange = () => {
      const l = cb.dataset.look, other = l === "classic" ? "studio" : "classic";
      if (!cb.checked && !c.looks[other]) { cb.checked = true; toast("At least one design has to stay on."); return; }
      setCfg(() => { c.looks[l] = cb.checked; if (!c.looks[c.defaultLook]) c.defaultLook = other; if (!cb.checked && S.look === l) setLook(other); }, `Settings: ${cb.checked ? "turned on" : "turned off"} the ${l} design`);
    });
    $("[data-default]", p).onchange = e => setCfg(() => { c.defaultLook = e.target.value; }, "Settings: changed the default design");
    $("[data-gear]", p).onchange = e => setCfg(() => { c.gear = e.target.checked; }, `Settings: ${e.target.checked ? "showed" : "hid"} the design gear`);
    $("[data-pencil]", p).onchange = e => setCfg(() => { c.editPencil = e.target.checked; }, `Settings: ${e.target.checked ? "showed" : "hid"} the edit pencil`);
    const info = $("#siteInfo", p);
    ["name", "brand", "monogram", "email", "phone", "instagram", "linkedin", "pages"].forEach(k => {
      if (S.pf[k] !== undefined) info.appendChild(field(k, k, S.pf[k]));
    });
    sharedPanel($("#sharedBox", p));
    $("[data-lock]", p).onclick = () => location.reload();
    $("[data-forget]", p).onclick = async () => {
      if (!(await ask("Disconnect this device?", "This removes the saved GitHub token from this browser. You'll need the token again to set it up.", "Disconnect", true))) return;
      device.clear(); location.reload();
    };
    syncLookSeg();
  }

  async function sharedPanel(box) {
    const shared = await fetchSharedKey();
    if (shared) {
      box.innerHTML = `<p class="hint">Any device can open the editor with the admin password (an encrypted key is saved in the site).</p><button class="btn danger" data-unshare>Stop sharing: each device sets up its own token</button>`;
      $("[data-unshare]", box).onclick = async () => {
        if (!(await ask("Remove the shared key?", "Devices that don't have their own saved token will need the GitHub token again.", "Remove", true))) return;
        try { await commitOne(KEY_FILE, null, "Editor: remove the shared key"); toast("Removed. Takes about a minute to go live.", "ok"); sharedPanel(box); } catch (e) { toast(e.message, "err"); }
      };
    } else {
      box.innerHTML = `<p class="hint">Right now each device needs the GitHub token once. You can let any device unlock with just the admin password instead.</p><button class="btn" data-share>Let any device unlock with the password…</button>`;
      $("[data-share]", box).onclick = () => modal(`<h2>Unlock from any device</h2>
        <p>This saves your GitHub token to the site, <b>encrypted with the admin password</b>. Any phone or computer can then open the editor with just the password.</p>
        <div class="notice warn">Anyone can download the encrypted key and try passwords offline. A short number (like 6 digits) can be guessed in minutes with a strong computer. Use a long passphrase (for example four random words) to keep it safe.</div>
        <label class="f"><span>Admin password</span><input class="in" type="password" data-pw1></label>
        <label class="f"><span>Again</span><input class="in" type="password" data-pw2></label>
        <p class="lock-err" data-err></p>
        <div class="acts-row"><button class="btn" data-x>Cancel</button><button class="btn primary" data-go>Save shared key</button></div>`, (d, close) => {
        $("[data-x]", d).onclick = close;
        $("[data-go]", d).onclick = async () => {
          const a = $("[data-pw1]", d).value, b = $("[data-pw2]", d).value;
          if (a.length < 4) { $("[data-err]", d).textContent = "Use at least 4 characters."; return; }
          if (a !== b) { $("[data-err]", d).textContent = "The passwords don't match."; return; }
          $("[data-go]", d).disabled = true; $("[data-go]", d).textContent = "Saving…";
          try { await saveSharedKey(S.token, a); close(); toast("Saved. Live in about a minute.", "ok"); sharedPanel(box); }
          catch (e) { $("[data-err]", d).textContent = e.message; $("[data-go]", d).disabled = false; $("[data-go]", d).textContent = "Save shared key"; }
        };
      });
    }
  }

  async function panelHistory(p) {
    p.innerHTML = `<h2>History</h2><p class="hint">Every push is saved as a version. Restoring creates a new version, so nothing is ever lost.</p><div class="empty">Loading…</div>`;
    try {
      const list = await S.gh.commits(S.dir);
      if (S.tab !== "history") return;
      const ul = D.createElement("ul"); ul.className = "hist";
      list.forEach((c, i) => {
        const li = D.createElement("li");
        const when = new Date(c.commit.author.date).toLocaleString();
        li.innerHTML = `<b>${esc(c.commit.message.split("\n")[0])}</b><small>${esc(c.commit.author.name)} · ${esc(when)}${i === 0 ? " · <em>current</em>" : ""}</small>
          <div class="row"><a class="btn sm" href="${esc(c.html_url)}" target="_blank" rel="noopener">View on GitHub ↗</a>${i ? `<button class="btn sm" data-sha="${esc(c.sha)}" data-when="${esc(when)}">Restore this version</button>` : ""}</div>`;
        ul.appendChild(li);
      });
      $(".empty", p).replaceWith(ul);
      $$("[data-sha]", ul).forEach(b => b.onclick = () => restoreVersion(b.dataset.sha, b.dataset.when));
    } catch (e) { $(".empty", p).innerHTML = `<div class="notice err">${esc(e.message)}</div>`; }
  }

  /* =================================================================== push / discard / restore */
  function summary() {
    const seen = new Set(), lines = [];
    S.log.forEach(l => { if (!seen.has(l)) { seen.add(l); lines.push("- " + l); } });
    return lines;
  }
  async function push() {
    const files = changedFiles();
    if (!files.length) return;
    const lines = summary();
    const first = lines.length === 1 ? lines[0].slice(2) : `Site edits (${files.length} file${files.length > 1 ? "s" : ""})`;
    const msg = first + (lines.length > 1 ? "\n\n" + lines.join("\n") : "") + "\n\nMade with the site editor.";
    modal(`<h2>Push changes to the live site</h2>
      <p>These files will be updated:</p><ul class="files">${files.map(f => `<li>${esc(f.path)}</li>`).join("")}</ul>
      <label class="f"><span>Describe the change</span><textarea class="ta" data-msg rows="5">${esc(msg)}</textarea><small>Saved in the version history.</small></label>
      <p class="lock-err" data-err></p>
      <div class="acts-row"><button class="btn" data-x>Cancel</button><button class="btn primary" data-go>Push</button></div>`, (d, close) => {
      $("[data-x]", d).onclick = close;
      $("[data-go]", d).onclick = async () => {
        const go = $("[data-go]", d); go.disabled = true; go.textContent = "Pushing…";
        try {
          const sha = await commitFiles(files, $("[data-msg]", d).value.trim() || first);
          close();
          modal(`<h2>Pushed ✓</h2><p>Your changes are saved in the repo. The live site updates in about a minute (GitHub Pages rebuilds it).</p>
            <p><a href="https://github.com/${esc(S.gh.repo)}/commit/${esc(sha)}" target="_blank" rel="noopener">See this version on GitHub ↗</a></p>
            <div class="acts-row"><button class="btn primary" data-x>Keep editing</button></div>`, (d2, c2) => { $("[data-x]", d2).onclick = c2; });
        } catch (e) {
          $("[data-err]", d).textContent = e.message; go.disabled = false; go.textContent = "Push";
        }
      };
    });
  }
  async function commitFiles(files, message) {
    const head = await S.gh.head();
    if (head !== S.base.head) {
      const tree = await S.gh.tree((await S.gh.commit(head)).tree.sha);
      const now = {}; tree.tree.forEach(e => { now[e.path] = e.sha; });
      const clash = files.filter(f => S.base.files[f.path] && now[repoPath(f.path)] !== S.base.files[f.path].sha).map(f => f.path);
      if (clash.length && !confirm(`These files were changed on GitHub after you opened the editor (probably code changes):\n\n${clash.join("\n")}\n\nPushing will replace those versions with yours. Continue?`)) throw new Error("Push cancelled. Reload the editor to start from the newest version.");
    }
    const commit = await S.gh.commit(head);
    const entries = [];
    for (const f of files) {
      const b64 = f.blob ? CORE.b64FromBytes(new Uint8Array(await f.blob.arrayBuffer())) : CORE.b64FromBytes(enc.encode(f.text));
      const blob = await S.gh.createBlob(b64);
      entries.push({ path: repoPath(f.path), mode: "100644", type: "blob", sha: blob.sha });
      f.sha = blob.sha;
    }
    const tree = await S.gh.createTree(commit.tree.sha, entries);
    const created = await S.gh.createCommit(message, tree.sha, [head]);
    await S.gh.updateRef(created.sha);
    // the pushed state is the new starting point
    S.base.head = created.sha; S.base.tree = tree.sha;
    files.forEach(f => { if (!f.blob) S.base.files[f.path] = { sha: f.sha, text: f.text }; });
    S.classic.forEach((c, id) => { c.baseline = serializeClassic(c.doc); });
    S.ver = Date.now().toString(36);
    files.forEach(f => { if (f.blob) S.media.delete(f.path); }); // already in the repo; blob URLs stay for this session's preview
    S.log = []; S.undo = []; S.redo = [];
    await idb.del("draft:" + S.gh.repo + "@" + S.gh.branch);
    changed();
    return created.sha;
  }
  async function commitOne(path, text, message) {
    const head = await S.gh.head(), commit = await S.gh.commit(head);
    const entry = text == null
      ? { path: repoPath(path), mode: "100644", type: "blob", sha: null }
      : { path: repoPath(path), mode: "100644", type: "blob", sha: (await S.gh.createBlob(CORE.b64FromBytes(enc.encode(text)))).sha };
    const tree = await S.gh.createTree(commit.tree.sha, [entry]);
    const c = await S.gh.createCommit(message, tree.sha, [head]);
    await S.gh.updateRef(c.sha);
    if (S.base && S.base.head === head) { S.base.head = c.sha; S.base.tree = tree.sha; }
    return c.sha;
  }
  async function saveSharedKey(token, password) {
    const box = await seal(token, password, SHARED_ITER);
    const file = JSON.stringify({ note: "Encrypted editor key. Useless without the admin password.", repo: S.gh.repo, branch: S.gh.branch, dir: S.dir, box }, null, 2) + "\n";
    await commitOne(KEY_FILE, file, "Editor: let any device unlock with the admin password");
  }
  async function discard() {
    if (!(await ask("Discard all changes?", "Everything you haven't pushed will be thrown away.", "Discard", true))) return;
    await idb.del("draft:" + S.gh.repo + "@" + S.gh.branch);
    const p = S.pf && S.base; if (!p) return;
    S.pf = CORE.parseDataFile(S.base.files[CONTENT].text, "PF").data;
    S.cfg = baseConfig(); S.classic.clear(); S.media.clear(); S.undo = []; S.redo = []; S.log = []; S.sel = null;
    changed(); refresh(false); renderPanel(); syncLookSeg();
  }
  async function restoreVersion(sha, when) {
    if (changedFiles().length && !(await ask("You have unpushed changes", "Restoring will throw them away. Continue?", "Continue", true))) return;
    if (!(await ask("Restore this version?", `The site will go back to how it was on <b>${esc(when)}</b>. This is saved as a new version, so you can undo it from History later.`, "Restore"))) return;
    try {
      const head = await S.gh.head(), headCommit = await S.gh.commit(head), old = await S.gh.commit(sha);
      let treeSha;
      if (!S.dir) treeSha = old.tree.sha;
      else {
        const oldTree = await S.gh.tree(old.tree.sha);
        const sub = oldTree.tree.find(e => e.type === "tree" && e.path === S.dir.replace(/\/+$/, ""));
        if (!sub) throw new Error("That version doesn't have the site folder.");
        treeSha = (await S.gh.createTree(headCommit.tree.sha, [{ path: S.dir.replace(/\/+$/, ""), mode: "040000", type: "tree", sha: sub.sha }])).sha;
      }
      const c = await S.gh.createCommit(`Restore site to the version from ${when}`, treeSha, [head]);
      await S.gh.updateRef(c.sha);
      await idb.del("draft:" + S.gh.repo + "@" + S.gh.branch);
      toast("Restored. The live site updates in about a minute.", "ok");
      await loadBase(); S.sel = null; changed(); refresh(false); renderPanel(); syncLookSeg();
    } catch (e) { toast(e.message, "err"); }
  }

  /* =================================================================== top bar */
  function setPage(id) { S.page = id; S.sel = null; $("#pageSel").value = id; refresh(false); renderPanel(); }
  function setLook(l) { if (!S.cfg.looks[l]) return; S.look = l; S.sel = null; syncLookSeg(); refresh(); renderPanel(); }
  function syncLookSeg() {
    $("#lookSeg").innerHTML = ["classic", "studio"].map(l => `<button type="button" data-look="${l}" class="${S.look === l ? "on" : ""}" ${S.cfg.looks[l] ? "" : "disabled title='Turned off in Settings'"}>${l === "classic" ? "Classic" : "Studio"}</button>`).join("");
  }
  function wireBar() {
    $("#pageSel").innerHTML = PAGES.map(p => `<option value="${p.id}">${esc(p.label)}</option>`).join("");
    $("#pageSel").onchange = e => setPage(e.target.value);
    $("#lookSeg").onclick = e => { const b = e.target.closest("[data-look]"); if (b && !b.disabled) setLook(b.dataset.look); };
    $("#deviceSeg").onclick = e => {
      const b = e.target.closest("[data-w]"); if (!b) return;
      $$("#deviceSeg button").forEach(x => x.classList.toggle("on", x === b));
      $("#frameWrap").style.width = b.dataset.w || "";
    };
    $("#undoBtn").onclick = undo; $("#redoBtn").onclick = redo;
    $("#pushBtn").onclick = push; $("#discardBtn").onclick = discard;
    $("#tabs").onclick = e => {
      const b = e.target.closest("[data-tab]"); if (!b) return;
      if (narrow() && $(".side").classList.contains("open") && S.tab === b.dataset.tab) { sheet(false); return; }
      setTab(b.dataset.tab); sheet(true);
    };
    $("#sheetClose").onclick = () => sheet(false);
    $("#exitLink").onclick = e => { e.preventDefault(); location.href = SITE_ROOT + pageDef(S.page).file; };
    $("#preview").addEventListener("load", () => { setTimeout(() => $("#frameLoading").classList.remove("on"), 1500); });
    D.addEventListener("keydown", e => {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z" || /INPUT|TEXTAREA/.test(D.activeElement.tagName)) return;
      e.preventDefault(); e.shiftKey ? redo() : undo();
    });
    window.addEventListener("beforeunload", e => { if (changedFiles().length) { saveDraft(); } });
  }

  /* =================================================================== lock screen + first-time setup */
  const FAIL_KEY = "pf-admin-fails";
  function lockScreen() {
    const dev = device.get();
    if (!window.isSecureContext || !window.crypto || !crypto.subtle) {
      $("#lockSub").innerHTML = "The editor needs a secure page. Open it from the live site (https://…) or from Live Server (http://127.0.0.1 or localhost).";
      $("#lockFields").innerHTML = ""; $("#lockBtn").hidden = true; return;
    }
    if (dev) return unlockForm(dev);
    fetchSharedKey().then(shared => (shared ? unlockForm(Object.assign({ shared: true }, shared)) : setupForm()));
  }
  function unlockForm(dev) {
    $("#lockForm").classList.remove("wide");
    $("#lockTitle").textContent = "Site Editor";
    $("#lockSub").textContent = "Enter the admin password to edit the site.";
    $("#lockFields").innerHTML = `<label class="f"><span>Admin password</span><input class="in" type="password" id="pw" autocomplete="current-password" autofocus></label>`;
    $("#lockBtn").textContent = "Unlock";
    $("#lockFoot").innerHTML = dev.shared
      ? `Unlocks with the shared key for ${esc(dev.repo)} · <button type="button" id="reset">Use a GitHub token instead</button>`
      : `Connected to ${esc(dev.repo)} · <button type="button" id="reset">Set up this device again</button>`;
    $("#reset").onclick = async () => {
      if (dev.shared) return setupForm();
      if (await ask("Set up again?", "This removes the saved connection from this browser.", "Remove", true)) { device.clear(); setupForm(); }
    };
    $("#lockForm").onsubmit = async e => {
      e.preventDefault();
      const fails = JSON.parse(localStorage.getItem(FAIL_KEY) || '{"n":0,"until":0}');
      if (Date.now() < fails.until) { $("#lockErr").textContent = `Too many tries. Wait ${Math.ceil((fails.until - Date.now()) / 1000)} seconds.`; return; }
      $("#lockBtn").disabled = true; $("#lockBtn").textContent = "Checking…"; $("#lockErr").textContent = "";
      try {
        const token = await unseal(dev.box, $("#pw").value);
        localStorage.removeItem(FAIL_KEY);
        await start(token, dev);
      } catch (err) {
        if (err && err.name === "OperationError") {
          fails.n++; if (fails.n >= 5) { fails.until = Date.now() + 30000 * Math.pow(2, Math.min(fails.n - 5, 5)); }
          localStorage.setItem(FAIL_KEY, JSON.stringify(fails));
          $("#lockErr").textContent = "Wrong password.";
          $("#lockForm").classList.remove("shake"); void $("#lockForm").offsetWidth; $("#lockForm").classList.add("shake");
        } else $("#lockErr").textContent = err.message || String(err);
        $("#lockBtn").disabled = false; $("#lockBtn").textContent = "Unlock";
      }
    };
  }
  function setupForm() {
    $("#lockForm").classList.add("wide");
    $("#lockTitle").textContent = "Connect this device";
    $("#lockSub").textContent = "One-time setup on each computer or phone that will edit the site.";
    $("#lockFields").innerHTML = `
      <ol class="steps">
        <li>On GitHub, open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">Settings → Fine-grained tokens → Generate new token</a>.</li>
        <li>Repository access: <b>Only select repositories</b> → choose the site's repo.</li>
        <li>Permissions → Repository → <b>Contents: Read and write</b>. Generate and copy the token.</li>
      </ol>
      <label class="f"><span>Repository</span><input class="in" id="repo" placeholder="username/repo-name" required><small>The GitHub repo that holds the website.</small></label>
      <div class="row"><label class="f" style="flex:1"><span>Branch</span><input class="in" id="branch" value="main" required></label><label class="f" style="flex:1"><span>Site folder</span><input class="in" id="dir" value="site"><small>Leave empty if the site is at the top of the repo.</small></label></div>
      <label class="f"><span>GitHub token</span><input class="in" id="token" type="password" placeholder="github_pat_…" required></label>
      <label class="f"><span>Admin password</span><input class="in" id="pw1" type="password" autocomplete="new-password" required><small>Locks the token on this device. It's never saved or sent anywhere.</small></label>
      <label class="f"><span>Admin password again</span><input class="in" id="pw2" type="password" autocomplete="new-password" required></label>
      <label class="chk"><input type="checkbox" id="share"><span>Let any device unlock with this password<small>Saves the token to the site, encrypted with the password, so other phones and computers only need the password.</small></span></label>
      <div class="notice warn" id="shareWarn" hidden>Anyone can download the encrypted key and try passwords offline. A short or numbers-only password can be cracked in minutes. Use a long passphrase (for example four random words) if you turn this on.</div>`;
    $("#lockBtn").textContent = "Connect";
    $("#lockFoot").textContent = "The token stays in this browser, encrypted with your password.";
    const warn = () => { $("#shareWarn").hidden = !($("#share").checked && weakPassword($("#pw1").value)); };
    $("#share").onchange = warn; $("#pw1").oninput = warn;
    $("#lockForm").onsubmit = async e => {
      e.preventDefault(); $("#lockErr").textContent = "";
      const repo = $("#repo").value.trim().replace(/^https:\/\/github\.com\//, "").replace(/\.git$/, "").replace(/\/+$/, "");
      const branch = $("#branch").value.trim() || "main", dir = $("#dir").value.trim().replace(/^\/+|\/+$/g, "");
      const token = $("#token").value.trim(), pw = $("#pw1").value;
      if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { $("#lockErr").textContent = "Repository should look like username/repo-name."; return; }
      if (pw.length < 4) { $("#lockErr").textContent = "Use a password of at least 4 characters."; return; }
      if (pw !== $("#pw2").value) { $("#lockErr").textContent = "The two passwords don't match."; return; }
      $("#lockBtn").disabled = true; $("#lockBtn").textContent = "Checking GitHub…";
      try {
        const gh = GitHub(token, repo, branch);
        const info = await gh.info();
        if (info.permissions && info.permissions.push === false) throw new Error("This token can read the repo but can't write to it. Give it Contents: Read and write.");
        await gh.head();
        const dev = { repo, branch, dir, box: await seal(token, pw) };
        device.set(dev);
        const share = $("#share").checked;
        await start(token, dev);
        if (share) { try { await saveSharedKey(token, pw); toast("Any device can now unlock with the password (live in about a minute).", "ok"); } catch (e2) { toast("Couldn't save the shared key: " + e2.message, "err"); } }
      } catch (err) {
        $("#lockErr").textContent = err.status === 401 ? "GitHub didn't accept that token." : err.status === 404 ? "Couldn't find that repo or branch (or the token can't see it)." : (err.message || String(err));
        $("#lockBtn").disabled = false; $("#lockBtn").textContent = "Connect";
      }
    };
  }

  async function start(token, dev) {
    $("#lockBtn").textContent = "Loading the site…";
    S.gh = GitHub(token, dev.repo, dev.branch); S.dev = dev; S.dir = dev.dir || ""; S.token = token;
    await loadBase();
    await maybeRestoreDraft();
    $("#lock").hidden = true; $("#app").hidden = false;
    const want = new URLSearchParams(location.search);
    const enabled = ["studio", "classic"].filter(l => S.cfg.looks[l]);
    S.look = enabled.includes(want.get("look")) ? want.get("look") : (S.cfg.looks[S.cfg.defaultLook] ? S.cfg.defaultLook : enabled[0]);
    if (PAGES.some(p => p.id === want.get("page"))) S.page = want.get("page");
    wireBar(); syncLookSeg(); $("#pageSel").value = S.page;
    renderPanel(); changed(); refresh(false);
  }

  lockScreen();
})();
