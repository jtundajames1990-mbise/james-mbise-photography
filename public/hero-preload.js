(function () {
  if (location.pathname !== "/") return;
  var mobile = matchMedia("(max-width: 1023px)").matches;
  var dpr = window.devicePixelRatio || 1;
  var width = Math.min(1280, Math.max(480, Math.ceil((innerWidth * dpr) / 480) * 480));
  var link = document.createElement("link");
  link.rel = "preload";
  link.as = "image";
  link.href = "/photos/james-ambush" + (mobile ? "-mobile" : "") + "-" + width + ".webp";
  link.fetchPriority = "high";
  document.head.appendChild(link);
})();
