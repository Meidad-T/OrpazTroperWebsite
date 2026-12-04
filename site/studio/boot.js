/* Runs in <head> before anything paints: applies the saved look so there is no flash of the other design. */
(function () {
  var d = document.documentElement, look = "classic", motion = "on";
  try {
    var q = new URLSearchParams(location.search).get("look");
    if (q === "studio" || q === "classic") localStorage.setItem("pf-look", q);
    look = localStorage.getItem("pf-look") || "classic";
    motion = localStorage.getItem("pf-motion") || "on";
    if (sessionStorage.getItem("pf-wipe")) d.setAttribute("data-pf-wipe", "");
  } catch (e) {}
  d.setAttribute("data-pf", look);
  d.setAttribute("data-pf-motion", motion);
  // failsafe: never leave the page covered by the transition if studio.js fails to load
  setTimeout(function () { d.removeAttribute("data-pf-wipe"); }, 2500);
})();
