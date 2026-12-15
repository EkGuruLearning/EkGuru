/* EkGuru — Print ONLY the worksheet v300
   Fixes: "print worksheet pura page hi print karti hai, only worksheet print karna hai"
   Modern approach: clone only worksheet, hide everything else
*/
(function () {
  "use strict";

  if (window.EKGURU_PRINT_SHEET) return;
  var ROOT_ID = "ekguru-print-root";
  var CLASS = "eg-printing";
  var BRAND = "EkGuru";
  var YEAR = String(new Date().getFullYear());

  function liveTagline() {
    var sheet = window.EKGURU_SHEET_SETTINGS || {};
    if (sheet.tagline) return sheet.tagline;
    var el = document.querySelector("[data-tagline]");
    return el && el.textContent ? el.textContent.trim() : "One Student. One Goal. One Guru.";
  }

  function sheetElement(explicit) {
    if (explicit && explicit.nodeType === 1) return explicit;
    var courseSheet = document.querySelector("[data-course-worksheet]");
    if (courseSheet) return courseSheet;
    // Priority 1: built worksheet
    var built = document.querySelector("#w-sheet .ws-page") ||
      document.querySelector(".ws-page");
    if (built && built.textContent.trim()) return built;

    // Priority 2: auto-build if button exists
    var make = document.getElementById("w-make");
    if (make) {
      try { make.click(); } catch (e) {}
      built = document.querySelector("#w-sheet .ws-page") ||
        document.querySelector(".ws-page");
      if (built && built.textContent.trim()) return built;
    }

    // Priority 3: marked print target
    var target = document.querySelector("[data-print-target]");
    if (target && target.textContent.trim()) return target;
    
    // Select the actual reading area, not the surrounding navigation shell.
    var marked = document.querySelector(".worksheet, .print-area, .quiz-sheet, .lv-main, .hsl-lesson") ||
      document.querySelector("main") || document.querySelector(".art");
    if (marked && marked.textContent.trim()) return marked;
    return null;
  }

  function learningPage() {
    return /^\/(learn|materials|courses|languages|answers|ask|daily-hindi|toolbox)(\/|$)/.test(location.pathname) ||
      !!document.querySelector("[data-print-target], .ws-page, .worksheet, [data-course-worksheet]");
  }

  function stampLine() {
    var path = location.pathname.replace(/index\.html$/, "");
    var tagline = liveTagline();
    return path + "  ·  © " + YEAR + " " + BRAND + "  ·  " + tagline +
      "  ·  printed " + new Date().toISOString().slice(0, 10) + "  ·  ekguru.shop";
  }

  function build(explicit) {
    if (!explicit && !learningPage()) return false;
    if (document.getElementById(ROOT_ID)) return true;
    var el = sheetElement(explicit);
    if (!el) {
      // If no worksheet found, print main content only (not whole page)
      var main = document.querySelector('main, .art, .pw-legacy, .egc, .pw');
      if (main) el = main;
      else return false;
    }

    var root = document.createElement("div");
    root.id = ROOT_ID;
    root.setAttribute("data-watermark", BRAND);
    root.style.cssText = 'display:none';

    var clone = el.cloneNode(true);
    clone.removeAttribute("data-print-target");
    clone.removeAttribute("data-print-chain");
    clone.style.cssText = 'background:#fff;color:#000;padding:0;margin:0;max-width:none;box-shadow:none;border:none';
    
    // Strip website chrome and controls, preserving educational figures and tables.
    var kills = clone.querySelectorAll(".hdr, .ftr, header[role=banner], footer[role=contentinfo], nav, aside[role=navigation], .no-print, .noprint, .eg-screen-only, [data-no-print], [data-eg-chrome], .sb-hint, .hi-listen, .say, .spk, button, select, input, textarea, script, iframe, audio, video, .hdr, .ftr, .crumb, .pw-support, .pw-next, .prevnext, .art-nav, .rel, .related, .cta, .cta-box, .sb-band, .sb-chapter, .sb-toc, .htr-nav, .navrow, .course-tools, .course-hero, .xp-orb, .xp-progress, .adsbygoogle, .ad-slot, #ekguru-consent, #ekguru-cookie-settings, #ekguru-print-src, .eg-voice-note, .toast-stack, .eg-toast, .bk-rail, .bk-nav, .eg-appearance, [role=dialog]");
    for (var i = 0; i < kills.length; i++) kills[i].remove();
    // Keep the visible prompt of a closed disclosure, not its hidden answer.
    clone.querySelectorAll("details:not([open])").forEach(function (node) {
      var summary = node.querySelector("summary");
      if (summary && !/answer|solution|उत्तर/i.test(summary.textContent)) {
        var prompt = document.createElement("p"); prompt.textContent = summary.textContent;
        node.replaceWith(prompt);
      } else node.remove();
    });
    clone.querySelectorAll("img").forEach(function (img) { img.loading = "eager"; });
    clone.querySelectorAll("[data-print-chain]").forEach(function (node) { node.removeAttribute("data-print-chain"); });
    if (!clone.querySelector("h1,h2") && !clone.matches("h1,h2")) {
      var title = document.querySelector("main h1");
      if (title) { var heading = document.createElement("h1"); heading.textContent = title.textContent; root.appendChild(heading); }
    }

    root.appendChild(clone);

    var line = document.createElement("p");
    line.className = "print-stamp";
    line.textContent = stampLine();
    line.style.cssText = 'margin-top:20px;padding-top:10px;border-top:1px solid #999;color:#666;font-size:9pt;text-align:center';
    root.appendChild(line);

    document.body.appendChild(root);
    document.documentElement.classList.add(CLASS);
    
    // Add print-only styles
    var style = document.createElement('style');
    style.id = 'ekguru-print-style';
    style.textContent = 
      '@media print {' +
        'html,body{background:#fff !important;margin:0 !important;padding:0 !important}' +
        'html.eg-printing body > *:not(#' + ROOT_ID + '){display:none !important}' +
        '#' + ROOT_ID + '{display:block !important;position:static !important;width:100% !important;max-width:none !important}' +
        '#' + ROOT_ID + ' {color:#000!important;background:#fff!important;overflow:visible!important}' +
        '#' + ROOT_ID + ' :not(svg):not(svg *){color:#000!important;box-shadow:none!important;background-color:transparent!important;background-image:none!important;text-shadow:none!important}' +
        '#' + ROOT_ID + ' img,#' + ROOT_ID + ' svg{max-width:100%!important;height:auto}' +
        '#' + ROOT_ID + ' table{width:100%!important;max-width:100%!important;table-layout:auto}' +
        '#' + ROOT_ID + ' tr,#' + ROOT_ID + ' figure{break-inside:avoid}' +
        '#' + ROOT_ID + ' h1,#' + ROOT_ID + ' h2,#' + ROOT_ID + ' h3{break-after:avoid}' +
        '#' + ROOT_ID + ' [hidden]{display:none!important}' +
        '#' + ROOT_ID + ' .bk-leaf[hidden]{display:block!important}' +
        '#' + ROOT_ID + ' .ws-page{padding:0 !important;margin:0 !important;border:none !important}' +
      '}';
    document.head.appendChild(style);
    
    return true;
  }

  function clear() {
    var root = document.getElementById(ROOT_ID);
    if (root && root.parentNode) root.parentNode.removeChild(root);
    document.documentElement.classList.remove(CLASS);
    var style = document.getElementById('ekguru-print-style');
    if (style && style.parentNode) style.parentNode.removeChild(style);
  }

  // Hook into print events
  window.addEventListener("beforeprint", function () { build(); });
  window.addEventListener("afterprint", clear);
  
  if (window.matchMedia) {
    var mq = window.matchMedia("print");
    var handler = function (m) { if (m.matches) build(); else clear(); };
    if (mq.addEventListener) mq.addEventListener("change", handler);
    else if (mq.addListener) mq.addListener(handler);
  }

  // Delegation handles buttons inserted after the initial page load.
  document.addEventListener("click", function (e) {
    var button = e.target.closest && e.target.closest('button[data-print-selector], button[onclick*="window.print"], button[data-print], .print-btn, #print-worksheet');
    if (!button || !learningPage()) return;
    var selector = button.getAttribute("data-print-selector");
    var target = null;
    if (selector) { try { target = document.querySelector(selector); } catch (_) {} if (!target) return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    window.EKGURU_PRINT_SHEET.now(target);
  }, true);

  window.EKGURU_PRINT_SHEET = {
    build: build,
    clear: clear,
    now: function (target) {
      clear();
      build(target);
      try { window.print(); } catch (err) { clear(); throw err; }
      // afterprint and print-media change own cleanup; no timeout races.
    },
    printWorksheet: function (selector) {
      var el;
      try { el = document.querySelector(selector || '.ws-page, [data-print-target]'); } catch (_) { return false; }
      if (!el) return false;
      this.now(el);
      return true;
    }
  };
})();
