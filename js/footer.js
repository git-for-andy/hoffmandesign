/* Footer loader: the 3D footer when the browser can do WebGL2, otherwise the original 2D one (js/footer-2d.js).
   Every page keeps loading js/footer.js, so nothing else needs changing. */
(function () {
  var ok = false;
  try { ok = !!document.createElement("canvas").getContext("webgl2"); } catch (e) { ok = false; }
  if (!ok) document.getElementById("hoffman-footer").style.setProperty("--hf-spill", "0px");   // the 2D footer keeps to its own area
  var me = document.currentScript, base = me && me.src ? me.src.replace(/footer\.js(\?.*)?$/, "") : "/js/";
  var s = document.createElement("script");
  s.src = base + (ok ? "footer-3d.js" : "footer-2d.js");
  s.async = false;
  document.body.appendChild(s);
})();
