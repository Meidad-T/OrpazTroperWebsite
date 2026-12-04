/* Runs inside the editor's preview frame (never on the real site).
   Studio: click text to type, click cards/images to edit them in the sidebar, hover toolbars to move/copy/delete.
   Classic: click text to type (WordPress-style), click images/links to edit them, hover sections/columns to move/copy/hide/delete. */
(function () {
  "use strict";
  let ED;
  try { ED = window.parent !== window && window.parent.PFEditor; } catch (e) { ED = null; }
  if (!ED) return;
  const D = document, H = D.documentElement;
  const LOOK = H.getAttribute("data-pf");
  const MEDIA = window.PF_MEDIA || {};
  const mk = (tag, cls, html) => { const e = D.createElement(tag); e.className = cls; if (html != null) e.innerHTML = html; return e; };

  /* ------------------------------------------------------------------ styles */
  const css = `
    .pfa-ui, .pfa-ui * { box-sizing: border-box; font: 600 12px/1 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif !important; letter-spacing: 0 !important; text-transform: none !important; }
    .pfa-tb { position: absolute; z-index: 2147483000; display: none; align-items: center; gap: 2px; padding: 3px; border-radius: 6px; background: #1e1e1e; color: #fff; box-shadow: 0 6px 20px rgba(0,0,0,.35); pointer-events: auto; }
    .pfa-tb.on { display: flex; }
    .pfa-tb .lbl { padding: 0 8px 0 6px; color: #9ec2e6; white-space: nowrap; }
    .pfa-tb button { all: unset; display: grid; place-items: center; min-width: 26px; height: 26px; padding: 0 6px; border-radius: 4px; cursor: pointer; color: #fff; }
    .pfa-tb button:hover { background: #2271b1; }
    .pfa-tb button.del:hover { background: #d63638; }
    .pfa-add { all: unset; display: flex !important; align-items: center; justify-content: center; gap: 6px; width: 100%; min-height: 44px; margin: 18px 0 0; border: 2px dashed rgba(34,113,177,.7); border-radius: 10px; color: #2271b1; background: rgba(34,113,177,.06); cursor: pointer; }
    .pfa-add:hover { background: rgba(34,113,177,.14); }
    html[data-pf-edit] [data-e] { cursor: text; }
    html[data-pf-edit] [data-e]:hover { outline: 1.5px dashed rgba(34,113,177,.95); outline-offset: 3px; }
    html[data-pf-edit] [data-img] { cursor: pointer; }
    html[data-pf-edit] [data-img]:hover { outline: 3px solid #2271b1; outline-offset: 2px; }
    html[data-pf-edit] [data-item]:hover { outline: 1.5px solid rgba(34,113,177,.35); outline-offset: 6px; }
    .pfa-hov { outline: 1.5px dashed rgba(34,113,177,.95) !important; outline-offset: 3px; cursor: text !important; }
    .pfa-hovimg { outline: 3px solid #2271b1 !important; outline-offset: 2px; cursor: pointer !important; }
    .pfa-block { outline: 2px solid rgba(34,113,177,.55) !important; outline-offset: -2px; }
    .pfa-editing { outline: 2px solid #2271b1 !important; outline-offset: 3px; background: rgba(34,113,177,.07) !important; cursor: text !important; -webkit-user-select: text !important; user-select: text !important; }
    .pfa-sel { outline: 2px solid #f0b849 !important; outline-offset: 5px; }
    [data-pf-hidden] { display: block !important; opacity: .35 !important; outline: 2px dashed #d63638 !important; outline-offset: -2px; }
    .pfa-badge { position: absolute; z-index: 2147483000; padding: 4px 8px; border-radius: 4px; background: #d63638; color: #fff; pointer-events: none; }
  `;
  const style = D.createElement("style"); style.textContent = css; D.head.appendChild(style);

  /* new uploads aren't on the server yet: show them from the editor's memory */
  const ROOT = ED.siteRoot;
  const relOf = u => { try { const a = new URL(u, D.baseURI).href; return a.indexOf(ROOT) === 0 ? decodeURIComponent(a.slice(ROOT.length)) : null; } catch (e) { return null; } };
  if (Object.keys(MEDIA).length) {
    D.querySelectorAll("img").forEach(img => { const r = relOf(img.getAttribute("src") || ""); if (r && MEDIA[r]) { img.removeAttribute("srcset"); img.src = MEDIA[r]; } });
    D.querySelectorAll("[style*='background-image']").forEach(el => {
      const m = /url\(["']?([^"')]+)["']?\)/.exec(el.style.backgroundImage || ""); const r = m && relOf(m[1]);
      if (r && MEDIA[r]) el.style.backgroundImage = `url("${MEDIA[r]}")`;
    });
  }

  /* ------------------------------------------------------------------ toolbars */
  const itemTb = mk("div", "pfa-ui pfa-tb pf-keep");
  const secTb = mk("div", "pfa-ui pfa-tb pf-keep");
  D.body.appendChild(itemTb); D.body.appendChild(secTb);
  let itemTarget = null, secTarget = null;
  function place(tb, el, side) {
    const r = el.getBoundingClientRect();
    tb.classList.add("on");
    const w = tb.offsetWidth;
    const top = Math.max(scrollY + 4, r.top + scrollY + (side === "left" ? 8 : -4));
    const left = side === "left" ? r.left + scrollX + 8 : Math.min(r.right + scrollX - w, scrollX + innerWidth - w - 8);
    tb.style.top = top + "px"; tb.style.left = Math.max(scrollX + 4, left) + "px";
  }
  function hide(tb) { tb.classList.remove("on"); }
  const BTN = { up: ["↑", "Move up"], down: ["↓", "Move down"], left: ["←", "Move left"], right: ["→", "Move right"], dup: ["⧉", "Duplicate"], del: ["✕", "Delete"], hide: ["◌", "Hide"], show: ["◉", "Show"], edit: ["✎", "Edit in sidebar"] };
  const buttons = acts => acts.map(a => `<button type="button" data-a="${a}" title="${BTN[a][1]}" class="${a === "del" ? "del" : ""}">${BTN[a][0]}</button>`).join("");
  [itemTb, secTb].forEach(tb => tb.addEventListener("mousedown", e => e.preventDefault())); // keep text focus

  /* ------------------------------------------------------------------ text editing */
  let editing = null;
  function caretAt(x, y) {
    let r = null;
    if (D.caretRangeFromPoint) r = D.caretRangeFromPoint(x, y);
    else if (D.caretPositionFromPoint) { const p = D.caretPositionFromPoint(x, y); if (p) { r = D.createRange(); r.setStart(p.offsetNode, p.offset); } }
    if (r) { const s = getSelection(); s.removeAllRanges(); s.addRange(r); }
  }
  function begin(el, x, y, opts) {
    if (editing === el) return;
    finish();
    editing = el; el._pfa = opts;
    ED.editStart();
    if (opts.plain) {
      if (el.querySelector(".ch")) el.textContent = el.textContent; // flatten the animated letters
      el.contentEditable = "plaintext-only";
      if (el.contentEditable !== "plaintext-only") el.contentEditable = "true";
    } else el.contentEditable = "true";
    el.classList.add("pfa-editing");
    el.focus({ preventScroll: true });
    if (x != null) caretAt(x, y);
    el.addEventListener("input", onInput);
    el.addEventListener("keydown", onKey);
    el.addEventListener("blur", finish, { once: true });
    el.addEventListener("paste", onPaste);
  }
  function onInput() { const el = editing; if (el && el._pfa) el._pfa.input(el); }
  function onKey(e) {
    if (e.key === "Escape") { e.preventDefault(); editing && editing.blur(); }
    if (e.key === "Enter" && editing && editing._pfa.plain) { e.preventDefault(); editing.blur(); }
  }
  function onPaste(e) {
    if (!editing || editing._pfa.plain) return; // plaintext-only handles itself
    e.preventDefault();
    const text = (e.clipboardData || window.clipboardData).getData("text/plain");
    D.execCommand("insertText", false, text);
  }
  function finish() {
    const el = editing; if (!el) return;
    editing = null;
    el.removeEventListener("input", onInput); el.removeEventListener("keydown", onKey); el.removeEventListener("paste", onPaste);
    el._pfa.input(el);
    el.removeAttribute("contenteditable"); el.classList.remove("pfa-editing");
    const label = el._pfa.label; const rerender = el._pfa.rerender;
    ED.editEnd(label);
    if (rerender) ED.refresh();
  }

  /* ================================================================== STUDIO */
  function studio() {
    const isListItem = p => /\.\d+$/.test(p || "");
    // "+ Add" buttons under each list
    D.querySelectorAll("[data-list]").forEach(list => {
      const path = list.dataset.list;
      if (list.classList.contains("pf-stack") || list.classList.contains("pf-collage")) return; // photo stacks: add from the sidebar
      const b = mk("button", "pfa-ui pfa-add pf-keep", "+ Add");
      b.type = "button";
      b.addEventListener("click", e => { e.preventDefault(); e.stopPropagation(); finish(); ED.listAction(path, "add"); });
      list.after(b);
    });

    D.addEventListener("mouseover", e => studioHover(e.target));
    function studioHover(target) {
      if (target.closest(".pfa-tb")) return;
      const e = { target };
      const item = e.target.closest("[data-item]");
      if (item && item !== itemTarget) {
        itemTarget = item;
        const p = item.dataset.item;
        itemTb.innerHTML = `<span class="lbl">${isListItem(p) ? "Item" : "Section text"}</span>` + buttons(isListItem(p) ? ["edit", "up", "down", "dup", "del"] : ["edit"]);
        place(itemTb, item);
      }
      const sec = e.target.closest("[data-sec]");
      if (sec && sec !== secTarget) {
        secTarget = sec;
        secTb.innerHTML = `<span class="lbl">Section</span>` + buttons(["up", "down", "hide"]);
        place(secTb, sec, "left");
      }
    }
    itemTb.addEventListener("click", e => {
      const a = e.target.closest("[data-a]"); if (!a || !itemTarget) return;
      e.preventDefault(); e.stopPropagation(); finish();
      const p = itemTarget.dataset.item;
      if (a.dataset.a === "edit") ED.select(p); else ED.listAction(p, a.dataset.a);
    });
    secTb.addEventListener("click", e => {
      const a = e.target.closest("[data-a]"); if (!a || !secTarget) return;
      e.preventDefault(); e.stopPropagation(); finish();
      ED.sectionAction(secTarget.dataset.sec, a.dataset.a);
    });

    window.addEventListener("click", e => {
      const t = e.target;
      if (t.closest(".pfa-ui")) return;
      const a = t.closest("a");
      if (a) e.preventDefault();
      studioHover(t); // phones have no hover: a tap shows the toolbars
      if (editing && editing.contains(t)) return;
      const txt = t.closest("[data-e]");
      const item = t.closest("[data-item]");
      if (txt) {
        e.preventDefault(); e.stopPropagation();
        const path = txt.dataset.e;
        begin(txt, e.clientX, e.clientY, { plain: true, rerender: txt.hasAttribute("data-rerender"), input: el => ED.setValue(path, el.textContent.replace(/\s+/g, " ").trim(), true) });
        ED.select(item ? item.dataset.item : null, path);
        return;
      }
      const img = t.closest("[data-img]");
      if (img) { e.preventDefault(); e.stopPropagation(); finish(); ED.select(item ? item.dataset.item : null, img.dataset.img); return; }
      if (item) { e.preventDefault(); e.stopPropagation(); finish(); ED.select(item.dataset.item); return; }
      finish();
      if (a) { const pid = ED.pageForHref(a.href); if (pid) ED.openPage(pid); }
    }, true);
  }

  /* ================================================================== CLASSIC */
  function classic() {
    const ROOTEL = D.getElementById("page-top") || D.body;
    const TEXT = "h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,label,td,th";
    const uid = el => el && el.getAttribute && el.getAttribute("data-pf-uid");
    const hasOwnText = el => Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent.trim());
    function textTarget(t) {
      if (!ROOTEL.contains(t) || t.closest(".pfa-ui")) return null;
      let el = t.closest(TEXT);
      if (!el) { let x = t; while (x && x !== ROOTEL && !hasOwnText(x)) x = x.parentElement; el = x && x !== ROOTEL ? x : null; }
      if (el && (el.closest("svg") || /^(svg|path|i)$/i.test(el.tagName))) return null;
      return el && uid(el) && el.textContent.trim() ? el : null;
    }
    function blockOf(t) {
      const col = t.closest(".h-column");
      const sec = t.closest('[data-colibri-component="section"]');
      if (col && sec && sec.contains(col) && uid(col)) return { el: col, label: "Column", acts: ["left", "right", "dup", "hide", "del"] };
      if (sec && uid(sec)) return { el: sec, label: "Section", acts: ["up", "down", "dup", "hide", "del"] };
      return null;
    }
    const bgOf = t => { let x = t; while (x && x !== ROOTEL) { if (/background-image/.test(x.getAttribute("style") || "") && uid(x)) return x; x = x.parentElement; } return null; };
    const titleFor = el => ({ H1: "Main heading", H2: "Heading", H3: "Heading", H4: "Subheading", H5: "Subheading", H6: "Subheading", P: "Paragraph", LI: "List item", A: "Link", SPAN: "Text", IMG: "Image" })[el.tagName] || "Text";

    let hovText = null, hovImg = null;
    D.addEventListener("mouseover", e => classicHover(e.target));
    function classicHover(t) {
      if (t.closest(".pfa-tb")) return;
      const tt = t.tagName === "IMG" ? null : textTarget(t);
      if (hovText !== tt) { hovText && hovText.classList.remove("pfa-hov"); hovText = tt; tt && tt !== editing && tt.classList.add("pfa-hov"); }
      const im = t.tagName === "IMG" && uid(t) ? t : null;
      if (hovImg !== im) { hovImg && hovImg.classList.remove("pfa-hovimg"); hovImg = im; im && im.classList.add("pfa-hovimg"); }
      const b = blockOf(t);
      if (b && b.el !== secTarget) {
        secTarget && secTarget.classList.remove("pfa-block");
        secTarget = b.el; secTarget.classList.add("pfa-block"); secTarget._pfaLabel = b.label;
        secTb.innerHTML = `<span class="lbl">${b.label}</span>` + buttons(b.acts.map(a => (a === "hide" && b.el.hasAttribute("data-pf-hidden") ? "show" : a)));
        place(secTb, b.el, "left");
      }
    }
    secTb.addEventListener("click", e => {
      const a = e.target.closest("[data-a]"); if (!a || !secTarget) return;
      e.preventDefault(); e.stopPropagation(); finish();
      const act = ({ left: "up", right: "down", show: "hide" })[a.dataset.a] || a.dataset.a;
      ED.classicBlock(uid(secTarget), act);
    });

    window.addEventListener("click", e => {
      const t = e.target;
      if (t.closest(".pfa-ui")) return;
      const link = t.closest("a");
      if (link) e.preventDefault();             // never navigate away inside the editor
      classicHover(t);                          // phones have no hover: a tap shows the toolbar
      if (editing && editing.contains(t)) return;
      e.stopPropagation();                      // keep the theme's own click handlers out of the way
      const b = blockOf(t);
      const info = { block: b ? uid(b.el) : null, blockLabel: b ? b.label : null, link: link && uid(link) ? uid(link) : null };
      if (t.tagName === "IMG" && uid(t)) { finish(); ED.classicSelect(Object.assign(info, { uid: uid(t), title: "Image", img: true })); return; }
      const el = textTarget(t);
      if (el) {
        const id = uid(el);
        begin(el, e.clientX, e.clientY, {
          plain: false,
          input: x => {
            const c = x.cloneNode(true);
            c.querySelectorAll(".pfa-hov,.pfa-hovimg,.pfa-editing,.pfa-sel,.pfa-block").forEach(n => { n.classList.remove("pfa-hov", "pfa-hovimg", "pfa-editing", "pfa-sel", "pfa-block"); if (!n.getAttribute("class")) n.removeAttribute("class"); });
            c.querySelectorAll("[contenteditable]").forEach(n => n.removeAttribute("contenteditable"));
            ED.classicText(id, c.innerHTML);
          },
        });
        ED.classicSelect(Object.assign(info, { uid: id, title: titleFor(el), text: true }));
        return;
      }
      finish();
      const bg = bgOf(t);
      if (bg) { ED.classicSelect(Object.assign(info, { uid: uid(bg), title: "Background image", bg: uid(bg) })); return; }
      if (b) { ED.classicSelect(Object.assign(info, { uid: uid(b.el), title: b.label })); return; }
      if (link) { const pid = ED.pageForHref(link.href); if (pid) ED.openPage(pid); }
    }, true);
    // the theme's links/buttons may also react to mousedown/touch; block those too
    ["mousedown", "touchstart", "submit"].forEach(type => window.addEventListener(type, e => {
      if (e.target.closest && e.target.closest(".pfa-ui")) return;
      if (type === "submit") e.preventDefault();
      if (!(editing && editing.contains(e.target))) e.stopPropagation();
    }, true));
  }

  window.addEventListener("scroll", () => { if (itemTarget && itemTb.classList.contains("on")) place(itemTb, itemTarget); if (secTarget && secTb.classList.contains("on")) place(secTb, secTarget, "left"); }, { passive: true });
  D.addEventListener("mouseleave", () => { hide(itemTb); hide(secTb); itemTarget = secTarget = null; });

  if (LOOK === "studio") studio(); else classic();
  ED.agentReady(window);
})();
