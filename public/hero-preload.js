(function () {
  if (location.pathname !== "/") return;
  var mobile = matchMedia("(max-width: 1023px)").matches;
  var link = document.createElement("link");
  link.rel = "preload";
  link.as = "image";
  link.href = "/photos/james-ambush" + (mobile ? "-mobile" : "") + "-1280.webp";
  link.fetchPriority = "high";
  document.head.appendChild(link);
})();
