// Renders each Studio page in JavaScriptCore with a tiny fake DOM and prints the HTML.
// Usage: jsc smoke_studio.js -- <page> [edit]
var PAGE = arguments[0];
if (arguments[1] === "edit") this.PF_EDIT = 1;
var noop = function () {};
var globalThis_ = this;
function El(tag) { this.tagName = tag; this.children = []; this.attrs = {}; this.dataset = {}; this.innerHTML = "";
  this.style = { setProperty: noop }; this.classList = { add: noop, remove: noop, toggle: noop, contains: function () { return false; } }; }
El.prototype = {
  setAttribute: function (k, v) { this.attrs[k] = String(v); }, getAttribute: function (k) { return k in this.attrs ? this.attrs[k] : null; },
  hasAttribute: function (k) { return k in this.attrs; }, removeAttribute: function (k) { delete this.attrs[k]; },
  appendChild: function (c) { this.children.push(c); return c; }, insertBefore: function (c) { this.children.unshift(c); return c; },
  querySelector: function () { return new El("stub"); }, querySelectorAll: function () { return []; },
  addEventListener: noop, removeEventListener: noop, dispatchEvent: noop, contains: function () { return false; }, focus: noop,
};
var store = {};
var localStorage = { getItem: function (k) { return store[k] || null; }, setItem: function (k, v) { store[k] = String(v); } };
var sessionStorage = { getItem: function () { return null; }, setItem: noop, removeItem: noop };
var window = this; window.addEventListener = noop; window.dispatchEvent = noop; window.isSecureContext = false;
var setTimeout = noop, setInterval = noop, clearInterval = noop, clearTimeout = noop, requestAnimationFrame = noop;
var matchMedia = function () { return { matches: false }; };
var performance = { now: function () { return 0; } };
var navigator = {};
var innerHeight = 900, scrollY = 0, scrollTo = noop;
function IntersectionObserver() { this.observe = noop; this.unobserve = noop; this.disconnect = noop; }
function Event() {}
function URL(rel, base) { this.href = base.replace(/[^\/]*\/[^\/]*$/, ""); }
var location = { href: "file:///SITE/index.html", search: "" };
var html = new El("html"); html.setAttribute("data-pf", "studio"); html.setAttribute("data-pf-motion", "on");
var document = {
  currentScript: { src: "file:///SITE/studio/studio.js", dataset: { page: PAGE } },
  documentElement: html, body: new El("body"), hidden: false,
  createElement: function (t) { return new El(t); },
  querySelector: function () { return new El("stub"); }, querySelectorAll: function () { return []; },
  getElementById: function () { return null; }, addEventListener: noop,
};
load("../site/site-config.js");
load("../site/studio/content.js");
load("../site/studio/studio.js");
var root = document.body.children.filter(function (c) { return c.attrs && c.innerHTML && c.id === "pf"; })[0]
  || document.body.children.filter(function (c) { return c.innerHTML.indexOf("pf-nav") > -1; })[0];
if (arguments[1] === "edit") print("<!--PFJSON " + JSON.stringify(window.PF) + " -->");
print(root ? root.innerHTML : "NO ROOT RENDERED");
