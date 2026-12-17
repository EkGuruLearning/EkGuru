(function () {
  "use strict";
  var button = document.getElementById("print-kids-notes");
  if (!button) return;
  button.hidden = false;
  button.addEventListener("click", function () { window.print(); });
}());
