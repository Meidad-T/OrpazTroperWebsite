// Tests for the pure helpers in admin.js. Usage: jsc test_admin_core.js
var window = this, fails = 0;
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
this.btoa = function (s) { var o = "", i = 0; while (i < s.length) { var a = s.charCodeAt(i++), b = s.charCodeAt(i++), c = s.charCodeAt(i++); var n = (a << 16) | ((b || 0) << 8) | (c || 0); o += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + (isNaN(b) ? "=" : B64[(n >> 6) & 63]) + (isNaN(c) ? "=" : B64[n & 63]); } return o; };
this.atob = function (s) { s = s.replace(/=+$/, ""); var o = "", buf = 0, bits = 0; for (var i = 0; i < s.length; i++) { buf = (buf << 6) | B64.indexOf(s[i]); bits += 6; if (bits >= 8) { bits -= 8; o += String.fromCharCode((buf >> bits) & 255); } } return o; };
function ok(cond, name) { if (!cond) { fails++; print("FAIL " + name); } else print("ok   " + name); }
load("../site/admin/admin.js");
var C = window.PFCore;
var contentText = readFile("../site/studio/content.js"), cfgText = readFile("../site/site-config.js");

var p = C.parseDataFile(contentText, "PF");
ok(p.data.projects.featured[0].accent === "#EDC709", "parse content.js");
ok(C.writeDataFile(p.header, "PF", p.data) === contentText, "content.js round-trips byte-for-byte");
var c = C.parseDataFile(cfgText, "PF_SITE");
ok(c.data.looks.classic === true && c.data.defaultLook === "classic", "parse site-config.js");
ok(C.writeDataFile(c.header, "PF_SITE", c.data) === cfgText, "site-config.js round-trips byte-for-byte");

var d = C.clone(p.data);
ok(C.get(d, "home.jobs.1.points.2.title") === "Documenting", "get nested path");
C.set(d, "home.jobs.1.points.2.title", "Changed"); ok(d.home.jobs[1].points[2].title === "Changed", "set nested path");
ok(JSON.stringify(C.parent("projects.featured.1")) === '{"list":"projects.featured","index":1}', "parent of list item");

var f = C.freshCopy(d.projects.featured[0], "project");
ok(f.title === "New project" && f.links.length === 0 && f.body.length === 1 && !("accent" in f), "fresh project resets words, links, accent");
ok(d.projects.featured[0].title === "fLare Ridesharing", "fresh copy doesn't touch the original");
var j = C.freshCopy(d.home.jobs[0], "job");
ok(j.title === "New job" && j.points.length === 1 && j.points[0].title === "New point" && j.img === d.home.jobs[0].img, "fresh job keeps photo, one blank point");
var dz = C.freshCopy(d.projects.designs[1], "design");
ok(dz.images.length === 2 && dz.images[0].cap === "Caption" && dz.thumb === d.projects.designs[1].thumb, "fresh design keeps images as placeholders");
ok(C.freshCopy("Some paragraph", "item") === "New paragraph", "fresh paragraph");

ok(C.isImageField("img", "wp-content/x.jpg") && C.isImageField("thumb", "a.webp") && !C.isImageField("url", "https://youtube.com/x"), "image field detection");
ok(!C.isImageField("pdf", "https://acrobat.adobe.com/id/x.jpg"), "acrobat links aren't images");
ok(C.pretty("skillsIntro") === "Skills intro" && C.noun("projects.featured") === "project", "labels");

var bytes = new Uint8Array(70000); for (var i = 0; i < bytes.length; i++) bytes[i] = (i * 31) & 255;
var back = C.bytesFromB64(C.b64FromBytes(bytes)), same = back.length === bytes.length;
for (var k = 0; same && k < bytes.length; k++) if (back[k] !== bytes[k]) same = false;
ok(same, "base64 round-trip of 70 KB binary (image upload path)");
ok(C.slug("My Photo (1).JPEG") === "my-photo-1", "upload file names");
// empty lists get a properly shaped first item
var L = C.emptyItem("projects.featured.2.links");
ok(L && L.label && L.url === "https://", "first link in an empty list is a {label,url} button");
ok(typeof C.emptyItem("projects.reflection") === "string", "first paragraph in an empty list is text");
print(fails ? fails + " FAILED" : "all passed (incl. empty lists)");
