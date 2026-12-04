/* Runs in <head> before anything paints: picks the design (saved choice, site settings, or the editor's preview)
   so there is no flash of the other design. */
(function () {
  var d = document.documentElement, S = window.PF_SITE || {}, looks = S.looks || { classic: true, studio: true };
  var look = S.defaultLook || "classic", motion = "on";
  try {
    var q = new URLSearchParams(location.search).get("look");
    if ((q === "studio" || q === "classic") && looks[q]) localStorage.setItem("pf-look", q);
    look = localStorage.getItem("pf-look") || look;
    motion = localStorage.getItem("pf-motion") || "on";
    if (sessionStorage.getItem("pf-wipe")) d.setAttribute("data-pf-wipe", "");
  } catch (e) {}
  if (!looks[look]) look = looks.classic ? "classic" : "studio"; // a design that was switched off can't be shown
  if (window.PF_FORCE_LOOK) look = window.PF_FORCE_LOOK;          // the editor preview picks the design itself
  if (window.PF_EDIT) { d.setAttribute("data-pf-edit", ""); d.removeAttribute("data-pf-wipe"); }
  d.setAttribute("data-pf", look);
  d.setAttribute("data-pf-motion", motion);
  // failsafe: never leave the page covered by the transition if studio.js fails to load
  setTimeout(function () { d.removeAttribute("data-pf-wipe"); }, 2500);
})();
