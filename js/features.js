/* =========================================================
   EkGuru — features.js
   Runs after main.js and adds:
     1. Live instant search (dropdown, keyboard, no page reload)
     2. Booking request modal (pick a slot → send by email/WhatsApp)
     3. Timezone converter for the weekly schedule
     4. Share buttons
     5. Back-to-top button
     6. Quick topic filter chips on the search page
   Everything degrades safely: if a piece fails, the page still works.
   ========================================================= */
(function () {
  "use strict";

  var T = Array.isArray(window.EKGURU_TUTORS) ? window.EKGURU_TUTORS : [];
  var SITE = window.EKGURU_SITE || {};
  var I18N = window.EKGURU_I18N || {};
  var LANG = window.EKGURU_LANG || "en";
  var CUR = SITE.currency || "$";
  function px(usd) {
    if (usd == null) return "—";
    if (window.EkGuruPrice) return window.EkGuruPrice.price(usd);
    return CUR + usd;
  }

  function t(k) {
    var p = I18N[LANG] || {}, e = I18N.en || {};
    return p[k] != null ? p[k] : (e[k] != null ? e[k] : k);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;")
      .replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  }
  function $(s, r) { return (r || document).querySelector(s); }
  function $all(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function warn(where, e) { console.warn("[EkGuru features]", where, e); }

  /* Environment shims. Every browser since 2015 has these, but a stray
     missing API must never take a feature down with it. */
  function mq(query) {
    try {
      if (typeof window.matchMedia === "function") return window.matchMedia(query).matches;
    } catch (e) {}
    /* fall back to a width comparison */
    var m = /max-width:\s*(\d+)/.exec(query);
    if (m) return (window.innerWidth || 1024) <= parseInt(m[1], 10);
    var n = /min-width:\s*(\d+)/.exec(query);
    if (n) return (window.innerWidth || 1024) >= parseInt(n[1], 10);
    return false;
  }
  function hasIO() { return typeof window.IntersectionObserver === "function"; }

  /* coin icon for the currency control — inline so it needs no network */
  var COIN =
    '<svg class="coin" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="9"/><path d="M14.5 9a2.8 2.8 0 00-2.5-1.4c-1.5 0-2.6.9-2.6 2.1 0 2.7 5.2 1.6 5.2 4.3 0 1.2-1.1 2.1-2.6 2.1A2.8 2.8 0 019.5 15"/>' +
    '<path d="M12 6.2v11.6"/></svg>';
  function safeSession(k) {
    try { return sessionStorage.getItem(k); } catch (e) { return null; }
  }
  /* scrollIntoView is missing in some environments — never let it throw */
  function scrollTo(el, opts) {
    try { if (el && typeof el.scrollIntoView === "function") el.scrollIntoView(opts); } catch (e) {}
  }
  function hasWa(v) { return !!v && !/[xX]/.test(v) && String(v).replace(/\D/g, "").length >= 10; }

  /* Records what visitors do. Wrapped so a logging failure can never
     interrupt a booking.

     BUG FOUND v48 — this function wrote to EkGuruStore and NOWHERE
     ELSE. EkGuruStore is localStorage, i.e. one browser: yours. So
     the site tracked thirteen meaningful events (booking_sent,
     booking_abandoned, search, video_play, share…) and every single
     one died inside the visitor's own machine. The day GoatCounter
     was switched on it would have shown page views and not one
     conversion, and the reason would have been invisible.

     Both destinations now, always:
       EkGuruStore     the local ledger the admin Activity tab reads
       EkGuruAnalytics GoatCounter, so the numbers are site-wide

     The analytics half no-ops by itself when analytics is off — the
     object simply does not exist — so this is safe either way. */
  function track(event, detail) {
    try { if (window.EkGuruStore && window.EkGuruStore.track) window.EkGuruStore.track(event, detail); }
    catch (e) {}
    try {
      if (window.EkGuruAnalytics && window.EkGuruAnalytics.event) {
        /* GoatCounter groups by the path string, so the label must be
           short and low-cardinality or the dashboard turns into a list
           of thousands of one-off rows. Tutor id yes, search text no. */
        var label = "";
        if (detail) {
          if (detail.tutor) label = String(detail.tutor);
          else if (detail.where) label = String(detail.where);
          else if (detail.reason) label = String(detail.reason).slice(0, 40);
        }
        window.EkGuruAnalytics.event(event, label);
      }
    } catch (e) {}
  }
  function langHref(file, extra) {
    var q = [];
    if (extra) q.push(extra);
    if (LANG !== "en") q.push("lang=" + LANG);
    return file + (q.length ? "?" + q.join("&") : "");
  }
  function tutorById(id) {
    for (var i = 0; i < T.length; i++) if (T[i].id === id) return T[i];
    return null;
  }

  /* =========================================================
     1. LIVE INSTANT SEARCH  (works on EVERY page)
     ========================================================= */

  /* Synonyms so real-world wording still finds a tutor.
     "cheap" -> price words, "child" -> kids, "script" -> devanagari, etc. */
  var SYN = {
    kid: "kids children child young school", kids: "kids children child young school",
    child: "kids children child young", children: "kids children child young",
    baby: "kids children young", teen: "kids children teenager young",
    beginner: "beginner basics start starter new zero foundation",
    beginners: "beginner basics start starter new zero foundation",
    basic: "beginner basics start", start: "beginner basics start",
    newbie: "beginner basics start", zero: "beginner basics start",
    advanced: "advanced fluent fluency expert",
    fluent: "advanced fluent fluency conversation",
    intermediate: "intermediate improve",
    speak: "speaking conversation talk speak oral fluency",
    speaking: "speaking conversation talk speak oral",
    talk: "speaking conversation talk", talking: "speaking conversation talk",
    conversation: "conversation speaking talk oral",
    conversational: "conversation speaking talk oral",
    read: "reading read devanagari script alphabet",
    reading: "reading read devanagari script alphabet",
    write: "writing write devanagari script alphabet",
    writing: "writing write devanagari script alphabet",
    script: "devanagari script alphabet reading writing letters",
    alphabet: "devanagari script alphabet letters",
    devanagari: "devanagari script alphabet reading writing",
    letter: "devanagari script alphabet letters",
    grammar: "grammar rules structure tenses",
    vocab: "vocabulary words", vocabulary: "vocabulary words",
    pronounce: "pronunciation accent sound speaking",
    pronunciation: "pronunciation accent sound speaking",
    accent: "pronunciation accent sound",
    exam: "exam academic school study test cbse",
    school: "school academic exam kids study cbse",
    academic: "academic exam school study",
    business: "business professional work office corporate",
    work: "business professional work office",
    office: "business professional work office",
    travel: "travel tourist trip holiday india",
    tourist: "travel tourist trip",
    india: "india indian travel culture",
    culture: "culture cultural india literature",
    bollywood: "culture film movies bollywood conversation",
    movie: "culture film movies bollywood",
    music: "culture music songs",
    family: "family relatives conversation home heritage",
    heritage: "family heritage roots culture",
    cheap: "cheap budget affordable low price",
    budget: "cheap budget affordable low price",
    affordable: "cheap budget affordable low price",
    free: "trial free first lesson",
    trial: "trial free first lesson demo",
    demo: "trial free first lesson demo",
    online: "online remote video zoom class lesson",
    class: "class lesson course online",
    lesson: "class lesson course online",
    course: "class lesson course online",
    tutor: "tutor teacher guru instructor",
    teacher: "tutor teacher guru instructor",
    guru: "tutor teacher guru instructor",
    native: "native fluent mother tongue",
    hindi: "hindi hindustani indian devanagari",
    urdu: "hindi urdu hindustani",
    female: "female woman she her lady",
    woman: "female woman she her lady",
    male: "male man he him",
    patient: "patient calm gentle friendly",
    fun: "fun engaging enjoyable friendly",
    cheapest: "cheap budget affordable low price"
  };

  function expand(term) {
    var extra = SYN[term] || "";
    return (term + " " + extra).trim();
  }

  /* Forgiving match: exact, then one-character typo tolerance.
     Handles a missing letter ("grammer"), a doubled letter ("beginer"
     vs "beginner") and two swapped letters ("hindi" / "hindi"). */
  function fuzzyHit(hay, term) {
    if (term.length < 3) return hay.indexOf(term) > -1 ? 1 : 0;
    if (hay.indexOf(term) > -1) return 1;
    var i, v;
    /* 1. a character was typed that should not be there */
    for (i = 0; i < term.length; i++) {
      v = term.slice(0, i) + term.slice(i + 1);
      if (v.length >= 3 && hay.indexOf(v) > -1) return 0.6;
    }
    /* 2. a character is missing — try doubling each letter */
    for (i = 0; i < term.length; i++) {
      v = term.slice(0, i) + term[i] + term.slice(i);
      if (hay.indexOf(v) > -1) return 0.6;
    }
    /* 3. two neighbouring characters were swapped */
    for (i = 0; i < term.length - 1; i++) {
      v = term.slice(0, i) + term[i + 1] + term[i] + term.slice(i + 2);
      if (hay.indexOf(v) > -1) return 0.6;
    }
    /* 4. long words: match on a solid prefix */
    if (term.length >= 6 && hay.indexOf(term.slice(0, term.length - 2)) > -1) return 0.5;
    return 0;
  }

  function haystack(x) {
    if (x.__hay) return x.__hay;
    var parts = [
      x.name, x.nickname, x.headline, x.city, x.country, x.subject,
      (x.teaches || []).join(" "), (x.tags || []).join(" "),
      (x.levels || []).join(" "),
      (x.speaks || []).map(function (s) { return s.lang + " " + s.level; }).join(" "),
      (x.about || []).join(" "),
      (x.methodology || []).map(function (m) { return m.title + " " + m.desc; }).join(" "),
      (x.experience || []).join(" "),
      x.trialAvailable ? "trial free first lesson" : "",
      "hindi tutor teacher guru online lesson class native",
      "$" + x.priceUSD, x.priceUSD <= 5 ? "cheap budget affordable low price" : ""
    ];
    x.__hay = parts.join(" ").toLowerCase();
    return x.__hay;
  }

  function searchTutors(q) {
    q = String(q || "").trim().toLowerCase();
    if (!q) return [];
    var raw = q.split(/[\s,]+/).filter(Boolean);

    return T.map(function (x) {
      var hay = haystack(x);
      var nm = String(x.name).toLowerCase();
      var teach = (x.teaches || []).join(" ").toLowerCase();
      var tags = (x.tags || []).join(" ").toLowerCase();
      var score = 0, matchedAll = true;

      raw.forEach(function (term) {
        var best = 0;
        expand(term).split(" ").forEach(function (w) {
          if (!w) return;
          if (nm.indexOf(w) === 0) best = Math.max(best, 120);
          else if (nm.indexOf(w) > -1) best = Math.max(best, 70);
          if (fuzzyHit(teach, w)) best = Math.max(best, 40 * fuzzyHit(teach, w));
          if (fuzzyHit(tags, w)) best = Math.max(best, 22 * fuzzyHit(tags, w));
          if (fuzzyHit(hay, w)) best = Math.max(best, 10 * fuzzyHit(hay, w));
        });
        if (!best) matchedAll = false;
        score += best;
      });

      /* every word should match somewhere, but a single strong hit still counts */
      if (!matchedAll && raw.length > 1) score = score * 0.35;
      /* gentle nudge: better rated and cheaper tutors first on equal relevance */
      score += (x.rating || 0) * 0.4;
      return { t: x, score: score };
    }).filter(function (r) { return r.score > 3; })
      .sort(function (a, b) { return b.score - a.score; })
      .map(function (r) { return r.t; });
  }
  window.EkGuruSearch = searchTutors;

  function matchedTopic(x, q) {
    q = String(q).trim().toLowerCase();
    var words = expand(q.split(/\s+/)[0]).split(" ");
    var hit = (x.teaches || []).filter(function (s) {
      var l = s.toLowerCase();
      return words.some(function (w) { return w && l.indexOf(w) > -1; });
    })[0];
    return hit || (x.teaches || [])[0] || "";
  }

  /* Wire the homepage and tutor-directory inputs into live dropdowns.
     Search deliberately stays outside the navigation drawer. */
  function attachSearch(input, opts) {
    if (!input || input.dataset.acReady) return;
    input.dataset.acReady = "1";
    opts = opts || {};

    var wrap = document.createElement("div");
    wrap.className = "ac-wrap" + (opts.compact ? " ac-compact" : "");
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);

    var box = document.createElement("div");
    box.className = "ac-box";
    box.setAttribute("role", "listbox");
    box.hidden = true;
    wrap.appendChild(box);

    var active = -1;

    var searchTimer = null;
    function render(q) {
      var results = searchTutors(q);
      if (!q.trim()) { box.hidden = true; return; }
      active = -1;

      /* Log the query once the visitor stops typing, not per keystroke. */
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        if (q.trim().length >= 2) track("search", { q: q.trim().slice(0, 40), hits: results.length });
      }, 900);

      if (!results.length) {
        /* A search that finds nothing is the single most actionable
           number on the dashboard: it is a person telling you what
           they wanted and you not having it. */
        track("search_empty", { q: q.trim().slice(0, 40) });
        box.innerHTML = '<div class="ac-empty"><b>' + esc(t("search.none")) + "</b><span>" +
          esc(t("search.noneSub")) + "</span>" +
          '<a class="ac-all" href="' + langHref("find-tutors.html") + '">' + esc(t("pf.seeAll")) + " →</a></div>";
        box.hidden = false;
        return;
      }

      box.innerHTML =
        '<div class="ac-head">' + esc(t("search.suggest")) + " · " + results.length + "</div>" +
        results.slice(0, 5).map(function (x, i) {
          return '<a class="ac-item" role="option" data-i="' + i + '" href="' +
            langHref("tutor.html", "id=" + encodeURIComponent(x.id)) + '">' +
            '<img src="' + esc(x.thumb || x.photo) + '" alt="" width="40" height="40" loading="lazy">' +
            '<span class="ac-txt"><b>' + esc(x.name) + "</b><small>" + esc(matchedTopic(x, q)) + "</small></span>" +
            '<span class="ac-price" data-usd="' + esc(x.priceUSD) + '" data-usd-mode="bare">' + px(x.priceUSD) + "</span></a>";
        }).join("") +
        '<a class="ac-all" href="' + langHref("find-tutors.html", "q=" + encodeURIComponent(q)) + '">' +
          esc(t("search.viewAll")) + " (" + results.length + ") →</a>";
      box.hidden = false;
    }

    function items() { return $all(".ac-item, .ac-all", box); }
    function setActive(n) {
      var list = items();
      if (!list.length) return;
      if (n < 0) n = list.length - 1;
      if (n >= list.length) n = 0;
      active = n;
      list.forEach(function (el, i) { el.classList.toggle("on", i === n); });
      scrollTo(list[n], { block: "nearest" });
    }

    var timer;
    input.addEventListener("input", function () {
      clearTimeout(timer);
      timer = setTimeout(function () { render(input.value); }, 80);
    });
    input.addEventListener("focus", function () { if (input.value.trim()) render(input.value); });
    input.addEventListener("keydown", function (e) {
      if (box.hidden) return;
      if (e.key === "ArrowDown") { e.preventDefault(); setActive(active + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); setActive(active - 1); }
      else if (e.key === "Enter") {
        var list = items();
        if (active > -1 && list[active]) { e.preventDefault(); location.href = list[active].href; return; }
        var r = searchTutors(input.value);
        e.preventDefault();
        location.href = r.length === 1
          ? langHref("tutor.html", "id=" + encodeURIComponent(r[0].id))
          : langHref("find-tutors.html", "q=" + encodeURIComponent(input.value.trim()));
      } else if (e.key === "Escape") { box.hidden = true; input.blur(); }
    });
    document.addEventListener("click", function (e) { if (!wrap.contains(e.target)) box.hidden = true; });
  }

  function initLiveSearch() {
    /* hero box on the home page */
    var hero = $("#home-q");
    if (hero) {
      attachSearch(hero);
      var form = $("#home-search");
      if (form) form.addEventListener("submit", function (e) {
        e.preventDefault();
        var q = hero.value.trim();
        var r = searchTutors(q);
        location.href = (q && r.length === 1)
          ? langHref("tutor.html", "id=" + encodeURIComponent(r[0].id))
          : langHref("find-tutors.html", q ? "q=" + encodeURIComponent(q) : "");
      }, true);
    }

    /* No injected header search: it crowds the hamburger drawer and its
       autocomplete conflicts with menu focus/scroll. Keep search in the
       homepage content and tutor directory, not in site navigation. */

    /* the search page input also gets the dropdown */
    var fq = $("#f-q");
    if (fq) attachSearch(fq, { compact: true });
  }

  /* =========================================================
     2. QUICK TOPIC CHIPS (search page)
     ========================================================= */
  function initChips() {
    var host = $("#topic-chips");
    if (!host) return;
    var input = $("#f-q");
    if (!input) return;

    var counts = {};
    T.forEach(function (x) {
      (x.teaches || []).forEach(function (s) { counts[s] = (counts[s] || 0) + 1; });
    });
    var topics = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; }).slice(0, 7);

    host.innerHTML = '<span class="chips-label">' + esc(t("search.popular")) + "</span>" +
      topics.map(function (s) {
        return '<button type="button" class="chip-btn" aria-pressed="false" data-q="' + esc(s) + '">' + esc(s) + "</button>";
      }).join("") +
      '<button type="button" class="chip-btn chip-clear" data-q="">' + esc(t("find.reset")) + "</button>";

    function syncChips() {
      var value = input.value.trim().toLowerCase();
      $all(".chip-btn[data-q]", host).forEach(function (x) {
        if (x.classList.contains("chip-clear")) return;
        var active = !!value && x.dataset.q.toLowerCase() === value;
        x.classList.toggle("on", active);
        x.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
    syncChips();
    // The host survives live-roster repaints; re-render its buttons but do
    // not accumulate delegated listeners on every repaint.
    if (host._ekChipsBound) return;
    host._ekChipsBound = true;
    input.addEventListener("input", syncChips);
    host.addEventListener("click", function (e) {
      var b = e.target.closest(".chip-btn");
      if (!b) return;
      // A pressed topic button is a toggle: activating it again clears it.
      input.value = b.getAttribute("aria-pressed") === "true" ? "" : b.dataset.q;
      input.dispatchEvent(new Event("input", { bubbles: true }));
      var list = $("#find-list");
      scrollTo(list, { behavior: "smooth", block: "start" });
    });
  }

  /* =========================================================
     3. TIMEZONE HELPERS
     ========================================================= */
  /* "IST (Asia/Kolkata)" or "IST (GMT+5:30)" -> 330 minutes */
  var IANA_OFFSET = {
    "Asia/Kolkata": 330, "Asia/Calcutta": 330,
    "Asia/Kathmandu": 345, "Asia/Dubai": 240,
    "Europe/London": 0, "America/New_York": -300,
    "America/Chicago": -360, "America/Denver": -420,
    "America/Los_Angeles": -480, "Australia/Sydney": 600
  };
  function tzOffsetMin(str) {
    var s = String(str || "");
    var iana = /([A-Za-z_]+\/[A-Za-z_]+)/.exec(s);
    if (iana && IANA_OFFSET[iana[1]] !== undefined) return IANA_OFFSET[iana[1]];
    var m = /GMT([+-])(\d{1,2})(?::(\d{2}))?/i.exec(s);
    if (!m) return null;
    var sign = m[1] === "-" ? -1 : 1;
    return sign * (parseInt(m[2], 10) * 60 + (m[3] ? parseInt(m[3], 10) : 0));
  }
  function myOffsetMin() { return -new Date().getTimezoneOffset(); }
  function myTzLabel() {
    try {
      var z = Intl.DateTimeFormat().resolvedOptions().timeZone;
      var o = myOffsetMin(), s = o < 0 ? "-" : "+", a = Math.abs(o);
      var lbl = "GMT" + s + Math.floor(a / 60) + (a % 60 ? ":" + String(a % 60).padStart(2, "0") : "");
      return z ? z + " (" + lbl + ")" : lbl;
    } catch (e) { return "your local time"; }
  }
  /* ── SELECTABLE TIMEZONE LIST (booking form) ────────────────────
     value = display label ("IST (Asia/Kolkata)"), data-offset = fixed
     minutes east of UTC (used to convert the tutor's weekly grid).
     DST zones are labelled with both abbreviations; the conversion uses
     the standard offset, so the exact time is always re-confirmed by
     email — never silently assumed. */
  var TZ_LIST = [
    ["IST (Asia/Kolkata)", 330], ["NPT (Asia/Kathmandu)", 345],
    ["PKT (Asia/Karachi)", 300], ["IST (Asia/Colombo)", 330],
    ["BST (Asia/Dhaka)", 360], ["GST (Asia/Dubai)", 240],
    ["AST (Asia/Riyadh)", 180], ["EAT (Africa/Nairobi)", 180],
    ["MSK (Europe/Moscow)", 180], ["CET (Europe/Paris)", 60],
    ["GMT (Europe/London)", 0], ["UTC", 0],
    ["WAT (Africa/Lagos)", 60], ["SAST (Africa/Johannesburg)", 120],
    ["EET (Africa/Cairo)", 120], ["ICT (Asia/Bangkok)", 420],
    ["WIB (Asia/Jakarta)", 420], ["SGT (Asia/Singapore)", 480],
    ["HKT (Asia/Hong_Kong)", 480], ["JST (Asia/Tokyo)", 540],
    ["KST (Asia/Seoul)", 540], ["AWST (Australia/Perth)", 480],
    ["AEST (Australia/Sydney)", 600], ["NZST (Pacific/Auckland)", 720],
    ["EST/EDT (America/New_York)", -300], ["CST/CDT (America/Chicago)", -360],
    ["MST/MDT (America/Denver)", -420], ["PST/PDT (America/Los_Angeles)", -480],
    ["CST (America/Mexico_City)", -360], ["BRT (America/Sao_Paulo)", -180],
    ["ART (America/Buenos_Aires)", -180]
  ];
  function detectedIana() {
    try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ""; }
    catch (e) { return ""; }
  }
  /* Map a detected IANA name onto a TZ_LIST label, e.g.
     "Asia/Calcutta" → "IST (Asia/Kolkata)". */
  var IANA_ALIAS = {
    "Asia/Calcutta": "Asia/Kolkata", "Asia/Saigon": "Asia/Ho_Chi_Minh",
    "Asia/Katmandu": "Asia/Kathmandu", "Europe/London": "Europe/London",
    "US/Eastern": "America/New_York", "US/Central": "America/Chicago",
    "US/Mountain": "America/Denver", "US/Pacific": "America/Los_Angeles"
  };
  function labelForIana(iana) {
    var canon = IANA_ALIAS[iana] || iana;
    for (var i = 0; i < TZ_LIST.length; i++) {
      if (TZ_LIST[i][0].indexOf("(" + canon + ")") > -1) return TZ_LIST[i][0];
    }
    return "";
  }
  function selectedTzInfo() {
    var sel = ($("#bk-tz") || {});
    var opt = sel.selectedOptions && sel.selectedOptions[0];
    if (!opt) return { label: (sel.value || myTzLabel()), offMin: null };
    var off = opt.getAttribute("data-offset");
    return {
      label: opt.value,
      offMin: off === null || off === "" ? null : parseInt(off, 10)
    };
  }

  var DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
  /* convert a slot to the visitor's timezone, returning {day, time, shift} */
  function convertSlot(dayIdx, hhmm, fromMin, toMin) {
    var p = hhmm.split(":");
    var mins = parseInt(p[0], 10) * 60 + parseInt(p[1], 10);
    var delta = toMin - fromMin;
    var abs = dayIdx * 1440 + mins + delta;
    var week = 7 * 1440;
    while (abs < 0) abs += week;
    while (abs >= week) abs -= week;
    var nd = Math.floor(abs / 1440), nm = abs % 1440;
    return {
      day: nd,
      time: String(Math.floor(nm / 60)).padStart(2, "0") + ":" + String(nm % 60).padStart(2, "0"),
      shift: nd !== dayIdx
    };
  }

  function initTimezoneToggle() {
    var sched = $(".sched");
    if (!sched) return;
    var note = $(".sched-note");
    var id = new URLSearchParams(location.search).get("id");
    var x = id ? tutorById(id) : T[0];
    if (!x) return;

    var from = tzOffsetMin(x.timezone);
    var to = myOffsetMin();
    if (from == null) return;

    var same = from === to;
    var bar = document.createElement("div");
    bar.className = "tz-bar";
    bar.innerHTML = same
      ? '<span class="tz-same">🕒 ' + esc(t("tz.same")) + "</span>"
      : '<button type="button" class="tz-toggle" aria-pressed="false">' +
          '<span class="tz-dot"></span><span class="tz-lbl">' + esc(t("tz.myTime")) + "</span></button>" +
        '<span class="tz-info">' + esc(myTzLabel()) + "</span>";
    sched.parentNode.insertBefore(bar, sched);
    if (same) return;

    /* remember the original markup so we can switch back */
    var original = sched.innerHTML;
    var av = x.availability || {};

    function renderConverted() {
      var grid = {};
      DAYS.forEach(function (d, i) { grid[i] = []; });
      DAYS.forEach(function (d, i) {
        (av[d] || []).forEach(function (s) {
          var c = convertSlot(i, s, from, to);
          grid[c.day].push({ time: c.time, shift: c.shift });
        });
      });
      sched.innerHTML = DAYS.map(function (d, i) {
        var list = grid[i].sort(function (a, b) { return a.time.localeCompare(b.time); });
        return '<div><div class="d">' + esc(t("days." + d)) + "</div>" +
          (list.length
            ? list.map(function (s) {
                return '<div class="slot' + (s.shift ? " shifted" : "") + '">' + esc(s.time) + "</div>";
              }).join("")
            : '<div class="slot off">—</div>') + "</div>";
      }).join("");
    }

    var btn = $(".tz-toggle", bar);
    var on = false;
    btn.addEventListener("click", function () {
      on = !on;
      btn.setAttribute("aria-pressed", on ? "true" : "false");
      bar.classList.toggle("on", on);
      $(".tz-lbl", btn).textContent = on ? t("tz.tutorTime") : t("tz.myTime");
      if (on) renderConverted(); else sched.innerHTML = original;
      if (note) {
        note.innerHTML = on
          ? "🕒 " + esc(t("tz.showingYours")) + " <b>" + esc(myTzLabel()) + "</b>. " + esc(t("pf.schedNote2"))
          : esc(t("pf.schedNote")) + " " + esc(x.timezone) + ". " + esc(t("pf.schedNote2"));
      }
    });
  }

  /* =========================================================
     4. BOOKING REQUEST MODAL
     ========================================================= */
  var modal = null, modalTutor = null, chosen = null, lastFocus = null;
  var modalNotice = false;   /* the modal currently shows a notice, not the form */
  var modalAvKey = "";       /* availability fingerprint the open modal rendered */

  function buildModal() {
    if (modal) return modal;
    modal = document.createElement("div");
    modal.className = "bk-overlay";
    modal.hidden = true;
    modal.innerHTML =
      '<div class="bk-modal" role="dialog" aria-modal="true" aria-labelledby="bk-title">' +
        '<button class="bk-x" type="button" aria-label="' + esc(t("book.close")) + '">×</button>' +
        '<div class="bk-head"><img class="bk-av" alt="" width="52" height="52">' +
          '<div><h3 id="bk-title"></h3><p class="bk-sub"></p></div></div>' +
        '<div class="bk-body">' +
          '<div class="bk-step"><span class="bk-n">1</span><b>' + esc(t("book.step1")) + "</b></div>" +
          '<div class="bk-slots"></div>' +
          '<div class="bk-step"><span class="bk-n">2</span><b>' + esc(t("book.step2")) + "</b></div>" +
          '<div class="bk-grid">' +
            '<label class="bk-f"><span>' + esc(t("book.name")) + ' *</span><input type="text" id="bk-name" autocomplete="name"></label>' +
            '<label class="bk-f"><span>' + esc(t("book.email")) + ' *</span><input type="email" id="bk-email" autocomplete="email"></label>' +
            '<label class="bk-f"><span>WhatsApp number (optional)</span><input type="tel" id="bk-whatsapp" autocomplete="tel" inputmode="tel" maxlength="30"></label>' +
            '<label class="bk-f"><span>' + esc(t("book.level")) + '</span><select id="bk-level">' +
              '<option value="Complete beginner">' + esc(t("book.lvl1")) + "</option>" +
              '<option value="Beginner">' + esc(t("book.lvl2")) + "</option>" +
              '<option value="Intermediate">' + esc(t("book.lvl3")) + "</option>" +
              '<option value="Advanced">' + esc(t("book.lvl4")) + "</option>" +
            "</select></label>" +
            '<label class="bk-f"><span>' + esc(t("book.tz")) + '</span><select id="bk-tz"></select></label>' +
          "</div>" +
          '<label class="bk-f bk-full"><span>' + esc(t("book.goal")) + '</span><textarea id="bk-goal" rows="3" placeholder="' + esc(t("book.goalPh")) + '"></textarea></label>' +
          '<div class="bk-step"><span class="bk-n">3</span><b>' + esc(t("book.step3")) + "</b></div>" +
          '<details class="bk-preview"><summary class="bk-prev-h">' + esc(t("book.summary")) + '</summary><pre class="bk-prev-t"></pre></details>' +
          '<p class="bk-err" hidden></p>' +
          '<div class="bk-actions"></div>' +
          '<p class="bk-note">' + esc(t("book.note")) + "</p>" +
        "</div>" +
      "</div>";
    document.body.appendChild(modal);

    $(".bk-x", modal).addEventListener("click", closeBooking);
    modal.addEventListener("click", function (e) { if (e.target === modal) closeBooking(); });
    document.addEventListener("keydown", function (e) {
      if (!modal.hidden && e.key === "Escape") closeBooking();
    });
    ["bk-name", "bk-email", "bk-whatsapp", "bk-goal", "bk-level"].forEach(function (id) {
      modal.addEventListener("input", function (e) { if (e.target.id === id) updatePreview(); });
      modal.addEventListener("change", function (e) { if (e.target.id === id) updatePreview(); });
    });
    /* Choosing a different timezone re-renders the slot list in that
       zone and refreshes the summary — the "actual user's selected
       timezone" from the booking command. */
    modal.addEventListener("change", function (e) {
      if (e.target.id === "bk-tz") {
        renderSlots();
        updatePreview();
      }
    });
    return modal;
  }

  /* v98 — 12-hour clock for the slot label: "7:00 PM", "12:00 PM",
     "12:30 AM". The command's required display form is
     "7:00 PM IST (Asia/Kolkata)" — a 24-hour "19:00" is not it. */
  function h12(hr, min) {
    var ampm = hr >= 12 ? "PM" : "AM";
    var h = hr % 12; if (h === 0) h = 12;
    return h + ":" + String(min).padStart(2, "0") + " " + ampm;
  }
  function h12chosen(hhmm) {
    var p = String(hhmm || "").split(":");
    if (p.length !== 2) return hhmm;
    return h12(parseInt(p[0], 10), parseInt(p[1], 10));
  }

  function slotLabel() {
    if (!chosen) return "";

    /* A dated slot carries a real Date, so the email can name the
       actual day. "Mon 16:00" needed the tutor to work out which
       Monday; "Wed 10 Sep, 16:00" does not. */
    if (chosen.dated && chosen.date) {
      var d = chosen.date;
      var MONS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
      var p2 = function (x) { return x < 10 ? "0" + x : String(x); };
      /* BUG FOUND v53 — OFF-BY-ONE ON THE WEEKDAY NAME.

         features.js indexes DAYS from MONDAY:
             DAYS = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]
         because that is the order the availability grid is drawn
         in. But Date#getDay() counts from SUNDAY (0 = Sunday).

         Passing getDay() straight into DAYS shifted every name by
         one, so Wednesday 9 September was emailed to the tutor as
         "Thu 9 Sep". The date was right and the day name was
         wrong — the single most confusing way to get a booking
         wrong, because each half looks correct on its own.

         DAY_FROM_SUNDAY maps getDay() onto the same names without
         touching the Monday-first grid that the fallback picker
         still depends on. */
      var DAY_FROM_SUNDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      /* The slot is an absolute Date; render it in the SELECTED zone
         when the visitor has picked one, else in their browser zone. */
      var sel3 = selectedTzInfo();
      var zd = (sel3.offMin != null) ? new Date(d.getTime() + sel3.offMin * 60000) : d;
      var isSel = sel3.offMin != null;
      return t("days." + DAY_FROM_SUNDAY[isSel ? zd.getUTCDay() : d.getDay()]) + " " +
        (isSel ? zd.getUTCDate() : d.getDate()) + " " + MONS[isSel ? zd.getUTCMonth() : d.getMonth()] +
        ", " + h12(isSel ? zd.getUTCHours() : d.getHours(), isSel ? zd.getUTCMinutes() : d.getMinutes()) +
        " (" + (sel3.label || t("tz.yourTime")) + ")";
    }
    var sel4 = selectedTzInfo();
    return t("days." + DAYS[chosen.day]) + " " + h12chosen(chosen.time) +
      (chosen.mine ? " (" + (sel4.label || t("tz.yourTime")) + ")" : " (" + modalTutor.timezone + ")");
  }

  function buildMessage() {
    var name = ($("#bk-name") || {}).value || "";
    var email = ($("#bk-email") || {}).value || "";
    var whatsapp = ($("#bk-whatsapp") || {}).value || "";
    var level = ($("#bk-level") || {}).value || "";
    var goal = ($("#bk-goal") || {}).value || "";
    var tz = ($("#bk-tz") || {}).value || "";
    return "Hello " + modalTutor.name + ",\n\n" +
      "I would like to book a Hindi lesson with you through EkGuru.\n\n" +
      "Preferred time: " + (chosen ? slotLabel() : "(not selected)") + "\n" +
      "My name: " + (name || "-") + "\n" +
      "My email: " + (email || "-") + "\n" +
      "My WhatsApp: " + (whatsapp || "-") + "\n" +
      "My level: " + level + "\n" +
      "My timezone: " + tz + "\n" +
      "My goal: " + (goal || "-") + "\n\n" +
      "Lesson: " + (modalTutor.lessonLength || "50 min") + " at $" + modalTutor.priceUSD +
        (window.EkGuruPrice && window.EkGuruPrice.isConverted() ? " (about " + px(modalTutor.priceUSD) + ")" : "") + "\n\n" +
      "Please confirm if this time works for you.\n\nThank you!";
  }

  function updatePreview() {
    var pre = $(".bk-prev-t", modal);
    if (pre) pre.textContent = buildMessage();
    buildActions();
  }

  /* The manual fallback is addressed only to the verified tutor and
     copies the student who booked. Never route a booking email to the
     EkGuru owner inbox. If no tutor address exists, no mailto is made. */
  function mailtoHref() {
    var info = window.EkGuruMail && window.EkGuruMail.tutorEmailInfo
      ? window.EkGuruMail.tutorEmailInfo(modalTutor) : null;
    var to = info && info.available && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(info.target)
      ? info.target : "";
    if (!to || (SITE.email && to.toLowerCase() === String(SITE.email).toLowerCase())) return "";
    var student = (($('#bk-email') || {}).value || '').trim();
    var subj = "Lesson booking request — " + modalTutor.name + " (EkGuru)";
    return "mailto:" + to +
      "?subject=" + encodeURIComponent(subj) +
      (student && student.toLowerCase() !== to.toLowerCase()
        ? "&cc=" + encodeURIComponent(student) : "") +
      "&body=" + encodeURIComponent(buildMessage());
  }

  /* Can we deliver the mail ourselves, in the background? */
  function canSendDirect() {
    /* Degraded booking (owner decision, 4 Nov 2026): a tutor with no
       address still books — sheet row + honest student receipt, owner
       relays via the sheet. The button stays enabled for them. */
    var degradedOk = !!(window.EkGuruMail && window.EkGuruMail.degradedBookingAllowed &&
      window.EkGuruMail.degradedBookingAllowed());
    return !!(window.EkGuruIntake && window.EkGuruIntake.ready && window.EkGuruIntake.ready() &&
      window.EkGuruMail && (window.EkGuruMail.available(modalTutor) || degradedOk));
  }

  function buildActions() {
    var host = $(".bk-actions", modal);
    if (!host) return;
    if (host.dataset.sending === "1") return;   // never redraw mid-send
    var direct = canSendDirect();
    var sheetReady = !!(window.EkGuruIntake && window.EkGuruIntake.ready && window.EkGuruIntake.ready());
    var mail = sheetReady ? mailtoHref() : "";
    var tutorMailReady = !!(window.EkGuruMail && window.EkGuruMail.tutorEmailInfo &&
      window.EkGuruMail.tutorEmailInfo(modalTutor).available);
    /* Degraded booking: sheet connected but tutor has no address —
       still bookable (owner relays via the sheet), with an honest
       note instead of a block. Only a missing sheet still blocks. */
    var degradedTutor = sheetReady && !tutorMailReady && direct;
    var unavailable = !sheetReady || (!direct && !degradedTutor);
    var unavailableMessage = !sheetReady
      ? "Online booking is unavailable until the private bookings sheet is connected."
      : (!tutorMailReady && !degradedTutor
        ? "This tutor's booking email is not configured yet. Please choose another tutor."
        : "Booking email is temporarily unavailable. Please try again later.");
    var degradedNote = degradedTutor
      ? t("book.degradedNote").replace("{tutor}", modalTutor.name)
      : "";
    /* Nov 2026 — the reason sits ABOVE the button, never below it. A
       note under the button is cut off inside the modal on a phone,
       which is how a disabled button looked like it had no reason. */
    host.innerHTML =
      (unavailable ? '<p class="bk-note" role="status" style="color:var(--brand-3,#b45309)">⚠️ ' + esc(unavailableMessage) + "</p>" : "") +
      (degradedNote ? '<p class="bk-note" role="status" style="color:var(--brand-3,#b45309)">⚠️ ' + esc(degradedNote) + "</p>" : "") +
      '<button class="btn btn-primary btn-lg bk-send" type="button" data-href="' + esc(mail) + '"' +
        (unavailable ? ' disabled aria-disabled="true"' : '') + '>✉️ ' +
        esc(t(direct ? "book.sendRequest" : "book.sendEmail")) + "</button>" +
      "";

    $(".bk-send", host).addEventListener("click", function () {
      if (!validate()) return;
      if (!canSendDirect()) return;
      sendRequest(this);
    });
  }

  /* =========================================================
     4b. SENDING THE REQUEST FOR REAL
     ---------------------------------------------------------
     The private sheet record must be accepted before any email is
     attempted. Then only the tutor and student receive booking mail.
     The owner record is in the sheet; mail failures never fall back
     to an owner inbox.
     ========================================================= */
  function sendRequest(btn) {
    var host = $(".bk-actions", modal);
    var err = $(".bk-err", modal);
    var fallbackHref = mailtoHref();

    host.dataset.sending = "1";
    btn.disabled = true;
    btn.classList.add("is-sending");
    var label = btn.textContent;
    btn.textContent = "⏳ " + t("book.sending");
    if (err) err.hidden = true;

    /* The reference is minted before the send, not after, so the
       same code appears in the email, on the student's screen and
       in the ledger. Without this the email had no reference at
       all and the three could not be matched up. */
    var ref = "";
    try {
      if (window.EkGuruStore && window.EkGuruStore.makeRef) ref = window.EkGuruStore.makeRef();
    } catch (e) {}

    /* ═══════════════════════════════════════════════════════
       v97 — COMMIT THE BOOKING BEFORE ANY EMAIL IS ATTEMPTED
       ───────────────────────────────────────────────────────
       The command's transaction order is: validate → resolve
       tutor → create record → commit → outbox → send → update.
       The record is therefore written here, first, with status
       "sending", so a browser close or an email-provider failure
       can never delete the booking. On success the same record is
       updated in place (never duplicated); on failure its status
       becomes EMAIL_DEGRADED — the booking is kept, and the
       student is told the truth: saved, emails pending, not
       "booking failed". */
    /* v99 — the student recipient is resolved ONCE, normalised, and
       kept in a variable so the same value goes into the booking
       record, the email and the idempotency check. Never re-read the
       DOM after the booking is saved. */
    var studentName = (($("#bk-name") || {}).value || "").trim();
    var studentEmail = (($("#bk-email") || {}).value || "").trim();
    var studentEmailNorm = studentEmail.toLowerCase();

    var rec = logBooking("sending", null, "", ref, studentEmailNorm);

    /* The booking must exist in the private sheet before mail is sent.
       This prevents a successful email from escaping without an owner
       record. The intake endpoint stays owner-deployed and fail-closed. */
    var sheetSaved = false;
    var mailInfo = window.EkGuruMail.tutorEmailInfo(modalTutor);
    /* Every value is clipped to the Intake.gs limit for its column.
       The server refuses the WHOLE submission over one long field, so
       an unclipped 201-character goal — or a source_page carrying a
       long utm/query string (location.href easily passes 300 chars) —
       used to cost the entire sheet row. The email below still uses
       the full, unclipped values. */
    var clip = function (v, n) { return String(v == null ? "" : v).trim().slice(0, n); };
    var bookingFields = {
      booking_ref: ref,
      tutor_id: modalTutor.id,
      student_name: clip(studentName, 60),
      student_email: clip(studentEmail, 120),
      student_whatsapp: clip((($('#bk-whatsapp') || {}).value || ''), 30),
      preferred_times_ist: clip((chosen ? slotLabel() : "") || "Not chosen", 120),
      lesson: "Trial lesson, 50 min",
      price_usd: String(modalTutor.priceUSD || "").slice(0, 12),
      student_level: clip(($("#bk-level") || {}).value || "", 60),
      student_goal: clip((($("#bk-goal") || {}).value || ""), 200),
      student_timezone: clip(($("#bk-tz") || {}).value || "", 60),
      /* origin+path only: which page, not the visitor's tracking params (location.href easily passes the 300-char server limit and used to cost the whole row). */
      source_page: clip(location.origin + location.pathname, 300),
      tutor_email: clip(mailInfo.notificationEmail || "", 120),
      sent_via: "EkGuru booking form",
      email_delivery: "queued"
    };
    var intake = window.EkGuruIntake;
    var savePromise = (intake && intake.ready())
      ? intake.submit("booking", bookingFields, true, "")
      : Promise.resolve({ ok: false, error: "Online booking is not available until the private bookings sheet is connected." });

    savePromise.then(function (saved) {
      if (!saved || !saved.ok) {
        throw new Error("The booking was not saved to the private sheet. No email was sent. " +
          ((saved && saved.error) || "Please try again later."));
      }
      sheetSaved = true;
      /* =====================================================
         v102 — THE SERVER ALREADY MAILED THE TUTOR
         -----------------------------------------------------
         Unified.gs v2.1.0 answers {mail:{tutor,student}} after it
         has sent the tutor notification from the owner's Gmail to
         the tutor's PRIVATE address (a column the browser never
         sees) and the student's receipt. When both went, nothing
         is sent from here: a second browser-side send could only
         reach a relay key owner's inbox — which is exactly the
         "mail EkGuruLearning ke paas aata hai, tutor ke paas nahi"
         bug. If the server reports a failure (quota, scope not
         granted, mail switched off) the browser chain below runs
         exactly as before, as the fallback.
         ===================================================== */
      var sm = saved.mail || null;
      var tutorOk = !!sm && (sm.tutor === "sent" || sm.tutor === "owner_fallback");
      var studentOk = !!sm && sm.student === "sent";
      if (tutorOk && studentOk) {
        var tutorRole = sm.tutor === "sent" ? "ACCEPTED" : "OWNER_FALLBACK";
        var stamp = new Date().toISOString();
        return Promise.resolve({
          ok: true, accepted: true, state: "ACCEPTED", separate: true,
          serverMail: true, via: "apps-script-server",
          to: sm.tutor === "sent" ? "(tutor's private address — sent by the EkGuru server)" : "",
          cc: [studentEmail],
          failed: [],
          ref: ref, sentAt: stamp,
          subject: "New lesson request " + ref,
          tutorEmailStatus: sm.tutor === "sent" ? "PERSONAL" : "OWNER_FALLBACK",
          tutorEmailUnavailable: sm.tutor !== "sent",
          tutorEmailNote: sm.tutor === "sent" ? ""
            : "No tutor address in the tutors tab — EkGuru received a [FORWARD TO] copy and will relay it.",
          emailStates: { tutor: tutorRole, student: "ACCEPTED", internal: "NOT_SENT_BY_POLICY" },
          emailDelivery: {
            tutor: { status: tutorRole, lastAttempt: stamp, lastError: "", retryCount: 0, provider: "apps-script-server" },
            student: { status: "ACCEPTED", lastAttempt: stamp, lastError: "", retryCount: 0, provider: "apps-script-server" }
          }
        });
      }
      return window.EkGuruMail.send({
        ref: ref,
        tutor: modalTutor,
        name: studentName,
        email: studentEmail,
        level: ($("#bk-level") || {}).value || "",
        timezone: ($("#bk-tz") || {}).value || "",
        goal: (($("#bk-goal") || {}).value || "").trim(),
        slot: chosen ? slotLabel() : "",
        price: priceLine(modalTutor.priceUSD),
        message: buildMessage(),
        pageUrl: location.href
      });
    }).then(function (res) {
      host.dataset.sending = "";
      /* Written to the browser's own booking ledger too, so the
         student keeps a record and admin.html can list it. See
         js/store.js for why this is not a real shared database. */
      track("booking_sent", { tutor: modalTutor.id, ref: ref, price: modalTutor.priceUSD });
      try {
        window.EkGuruStore.update(ref, {
          status: "sent",
          delivered: [res.to].concat(res.cc || []),
          tutorEmailStatus: res.tutorEmailStatus || "",
          tutorEmailNote: res.tutorEmailNote || "",
          emailStates: res.emailStates || {},
          emailDelivery: res.emailDelivery || {}
        });
      } catch (e2) {}
      logLedger(true, res, "", ref);
      showSent(res, rec);
    }).catch(function (e) {
      host.dataset.sending = "";
      btn.disabled = false;
      btn.classList.remove("is-sending");
      btn.textContent = label;
      /* A failed mail is not the same as a failed booking. The
         browser-local ledger keeps the attempt; when sheetSaved is
         true, the shared private booking record also exists. */
      var failMsg = (e && e.message || "").slice(0, 160);
      try {
        window.EkGuruStore.update(ref, {
          status: sheetSaved ? "email_degraded" : "sheet_save_failed",
          error: failMsg,
          emailDelivery: {
            student: { status: sheetSaved ? "UNKNOWN" : "NOT_SENT", lastAttempt: new Date().toISOString(),
                       lastError: failMsg, retryCount: 0, provider: "" },
            tutor: { status: sheetSaved ? "UNKNOWN" : "NOT_SENT", lastAttempt: new Date().toISOString(),
                     lastError: failMsg, retryCount: 0, provider: "" },
            internal: { status: "NOT_SENT_BY_POLICY", lastAttempt: "",
                        lastError: "", retryCount: 0, provider: "" }
          }
        });
      } catch (e2) {}
      if (err) {
        /* Owner rule (Nov 2026): no engine text on screen. Designed
           validation messages are plain words and may show; transport
           and relay errors become one calm line. The full text stays
           in the console and the ledger (failMsg above). */
        var rawMsg = e && e.message ? String(e.message) : "";
        var stripped = rawMsg.replace(/^The booking was not saved to the private sheet\. No email was sent\. /, "").trim();
        var codeish = /HTTP \d|failed to fetch|network|timeout|timed out|abort|unexpected token|<!doctype|<html|API|key|token|relay|provider|formsubmit|web3forms|apps.?script|JSON| 5\d\d| 4\d\d/i.test(stripped);
        var message = !sheetSaved
          ? (stripped && !codeish ? stripped + " Nothing was booked."
             : "That did not send, and nothing was booked. Please check your details and try again.")
          : ("Your booking is saved" + (ref ? " \u2014 reference " + ref : "") +
             ", but the confirmation email could not be confirmed just now. " +
             (fallbackHref ? "You can also reach the tutor from your own email app below."
                           : "Please try again later, or write to us."));
        if (sheetSaved && fallbackHref) {
          err.innerHTML = "⚠️ " + esc(message) +
            ' <a href="' + esc(fallbackHref) + '">Open your email app to contact the tutor and copy yourself</a>.';
        } else {
          err.textContent = "⚠️ " + message;
        }
        err.hidden = false;
        scrollTo(err, { behavior: "smooth", block: "center" });
      }
      track("booking_email_degraded", { tutor: modalTutor.id, ref: ref, reason: (e && e.message || "").slice(0, 80) });
      logLedger(false, null, e && e.message, ref);
      warn("booking mail", e);
    });
  }

  /* One booking, written to the local ledger. Never allowed to
     throw — a diary problem must not break a booking. */
  function logBooking(status, res, err, ref, emailNorm) {
    try {
      if (!window.EkGuruStore) return null;
      /* v100 — immutable snapshot fields. The tutor's name and
         verified email are frozen NOW, at booking time, so a later
         Sheet edit can never rewrite what an already-sent email
         said. tutorEmailSnapshot is empty unless a real operational
         address existed (never invented). */
      var mailInfo = (window.EkGuruMail && window.EkGuruMail.tutorEmailInfo)
        ? window.EkGuruMail.tutorEmailInfo(modalTutor) : null;
      return window.EkGuruStore.add({
        ref: ref || "",
        tutorId: modalTutor.id,
        tutor: modalTutor.name,
        name: (($("#bk-name") || {}).value || "").trim(),
        email: (($("#bk-email") || {}).value || "").trim(),
        /* v99 — the normalised value, persisted with the record so
           idempotency and admin lookups never depend on the exact
           casing the visitor typed. */
        emailNorm: emailNorm || "",
        tutorNameSnapshot: modalTutor.name || "",
        tutorEmailSnapshot: (mailInfo && mailInfo.available)
          ? (mailInfo.target || "") : "",
        tutorEmailState: mailInfo ? mailInfo.state : "",
        lessonType: (modalTutor.trialAvailable ? "Trial lesson" : "Lesson") +
          " · " + (modalTutor.lessonLength || "50 min"),
        level: ($("#bk-level") || {}).value || "",
        timezone: ($("#bk-tz") || {}).value || "",
        goal: (($("#bk-goal") || {}).value || "").trim(),
        slot: chosen ? slotLabel() : "",
        priceUSD: modalTutor.priceUSD,
        priceShown: priceLine(modalTutor.priceUSD),
        page: location.href,
        status: status,
        error: err || "",
        delivered: res ? [res.to].concat(res.cc || []) : [],
        /* v99 — at commit time the booking exists but the emails
           have not been attempted: SENDING, honestly, until the
           mailer resolves each role (RESET §16 vocabulary). */
        emailDelivery: status === "sending" ? {
          student: { status: "SENDING" }, tutor: { status: "SENDING" },
          internal: { status: "SENDING" }
        } : (res && res.emailDelivery) || {}
      });
    } catch (e) { return null; }
  }

  /* ═══════════════════════════════════════════════════════
     v93 — THE SAME BOOKING, IN THE UNIFIED LEDGER
     ───────────────────────────────────────────────────────
     js/store.js above is the BOOKING diary and stays exactly as
     it is — the dashboard's Bookings tab, the CSV export and the
     revenue figures all read it.

     js/ledger.js is a different thing: one index of every
     message the site sends, of any kind, so a reference can be
     looked up whether it came from a booking, the contact form,
     an admin reply or a bulk send. Before v93 a contact
     reference existed on the visitor's screen and nowhere else.

     Both are written. Duplicating four fields is cheaper than
     merging two records with different shapes and different
     readers, and store.js has six months of assumptions built on
     it that are not worth disturbing for tidiness.

     Records the tutor and student outcomes in the browser-local
     ledger, with the relay and acceptance state. The shared owner
     record is the private Google Sheet. */
  function logLedger(ok, res, err, ref) {
    try {
      if (!window.EkGuruLedger) return null;
      var who = [];
      if (res) {
        /* mailer.send() resolves with the tutor address in `to`
           and the student in `cc` only after that separate send
           succeeds. Label the two roles and their honest states. */
        var student = (($("#bk-email") || {}).value || "").trim().toLowerCase();
        var es = res.emailStates || {};
        [].concat(res.to || [], res.cc || []).forEach(function (addr) {
          if (!addr) return;
          var a = String(addr).toLowerCase();
          var role = a === student ? "student" : "tutor";
          who.push({
            role: role,
            to: addr,
            ok: true,
            via: res.via || "",
            state: es[role] || "ACCEPTED"
          });
        });
        /* Failed copies are equally part of "who got what". */
        (res.failed || []).forEach(function (f) {
          var a = String(f.to || "").toLowerCase();
          var role = a === student ? "student" : "tutor";
          who.push({
            role: role,
            to: f.to || "",
            ok: false,
            via: f.via || "",
            state: f.state || "FAILED",
            error: f.error || ""
          });
        });
      }
      return window.EkGuruLedger.add({
        kind: "booking",
        ref: ref || "",
        name: (($("#bk-name") || {}).value || "").trim(),
        email: (($("#bk-email") || {}).value || "").trim(),
        tutor: modalTutor.name,
        tutorId: modalTutor.id,
        subject: "Booking request — " + modalTutor.name,
        summary: (chosen ? slotLabel() + " · " : "") +
                 priceLine(modalTutor.priceUSD),
        ok: ok,
        error: err || "",
        tutorEmailStatus: (res && res.tutorEmailStatus) || "",
        emailStates: (res && res.emailStates) || {},
        recipients: who
      });
    } catch (e) { return null; }
  }

  /* "$8", or "$8 (about ₹664)" when the visitor is seeing their
     own currency. Written defensively so a missing pricing
     module can never block a booking. */
  function priceLine(usd) {
    try {
      if (window.EkGuruPrice && window.EkGuruPrice.isConverted()) {
        return "$" + usd + " (about " + px(usd) + ")";
      }
    } catch (e) {}
    return "$" + usd;
  }

  /* Replaces the form with the student's booking receipt. It names
     the tutor but never exposes any operational inbox address. */
  function showSent(res, rec) {
    var body = $(".bk-body", modal);
    if (!body) return;

    var name = (($("#bk-name") || {}).value || "").trim();
    var mail = (($("#bk-email") || {}).value || "").trim();
    var ref = (rec && rec.ref) || (res && res.ref) || "";

    var from = name + (mail ? " (" + mail + ")" : "");
    /* The tutor's name only. Their inbox address is deliberately NOT
       shown: this receipt is on the student's screen, and a tutor's
       private address should not be handed to everyone who books. */
    var to = modalTutor.name;
    var what = (modalTutor.lessonLength || "50 min") + " " + t("book.rcLesson") +
      " " + (chosen ? slotLabel() : t("book.rcNoSlot")) +
      " — " + priceLine(modalTutor.priceUSD);

    /* Every inbox that received a copy, named rather than listed
       as a bare address, so it is obvious who has seen it. */
    var mineLc = mail.toLowerCase();
    var copies = ((res && res.cc) || []).map(function (a) {
      if (String(a).toLowerCase() === mineLc) return t("book.sentYou") + " — " + a;
      return t("book.sentYou");
    }).filter(function (v, i, all) { return all.indexOf(v) === i; });

    /* v99 — was the student's OWN copy actually accepted? Derived
       from the mailer's per-role delivery record, never guessed from
       "a post to our inbox succeeded". */
    var stuDel = (res && res.emailDelivery && res.emailDelivery.student) || null;
    var stuState = stuDel ? stuDel.status
      : (res && res.emailStates && res.emailStates.student) || null;
    var studentCopyDegraded = !!(mail && stuState &&
      stuState !== "ACCEPTED" && stuState !== "TUTOR_EMAIL_UNAVAILABLE");

    function row(label, value) {
      return '<div class="bk-rc-row"><span>' + esc(label) + "</span><b>" + esc(value) + "</b></div>";
    }

    body.innerHTML =
      '<div class="bk-done" role="status">' +
        '<div class="bk-done-ic" aria-hidden="true">✓</div>' +
        "<h4>" + esc(t("book.sentTitle")) + "</h4>" +
        "<p>" + esc(t("book.sentBody").replace("{tutor}", modalTutor.name)) + "</p>" +
        ((res && res.tutorEmailUnavailable)
          ? '<p class="bk-note" role="status" style="color:var(--brand-3,#b45309)">⚠️ ' +
            esc(t("book.sentDegraded").replace("{tutor}", modalTutor.name)) + "</p>"
          : "") +

        '<div class="bk-receipt">' +
          (ref ? row(t("book.rcRef"), ref) : "") +
          row(t("book.rcFrom"), from || "—") +
          row(t("book.rcTo"), to) +
          row(t("book.rcWhat"), what) +
          row(t("book.rcWhen"), new Date().toLocaleString()) +
        "</div>" +

        (copies.length
          ? '<p class="bk-rc-cap">' + esc(t("book.rcCopies")) + "</p>" +
            '<ul class="bk-done-list">' +
              copies.map(function (c) { return "<li>✉️ " + esc(c) + "</li>"; }).join("") +
            "</ul>"
          : "") +

        /* v99 — honest per-role result on the student's screen. When
           the booking saved but the student's own confirmation did
           not get accepted, say so rather than printing "a copy went
           to you". ACCEPTED is the truthful ceiling a provider can
           give; DELIVERED is never claimed. */
        (studentCopyDegraded
          ? '<p class="bk-note" style="color:var(--brand-3,#b45309)">⚠️ ' +
            esc(t("book.emailDegraded")) + "</p>"
          : "") +

        '<p class="bk-note">' + esc(t("book.sentNote")) + "</p>" +
        (ref ? '<p class="bk-note" style="color:var(--brand-3,#0f7b4d)">' + esc(t("book.keepRef")) + "</p>" : "") +
        '<div class="bk-done-btns">' +
          '<button class="btn btn-ghost bk-rc-copy" type="button">📋 ' + esc(t("book.rcCopy")) + "</button>" +
          '<button class="btn btn-primary bk-done-x" type="button">' + esc(t("book.close")) + "</button>" +
        "</div>" +
      "</div>";

    /* A copy button, so the student can keep the receipt without
       waiting for the email to arrive. */
    var cp = $(".bk-rc-copy", body);
    if (cp) cp.addEventListener("click", function () {
      var txt = t("book.rcRef") + " " + ref + "\n" +
        t("book.rcFrom") + " " + from + "\n" +
        t("book.rcTo") + " " + to + "\n" +
        t("book.rcWhat") + " " + what + "\n" +
        t("book.rcWhen") + " " + new Date().toLocaleString() +
        (copies.length ? "\n" + t("book.rcCopies") + " " + copies.join(", ") : "");
      function done() {
        cp.textContent = "✓ " + t("book.copied");
        setTimeout(function () { cp.textContent = "📋 " + t("book.rcCopy"); }, 1800);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(txt).then(done, function () {});
      }
    });

    var x = $(".bk-done-x", body);
    if (x) { x.addEventListener("click", closeBooking); x.focus(); }
  }

  function validate() {
    var err = $(".bk-err", modal);
    var name = ($("#bk-name") || {}).value.trim();
    var email = ($("#bk-email") || {}).value.trim();
    var msg = "";
    /* A tutor with no published weekly slots (e.g. availability not
       filled in yet) has nothing to pick — requiring a slot made their
       booking form a dead end that could never be sent. With no slots
       to choose from, the request goes through and the student states
       their preferred times in the goal/message (sent as
       preferred_times_ist = "Not chosen" for the tutor to arrange). */
    var anySlot = false;
    var avAll = (modalTutor && modalTutor.availability) || {};
    for (var dk in avAll) { if ((avAll[dk] || []).length) { anySlot = true; break; } }
    if (!chosen && anySlot) msg = t("book.noSlot");
    else if (!name || !email) msg = t("book.required");
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) msg = t("book.badEmail");
    if (msg) {
      err.textContent = "⚠️ " + msg;
      err.hidden = false;
      scrollTo(err, { behavior: "smooth", block: "center" });
      return false;
    }
    err.hidden = true;
    return true;
  }

  function renderSlots() {
    var host = $(".bk-slots", modal);

    /* =========================================================
       REAL DATED SLOTS  (v53)
       ---------------------------------------------------------
       The original picker showed a repeating weekly grid — "Mon
       16:00", "Tue 09:00". That is what the tutor file contains,
       so it was the honest minimum, but it made the student do
       the work: which Monday? is that my time or theirs? has
       that already passed today?

       js/schedule.js turns the same data into real dates for the
       next fourteen days, already converted into the visitor's
       own timezone, with anything less than three hours away
       removed. Same source data, far less thinking required.

       The old weekly grid is kept below as a fallback. If
       schedule.js is missing — an old cached page, a blocked
       file — the modal still works exactly as it did before
       rather than showing nothing. A booking form that renders
       empty is worse than one that looks dated.
       ========================================================= */
    if (window.EkGuruSchedule) {
      var sel = selectedTzInfo();
      var n = window.EkGuruSchedule.render(host, modalTutor, function (dt, label) {
        chosen = { date: dt, time: label, mine: true, dated: true };
        $(".bk-err", modal).hidden = true;
        /* BUG FOUND v53 — THE ACTIVITY LOG LOST slot_picked.

           The old weekly grid called track(), which writes to BOTH
           the local ledger (the admin Activity tab) and analytics.
           schedule.js only fires an analytics event, because it has
           no business knowing about the ledger.

           So switching pickers silently dropped slot_picked from the
           admin dashboard — the funnel would have shown people
           opening the booking box and sending requests with nothing
           in between. Logging it here, where the ledger is in scope,
           keeps both destinations exactly as before. */
        track("slot_picked", { tutor: modalTutor.id, slot: label });
        updatePreview();
      }, sel.offMin, sel.label);
      if (n > 0) return;
      /* No dated slots at all — fall through to the weekly grid,
         which at least tells the student when this tutor works. */
    }

    var av = modalTutor.availability || {};
    var from = tzOffsetMin(modalTutor.timezone);
    var sel2 = selectedTzInfo();
    var to = sel2.offMin != null ? sel2.offMin : myOffsetMin();
    var showMine = from != null && from !== to;

    var rows = DAYS.map(function (d, i) {
      var list = (av[d] || []).map(function (s) {
        var lbl = s, mine = false;
        if (showMine) { var c = convertSlot(i, s, from, to); lbl = c.time; mine = true; }
        return { raw: s, label: lbl, day: i, mine: mine };
      });
      if (!list.length) return "";
      return '<div class="bk-day"><span class="bk-dname">' + esc(t("days." + d)) + "</span>" +
        list.map(function (s) {
          return '<button type="button" class="bk-slot" data-day="' + s.day + '" data-time="' +
            esc(s.label) + '" data-mine="' + (s.mine ? 1 : 0) + '">' + esc(s.label) + "</button>";
        }).join("") + "</div>";
    }).filter(Boolean).join("");

    host.innerHTML = (rows || '<p class="muted">' + esc(t("book.noSlots")) + "</p>") +
      (showMine ? '<p class="bk-tznote">🕒 ' + esc(t("tz.showingYours")) + " <b>" + esc(sel2.label) + "</b></p>"
                : '<p class="bk-tznote">🕒 ' + esc(t("pf.schedNote")) + " " + esc(modalTutor.timezone) + "</p>");

    $all(".bk-slot", host).forEach(function (b) {
      b.addEventListener("click", function () {
        $all(".bk-slot", host).forEach(function (o) { o.classList.remove("on"); });
        b.classList.add("on");
        chosen = { day: +b.dataset.day, time: b.dataset.time, mine: b.dataset.mine === "1" };
        track("slot_picked", { tutor: modalTutor.id, slot: b.dataset.time });
        $(".bk-err", modal).hidden = true;
        updatePreview();
      });
    });
  }

  /* Populate the timezone <select> and default it to the visitor's
     own zone (or the zone they picked last time). If their zone is
     not in the list, a first option carries the detected label so
     nothing is ever silently changed. */
  function fillTzSelect() {
    var sel = $("#bk-tz", modal);
    if (!sel) return;
    var html = "";
    TZ_LIST.forEach(function (t) {
      html += '<option value="' + esc(t[0]) + '" data-offset="' + t[1] + '">' + esc(t[0]) + "</option>";
    });
    var mine = labelForIana(detectedIana()) || myTzLabel();
    if (labelForIana(detectedIana()) === "") {
      html = '<option value="' + esc(mine) + '" data-offset="' + myOffsetMin() + '">' +
        esc(mine) + '</option>' + html;
    }
    sel.innerHTML = html;
    try { sel.value = mine; } catch (e) { sel.selectedIndex = 0; }
  }

  /* Nov 2026 — the modal re-checks itself while it is open. The mailer
     arrives lazily and the sheet (with notification_email) lands after
     first paint, so a modal built in the first second can show a
     disabled button for a tutor who is actually bookable. The sheet
     event and two timed retries rebuild the actions; sending and sent
     states are never touched. */
  function refreshBookingLive() {
    try {
      if (!modal || modal.hidden || modalNotice) return;
      if ($(".bk-done", modal)) return;
      var host = $(".bk-actions", modal);
      if (host && host.dataset.sending === "1") return;
      if (modalTutor) {
        var fresh = tutorById(modalTutor.id);
        if (fresh && fresh !== modalTutor) modalTutor = fresh;
        var avKey = "";
        try { avKey = JSON.stringify((modalTutor && modalTutor.availability) || {}); } catch (e0) {}
        if (avKey && avKey !== modalAvKey) { modalAvKey = avKey; renderSlots(); }
      }
      updatePreview();
    } catch (e1) {}
  }

  /* A booking click for an id with no tutor behind it (stale card,
     retired id). NEVER fall back to another tutor — that books the
     wrong person. Sheet still loading → wait for it, then open the
     real form or say unavailable. */
  function openBookingNotice(id, pending) {
    try { track("booking_open_unknown", { tutor: String(id || "") }); } catch (e2) {}
    if (modal && !modalNotice && !modal.hidden) return;   /* a real form is open — leave it alone */
    if (modal) { modal.parentNode && modal.parentNode.removeChild(modal); modal = null; }
    buildModal();
    modalNotice = true;
    lastFocus = document.activeElement;
    modalTutor = null; chosen = null;
    var av = $(".bk-av", modal);
    if (av) av.style.display = "none";
    $("#bk-title", modal).textContent = t("book.title");
    $(".bk-sub", modal).textContent = "";
    $(".bk-body", modal).innerHTML =
      '<p class="bk-note" role="status">' +
        (pending ? "Loading this tutor\u2019s booking form\u2026" :
          "This tutor is not taking bookings right now. Please choose another tutor.") + "</p>" +
      '<div class="bk-actions"><button class="btn btn-ghost bk-done-x" type="button">' +
        esc(t("book.close")) + "</button></div>";
    $(".bk-done-x", modal).addEventListener("click", closeBooking);
    modal.hidden = false;
    lockScroll();
    modal.classList.add("show");
    if (!pending) return;
    var settled = false;
    var settle = function (found) {
      if (settled) return;
      settled = true;
      try { document.removeEventListener("ekguru:sheet", onSheet); } catch (e3) {}
      if (!modal || modal.hidden || !modalNotice) return;
      if (found && tutorById(id)) {
        try { unlockScroll(); } catch (e6) {}
        modal.parentNode && modal.parentNode.removeChild(modal);
        modal = null; modalNotice = false;
        openBooking(id);
      } else {
        openBookingNotice(id, false);
      }
    };
    var onSheet = function () { settle(true); };
    document.addEventListener("ekguru:sheet", onSheet);
    /* The sheet may have answered between the check and the listener,
       or may never answer — re-check once, then stop waiting. */
    setTimeout(function () { if (!settled && window.EKGURU_SHEET_INFO) settle(!!tutorById(id)); }, 500);
    setTimeout(function () { settle(!!tutorById(id)); }, 12000);
  }

  function openBooking(id) {
    if (modal && modalNotice) {
      /* A visible notice holds a scroll lock — release it before the
         real form takes its own, or the counter sticks and the page
         stays frozen after close. */
      try { unlockScroll(); } catch (e5) {}
      modal.parentNode && modal.parentNode.removeChild(modal);
      modal = null; modalNotice = false;
    }
    /* Named-but-absent id: never T[0] — booking the wrong tutor is
       worse than booking nobody. Bare calls (no id) keep T[0]. */
    modalTutor = id ? tutorById(id) : T[0];
    if (!modalTutor) {
      openBookingNotice(id, !window.EKGURU_SHEET_INFO && !!window.EkGuruSheet);
      return;
    }
    modalNotice = false;
    track("booking_open", { tutor: modalTutor.id });
    /* If the last visit ended on the "request sent" screen, throw
       that modal away so a fresh, empty form is built. */
    if (modal && $(".bk-done", modal)) {
      modal.parentNode && modal.parentNode.removeChild(modal);
      modal = null;
    }
    buildModal();
    chosen = null;
    lastFocus = document.activeElement;

    $(".bk-av", modal).src = modalTutor.thumb || modalTutor.photo;
    $(".bk-av", modal).alt = modalTutor.name;
    $("#bk-title", modal).textContent = t("book.title") + " " + modalTutor.name;
    $(".bk-sub", modal).textContent = (modalTutor.lessonLength || "50 min") + " · " + px(modalTutor.priceUSD) +
      (modalTutor.trialAvailable ? " · " + t("pf.trial") : "");
    fillTzSelect();
    $("#bk-name", modal).value = "";
    $("#bk-email", modal).value = "";
    $("#bk-goal", modal).value = "";
    $(".bk-err", modal).hidden = true;

    renderSlots();
    try { modalAvKey = JSON.stringify((modalTutor && modalTutor.availability) || {}); } catch (e4) { modalAvKey = ""; }
    updatePreview();
    /* Late arrivals (lazy mailer, sheet notification_email) re-enable
       the button without the student doing anything. */
    setTimeout(refreshBookingLive, 1200);
    setTimeout(refreshBookingLive, 3500);

    modal.hidden = false;
    /* =========================================================
       BUG FOUND v82 — THE BOOKING MODAL HAD THE v74 BUG TOO
       ---------------------------------------------------------
       This used `body.no-scroll { overflow:hidden }`, which is
       exactly the technique v74 removed from the hamburger for
       being broken on iOS Safari:

         · overflow:hidden on body stops it being the scroll
           container, so scrollY collapses to 0
         · html { scroll-behavior:smooth } then ANIMATES that
           collapse, so the page visibly slides to the top behind
           the modal
         · closing it leaves the reader wherever the collapse
           dumped them, not where they were

       v74 fixed the drawer and left the modal, because the
       drawer was what had been reported. Same bug, same page,
       one function away — and it is worse here, because a
       booking modal is opened from a tutor card that is usually
       well down the page.

       Uses the same mechanism as the drawer now: position:fixed
       plus a compensating offset, restored on close. Written
       once in lockScroll()/unlockScroll() below so the two
       cannot drift apart again. */
    lockScroll();
    requestAnimationFrame(function () {
      modal.classList.add("show");
      var f = $(".bk-slot", modal) || $("#bk-name", modal);
      if (f) f.focus();
    });
  }

  /* ---------------------------------------------------------
     ONE scroll lock, shared.
     ---------------------------------------------------------
     ⚠️ Do NOT reintroduce overflow:hidden. See the note above
     and tools/test-hamburger.js, which asserts against it.

     Guarded with a counter because the drawer and the modal can
     both be open in principle; unlocking on the first close
     would release the page while the second is still up.
     --------------------------------------------------------- */
  var scrollLocks = 0, lockedY = 0;

  function lockScroll() {
    if (scrollLocks++ > 0) return;
    lockedY = window.scrollY || window.pageYOffset || 0;
    document.body.classList.add("no-scroll");
    document.body.style.top = "-" + lockedY + "px";
  }

  function unlockScroll() {
    if (scrollLocks === 0) return;
    if (--scrollLocks > 0) return;
    document.body.classList.remove("no-scroll");
    document.body.style.top = "";
    /* behavior:"auto" defeats html{scroll-behavior:smooth} —
       without it the restore is animated and looks like the very
       jump this exists to prevent. */
    try { window.scrollTo({ top: lockedY, behavior: "auto" }); }
    catch (e) { window.scrollTo(0, lockedY); }
  }

  function closeBooking() {
    if (!modal) return;
    /* Closed without sending — the most useful signal there is,
       because it says the interest was real and something stopped
       them. */
    if (modalTutor && !$(".bk-done", modal)) {
      track("booking_abandoned", { tutor: modalTutor.id, hadSlot: !!chosen });
    }
    modal.classList.remove("show");
    unlockScroll();
    setTimeout(function () { modal.hidden = true; }, 220);
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }

  function initBooking() {
    /* Outbound clicks worth knowing about. */
    document.addEventListener("click", function (e) {
      var wa = e.target.closest("[data-track-wa]");
      if (wa) track("whatsapp_click", { tutor: wa.getAttribute("data-track-wa") });
      var yt = e.target.closest(".pf-video, [data-yt]");
      if (yt) track("video_play", {});
      var sh = e.target.closest(".share-b");
      if (sh) track("share", { where: (sh.className.match(/share-b (\w+)/) || [])[1] || "" });
    }, true);

    document.addEventListener("click", function (e) {
      var b = e.target.closest("[data-book]");
      if (!b) return;
      e.preventDefault();
      openBooking(b.getAttribute("data-book"));
    });
    /* The sheet landing mid-modal flips degraded to direct and refreshes
       prices and slots without reopening. */
    document.addEventListener("ekguru:sheet", refreshBookingLive);
    window.EkGuruBook = openBooking;
  }

  /* =========================================================
     5. SHARE BUTTONS
     ========================================================= */
  /* v102: header Learn-dropdown wiring removed — that menu was
   retired site-wide by tools/header-nav-cleanup.py (Phase 23). */

  function initShare() {
    var host = $("#share-box");
    if (!host) return;
    var id = new URLSearchParams(location.search).get("id");
    var x = id ? tutorById(id) : null;
    var url = (x && x.id)
      ? ("https://ekguru.shop/tutor/" + encodeURIComponent(x.id) + "/?ref=tutor-" + encodeURIComponent(x.id))
      : location.href;
    var title = x ? (x.name + " — Hindi tutor on EkGuru") : "EkGuru — learn Hindi online";

    host.innerHTML = '<span class="share-lbl">' + esc(t("share.title")) + "</span>" +
      '<a class="share-b wa" target="_blank" rel="noopener" title="WhatsApp" href="https://wa.me/?text=' +
        encodeURIComponent(title + " " + url) + '">💬</a>' +
      '<a class="share-b fb" target="_blank" rel="noopener" title="Facebook" href="https://www.facebook.com/sharer/sharer.php?u=' +
        encodeURIComponent(url) + '">f</a>' +
      '<a class="share-b tw" target="_blank" rel="noopener" title="X" href="https://twitter.com/intent/tweet?text=' +
        encodeURIComponent(title) + "&url=" + encodeURIComponent(url) + '">𝕏</a>' +
      '<a class="share-b em" title="Email" href="mailto:?subject=' + encodeURIComponent(title) +
        "&body=" + encodeURIComponent(url) + '">✉</a>' +
      '<button class="share-b cp" type="button" title="' + esc(t("share.copy")) + '">🔗</button>';

    $(".cp", host).addEventListener("click", function () {
      var btn = this;
      function done() {
        btn.classList.add("ok"); btn.textContent = "✓";
        setTimeout(function () { btn.classList.remove("ok"); btn.textContent = "🔗"; }, 1600);
      }
      if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, function () {});
      else done();
    });

    /* native share sheet on mobile */
    if (navigator.share) {
      var nb = document.createElement("button");
      nb.className = "share-b nt";
      nb.type = "button";
      nb.title = t("share.title");
      nb.textContent = "⤴";
      nb.addEventListener("click", function () {
        navigator.share({ title: title, url: url }).catch(function () {});
      });
      host.appendChild(nb);
    }
  }

  /* =========================================================
     6. BACK TO TOP
     ========================================================= */
  function initTop() {
    var b = document.createElement("button");
    b.className = "to-top";
    b.type = "button";
    b.setAttribute("aria-label", t("common.top"));
    b.innerHTML = "↑";
    document.body.appendChild(b);
    b.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
    var ticking = false;
    window.addEventListener("scroll", function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        b.classList.toggle("show", window.scrollY > 700);
        ticking = false;
      });
    }, { passive: true });
  }


  /* =========================================================
     7. MOBILE REVIEW SLIDER
     ---------------------------------------------------------
     Below 768px the review list becomes a horizontal, snapping
     carousel. It is built on native CSS scroll-snap, so the
     scrolling itself is done by the browser — buttery smooth,
     no library, no touch-event maths.

     This layer only adds: dot indicators, a first-visit nudge
     so people realise it swipes, arrow-key support, and a
     "read more" fold for long reviews.
     ========================================================= */
  function initReviewSlider() {
    var wrap = $("[data-rev-slider]");
    if (!wrap) return;

    var cards = $all(".rev", wrap);
    if (cards.length < 2) return;               // one review needs no slider

    var MOBILE = function () { return mq("(max-width:767px)"); };

    /* ---- dots ---- */
    var dots = document.createElement("div");
    dots.className = "rev-dots";
    dots.setAttribute("role", "tablist");
    dots.setAttribute("aria-label", t("pf.reviews"));
    cards.forEach(function (c, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "rev-dot" + (i === 0 ? " on" : "");
      b.setAttribute("role", "tab");
      b.setAttribute("aria-label", (i + 1) + " / " + cards.length);
      b.addEventListener("click", function () {
        wrap.scrollTo({ left: c.offsetLeft - wrap.offsetLeft, behavior: "smooth" });
      });
      dots.appendChild(b);
    });
    wrap.parentNode.insertBefore(dots, wrap.nextSibling);

    /* ---- counter, e.g. "1 of 3" ---- */
    var count = document.createElement("p");
    count.className = "rev-count";
    count.textContent = "1 of " + cards.length;
    dots.appendChild(count);

    /* ---- keep dots in step with the scroll position ---- */
    var ticking = false;
    function sync() {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var mid = wrap.scrollLeft + wrap.clientWidth / 2;
        var best = 0, bestD = Infinity;
        cards.forEach(function (c, i) {
          var cMid = c.offsetLeft - wrap.offsetLeft + c.offsetWidth / 2;
          var d = Math.abs(cMid - mid);
          if (d < bestD) { bestD = d; best = i; }
        });
        $all(".rev-dot", dots).forEach(function (d, i) {
          d.classList.toggle("on", i === best);
          d.setAttribute("aria-selected", i === best ? "true" : "false");
        });
        count.textContent = (best + 1) + " of " + cards.length;
        ticking = false;
      });
    }
    wrap.addEventListener("scroll", sync, { passive: true });

    /* ---- keyboard ---- */
    wrap.setAttribute("tabindex", "0");
    wrap.addEventListener("keydown", function (e) {
      if (!MOBILE()) return;
      var step = wrap.clientWidth * 0.9;
      if (e.key === "ArrowRight") { e.preventDefault(); wrap.scrollBy({ left: step, behavior: "smooth" }); }
      if (e.key === "ArrowLeft") { e.preventDefault(); wrap.scrollBy({ left: -step, behavior: "smooth" }); }
    });

    /* ---- first-visit nudge: a small shove so the swipe is discoverable ---- */
    if (MOBILE() && hasIO() && !safeSession("ekguru_rev_nudged")) {
      var io2 = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          io2.disconnect();
          try { sessionStorage.setItem("ekguru_rev_nudged", "1"); } catch (e) {}
          setTimeout(function () {
            wrap.scrollTo({ left: 46, behavior: "smooth" });
            setTimeout(function () { wrap.scrollTo({ left: 0, behavior: "smooth" }); }, 480);
          }, 420);
        });
      }, { threshold: 0.5 });
      io2.observe(wrap);
    }

    /* ---- fold long reviews behind a "read more" ---- */
    cards.forEach(function (c) {
      var txt = $(".rev-text", c);
      if (!txt) return;
      requestAnimationFrame(function () {
        if (txt.scrollHeight <= txt.clientHeight + 4) return;   // short enough
        c.classList.add("is-clamped");
        var more = document.createElement("button");
        more.type = "button";
        more.className = "rev-more";
        more.textContent = t("rev.more");
        more.addEventListener("click", function () {
          var open = c.classList.toggle("is-open");
          more.textContent = open ? t("rev.less") : t("rev.more");
        });
        c.appendChild(more);
      });
    });

    sync();
  }


  /* =========================================================
     8. STICKY MOBILE BOOKING BAR
     ---------------------------------------------------------
     Profile pages are long on a phone. By the time somebody has
     read the bio, the schedule and the reviews, the Book button
     is far off-screen. This pins a compact bar to the bottom
     once the user scrolls past the header, which is the single
     biggest mobile conversion win on a page like this.
     ========================================================= */
  function initStickyBook() {
    if (!$("#profile")) return;
    var id = new URLSearchParams(location.search).get("id");
    var x = id ? tutorById(id) : T[0];
    if (!x) return;

    var bar = document.createElement("div");
    bar.className = "sticky-book";
    bar.setAttribute("aria-hidden", "true");
    bar.innerHTML =
      '<img class="sb-av" src="' + esc(x.thumb || x.photo) + '" alt="" width="38" height="38" loading="lazy">' +
      '<div class="sb-info"><b class="sb-name">' + esc(x.name) + "</b>" +
        '<span class="sb-price" data-usd="' + esc(x.priceUSD) + '" data-usd-mode="bare" data-usd-suffix=" · ' + esc(x.lessonLength || "50 min") + '">' + px(x.priceUSD) + " · " + esc(x.lessonLength || "50 min") + "</span></div>" +
      '<button class="btn btn-primary sb-btn" type="button" data-book="' + esc(x.id) + '">' +
        esc(t("book.sticky")) + "</button>";
    document.body.appendChild(bar);

    var hero = $(".pf-hero");
    if (!hasIO() || !hero) return;
    var io3 = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var show = !en.isIntersecting;
        bar.classList.toggle("show", show);
        bar.setAttribute("aria-hidden", show ? "false" : "true");
        document.body.classList.toggle("has-sticky-book", show);
      });
    }, { rootMargin: "-120px 0px 0px 0px" });
    io3.observe(hero);
  }

  /* =========================================================
     9. COLLAPSIBLE PANELS ON MOBILE
     ---------------------------------------------------------
     Seven fully-open panels make the phone page enormous. The
     first two stay open (About, Intro video) and the rest fold
     into tappable headers, cutting the page length by roughly
     60% while keeping every word present for search engines —
     the content is only visually collapsed, never removed.
     ========================================================= */
  function initCollapsePanels() {
    if (!$("#profile")) return;
    if (!mq("(max-width:767px)")) return;

    var panels = $all("#profile .panel");
    panels.forEach(function (p, i) {
      var h = $("h2", p);
      if (!h) return;
      if (i < 2) { p.classList.add("is-open"); return; }   // About + Video stay open

      p.classList.add("is-collapsible");
      h.setAttribute("role", "button");
      h.setAttribute("tabindex", "0");
      h.setAttribute("aria-expanded", "false");

      var caret = document.createElement("span");
      caret.className = "panel-caret";
      caret.setAttribute("aria-hidden", "true");
      caret.textContent = "▾";
      h.appendChild(caret);

      function toggle() {
        var open = p.classList.toggle("is-open");
        h.setAttribute("aria-expanded", open ? "true" : "false");
      }
      h.addEventListener("click", toggle);
      h.addEventListener("keydown", function (e) {
        if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(); }
      });
    });
  }


  /* =========================================================
     10. CURRENCY SWITCHER
     ---------------------------------------------------------
     The country guess is right most of the time, but a traveller
     or an expat may want a different currency. This adds a small
     selector to the footer, next to the founder credit.
     ========================================================= */
  function initCurrencySwitch() {
    var P = window.EkGuruPrice;
    if (!P || P.mode === "off") return;
    if (!(SITE.pricing && SITE.pricing.allowManualSwitch)) return;

    var list = P.list();
    if (list.length < 2) return;

    /* Currency names, so the menu reads "₹ INR — Indian Rupee" rather
       than a bare code most visitors will not recognise. */
    var NAMES = {
      USD: "US Dollar", INR: "Indian Rupee", EUR: "Euro", GBP: "British Pound",
      JPY: "Japanese Yen", AED: "UAE Dirham", BRL: "Brazilian Real",
      CAD: "Canadian Dollar", AUD: "Australian Dollar", NZD: "NZ Dollar",
      SGD: "Singapore Dollar", ZAR: "South African Rand", MXN: "Mexican Peso",
      PHP: "Philippine Peso", MYR: "Malaysian Ringgit", THB: "Thai Baht",
      IDR: "Indonesian Rupiah", VND: "Vietnamese Dong", KRW: "Korean Won",
      CNY: "Chinese Yuan", HKD: "Hong Kong Dollar", SAR: "Saudi Riyal",
      QAR: "Qatari Riyal", KWD: "Kuwaiti Dinar", TRY: "Turkish Lira",
      PLN: "Polish Zloty", SEK: "Swedish Krona", NOK: "Norwegian Krone",
      DKK: "Danish Krone", CHF: "Swiss Franc", ILS: "Israeli Shekel",
      PKR: "Pakistani Rupee", BDT: "Bangladeshi Taka", NPR: "Nepalese Rupee",
      LKR: "Sri Lankan Rupee", NGN: "Nigerian Naira", KES: "Kenyan Shilling",
      EGP: "Egyptian Pound", MAD: "Moroccan Dirham", RUB: "Russian Ruble",
      UAH: "Ukrainian Hryvnia", CZK: "Czech Koruna", HUF: "Hungarian Forint",
      RON: "Romanian Leu", ARS: "Argentine Peso", CLP: "Chilean Peso",
      COP: "Colombian Peso", PEN: "Peruvian Sol", MUR: "Mauritian Rupee",
      FJD: "Fijian Dollar", GHS: "Ghanaian Cedi"
    };
    var SYM = {
      USD: "$", INR: "₹", EUR: "€", GBP: "£", JPY: "¥", AUD: "A$", CAD: "C$",
      NZD: "NZ$", SGD: "S$", BRL: "R$", ZAR: "R", MXN: "$", PHP: "₱",
      KRW: "₩", CNY: "¥", HKD: "HK$", TRY: "₺", PLN: "zł", SEK: "kr",
      NOK: "kr", DKK: "kr", CHF: "Fr", ILS: "₪", PKR: "₨", NGN: "₦",
      RUB: "₽", UAH: "₴", THB: "฿", VND: "₫", IDR: "Rp", AED: "د.إ"
    };
    function label(c) { return (SYM[c] || "") + " " + c; }
    function full(c) { return label(c) + (NAMES[c] ? " — " + NAMES[c] : ""); }

    /* Sort: current first, then the seven market currencies, then the rest
       alphabetically. Most visitors find theirs in the first few rows. */
    var MARKET_CUR = ["USD", "EUR", "GBP", "INR", "JPY", "BRL", "AED"];
    var ordered = [P.currency()]
      .concat(MARKET_CUR.filter(function (c) { return c !== P.currency() && list.indexOf(c) > -1; }))
      .concat(list.filter(function (c) {
        return c !== P.currency() && MARKET_CUR.indexOf(c) === -1;
      }).sort());

    /* ---------- 1. HEADER: a dropdown beside the language globe ---------- */
    var nav = $(".nav");
    if (nav && !$("#cur-switch")) {
      var wrap = document.createElement("div");
      wrap.className = "cur-wrap";
      wrap.id = "cur-switch";
      wrap.innerHTML =
        '<button class="cur-btn" type="button" aria-haspopup="listbox" aria-expanded="false" ' +
          'aria-label="' + esc(t("cur.label")) + ': ' + esc(P.currency()) + '">' +
          COIN +
          '<span class="cur-lbl">' + esc(label(P.currency())) + "</span>" +
          '<span class="car" aria-hidden="true">▾</span>' +
        "</button>" +
        /* Usability 24 (3 Oct 2026): the listbox used to ship ~60
           role=option buttons inside every page, hidden only by an
           `opacity:0;visibility:hidden` rule. A geometry-based audit (and any
           "is anything painting over the cards?" check) sees a 330px column
           of currency rows sitting over the content on the right edge, and a
           visitor with a broken stylesheet sees the whole list. It is now
           `hidden` and EMPTY until the button is pressed, so there is nothing
           to paint and nothing to get stuck open. */
        '<div class="cur-menu" role="listbox" hidden aria-label="' + esc(t("cur.label")) + '">' +
          '<div class="cur-menu-head">' + COIN + "<span>" + esc(t("cur.label")) + "</span></div>" +
          '<div class="cur-menu-scroll"></div>' +
          (P.isConverted()
            ? '<p class="cur-menu-note">' + esc(t("cur.note")) + "</p>"
            : "") +
        "</div>";

      /* sit it directly after the language switcher when that exists */
      var langWrap = $("#lang-switch", nav);
      if (langWrap && langWrap.nextSibling) nav.insertBefore(wrap, langWrap.nextSibling);
      else if (langWrap) nav.appendChild(wrap);
      else nav.appendChild(wrap);

      var cbtn = $(".cur-btn", wrap), cmenu = $(".cur-menu", wrap), cscroll = $(".cur-menu-scroll", cmenu);

      /* The option list is built on the first open and never before: 60
         buttons × 4 nodes is weight no page should carry for a control most
         visitors never touch. */
      var filled = false;
      function fill() {
        if (filled) return;
        filled = true;
        cscroll.innerHTML = ordered.map(function (c) {
          return '<button type="button" role="option" data-cur="' + c + '"' +
            (c === P.currency() ? ' aria-selected="true" class="on"' : ' aria-selected="false"') + ">" +
            '<span class="cur-sym">' + esc(SYM[c] || c.charAt(0)) + "</span>" +
            "<span>" + esc(c) + "</span>" +
            "<small>" + esc(NAMES[c] || "") + '</small><span class="tick">✓</span></button>';
        }).join("");
        $all("button[data-cur]", cscroll).forEach(function (b) {
          b.addEventListener("click", function () { P.setCurrency(b.dataset.cur); });
        });
      }

      function close(returnFocus) {
        wrap.classList.remove("open");
        cmenu.hidden = true;
        cbtn.setAttribute("aria-expanded", "false");
        if (returnFocus) { try { cbtn.focus(); } catch (e) {} }
      }

      cbtn.addEventListener("click", function (e) {
        e.stopPropagation();
        var open = !wrap.classList.contains("open");
        if (open) {
          fill();
          wrap.classList.add("open");
          cmenu.hidden = false;
          cbtn.setAttribute("aria-expanded", "true");
          /* Scroll the chosen row into view INSIDE the menu, never the page:
             scrollTo(sel) used to move the whole document. */
          var sel = $(".cur-menu button.on", cmenu);
          if (sel) {
            cscroll.scrollTop = Math.max(0, sel.offsetTop - cscroll.clientHeight / 2);
            try { sel.focus(); } catch (err) {}
          }
        } else {
          close(false);
        }
      });
      document.addEventListener("click", function () {
        if (wrap.classList.contains("open")) close(false);
      });
      document.addEventListener("keydown", function (e) {
        if (e.key === "Escape" && wrap.classList.contains("open")) close(true);
      });
    }

    /* ---------- 2. SETTINGS: a plain select, inside the Appearance panel ----
       Usability 15 (3 Oct 2026): Appearance sat in a white panel above the
       footer and Currency in the dark footer, so one idea — "how the site
       reads for me" — lived in two places. The panel is now a Settings row:
       the generated label moves into a row, the currency select joins it, and
       the two policy links move to their own line. This is done here rather
       than in the generator so the 2 600 pages that carry the panel do not
       each need a rebuild; no-JS readers are unaffected, because the panel
       itself is generated HTML and the currency select has always been a
       JavaScript control. */
    function settingsRow() {
      var panel = $(".eg-appearance");
      if (!panel) return null;
      var label = $("label", panel);
      if (!label) return null;
      var row = document.createElement("div"), links = document.createElement("p");
      row.className = "eg-settings-row";
      links.className = "eg-settings-links";
      row.appendChild(label);
      $all("a", panel).forEach(function (a) { links.appendChild(a); });
      panel.textContent = "";
      panel.appendChild(row);
      if (links.firstChild) panel.appendChild(links);
      return row;
    }

    var row = settingsRow();
    var foot = $(".ftr-bot");
    if ((row || foot) && !$("#cur-sel")) {
      var box = document.createElement(row ? "span" : "p");
      box.className = row ? "eg-settings-cur" : "cur-switch";
      box.innerHTML = '<label for="cur-sel">' + esc(t("cur.label")) + "</label>" +
        '<select id="cur-sel" aria-label="' + esc(t("cur.label")) + '">' +
        ordered.map(function (c) {
          return '<option value="' + c + '"' + (c === P.currency() ? " selected" : "") + ">" +
            esc(full(c)) + "</option>";
        }).join("") + "</select>" +
        '<span class="cur-note">' + esc(t("cur.note")) + "</span>";
      if (row) {
        row.appendChild(box);
      } else {
        foot.insertBefore(box, foot.firstChild);
      }
      $("#cur-sel", box).addEventListener("change", function () { P.setCurrency(this.value); });
    }

    /* ---------- 3. tell the visitor we guessed, and let them undo it ---------- */
    if (P.isConverted() && !safeSession("ekguru_cur_seen")) {
      try { sessionStorage.setItem("ekguru_cur_seen", "1"); } catch (e) {}
      var tip = document.createElement("div");
      tip.className = "cur-tip";
      tip.setAttribute("role", "status");
      tip.innerHTML =
        "<span>" + esc(t("cur.detected").replace("{cur}", P.currency())) + "</span>" +
        '<button type="button" class="cur-tip-x" aria-label="' + esc(t("book.close")) + '">×</button>';
      document.body.appendChild(tip);
      setTimeout(function () { tip.classList.add("show"); }, 900);
      var hide = function () {
        tip.classList.remove("show");
        setTimeout(function () { if (tip.parentNode) tip.parentNode.removeChild(tip); }, 400);
      };
      $(".cur-tip-x", tip).addEventListener("click", hide);
      setTimeout(hide, 7000);
    }
  }

  /* =========================================================
     RE-BIND AFTER A LIVE SHEET REPAINT  (v62)
     ---------------------------------------------------------
     js/main.js now redraws the cards and the profile when the
     Google Sheet arrives, so a price or availability change shows
     without a reload. That throws away the DOM this file has
     decorated, and the first attempt at it broke three things at
     once:

       · every "Book a lesson" button inside a repainted card went
         dead — the listeners were on the elements just removed
       · the timezone bar, the review dots and the sticky booking
         bar were APPENDED again, so after two refreshes there
         were three of each stacked down the page
       · the collapsible panels on mobile lost their carets and
         every panel sat open

     Booking and live search survive on their own because they use
     delegated listeners on `document`, which no repaint can
     detach. Everything that appends an element or decorates one
     has to be torn down and rebuilt, in that order.

     Guarding this properly matters more than it looks: a
     duplicated sticky bar covers the real one and the visitor
     taps a button wired to stale data.
     ========================================================= */
  function teardownInjected() {
    /* Elements this file appends. Removing them before re-running
       the init is what makes the init safe to call twice. */
    $all(".tz-bar, .rev-dots, .sticky-book").forEach(function (el) {
      if (el.parentNode) el.parentNode.removeChild(el);
    });
    document.body.classList.remove("has-sticky-book");
    /* Panel decoration is re-applied from scratch. */
    $all("#profile .panel").forEach(function (p) {
      p.classList.remove("is-collapsible", "is-open");
      var c = $(".panel-caret", p);
      if (c && c.parentNode) c.parentNode.removeChild(c);
      var h = $("h2", p);
      if (h) { h.removeAttribute("role"); h.removeAttribute("tabindex"); h.removeAttribute("aria-expanded"); }
    });
  }

  function initSheetLive() {
    window.addEventListener("ekguru:repaint", function () {
      try { teardownInjected(); } catch (e) { warn("repaint teardown", e); }
      try { initTimezoneToggle(); } catch (e) { warn("repaint timezone", e); }
      try { initShare(); } catch (e) { warn("repaint share", e); }
      try { initReviewSlider(); } catch (e) { warn("repaint review slider", e); }
      try { initStickyBook(); } catch (e) { warn("repaint sticky book", e); }
      try { initCollapsePanels(); } catch (e) { warn("repaint panels", e); }
      try { initChips(); } catch (e) { warn("repaint chips", e); }
    });
  }

  /* =========================================================
     BOOT
     ========================================================= */
  function boot() {
    try { initLiveSearch(); } catch (e) { warn("live search", e); }
    try { initChips(); } catch (e) { warn("chips", e); }
    try { initBooking(); } catch (e) { warn("booking", e); }
    try { initTimezoneToggle(); } catch (e) { warn("timezone", e); }
    try { initShare(); } catch (e) { warn("share", e); }
    try { initTop(); } catch (e) { warn("back to top", e); }
    try { initReviewSlider(); } catch (e) { warn("review slider", e); }
    try { initStickyBook(); } catch (e) { warn("sticky book bar", e); }
    try { initCollapsePanels(); } catch (e) { warn("collapsible panels", e); }
    try { initCurrencySwitch(); } catch (e) { warn("currency switcher", e); }
    try { initSheetLive(); } catch (e) { warn("sheet live repaint", e); }
  }

  /* main.js renders the profile synchronously on DOMContentLoaded,
     so running at the end of the same tick is enough. */
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
