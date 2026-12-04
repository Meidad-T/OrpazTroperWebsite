/* Studio look for troperorpaz.com: renders the new design from window.PF (content.js),
   plus the settings gear that switches between the Classic (WordPress) and Studio looks. */
(function () {
  "use strict";
  const PF = window.PF;
  const D = document, H = D.documentElement;
  const SCRIPT = D.currentScript;
  const ROOT = new URL("../", SCRIPT.src).href; // the site folder, works on a server and from file://
  const PAGE = SCRIPT.dataset.page || "home";

  /* ---------------------------------------------------------------- helpers */
  const url = p => (/^(https?:|mailto:|tel:|#)/.test(p) ? p : ROOT + p);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = (sel, el = D) => el.querySelector(sel);
  const $$ = (sel, el = D) => Array.from(el.querySelectorAll(sel));
  const store = {
    get(k, d) { try { return localStorage.getItem(k) || d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  const calm = () => H.getAttribute("data-pf-motion") === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ext = u => /^https?:/.test(u) ? ' target="_blank" rel="noopener"' : "";
  const paras = list => list.map(t => `<p>${esc(t)}</p>`).join("");
  const pad2 = n => String(n).padStart(2, "0");

  /* seeded random + torn paper edge (same idea as the Magic Games art.js, monochrome here) */
  function rng(seed) {
    let s = (seed * 2654435761) >>> 0 || 1;
    return () => ((s = (s ^ (s << 13)) >>> 0, s = (s ^ (s >>> 17)) >>> 0, s = (s ^ (s << 5)) >>> 0) % 100000) / 100000;
  }
  function jag(r, w, base, amp, step) {
    const pts = []; let x = 0, drift = 0;
    const ph = r() * 6.28, ph2 = r() * 6.28;
    while (x <= w) {
      drift += (r() - 0.5) * amp * 0.5; drift *= 0.82;
      const big = r() < 0.06 ? (r() - 0.3) * amp * 1.6 : 0;
      pts.push([x, base + Math.sin(x / w * 8.2 + ph) * amp * 0.35 + Math.sin(x / w * 25.8 + ph2) * amp * 0.18 + drift + (r() - 0.5) * amp * 0.55 + big]);
      x += step * (0.35 + r() * 1.1);
    }
    pts.push([w, base]);
    return pts;
  }
  let edgeSeed = PAGE.length * 7 + 3;
  function torn(h = 54) {
    const r = rng(edgeSeed++), W = 1440, f = n => Math.round(n * 10) / 10;
    const path = pts => "M0," + h + " L" + pts.map(p => f(p[0]) + "," + f(Math.max(0, Math.min(h, p[1])))).join(" L") + " L" + W + "," + h + " Z";
    const back = jag(r, W, h * 0.34, h * 0.42, 14), front = jag(r, W, h * 0.58, h * 0.32, 16);
    return `<div class="pf-edge" aria-hidden="true"><svg viewBox="0 0 ${W} ${h}" preserveAspectRatio="none"><path class="fiber" d="${path(back)}"/><path class="shade" d="${path(front.map(p => [p[0], p[1] - 2.5]))}"/><path class="face" d="${path(front)}"/></svg></div>`;
  }

  const BRUSH = '<svg class="brush" viewBox="0 0 200 60" preserveAspectRatio="none" aria-hidden="true"><path d="M6 12 C 46 4, 128 2, 196 9 C 199 22, 197 38, 193 51 C 130 59, 62 57, 4 52 C 1 38, 2 24, 6 12 Z"/></svg>';
  /* "My Skills" + "Skills" -> My <em>Skills</em> with a brush stroke behind the word */
  function title(text, word, tag = "h2") {
    const i = word ? text.lastIndexOf(word) : -1;
    const inner = i < 0 ? esc(text) : esc(text.slice(0, i)) + `<em>${BRUSH}<i>${esc(word)}</i></em>` + esc(text.slice(i + word.length));
    return `<${tag} class="pf-title pf-rv">${inner}</${tag}>`;
  }
  const letters = (word, start = 0) => Array.from(word).map((c, i) => `<span class="ch" style="--i:${start + i}">${esc(c)}</span>`).join("");
  const sec = (cls, inner, id) => `<section class="pf-sec ${cls}"${id ? ` id="${id}"` : ""}>${torn()}<div class="pf-wrap">${inner}</div></section>`;
  const btn = (l, cls = "") => `<a class="pf-btn ${cls}" href="${esc(url(l.url))}"${l.local ? "" : ext(l.url)}>${esc(l.label)} <b>${l.local || !/^https?:/.test(l.url) ? "→" : "↗"}</b></a>`;
  const tape = (cls = "") => `<i class="pf-tape ${cls}" aria-hidden="true"></i>`;

  /* ---------------------------------------------------------------- shared chrome */
  function nav() {
    const tabs = PF.pages.map(p => {
      const short = p.id === "analytics" ? "Analytics" : p.label;
      return `<a href="${url(p.href)}" data-wipe data-short="${esc(short)}" class="${p.id === PAGE ? "on" : ""}"${p.id === PAGE ? ' aria-current="page"' : ""}><span>${esc(p.label)}</span></a>`;
    }).join("");
    return `<header class="pf-nav">
      <a class="pf-logo" href="${url("index.html")}" data-wipe aria-label="${esc(PF.brand)} home"><span class="pf-mono">OT</span><span class="pf-logo-t">${esc(PF.brand)}</span></a>
      <nav class="pf-tabs" aria-label="Pages"><i class="pf-ink" aria-hidden="true"></i>${tabs}</nav>
      <a class="pf-btn sm pf-navbtn" href="#contact">Contact</a>
    </header>`;
  }

  function heroSmall(eyebrow, word, lead, extra = "") {
    return `<header class="pf-hero small">
      <div class="pf-hero-bg"></div><div class="pf-hero-shade"></div><div class="pf-glow"></div>
      <div class="pf-wrap pf-hero-inner"><div class="pf-hero-copy">
        <p class="pf-eyebrow pf-rv">${esc(eyebrow)}</p>
        <h1 class="pf-mega pf-rv"><span class="ln">${letters(word)}</span></h1>
        <p class="pf-lead pf-rv" style="--d:300ms">${esc(lead)}</p>${extra}
      </div></div>
    </header>`;
  }

  function contactBand() {
    const rows = [
      { b: "Email", v: PF.email, href: "mailto:" + PF.email },
      { b: "Phone", v: PF.phone, href: "tel:" + PF.phone.replace(/[^\d+]/g, "") },
      { b: "Instagram", v: "@" + PF.instagram.label, href: PF.instagram.url },
      { b: "LinkedIn", v: PF.linkedin.label, href: PF.linkedin.url },
    ];
    return `<section class="pf-sec pf-light pf-contact-sec" id="contact">${torn()}<div class="pf-wrap">
      <div class="pf-contact pf-rv">
        <div>
          <p class="pf-eyebrow">Say hello</p>
          ${title("Contact Me", "Me", "h2")}
          <div class="pf-cta">
            <a class="pf-btn" href="mailto:${esc(PF.email)}">Email me <b>→</b></a>
            <button class="pf-btn ghost" type="button" data-copy="${esc(PF.email)}">Copy email</button>
          </div>
        </div>
        <div class="pf-clist">${rows.map(r => `<a href="${esc(r.href)}"${ext(r.href)}><b>${r.b}</b><span>${esc(r.v)}</span><i>↗</i></a>`).join("")}</div>
      </div>
    </div></section>`;
  }

  function footer() {
    const name = PF.name.join(" ");
    const big = Array.from({ length: 6 }, () => `<span>${esc(name)}</span>`).join("");
    return `<footer class="pf-footer">
      <div class="pf-bigname" aria-hidden="true"><div>${big}</div></div>
      <div class="pf-wrap">
        <div class="pf-fcols">
          <div class="pf-fbrand"><a class="pf-logo" href="${url("index.html")}" data-wipe><span class="pf-mono">OT</span><span class="pf-logo-t">${esc(PF.brand)}</span></a><p>${esc(PF.home.lead)}</p></div>
          <div><b>Pages</b>${PF.pages.map(p => `<a href="${url(p.href)}" data-wipe>${esc(p.label)}</a>`).join("")}</div>
          <div><b>Contact</b><a href="mailto:${esc(PF.email)}">${esc(PF.email)}</a><a href="tel:${esc(PF.phone.replace(/[^\d+]/g, ""))}">${esc(PF.phone)}</a></div>
          <div><b>Elsewhere</b><a href="${esc(PF.instagram.url)}" target="_blank" rel="noopener">Instagram</a><a href="${esc(PF.linkedin.url)}" target="_blank" rel="noopener">LinkedIn</a></div>
        </div>
        <div class="pf-fbottom"><span>© ${new Date().getFullYear()} ${esc(name)} · ${esc(PF.brand)}</span><a class="pf-top" href="#pf-top">Back to top ↑</a></div>
      </div>
    </footer>`;
  }

  function marquee() {
    const a = ["UX/UI", "Website Design", "Videography", "Graphic Design", "Social Media", "Quality Assurance"];
    const b = ["Texas State University", "Honors College", "Bobcat Marching Band", "Council of Scholars", "Digital Media Innovations"];
    const track = (words, rev) => {
      const one = words.map(w => `<span>${esc(w)}</span><b>✦</b>`).join("");
      return `<div class="pf-mq-track${rev ? " rev" : ""}">${one}${one}${one}</div>`;
    };
    return `<div class="pf-marquee" aria-hidden="true"><div class="pf-mq a">${track(a)}</div><div class="pf-mq b">${track(b, true)}</div></div>`;
  }

  /* ---------------------------------------------------------------- pages */
  function pageHome() {
    const h = PF.home;
    const pols = h.photos.map((p, i) => `<figure class="pf-pol" data-i="${i}" style="--fdl:${-i * 1.7}s">${i === 0 ? tape() : ""}<img src="${url(p.src)}" alt="${esc(p.cap)}" ${i ? 'loading="lazy"' : ""}><figcaption>${esc(p.cap)}</figcaption></figure>`).join("");
    const stats = h.stats.map((s, i) => `<div class="pf-stat pf-rv" style="--d:${i * 120}ms"><span class="n" data-count="${s.value}" data-dec="${s.decimals || 0}" data-suffix="${esc(s.suffix || "")}">${s.value.toFixed(s.decimals || 0)}${esc(s.suffix || "")}</span><span class="l">${esc(s.label)}</span></div>`).join("");
    const stickers = h.aboutPhotos.map((p, i) => `<figure class="pf-sticker s${i}" data-lb="about" data-i="${i}">${tape(i === 1 ? "r" : "")}<img src="${url(p.src)}" alt="${esc(p.cap)}" loading="lazy"><figcaption>${esc(p.cap)}</figcaption></figure>`).join("");
    const cards = h.skills.map((s, i) => `<article class="pf-card pf-rv" style="--d:${(i % 3) * 110}ms"><span class="pf-num">${pad2(i + 1)}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></article>`).join("");
    const jobs = h.jobs.map((j, i) => `
      <article class="pf-job${i % 2 ? " flip" : ""}">
        <figure class="pf-photo pf-rv">${tape()}<img src="${url(j.img)}" alt="${esc(j.title)}" loading="lazy"></figure>
        <div class="pf-rv" style="--d:120ms">
          <span class="pf-chip">${esc(j.when)}</span>
          <h3>${esc(j.title)}</h3>
          <p class="pf-job-intro">${esc(j.intro)}</p>
        </div>
        <div class="pf-points">${j.points.map((p, k) => `<div class="pf-point pf-rv" style="--d:${k * 90}ms"><h4>${esc(p.title)}</h4><p>${esc(p.text)}</p></div>`).join("")}</div>
      </article>`).join("");

    return `
      <header class="pf-hero home">
        <div class="pf-hero-bg"></div><div class="pf-hero-shade"></div><div class="pf-glow"></div>
        <div class="pf-wrap pf-hero-inner">
          <div class="pf-hero-copy">
            <p class="pf-eyebrow pf-rv">${esc(h.eyebrow)}</p>
            <h1 class="pf-mega pf-rv" aria-label="${esc(PF.name.join(" "))}"><span class="ln">${letters(PF.name[0])}</span><span class="ln two">${letters(PF.name[1], PF.name[0].length)}</span></h1>
            <p class="pf-tagline pf-rv" style="--d:700ms">${esc(PF.brand)}</p>
            <p class="pf-lead pf-rv" style="--d:850ms">${esc(h.lead)}</p>
            <div class="pf-cta pf-rv" style="--d:1000ms">
              <a class="pf-btn" href="${url("projects/index.html")}" data-wipe>View projects <b>→</b></a>
              <a class="pf-btn ghost" href="${url("resume/index.html")}" data-wipe>Resume</a>
            </div>
          </div>
          <div class="pf-hero-art pf-rv" style="--d:400ms">
            <div class="pf-stack" role="button" tabindex="0" aria-label="Shuffle photos">${pols}<div class="pf-stack-shadow"></div></div>
            <p class="pf-hint">Click to shuffle</p>
          </div>
        </div>
        <a class="pf-scroll" href="#pf-start">Scroll<i></i></a>
      </header>
      ${marquee()}
      <section class="pf-sec pf-dark pf-stats-sec" id="pf-start">${torn()}<div class="pf-wrap"><div class="pf-stats">${stats}</div></div></section>
      ${sec("pf-light", `<div class="pf-about">
          <div class="pf-about-copy"><p class="pf-eyebrow pf-rv">Who I am</p>${title("About Me", "Me")}<div class="pf-body pf-rv">${paras(h.about)}</div></div>
          <div class="pf-collage pf-rv" style="--d:200ms">${stickers}</div>
        </div>`)}
      ${sec("pf-char", `<p class="pf-eyebrow pf-rv">What I do</p>${title("My Skills", "Skills")}<p class="pf-sub pf-rv">${esc(h.skillsIntro)}</p><div class="pf-cards">${cards}</div>`)}
      ${sec("pf-dark", `<p class="pf-eyebrow pf-rv">Experience</p>${title("Past Employments", "Employments")}<div style="height:50px"></div>${jobs}`)}
      ${contactBand()}`;
  }

  function pageProjects() {
    const P = PF.projects;
    const index = `<div class="pf-index"><nav aria-label="Sections">
      <a href="#featured">Featured</a><a href="#coursework">Coursework</a><a href="#txst">TXST Projects</a><a href="#media-design">Media Design</a>
    </nav></div>`;
    const more = (body, light) => body.length > 1
      ? `<div class="pf-body"><p>${esc(body[0])}</p></div><details class="pf-more"><summary>Read more</summary><div class="pf-body">${paras(body.slice(1))}</div></details>`
      : `<div class="pf-body">${paras(body)}</div>`;

    const featured = P.featured.map((f, i) => `
      <article class="pf-fcard pf-rv${f.accent ? " pf-accent" : ""}" style="--d:${i * 140}ms${f.accent ? ";--acc:" + f.accent : ""}">
        <div class="pf-fhead"><span class="pf-num">${pad2(i + 1)}</span><span class="pf-chip${f.badge === "Work in progress" ? " live" : ""}">${esc(f.badge)}</span></div>
        <span class="pf-kicker">${esc(f.kicker)}</span>
        <h3>${esc(f.title)}</h3>
        <div class="pf-cta" style="margin:0 0 26px">${f.links.map(l => btn(l)).join("")}</div>
        ${more(f.body)}
      </article>`).join("");

    const course = P.coursework.map((c, i) => `
      <article class="pf-ccard pf-rv" style="--d:${i * 140}ms">${tape(i ? "r" : "")}
        <span class="pf-kicker">${esc(c.kicker)}</span>
        <h3>${esc(c.title)}</h3>
        <div class="pf-cta">${c.links.map((l, k) => btn(l, k ? "ghost" : "")).join("")}</div>
        ${more(c.body)}
      </article>`).join("");

    const alumni = P.alumni.map((a, i) => {
      const media = a.youtube
        ? `<div class="pf-photo pf-video pf-rv" data-yt="${esc(a.youtube)}" data-href="${esc(a.video)}" role="button" tabindex="0" aria-label="Play ${esc(a.title)} video">${tape()}<div class="pf-vframe"><img src="${url(a.img)}" alt="${esc(a.title)}" loading="lazy"><span class="pf-play">▶</span></div></div>`
        : `<figure class="pf-photo pf-rv" data-lb="alumni" data-i="${i}" style="cursor:zoom-in">${tape()}<img src="${url(a.img)}" alt="${esc(a.title)}" loading="lazy"><span class="pf-zoom">⤢</span></figure>`;
      return `<article class="pf-row ${a.side === "right" ? "right" : ""}">
        ${media}
        <div class="pf-rv" style="--d:120ms"><span class="pf-chip">${esc(a.tag)}</span><h3>${esc(a.title)}</h3>${more(a.body)}${a.youtube ? `<div class="pf-cta"><button class="pf-btn" type="button" data-yt-play>Play video <b>▶</b></button>${btn({ label: "Open on YouTube", url: a.video }, "ghost")}</div>` : ""}</div>
      </article>`;
    }).join("");

    const r = P.research;
    const research = `<article class="pf-research">
      <div class="pf-rv"><span class="pf-kicker">${esc(r.kicker)}</span><h3>${esc(r.title)}</h3>${more(r.body)}</div>
      <a class="pf-doc pf-rv" style="--d:150ms" href="${esc(r.links[0].url)}" target="_blank" rel="noopener"><small>Research · Truth Bomber</small><big>PDF</big><span>Open report <i>↗</i></span></a>
    </article>`;

    const designs = P.designs.map((d, i) => `
      <article class="pf-design pf-rv" style="--d:${(i % 3) * 110}ms">
        <button class="pf-design-img" type="button" data-lb="design" data-i="${i}" aria-label="View ${esc(d.title)}"><img src="${url(d.thumb)}" alt="${esc(d.images[0].cap)}" loading="lazy"><span class="pf-chip">${d.images.length > 1 ? `View ${d.images.length} images` : "View full size"}</span></button>
        <div class="pf-design-body">
          <span class="pf-tools">${esc(d.tools)}</span>
          <h3>${esc(d.title)}</h3>
          <p>${esc(d.text)}</p>
          ${d.process ? `<p class="pf-process"><b>Design process.</b> ${esc(d.process)}</p>` : ""}
          ${d.note ? `<p class="pf-note">${esc(d.note)}</p>` : ""}
        </div>
      </article>`).join("");

    return `
      ${heroSmall("Selected work", "Projects", P.lead)}
      ${index}
      ${sec("pf-dark", `<p class="pf-eyebrow pf-rv">Original builds</p>${title("Featured Work", "Work")}<div style="height:40px"></div><div class="pf-feat">${featured}</div>`, "featured")}
      ${sec("pf-light", `<p class="pf-eyebrow pf-rv">Class projects</p>${title("Coursework", "")}<div style="height:40px"></div><div class="pf-course">${course}</div>`, "coursework")}
      ${sec("pf-char", `<p class="pf-eyebrow pf-rv">Client work · Advanced Social Media</p>${title("Additional Recent TXST Projects", "Projects")}<div style="height:60px"></div>${alumni}${research}`, "txst")}
      ${sec("pf-dark", `<p class="pf-eyebrow pf-rv">Media Design</p>${title("Media Design Projects", "Projects")}
          <div class="pf-reflect pf-light pf-rv">${tape()}<span class="pf-kicker">Looking back</span><h3>Semester Reflection</h3>${more(P.reflection)}</div>
          <div class="pf-designs">${designs}</div>`, "media-design")}
      ${contactBand()}`;
  }

  function pageResume() {
    const R = PF.resume;
    return `
      ${heroSmall("Curriculum vitae", "Resume", R.lead)}
      ${sec("pf-light", `<div class="pf-resume">
          <a class="pf-sheet pf-rv" href="${url(R.full)}" data-lb="resume" data-i="0">${tape()}<img src="${url(R.img)}" alt="Orpaz Troper resume"></a>
          <aside class="pf-side pf-rv" style="--d:150ms">
            <span class="pf-kicker">Download Resume</span>
            <h3>${esc(PF.name.join(" "))}</h3>
            <p class="pf-updated">${esc(R.updated)}</p>
            <div class="pf-cta">
              <a class="pf-btn" href="${esc(R.pdf)}" target="_blank" rel="noopener">Download <b>↓</b></a>
              <a class="pf-btn ghost" href="${url("projects/index.html")}" data-wipe>See projects <b>→</b></a>
            </div>
          </aside>
        </div>`)}
      ${contactBand()}`;
  }

  function pageAnalytics() {
    const A = PF.analytics;
    const reports = A.reports.map((r, i) => `
      <article class="pf-report${i % 2 ? " flip" : ""}">
        <div class="pf-fan pf-rv" data-lb="report" data-i="${i}" role="button" tabindex="0" aria-label="View ${esc(r.title)} pages">${r.pages.map(p => `<img src="${url(p)}" alt="${esc(r.title)} page" loading="lazy">`).join("")}</div>
        <div class="pf-rv" style="--d:120ms">
          <span class="pf-rnum">${pad2(i + 1)}</span>
          <h3>${esc(r.title)}</h3>
          <p class="pf-body">Texas State University Alumni Association · ${r.pages.length} pages</p>
          <div class="pf-cta">${btn({ label: "Download PDF", url: r.pdf })}<button class="pf-btn ghost" type="button" data-lb="report" data-i="${i}">View pages</button></div>
        </div>
      </article>`).join("");
    const F = A.final;
    return `
      ${heroSmall("Advanced Social Media", "Analytics", A.lead)}
      ${sec("pf-light", `<p class="pf-eyebrow pf-rv">About This Page</p><div class="pf-intro pf-rv">${paras(A.about)}</div>`)}
      ${sec("pf-dark", `<p class="pf-eyebrow pf-rv">The reports</p>${title("Analytics Reports", "Reports")}<div style="height:70px"></div>${reports}`)}
      ${sec("pf-light", `<article class="pf-final pf-rv">${tape()}<span class="pf-kicker">Semester wrap-up</span><h3>${esc(F.title)}</h3><div class="pf-body">${paras(F.body)}</div><div class="pf-cta">${btn({ label: "Download PDF", url: F.pdf })}</div></article>`)}
      ${contactBand()}`;
  }

  /* ---------------------------------------------------------------- lightbox */
  const LB_SETS = {
    about: () => PF.home.aboutPhotos.map(p => ({ src: p.src, cap: p.cap })),
    alumni: () => PF.projects.alumni.filter(a => !a.video).map(a => ({ src: a.full || a.img, cap: a.title })),
    design: i => PF.projects.designs[i].images.map(im => ({ src: im.src, cap: PF.projects.designs[i].title + " · " + im.cap })),
    resume: () => [{ src: PF.resume.full, cap: PF.resume.updated }],
    report: i => PF.analytics.reports[i].pages.map((p, k) => ({ src: p, cap: PF.analytics.reports[i].title + " · page " + (k + 1) })),
  };
  let lb, lbList = [], lbAt = 0, lbReturn = null;
  function lightbox() {
    lb = D.createElement("div");
    lb.id = "pf-lightbox"; lb.className = "pf-keep"; lb.setAttribute("role", "dialog"); lb.setAttribute("aria-modal", "true"); lb.setAttribute("aria-label", "Image viewer");
    lb.innerHTML = `<figure><img alt=""><figcaption><b></b><span></span></figcaption></figure>
      <button class="lb-btn lb-close" type="button" aria-label="Close">✕</button>
      <button class="lb-btn lb-prev" type="button" aria-label="Previous">←</button>
      <button class="lb-btn lb-next" type="button" aria-label="Next">→</button>`;
    D.body.appendChild(lb);
    lb.addEventListener("click", e => {
      if (e.target.closest(".lb-close") || e.target === lb) closeLB();
      else if (e.target.closest(".lb-prev")) showLB(lbAt - 1);
      else if (e.target.closest(".lb-next")) showLB(lbAt + 1);
    });
  }
  function openLB(list, i) {
    if (!lb) lightbox();
    lbList = list; lbReturn = D.activeElement;
    lb.classList.toggle("single", list.length < 2);
    showLB(i || 0);
    lb.classList.add("open");
    $(".lb-close", lb).focus();
  }
  function showLB(i) {
    lbAt = (i + lbList.length) % lbList.length;
    const it = lbList[lbAt];
    $("img", lb).src = url(it.src); $("img", lb).alt = it.cap || "";
    $("figcaption b", lb).textContent = lbList.length > 1 ? `${lbAt + 1} / ${lbList.length}` : "";
    $("figcaption span", lb).textContent = it.cap || "";
  }
  function closeLB() { if (lb) { lb.classList.remove("open"); if (lbReturn) lbReturn.focus(); } }

  /* ---------------------------------------------------------------- toast */
  let toastEl, toastT;
  function toast(msg) {
    if (!toastEl) { toastEl = D.createElement("div"); toastEl.id = "pf-toast"; toastEl.className = "pf-keep"; toastEl.setAttribute("role", "status"); D.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add("show");
    clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("show"), 2200);
  }

  /* ---------------------------------------------------------------- page wipe between pages */
  let wipe;
  function makeWipe() {
    wipe = D.createElement("div");
    wipe.id = "pf-wipe"; wipe.className = "pf-keep"; wipe.setAttribute("aria-hidden", "true");
    wipe.innerHTML = `<i class="s s1"></i><i class="s s2"></i><i class="s s3"></i><span class="mark">${esc(PF.brand)}</span>`;
    D.body.appendChild(wipe);
  }
  function revealFromWipe() {
    try { sessionStorage.removeItem("pf-wipe"); } catch (e) {}
    if (!H.hasAttribute("data-pf-wipe")) return;
    wipe.classList.add("cover");
    H.removeAttribute("data-pf-wipe");
    requestAnimationFrame(() => requestAnimationFrame(() => {
      wipe.classList.add("out");
      setTimeout(() => wipe.classList.remove("cover", "out"), 800);
    }));
  }
  function goWithWipe(href) {
    if (calm()) { location.href = href; return; }
    try { sessionStorage.setItem("pf-wipe", "1"); } catch (e) {}
    wipe.classList.remove("out");
    wipe.classList.add("cover");
    setTimeout(() => { location.href = href; }, 560);
  }

  /* ---------------------------------------------------------------- behaviours */
  let rendered = false, cleanups = [];
  function on(target, type, fn, opts) { target.addEventListener(type, fn, opts); cleanups.push(() => target.removeEventListener(type, fn, opts)); }

  function hydrate(root) {
    // reveal on scroll
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      e.target.classList.add("pf-in");
      io.unobserve(e.target);
      const n = e.target.querySelector("[data-count]");
      if (n) countUp(n);
    }), { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    $$(".pf-rv", root).forEach(el => io.observe(el));
    cleanups.push(() => io.disconnect());

    const vio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { prepVideo(e.target); vio.unobserve(e.target); } }), { rootMargin: "900px 0px" });
    $$("[data-yt]", root).forEach(f => { vio.observe(f); on(f, "pointerenter", () => prepVideo(f)); on(f, "focus", () => prepVideo(f)); });
    cleanups.push(() => vio.disconnect());

    navInk(root);
    heroFx(root);
    stack(root);
    sectionIndex(root);

    // clicks: lightbox, copy email, wipe links, back to top
    on(root, "click", e => {
      const yt = e.target.closest("[data-yt], [data-yt-play]");
      if (yt) {
        const frame = yt.matches("[data-yt]") ? yt : $("[data-yt]", yt.closest(".pf-row"));
        if (frame) { e.preventDefault(); playVideo(frame); }
        return;
      }
      const lbEl = e.target.closest("[data-lb]");
      if (lbEl) {
        e.preventDefault();
        const set = lbEl.dataset.lb, i = +lbEl.dataset.i;
        const list = LB_SETS[set](i);
        openLB(list, set === "report" || set === "design" ? 0 : (set === "alumni" ? PF.projects.alumni.filter(a => !a.video).findIndex(a => a === PF.projects.alumni[i]) : i));
        return;
      }
      const cp = e.target.closest("[data-copy]");
      if (cp) {
        const text = cp.dataset.copy;
        const done = () => toast("Email copied");
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, () => { location.href = "mailto:" + text; });
        else { location.href = "mailto:" + text; }
        return;
      }
      const top = e.target.closest('a[href="#pf-top"]');
      if (top) { e.preventDefault(); scrollTo({ top: 0, behavior: calm() ? "auto" : "smooth" }); return; }
      const a = e.target.closest("a[data-wipe]");
      if (a && !e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) {
        if (a.href === location.href.split("#")[0]) { e.preventDefault(); scrollTo({ top: 0, behavior: "smooth" }); return; }
        e.preventDefault(); goWithWipe(a.href);
      }
    });
    on(root, "keydown", e => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches('[role="button"][data-lb], [role="button"][data-yt]')) { e.preventDefault(); e.target.click(); }
    });
  }

  /* ---- YouTube in the taped frame.
     The player is loaded quietly (hidden under the photo) when the video scrolls near, so one click can start it.
     Browsers only allow sound-on playback from a click on the player itself; if one blocks it (Safari),
     the video starts muted and YouTube shows its unmute button. Anything fails -> plain embed (old behaviour). */
  let ytApi;
  function loadYT() {
    if (!ytApi) ytApi = new Promise((res, rej) => {
      if (window.YT && window.YT.Player) return res(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { if (prev) prev(); res(window.YT); };
      const s = D.createElement("script");
      s.src = "https://www.youtube.com/iframe_api"; s.async = true; s.onerror = rej;
      D.head.appendChild(s);
      setTimeout(() => rej(new Error("YouTube API timeout")), 10000);
    });
    return ytApi;
  }
  function prepVideo(frame) {
    if (frame._yt || location.protocol === "file:") return;
    const st = frame._yt = { ready: false, want: false, failed: false, player: null };
    const box = $(".pf-vframe", frame), slot = D.createElement("div");
    slot.className = "pf-yt"; box.insertBefore(slot, box.firstChild);
    loadYT().then(YT => {
      st.player = new YT.Player(slot, {
        host: "https://www.youtube-nocookie.com", videoId: frame.dataset.yt,
        playerVars: { playsinline: 1, rel: 0, modestbranding: 1 },
        events: {
          onReady: () => { st.ready = true; if (st.want) startVideo(frame); },
          onError: () => { st.failed = true; if (st.want) embedFallback(frame); },
        },
      });
    }, () => { st.failed = true; if (st.want) embedFallback(frame); });
  }
  function startVideo(frame) {
    const p = frame._yt.player;
    frame.classList.remove("loading"); frame.classList.add("playing");
    frame.removeAttribute("role"); frame.removeAttribute("tabindex");
    p.playVideo();
    setTimeout(() => {
      const s = p.getPlayerState ? p.getPlayerState() : 1;
      if (s !== 1 && s !== 3) { p.mute(); p.playVideo(); } // 1 playing, 3 buffering; anything else = sound-on start was blocked
    }, 900);
  }
  function playVideo(frame) {
    if (frame.classList.contains("playing")) return;
    if (location.protocol === "file:") { window.open(frame.dataset.href, "_blank", "noopener"); return; } // YouTube refuses to embed on file:// pages
    prepVideo(frame);
    const st = frame._yt;
    if (st.failed) embedFallback(frame);
    else if (st.ready) startVideo(frame);
    else { st.want = true; frame.classList.add("loading"); }
  }
  function embedFallback(frame) {
    frame.classList.remove("loading");
    const box = $(".pf-vframe", frame);
    const src = `https://www.youtube-nocookie.com/embed/${encodeURIComponent(frame.dataset.yt)}?autoplay=1&playsinline=1&rel=0&modestbranding=1`;
    box.innerHTML = `<iframe src="${src}" title="${esc(frame.getAttribute("aria-label").replace(/^Play /, ""))}" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    frame.classList.add("playing");
    frame.removeAttribute("role"); frame.removeAttribute("tabindex");
  }

  function countUp(el) {
    const end = parseFloat(el.dataset.count), dec = +el.dataset.dec, suf = el.dataset.suffix || "";
    if (calm()) { el.textContent = end.toFixed(dec) + suf; return; }
    const t0 = performance.now(), dur = 1600;
    const step = t => {
      const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 4);
      el.textContent = (end * e).toFixed(dec) + suf;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function navInk(root) {
    const tabs = $(".pf-tabs", root); if (!tabs) return;
    const ink = $(".pf-ink", tabs), active = $("a.on", tabs);
    const moveTo = a => {
      if (!a) { ink.style.opacity = 0; return; }
      ink.style.opacity = 1; ink.style.width = a.offsetWidth + "px"; ink.style.transform = `translateX(${a.offsetLeft}px)`;
    };
    $$("a", tabs).forEach(a => {
      on(a, "mouseenter", () => { $$("a", tabs).forEach(x => x.classList.toggle("hot", x === a)); tabs.classList.add("hovering"); moveTo(a); });
    });
    on(tabs, "mouseleave", () => { $$("a", tabs).forEach(x => x.classList.remove("hot")); tabs.classList.remove("hovering"); moveTo(active); });
    on(window, "resize", () => moveTo(active));
    requestAnimationFrame(() => moveTo(active));
    if (D.fonts && D.fonts.ready) D.fonts.ready.then(() => moveTo(active));
  }

  function heroFx(root) {
    const hero = $(".pf-hero", root); if (!hero) return;
    const bg = $(".pf-hero-bg", hero), stackEl = $(".pf-stack", hero);
    let raf = 0;
    on(hero, "pointermove", e => {
      if (calm() || e.pointerType === "touch") return;
      const r = hero.getBoundingClientRect();
      hero.style.setProperty("--mx", e.clientX - r.left + "px");
      hero.style.setProperty("--my", e.clientY - r.top + "px");
      if (stackEl) {
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        stackEl.style.setProperty("--ry", (x * 14).toFixed(2) + "deg");
        stackEl.style.setProperty("--rx", (-y * 10).toFixed(2) + "deg");
      }
    });
    on(hero, "pointerleave", () => { if (stackEl) { stackEl.style.setProperty("--ry", "0deg"); stackEl.style.setProperty("--rx", "0deg"); } });
    on(window, "scroll", () => {
      if (raf || calm()) return;
      raf = requestAnimationFrame(() => { raf = 0; if (scrollY < innerHeight * 1.2) bg.style.setProperty("--py", scrollY * 0.3 + "px"); });
    }, { passive: true });
  }

  const SLOTS = [
    { x: "0%", y: "0%", r: "-4deg", s: 1, z: 4, b: 1 },
    { x: "-30%", y: "12%", r: "-13deg", s: .9, z: 3, b: .82 },
    { x: "32%", y: "14%", r: "10deg", s: .88, z: 2, b: .74 },
    { x: "4%", y: "-9%", r: "4deg", s: .82, z: 1, b: .6 },
  ];
  function stack(root) {
    const st = $(".pf-stack", root); if (!st) return;
    const cards = $$(".pf-pol", st);
    let order = cards.map((_, i) => i), timer = 0, paused = false;
    const place = () => order.forEach((ci, slot) => {
      const s = SLOTS[slot] || SLOTS[SLOTS.length - 1], c = cards[ci];
      c.style.setProperty("--x", s.x); c.style.setProperty("--y", s.y); c.style.setProperty("--r", s.r);
      c.style.setProperty("--s", s.s); c.style.setProperty("--z", s.z); c.style.setProperty("--b", s.b);
    });
    const next = () => {
      const front = cards[order[0]];
      front.classList.add("lift");
      front.style.setProperty("--x", "70%"); front.style.setProperty("--y", "-6%"); front.style.setProperty("--r", "18deg");
      setTimeout(() => { front.classList.remove("lift"); order.push(order.shift()); place(); }, calm() ? 0 : 380);
    };
    const loop = () => { clearInterval(timer); if (!calm()) timer = setInterval(() => { if (!paused && !D.hidden) next(); }, 4200); };
    place(); loop();
    on(st, "click", () => { next(); loop(); });
    on(st, "keydown", e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); next(); loop(); } });
    on(st, "mouseenter", () => { paused = true; });
    on(st, "mouseleave", () => { paused = false; });
    cleanups.push(() => clearInterval(timer));
    H.addEventListener("pf-motion", loop);
  }

  function sectionIndex(root) {
    const links = $$(".pf-index a", root); if (!links.length) return;
    const map = new Map(links.map(a => [a.getAttribute("href").slice(1), a]));
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle("on", a === map.get(e.target.id)));
    }), { rootMargin: "-45% 0px -50% 0px" });
    map.forEach((_, id) => { const s = D.getElementById(id); if (s) io.observe(s); });
    cleanups.push(() => io.disconnect());
  }

  /* ---------------------------------------------------------------- render */
  function render() {
    if (rendered || !PF) return;
    const body = { home: pageHome, projects: pageProjects, resume: pageResume, analytics: pageAnalytics }[PAGE];
    if (!body) return;
    const root = D.createElement("div");
    root.id = "pf"; root.className = "pf-keep";
    root.innerHTML = `<span id="pf-top"></span>${nav()}<main>${body()}</main>${footer()}`;
    D.body.insertBefore(root, D.body.firstChild);
    const grain = D.createElement("div"); grain.className = "pf-grain pf-keep"; grain.setAttribute("aria-hidden", "true");
    D.body.appendChild(grain);
    makeWipe();
    hydrate(root);
    rendered = true;
  }

  /* ---------------------------------------------------------------- settings gear */
  const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
  function settings() {
    const box = D.createElement("div");
    box.id = "pf-settings"; box.className = "pf-keep";
    const seen = store.get("pf-seen", "");
    box.innerHTML = `
      <div class="pf-panel" id="pf-panel" role="dialog" aria-label="Site settings">
        <div class="pf-ph"><b>Settings</b><small>Preview</small></div>
        <span class="pf-lbl">Site look</span>
        <div class="pf-looks" role="radiogroup" aria-label="Site look">
          <button type="button" class="pf-look" data-look="classic" role="radio"><span class="pf-sw classic"></span><strong>Classic</strong><small>Current WordPress design</small></button>
          <button type="button" class="pf-look" data-look="studio" role="radio"><span class="pf-sw studio"></span><strong>Studio</strong><small>New portfolio design</small></button>
        </div>
        <span class="pf-lbl">Studio options</span>
        <button type="button" class="pf-toggle" role="switch" data-motion>Animations <span class="pf-switch"></span></button>
        <p class="pf-foot">Saved in this browser only</p>
      </div>
      <button type="button" class="pf-gear" aria-label="Site settings" aria-expanded="false" aria-controls="pf-panel">${GEAR}${seen ? "" : '<span class="pf-dot"></span>'}</button>`;
    D.body.appendChild(box);

    const gear = $(".pf-gear", box);
    const sync = () => {
      const look = H.getAttribute("data-pf");
      $$(".pf-look", box).forEach(b => { const onIt = b.dataset.look === look; b.classList.toggle("on", onIt); b.setAttribute("aria-checked", onIt); });
      const mt = $("[data-motion]", box);
      mt.setAttribute("aria-checked", H.getAttribute("data-pf-motion") !== "off");
      mt.disabled = look !== "studio";
    };
    const toggle = open => {
      box.classList.toggle("open", open);
      gear.setAttribute("aria-expanded", open);
      if (open) { store.set("pf-seen", "1"); const dot = $(".pf-dot", box); if (dot) dot.remove(); }
    };
    gear.addEventListener("click", e => { e.stopPropagation(); toggle(!box.classList.contains("open")); });
    D.addEventListener("click", e => { if (!box.contains(e.target)) toggle(false); });
    D.addEventListener("keydown", e => {
      if (e.key !== "Escape") return;
      if (lb && lb.classList.contains("open")) closeLB(); else toggle(false);
    });
    D.addEventListener("keydown", e => {
      if (!lb || !lb.classList.contains("open")) return;
      if (e.key === "ArrowLeft") showLB(lbAt - 1);
      if (e.key === "ArrowRight") showLB(lbAt + 1);
    });
    $$(".pf-look", box).forEach(b => b.addEventListener("click", () => setLook(b.dataset.look, sync)));
    $("[data-motion]", box).addEventListener("click", () => {
      const next = H.getAttribute("data-pf-motion") === "off" ? "on" : "off";
      H.setAttribute("data-pf-motion", next); store.set("pf-motion", next);
      H.dispatchEvent(new Event("pf-motion"));
      sync();
    });
    sync();
  }

  function setLook(look, sync) {
    if (look === H.getAttribute("data-pf")) return;
    if (look === "studio") render();
    H.setAttribute("data-pf", look);
    store.set("pf-look", look);
    scrollTo(0, 0);
    if (look === "studio" && rendered) $$("#pf .pf-hero .pf-rv").forEach(el => { el.classList.remove("pf-in"); void el.offsetWidth; el.classList.add("pf-in"); });
    if (look === "classic") setTimeout(() => window.dispatchEvent(new Event("resize")), 50); // let Colibri re-measure
    sync();
  }

  /* ---------------------------------------------------------------- boot */
  settings();
  if (H.getAttribute("data-pf") === "studio") render();
  if (wipe) revealFromWipe(); else { H.removeAttribute("data-pf-wipe"); try { sessionStorage.removeItem("pf-wipe"); } catch (e) {} }
  window.addEventListener("pageshow", e => { if (e.persisted && wipe) wipe.classList.remove("cover", "out"); }); // back/forward cache
})();
