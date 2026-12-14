#!/usr/bin/env python3
"""Every authored course level as a readable page (CEFR A1–C2, plus extras).

WHY THIS FILE EXISTS
--------------------
`data/courses/<phase>/<code>_<LEVEL>.json` has been the real course data since
phase 1 — six levels per language, three units per level, six authored lessons
per level, each lesson carrying a learn text, a vocabulary list with
romanisation, a grammar point with examples and a mistakes note, a dialogue,
twelve practice items, five quiz items, a worksheet and an SRS selection; and a
ten-item level test on top.

Until now that material was reachable only through the JavaScript course player
on `/courses/#/<code>/<level>` — a hash route no crawler can index and nobody
without JavaScript can open. The static pages under `languages/<code>/lessons/`
covered six lessons per language: the A1 sampler. Everything above it, and the
whole of A2–C2, existed in the repository and nowhere a reader could go.

So this tool writes it out as real pages:

  languages/<code>/level/index.html              the ladder for that language
  languages/<code>/level/<a1..c2>/index.html     one level, in full

Every page is plain HTML: the learn text, the vocabulary table, the grammar
(examples and the mistakes people make), the dialogue with romanisation, all
twelve practice items, the quiz with its explanations, the worksheet with its
key, the ten-item level test, and recall drills generated from that level's own
word list in both directions. Vocabulary, examples, dialogue, idioms, reading
and listening also carry hidden same-language voice controls; js/voice.js
reveals them only when available and speaks only after a click. IPA appears
only when a source-supplied transcription is present in the course data.

NOTHING IS INVENTED. The drills are re-asks of the authored vocabulary, and the
page says so. Grammar, dialogues, examples and answers come from the course
data unchanged — this tool formats, it does not author. (The site's rule for
generated practice: a machine may re-order and re-ask what a human wrote, and
must never be described as a teacher.)

Also patched, by design:
  · the level rail on the language's own hub, between the
    `ekguru:course-levels` markers, so the hub links the level pages;
  · sitemap-levels.xml, declared in sitemap-index.xml.

WHY THE LEVEL PAGES CARRY NO AD
-------------------------------
A learner on this page is mid-task from top to bottom — lesson, dialogue,
practice, quiz, worksheet, level test. The site's promise, printed on every one
of them, is that the practice itself carries no ad. A page that says that and
then loads an ad script would be lying in the same file. The page class is
INTERACTIVE_LEARNING (data/monetization/google-monetization.json), which is what
tells tools/inject-ads.py not to put the loader here.

Run:  python3 tools/build-course-levels.py [--check] [--lang XX]
"""

import hashlib
import html
import importlib.util
import json
import os
import re
import sys
from functools import lru_cache
import time

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROOT)

# build-hindi-pages.py has a hyphen in its name, so import it by path — the
# same head/foot/write_page the world courses and the lesson pages use, so
# these pages are the same site and not a second design.
_spec = importlib.util.spec_from_file_location(
    "build_hindi_pages", os.path.join(ROOT, "tools", "build-hindi-pages.py"))
_bhp = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_bhp)
head, foot, write_page = _bhp.head, _bhp.foot, _bhp.write_page

# Reuse the course renderer's script matcher and speaker markup so native-script
# title runs in generated navigation are tagged and controls remain outside links.
_lang_spec = importlib.util.spec_from_file_location(
    "build_language_course", os.path.join(ROOT, "tools", "build-language-course.py"))
_lang_course = importlib.util.module_from_spec(_lang_spec)
_lang_spec.loader.exec_module(_lang_course)


CATALOGUE = "data/courses/index.json"
LEVEL_FILE = "data/levels.json"
VISUALS = "data/visuals.json"
SITEMAP = "sitemap-levels.xml"
INDEX = "sitemap-index.xml"
BASE = "https://ekguru.shop"

RAIL_START = "<!-- ekguru:course-levels:start -->"
RAIL_END = "<!-- ekguru:course-levels:end -->"

# Where a language's hub lives, so the rail can be spliced onto the page a
# visitor actually lands on. Same resolution order as tools/build-visuals.py:
# the rendered course page, then the /learn/ hub of an Indian language, then
# the language's own starter page. Eleven of the 39 catalogue languages have no
# hub page at all — for those the rail has nowhere to go, and the /courses/
# catalogue links their level pages directly.
INDIAN = {"hi": "hindi", "bn": "bengali", "gu": "gujarati", "kn": "kannada",
          "ml": "malayalam", "mr": "marathi", "pa": "punjabi", "ta": "tamil",
          "te": "telugu", "ur": "urdu"}

# The level → ladder rung bridge. The ladder has eleven rungs (six CEFR levels
# plus the half-step after each of the first five — see data/levels.json); a
# course has the six. A level page takes its figure from its own rung.
LEVEL_RUNG = {"A1": "a1", "A2": "a2", "B1": "b1", "B2": "b2", "C1": "c1", "C2": "c2"}
NEXT_RUNG = {"A1": "a1p", "A2": "a2p", "B1": "b1p", "B2": "b2p", "C1": "c1p", "C2": ""}

# The explicit code/script allowlist keeps new languages on the shared cover
# until a matching bundled font has been added and checked.
with open(os.path.join(ROOT, "data/og-image-coverage.json"), encoding="utf-8") as _og_coverage_file:
    OG_IMAGE_LANGUAGES = json.load(_og_coverage_file)["languages"]

CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"]
EXTRA_LEVELS = ["A3", "B3", "C3", "C4", "C5"]
# Ladder order: the extension rungs sit where a learner meets them
# (A3 after A2, B3 after B2, C3–C5 after C2), matching the player's
# EXTENDED_LEVELS. Unpublished extras simply do not appear.
ALL_BUILD_LEVELS = ["A1", "A2", "A3", "B1", "B2", "B3", "C1", "C2", "C3", "C4", "C5"]

LEVEL_NAMES = {"A1": "Beginner", "A2": "Elementary", "B1": "Intermediate",
               "B2": "Upper intermediate", "C1": "Advanced", "C2": "Mastery",
               "A3": "EkGuru A2→B1 bridge (not CEFR)",
               "B3": "EkGuru B2→C1 bridge (not CEFR)",
               "C3": "EkGuru post-C2 extension (not CEFR)",
               "C4": "EkGuru post-C2 extension (not CEFR)",
               "C5": "EkGuru post-C2 extension (not CEFR)"}

TYPE_LABEL = {
    "multiple_choice": "multiple choice", "word_selection": "choose the word",
    "matching": "matching", "reading_comprehension": "reading",
    "paragraph_comprehension": "paragraph", "reorder": "put it in order",
    "sentence_building": "build the sentence", "fill_in_the_blank": "fill the gap",
    "listening_comprehension": "listening", "translation": "translate",
    "error_correction": "find the mistake", "dialogue_completion": "finish the dialogue",
    "reverse_translation": "translate into the language", "dictation": "dictation",
    "listen_and_choose": "listen and choose", "inference": "what is meant",
    "listen_and_reorder": "listen, then order", "main_idea": "the main idea",
    "repeat_after_audio": "repeat it", "detail_identification": "spot the detail",
    "listen_and_fill": "listen and fill", "pronunciation": "pronunciation",
    "shadowing": "shadow the audio", "guided_speaking": "guided speaking",
    "roleplay": "role play", "sentence_writing": "write a sentence",
    "free_response": "answer in your own words", "short_writing": "short writing",
    "paraphrase": "say it another way", "summary": "summarise",
    "guided_composition": "guided composition", "register_transformation": "change the register",
    "tone_identification": "read the tone", "semantic_distinction": "which one fits",
    "contextual_meaning": "meaning in context", "discourse_ordering": "order the text",
    "argument_construction": "build the argument", "style_rewriting": "rewrite the style",
    "idiom_interpretation": "explain the idiom", "implied_meaning": "read between the lines",
    "translate_en": "translate into the language", "translate_t": "translate into English",
    "fill": "fill the gap", "choose": "choose", "speak": "say it out loud",
}


_clean = lambda t: str(t).replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
_attr = lambda t: html.escape(str(t if t is not None else ""), quote=True)


def voice_button(text, lang="und", language_name=None, kind="vocabulary"):
    """A click-to-speak control for text authored in the course language.

    The button is hidden until js/voice.js mounts it; with JavaScript disabled
    there is no dead control. `data-voice-lang` is the course code, which the
    generated BCP-47 registry resolves to the language's speech tag. The
    browser voice is optional and playback is never automatic.
    """
    text = str(text or "").strip()
    code = str(lang or "").strip()
    if not text or not code or code == "und":
        return ""
    name = str(language_name or code).strip()
    if kind in ("reading", "listening"):
        label = "Play the %s aloud in %s" % (kind, name)
    else:
        label = "Play %s in %s" % (text, name)
    return ('<button type="button" class="eg-voice lv-voice" hidden '
            'data-voice-text="%s" data-voice-lang="%s" data-voice-kind="%s" '
            'aria-label="%s" aria-pressed="false"></button>'
            % (_attr(text), _attr(code), _attr(kind), _attr(label)))


def ipa_value(item):
    """Return only author-supplied IPA. Never infer it from romanisation or TTS."""
    if not isinstance(item, dict):
        return ""
    value = item.get("ipa")
    return value.strip() if isinstance(value, str) else ""


def ipa_cell(item):
    value = ipa_value(item)
    if not value:
        return ""
    return '<td data-h="IPA" lang="und" dir="ltr" class="lv-ipa">%s</td>' % _clean(value)


@lru_cache(maxsize=None)
def level_og_image(url):
    """Return a custom OG URL only for CEFR pages covered by bundled fonts."""
    match = re.fullmatch(r"languages/([a-z0-9-]+)/level/(a1|a2|b1|b2|c1|c2)/?", url)
    if not match:
        return ""
    code, level = match.groups()
    expected_script = OG_IMAGE_LANGUAGES.get(code)
    if not expected_script:
        return ""
    theme_path = os.path.join(ROOT, "data", "themes", code + ".json")
    try:
        with open(theme_path, encoding="utf-8") as f:
            script = json.load(f).get("script")
    except (OSError, ValueError):
        return ""
    if script != expected_script:
        return ""
    return "%s/images/og/levels/%s-%s.png" % (BASE, code, level)


def _level_title(lv, name, level):
    """The level's own headline, without a repeated "Hindi C2 — " prefix.
    Three course files (hi_C1, hi_C2, gu_C2) carry the language + level inside
    level.title, which doubled up as "Hindi C2 — Hindi C2 — …" in <title>/<h1>."""
    t = str(lv.get("title") or LEVEL_NAMES.get(level, level)).strip()
    prefix = re.compile(r"^%s\s+%s\s*[—–:-]\s*" % (re.escape(str(name)), re.escape(str(level))), re.I)
    return prefix.sub("", t) or LEVEL_NAMES.get(level, level)


TITLE_BUDGET = 56   # 65 visible characters minus head()'s " | EkGuru"


def _seo_title(name, level, lv_title, budget=TITLE_BUDGET):
    """<title> for a level page, kept to the ~65 characters a search result
    shows (17 Nov 2026: 18 level pages ran to 79 and were cut mid-word in
    the SERP). The <h1> keeps the full headline; only the tab title is
    shortened, and it is shortened at a comma — whole topics, never half a
    word — e.g. "Korean B1 — Intermediate: long negation, ability"."""
    full = "%s %s — %s" % (name, level, lv_title)
    if len(full) <= budget:
        return full
    if ":" in lv_title:
        head_, topics = lv_title.split(":", 1)
        base = "%s %s — %s" % (name, level, head_.strip())
        kept = []
        for item in [t.strip() for t in topics.split(",") if t.strip()]:
            cand = base + ": " + ", ".join(kept + [item])
            if len(cand) > budget:
                break
            kept.append(item)
        return (base + ": " + ", ".join(kept)) if kept else base
    cut = full[:budget]
    return re.sub(r"[\s,:—–-]+$", "", cut.rsplit(" ", 1)[0] if " " in cut else cut)


def compose(up, title, desc, url, crumb, body, index=True):
    """The exact page write_page() would write, without writing it.

    --check has to compare content, not just existence: a level page that
    exists but still shows last week's data is a stale page, and a build that
    only looked for the file would call it current."""
    # Book mode (17 Nov 2026): every level page opens one step at a time with
    # a generated worksheet after each lesson (js/book-mode.js reads the
    # Word | Say it | Meaning tables and speaks in data-learning-language).
    # The levels hub shares the markup but has no word table, so the script
    # leaves it a plain page.
    book = "/level/" in url
    html = (head(title, desc, url, up, index=index)
            + '    <p class="crumb">%s</p>\n' % crumb
            + body
            + foot(up, ("book-mode.js",) if book else ()))
    if book and "</head>" in html:
        html = html.replace("</head>", '<link rel="stylesheet" href="%scss/book-mode.css">\n</head>' % up, 1)
    image_url = level_og_image(url) if index else ""
    if image_url:
        image_alt = _attr(title + " course image")
        og_cover = '<meta property="og:image" content="%s/images/og-cover.jpg">' % BASE
        tw_cover = '<meta name="twitter:image" content="%s/images/og-cover.jpg">' % BASE
        og_tag = ('<meta property="og:image" content="%s">\n'
                  '<meta property="og:image:type" content="image/png">\n'
                  '<meta property="og:image:width" content="1200">\n'
                  '<meta property="og:image:height" content="630">\n'
                  '<meta property="og:image:alt" content="%s">' % (image_url, image_alt))
        tw_tag = ('<meta name="twitter:image" content="%s">\n'
                  '<meta name="twitter:image:alt" content="%s">' % (image_url, image_alt))
        if og_cover not in html or tw_cover not in html:
            raise ValueError("level page head is missing its shared social image tags")
        html = html.replace(og_cover, og_tag, 1).replace(tw_cover, tw_tag, 1)
    html = html.replace('data-ad-class="HIGH"', 'data-ad-class="INTERACTIVE_LEARNING"', 1)
    # Page-layer contract: linked CSS only — no per-page stylesheet block.
    html = re.sub(r"<style>.*?</style>\n?", "", html, count=1, flags=re.S)
    if "ekguru:chapter" not in html:
        html = html.replace("<main", "<!-- ekguru:chapter:levels -->\n<main", 1)
    if 'class="pw-support"' not in html and "</main>" in html:
        html = html.replace(
            "</main>",
            '<footer class="pw-support"><p>Every lesson on this page is free. '
            'The practice itself carries no ad.</p>'
            '<a class="pw-support-cta" href="/support/">Support EkGuru</a></footer>\n</main>',
            1)
    loc = "%s/%s" % (BASE, url if url.endswith("/") else url + "/")
    alt = ('<link rel="alternate" hreflang="en" href="%s">\n'
           '<link rel="alternate" hreflang="x-default" href="%s">\n' % (loc, loc))
    if "</head>" in html and "hreflang=" not in html:
        html = html.replace("</head>", alt + "</head>", 1)
    return html


FP = "<!-- ekguru:course-levels:fp:"


def stamp(html):
    """Put a fingerprint of the page's own content into the page.

    The page is decorated after this tool writes it — the storybook injector
    adds a chapter banner and the TTS hint, inject-ads.py writes the ad class
    onto <html>, the page layer adds the bands. So --check cannot compare the
    file byte for byte: every decorated page would look stale forever, and the
    fix (rebuilding) would throw the decoration away. The fingerprint covers
    what this tool owns — the content it generated — and survives anything
    added around it. A page whose data has moved on has the wrong fingerprint,
    which is exactly the drift the check exists to catch.
    """
    digest = hashlib.sha1(html.encode("utf-8")).hexdigest()[:16]
    return html.replace("</body>", "\n" + FP + digest + " -->\n</body>", 1), digest


def emit(path, html, check, stale):
    html, digest = stamp(html)
    if check:
        old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
        if old is None or (FP + digest + " -->") not in old:
            stale.append(path)
            print("STALE: %s needs tools/build-course-levels.py" % path)
        return 0
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as f:
        f.write(html)
    return 1


def load_json(path, default=None):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return default


def catalogue():
    data = load_json(CATALOGUE, {}) or {}
    return data.get("courses", []), data.get("levels") or ["A1", "A2", "B1", "B2", "C1", "C2"]


def level_data(code, phase, level):
    path = "data/courses/%s/%s_%s.json" % (phase, code, level)
    if not os.path.exists(path):
        return None
    return load_json(path)


def rungs():
    return {r["id"]: r for r in (load_json(LEVEL_FILE, {}) or {}).get("rungs", [])}


def figures():
    return (load_json(VISUALS, {}) or {}).get("figures", {})


def hub_for(code):
    for cand in ("languages/%s/course/index.html" % code,
                 "learn/%s/index.html" % INDIAN.get(code, ""),
                 "languages/%s/index.html" % code):
        if cand and "//" not in cand and os.path.exists(cand):
            return cand
    return ""


def lang_targets(code):
    """Every page this language really has — never a link that 404s.

    The catalogue has 39 languages; ten of them (the world courses) carry
    languages/<code>/{course,practice,quiz,review}/, the ten Indian ones live
    under learn/<slug>/, others have only a starter page, and eleven have
    nothing but the level pages this tool writes. Hard-coding any one shape
    would have put dead links on 273 pages."""
    slug = INDIAN.get(code, "")

    def first(*cands):
        for c in cands:
            if c and "//" not in c and os.path.exists(c):
                return c
        return ""
    return {
        "course": first("languages/%s/course/index.html" % code,
                        "learn/%s/index.html" % slug,
                        "languages/%s/index.html" % code),
        "practice": first("languages/%s/practice/index.html" % code,
                          "learn/%s/practice/index.html" % slug),
        "quiz": first("languages/%s/quiz/index.html" % code,
                      "learn/%s/quiz/index.html" % slug),
        "review": first("languages/%s/review/index.html" % code,
                        "learn/%s/review/index.html" % slug),
    }


def href_of(path):
    """A site path ('learn/bengali/index.html') as a URL ('/learn/bengali/')."""
    if not path:
        return ""
    return "/" + (path[:-len("index.html")] if path.endswith("index.html") else path)


# ---------------------------------------------------------------------------
# page furniture
# ---------------------------------------------------------------------------

def rail(code, levels, current):
    items = []
    for lv in levels:
        cur = ' aria-current="page"' if lv == current else ""
        items.append('<li><a href="../%s/"%s>%s</a></li>' % (lv.lower(), cur, lv))
    return ('<nav aria-label="Levels of this course"><ul class="lv-rail">'
            + "".join(items) + "</ul></nav>")


def figure_html(code, rung_id, figs, rung=None, tail=""):
    """The level's own figure — the same picture the hub and the ladder show."""
    fig = figs.get("%s-%s" % (code, rung_id))
    if not fig:
        return ""
    rung = rung or {}
    caption = ("%s — on the ladder this level is %s, age %s: by the end of it "
               "the learner can %s."
               % (_clean(rung.get("label", fig.get("label", ""))),
                  _clean(rung.get("who", "a learner")), fig.get("age", ""),
                  _clean(rung.get("can", "read and speak a little")).rstrip(".")))
    return ('<figure class="lv-fig"><img src="/%s" width="320" height="200" '
            'loading="lazy" decoding="async" alt="%s"><figcaption>%s%s</figcaption></figure>'
            % (fig.get("path", ""), _clean(fig.get("alt", "")), caption,
               (" " + tail) if tail else ""))


def vocab_table(items, lang="und", language_name=None, voice_kind="vocabulary"):
    if not items:
        return ""
    has_ipa = any(ipa_value(v) for v in items)
    rows = []
    for v in items:
        target = v.get("t", "")
        voice = voice_button(target, lang, language_name, voice_kind)
        ipa = ipa_cell(v) if has_ipa else ""
        rows.append('<tr><td data-h="Word" lang="%s" dir="auto"><b>%s</b>%s</td>'
                    '<td data-h="Say it">%s</td>%s<td data-h="Meaning">%s</td></tr>'
                    % (_clean(lang), _clean(target), voice, _clean(v.get("r", "")),
                       ipa, _clean(v.get("en", ""))))
    ipa_header = "<th>IPA</th>" if has_ipa else ""
    return ('<div class="lv-wrap"><table><thead><tr><th>Word</th><th>Say it</th>'
            + ipa_header + "<th>Meaning</th></tr></thead><tbody>"
            + "".join(rows) + "</tbody></table></div>")


def dialogue_table(lines, lang="und", language_name=None):
    if not lines:
        return ""
    has_ipa = any(ipa_value(ln) for ln in lines)
    rows = []
    for ln in lines:
        target = ln.get("t", "")
        voice = voice_button(target, lang, language_name, "dialogue")
        ipa = ipa_cell(ln) if has_ipa else ""
        rows.append('<tr><td data-h="Who"><b>%s</b></td>'
                    '<td data-h="Line" lang="%s" dir="auto">%s%s</td>'
                    '<td data-h="Say it">%s</td>%s<td data-h="English">%s</td></tr>'
                    % (_clean(ln.get("sp", "")), _clean(lang), _clean(target), voice,
                       _clean(ln.get("r", "")), ipa, _clean(ln.get("en", ""))))
    ipa_header = "<th>IPA</th>" if has_ipa else ""
    return ('<div class="lv-wrap"><table><thead><tr><th>Who</th><th>Line</th>'
            "<th>Say it</th>" + ipa_header + "<th>English</th></tr></thead><tbody>"
            + "".join(rows) + "</tbody></table></div>")


def mistake_row(m):
    """One "Watch out" line, whichever shape the course data stores it in.

    `grammar.mistakes` is a list of plain strings in the older courses and of
    `{wrong, right, why}` objects in everything authored since (2295 objects,
    1218 strings in the course data). `extra.mistakes` has always been objects.
    The extra renderer already knew both shapes; the grammar box did not, so it
    fell through to `str(dict)` and printed a Python literal into the public
    page —

        <li>{'wrong': 'ਤੂੰ ਕਿੱਥੇ ਰਹਿੰਦਾ ਹੈ?', 'right': '…', 'why': '…'}</li>

    — on 58 level pages across 13 languages, with no gate failing: it is valid
    HTML and the text is there, just wrapped in punctuation nobody wrote and
    quoted with single quotes and no space after the colon. A reader-facing
    repair, not a content change: the same three strings, formatted like the
    extra block's mistakes list.

    `str()` is the fallback for a shape neither branch recognises, so a future
    authoring mistake prints once instead of crashing the level build.
    """
    if isinstance(m, dict):
        right = _clean(m.get("right", ""))
        why = _clean(m.get("why", "")) if m.get("why") else ""
        return ["<li><b>%s</b> → %s%s</li>"
                % (_clean(m.get("wrong", "")), right,
                   ' <span class="muted">%s</span>' % why if why else "")]
    return ["<li>%s</li>" % _clean(m)]


def grammar_box(g, lang="und", language_name=None):
    if not g:
        return ""
    out = ['<div class="lv-gram"><b>%s</b><p>%s</p>'
           % (_clean(g.get("title", "")), _clean(g.get("explain", "")))]
    if g.get("pattern"):
        out.append('<span class="pat">%s</span>' % _clean(g["pattern"]))
    if g.get("examples"):
        out.append(vocab_table(g["examples"], lang, language_name, "example"))
    mis = g.get("mistakes")
    if isinstance(mis, (list, tuple)):
        mis = [m for m in mis if m]
        if mis:
            out.append('<div class="mis"><b>Watch out:</b><ul>%s</ul></div>'
                       % "".join("".join(mistake_row(m)) for m in mis))
    elif mis:
        out.append('<p class="mis"><b>Watch out:</b> %s</p>' % _clean(mis))
    out.append("</div>")
    return "".join(out)


def practice_item(item, n):
    tag = TYPE_LABEL.get(item.get("type", ""), str(item.get("type", "")).replace("_", " "))
    out = ['<li class="lv-q"><p><span class="tag">%s</span>%s</p>'
           % (_clean(tag), _clean(item.get("q", "")))]
    opts = item.get("options") or []
    if opts:
        out.append('<ol type="a">' + "".join("<li>%s</li>" % _clean(o) for o in opts) + "</ol>")
    if item.get("audio_source"):
        out.append('<p class="tag">audio drill — play it in the course player</p>')
    if item.get("answer"):
        out.append('<details><summary>Show the answer</summary><p class="ans" dir="auto">%s</p>'
                   "</details>" % _clean(item["answer"]))
    out.append("</li>")
    return "".join(out)


def quiz_item(item):
    opts = item.get("options") or []
    ans = item.get("answer")
    if isinstance(ans, int) and 0 <= ans < len(opts):
        ans_text = opts[ans]
    else:
        ans_text = ans
    out = ['<li class="lv-q"><p><span class="tag">quick check</span>%s</p>' % _clean(item.get("q", ""))]
    if opts:
        out.append('<ol type="a">' + "".join("<li>%s</li>" % _clean(o) for o in opts) + "</ol>")
    out.append('<details><summary>Show the answer</summary><p class="ans" dir="auto">%s</p>'
               % _clean(ans_text or ""))
    if item.get("why"):
        out.append("<p>%s</p>" % _clean(item["why"]))
    out.append("</details></li>")
    return "".join(out)


def worksheet_block(ws):
    tasks = (ws or {}).get("tasks") or []
    if not tasks:
        return ""
    rows = []
    for t in tasks:
        rows.append('<tr><td data-h="Task">%s</td><td data-h="Prompts">%s</td>'
                    '<td data-h="Key">%s</td></tr>'
                    % (_clean(t.get("instruction", "")),
                       "<br>".join(_clean(i) for i in (t.get("items") or [])) or "—",
                       "<br>".join(_clean(k) for k in (t.get("key") or [])) or "—"))
    # Format the heading BEFORE the rows are spliced in: a worksheet key may
    # legitimately contain a percent sign (French "en hausse de 4 %"), and a
    # later `%`-format would then read it as a specifier and abort the build.
    head = ('<h4>Worksheet: %s</h4><div class="lv-wrap"><table><thead><tr><th>Task</th>'
            "<th>Prompts</th><th>Key</th></tr></thead><tbody>"
            % _clean((ws or {}).get("title", "")))
    return head + "".join(rows) + "</tbody></table></div>"


def extra_block(ex, name, level, lang="und"):
    """The `extra` block of a course file, rendered.

    `level.extra` is required by the schema (culture, reading, listening,
    idioms, mistakes, task) but nothing on the site read it until PHASE 1, so
    the data could not be seen by a reader. Every part is optional here: a
    course file that predates the block simply renders nothing.
    """
    if not isinstance(ex, dict):
        return ""
    out = []
    culture = ex.get("culture") or {}
    reading = ex.get("reading") or {}
    listening = ex.get("listening") or {}
    idioms = ex.get("idioms") or []
    mistakes = ex.get("mistakes") or []
    task = ex.get("task") or {}
    if not any((culture.get("text"), reading.get("text"), listening.get("script"),
                idioms, mistakes, task.get("instructions"))):
        return ""
    out.append('<h2 id="extra">%s %s beyond the drills — culture, reading, listening, idioms</h2>'
               % (_clean(name), _clean(level)))
    out.append('<p class="note">These sections are written for %s %s specifically. The reading text '
               "is EkGuru's own; the culture note cites where its facts come from; the idioms and "
               "the mistakes list are the ones this level actually trips over.</p>"
               % (_clean(name), _clean(level)))
    if culture.get("text"):
        out.append("<h3>Culture note</h3>")
        out.append("<p>%s</p>" % _clean(culture["text"]))
        url = str(culture.get("source_url") or "")
        if url.startswith("http"):
            # The public surface is closed to outbound hosts outside the
            # calibrated allowlist (tests/regression/test-no-competitor-attribution.js),
            # so the source is named, not linked. The URL stays in the course
            # data as provenance.
            tail = url.split("//", 1)[-1]
            host = tail.split("/", 1)[0].removeprefix("www.")
            slug = tail.split("/wiki/", 1)[-1].replace("_", " ") if "/wiki/" in tail else ""
            name = "%s%s" % (host, (", the article “%s”" % slug) if slug else "")
            out.append('<p class="note">Source (named, not linked): %s.</p>' % _clean(name))
    if reading.get("text"):
        reading_text = str(reading["text"])
        out.append("<h3>Reading — read this aloud, slowly</h3>")
        out.append('<div class="lv-read"><p lang="%s" dir="auto">%s</p>%s</div>'
                   % (_clean(lang), _clean(reading_text),
                      voice_button(reading_text, lang, name, "reading")))
        if reading.get("gloss"):
            out.append('<p class="note" lang="en"><b>What it says:</b> %s</p>' % _clean(reading["gloss"]))
    if listening.get("script"):
        listening_text = str(listening["script"])
        voice_tag = str(listening.get("voice_tag") or lang)
        out.append("<h3>Listening — one voice, one text</h3>")
        out.append('<p class="note">Use the speaker button to hear this text with a browser voice '
                   'tagged <code>%s</code>; playback starts only after a click. If no matching voice '
                   "is installed, read it aloud yourself — the rhythm is the point.</p>"
                   % _clean(voice_tag))
        script = _clean(listening_text).replace("\n", "<br>")
        out.append('<div class="lv-listen"><p lang="%s" dir="auto">%s</p>%s</div>'
                   % (_clean(lang), script,
                      voice_button(listening_text, lang, name, "listening")))
        if listening.get("gloss"):
            out.append('<p class="note" lang="en"><b>What it says:</b> %s</p>'
                       % _clean(listening.get("gloss", "")).replace("\n", "<br>"))
    if idioms:
        out.append("<h3>%d idioms and fixed phrases</h3>" % len(idioms))
        rows = []
        for it in idioms:
            target = it.get("t", "")
            voice = voice_button(target, lang, name, "idiom")
            rows.append('<tr><td data-h="Idiom" lang="%s" dir="auto"><b>%s</b>%s</td>'
                        '<td data-h="Word for word">%s</td><td data-h="What it means">%s</td></tr>'
                        % (_clean(lang), _clean(target), voice, _clean(it.get("literal", "")),
                           _clean(it.get("meaning", ""))))
        out.append('<div class="lv-wrap"><table><thead><tr><th>Idiom</th><th>Word for word</th>'
                   "<th>What it means</th></tr></thead><tbody>" + "".join(rows) + "</tbody></table></div>")
    if mistakes:
        out.append("<h3>The %d mistakes this level makes</h3>" % len(mistakes))
        items = []
        for m in mistakes:
            items.extend(mistake_row(m))
        out.append('<ul class="lv-mistakes">%s</ul>' % "".join(items))
    if task.get("instructions"):
        out.append("<h3>Your task</h3>")
        out.append("<p><b>%s</b> %s</p>" % (_clean(task.get("title", "Task")), _clean(task["instructions"])))
    return "".join(out)


def drills_for(lesson, name):
    """Two asks per word — recognition and production. Re-ordering, not authoring."""
    out = []
    for v in (lesson.get("vocab") or []):
        out.append(("What does “%s” mean?" % v.get("t", ""), v.get("en", "")))
        if v.get("r"):
            out.append(("How do you say “%s” in %s?" % (v.get("en", ""), name),
                        "%s — say it “%s”" % (v.get("t", ""), v.get("r", ""))))
        else:
            out.append(("How do you say “%s” in %s?" % (v.get("en", ""), name), v.get("t", "")))
    return out


def drill_table(rows):
    body = "".join('<tr><td data-h="Ask">%s</td><td data-h="Answer" dir="auto">%s</td></tr>'
                   % (_clean(q), _clean(a)) for q, a in rows)
    return ('<div class="lv-wrap"><table><thead><tr><th>Ask</th><th>Answer</th></tr></thead>'
            "<tbody>" + body + "</tbody></table></div>")


def lessons_of(data):
    return [l for u in ((data or {}).get("level") or {}).get("units") or []
            for l in (u.get("lessons") or [])]


def counts_of(data, code, name):
    lessons = lessons_of(data)
    lv = (data or {}).get("level") or {}
    test_obj = lv.get("test") or (data or {}).get("test") or {}
    items = test_obj.get("items") if isinstance(test_obj, dict) else []
    return {
        "units": len(lv.get("units") or []),
        "lessons": len(lessons),
        "vocab": sum(len(l.get("vocab") or []) for l in lessons),
        "practice": sum(len(l.get("practice") or []) for l in lessons),
        "quiz": sum(len(l.get("quiz") or []) for l in lessons),
        "drills": sum(len(drills_for(l, name)) for l in lessons),
        "test": len(items or []),
    }


def is_publishable(data, code="", level=""):
    """Indexable only when authored content passes the publication audit.

    A structurally full JSON file is not enough. Earlier generators produced
    sentence fragments labelled as vocabulary meanings and repeated one model
    answer across nominally different question types. Those files remain useful
    research evidence, but must never become public lessons.
    """
    if not data or not isinstance(data, dict):
        return False
    if (data.get("content_status") or "").upper() in ("INCOMPLETE", "RESEARCH_REQUIRED"):
        return False
    if data.get("indexable") is False:
        return False
    blob = json.dumps(data, ensure_ascii=False)
    public_bugs = (
        r"(?:language_word(?:_\d+)?|\bword_\d+\b|\blesson_\d+\b|\broman_\d+\b|translation pending|theme related word)",
        r"\bControl .{0,180}?level-appropriate",
        r"discourse segment(?:\s+\d+)?\s+in",
        r"analyse or produce .{0,240}?model",
        r"suriin o buuin ang modelo",
    )
    if any(re.search(pattern, blob, re.I | re.S) for pattern in public_bugs):
        return False
    if code and level:
        # data/courses/index.json is the release manifest. The quality audit
        # removes blocked levels from it; builders and the player must honour
        # that decision rather than rediscovering files on disk.
        courses, _ = catalogue()
        row = next((c for c in courses if c.get("code") == code), None)
        if not row or level not in (row.get("levels") or {}):
            return False
    if not lessons_of(data):
        return False
    return True


def unpublished_page(code, course, level):
    """noindex holder for a URL that used to ship placeholder lessons."""
    name = course["name"]
    ext = level in EXTRA_LEVELS
    title = "%s %s — not published" % (name, level)
    desc = ("%s %s is not published. EkGuru does not index placeholder or empty extra levels."
            % (name, level))
    why = ("A3, B3 and C3–C5 are optional EkGuru extension tracks, not CEFR levels. "
           "This one has no authored lessons yet."
           if ext else
           "This language’s CEFR course is not authored yet. Empty units are not a course.")
    body = (
        '<div class="lv-main">'
        '<h1 id="lv-h1">%s %s is not published</h1>'
        '<p class="lv-lede">This address is kept so an old link does not look like a real lesson. '
        "There is no vocabulary, no dialogue and no test here.</p>"
        '<div class="note"><b>Why this page is empty.</b> %s '
        'See <a href="/how-levels-work/">how levels work</a>.</div>'
        '<p><a href="/languages/%s/level/">Back to the %s ladder</a></p>'
        "</div>"
        % (_clean(name), level, why, code, _clean(name))
    )
    url = "languages/%s/level/%s/" % (code, level.lower())
    crumb = ('<a href="/">EkGuru</a> › <a href="/languages/">Languages</a> › '
             "%s › %s" % (_clean(name), level))
    return title, desc, url, crumb, body


# ---------------------------------------------------------------------------
# the level page
# ---------------------------------------------------------------------------

def level_page(code, course, level, data, rungmap, figs, levels):
    name = course["name"]
    lv = (data or {}).get("level") or {}
    units = lv.get("units") or []
    if not units:
        return None, "no units"

    n = counts_of(data, code, name)
    questions = n["practice"] + n["quiz"] + n["drills"] + n["test"]
    rung = rungmap.get(LEVEL_RUNG.get(level, level.lower())) if level in CEFR_LEVELS else None
    targets = lang_targets(code)
    test_bit = (", including a %d-item level test" % n["test"]) if n["test"] else ""

    lv_title = _level_title(lv, name, level)
    title = _seo_title(name, level, lv_title)
    desc = ("%s at level %s (%s): %d lessons in %d units, %d words with romanisation, "
            "%d questions with answers%s — free, in your browser."
            % (name, level, LEVEL_NAMES.get(level, level), n["lessons"], n["units"],
               n["vocab"], questions, test_bit))

    body = ['<div class="lv-main">']
    body.append('<h1 id="lv-h1">%s %s — %s</h1>'
                % (_clean(name), level, _clean(lv_title)))
    if code == "hi":
        body.append('<p class="lv-lede">%d इकाइयाँ · %d पाठ · %d शब्द · %d प्रश्न</p>'
                    % (n["units"], n["lessons"], n["vocab"], questions))
        if level in EXTRA_LEVELS:
            body.append('<p class="note">%s: अतिरिक्त EkGuru अभ्यास, CEFR स्तर नहीं।</p>' % level)
        body.append('<p><a href="/learn/hindi/#hh-levels">← हिंदी पाठ्यक्रम · Course</a></p>')
    else:
        body.append(
            '<p class="lv-lede">The whole %s %s level as one readable page: %d units, %d lessons, '
            "%d words, %d questions with every answer shown%s. "
            "Nothing here is behind JavaScript, and nothing needs an account.</p>"
            % (name, level, n["units"], n["lessons"], n["vocab"], questions,
               (", a worksheet and a %d-item level test" % n["test"]) if n["test"] else ""))
        if level in EXTRA_LEVELS:
            body.append('<div class="note"><b>Not a CEFR level.</b> %s is an optional EkGuru extension '
                        "track, published only because these lessons were authored. Examiners use A1–C2 "
                        "(and the half-steps A1+ to C1+). This page is open to read and linked from the "
                        "ladder, but it is not submitted to search engines. See "
                        '<a href="/how-levels-work/">how levels work</a>.</div>' % level)
        if rung:
            body.append('<div class="note"><b>Who this level is for.</b> %s is one of the six CEFR '
                        "levels and the %s rung on this site’s ladder: the learner in the picture is "
                        "%s, because on this site age is the rung — the same learner grows up the "
                        "ladder as the language grows. By the end of it you can %s.</div>"
                        % (level, _clean(rung.get("label", level)), _clean(rung.get("who", "a learner")),
                           _clean(rung.get("can", "hold a simple conversation")).rstrip(".")))
        body.append(figure_html(code, LEVEL_RUNG.get(level, level.lower()), figs, rung=rung,
                                tail="The same figure is on the course hub and in "
                                     "<a href=\"/how-levels-work/\">how the eleven rungs work</a>."))
        body.append(rail(code, levels, level))


    goals = lv.get("goals") or []
    if goals:
        body.append("<h2>What you can do when %s is finished</h2><ul>%s</ul>"
                    % (level, "".join("<li>%s</li>" % _clean(g) for g in goals)))

    body.append("<h2>%s, unit by unit</h2>" % level)
    for u in units:
        body.append("<h3>%s</h3>" % _clean(u.get("title", u.get("id", ""))))
        for l in (u.get("lessons") or []):
            body.append('<h4 id="%s">%s</h4>'
                        % (_clean(l.get("id", "")).lower(), _clean(l.get("title", ""))))
            if l.get("learn"):
                body.append("<p>%s</p>" % _clean(l["learn"]))
            body.append(vocab_table(l.get("vocab"), code, name))
            body.append(grammar_box(l.get("grammar"), code, name))
            if l.get("dialogue"):
                body.append("<p><b>संवाद · Dialogue</b></p>" if code == "hi" else "<p><b>Dialogue.</b> Read it aloud twice — once for each speaker.</p>")
                body.append(dialogue_table(l["dialogue"], code, name))
            prac = l.get("practice") or []
            if prac:
                body.append(("<p><b>अभ्यास · Practice (%d)</b></p>" if code == "hi" else "<p><b>Practice (%d).</b> Answer first, then open the answer.</p>") % len(prac))
                # What the lesson's exercises test. Every exercise in a level
                # repeats the same focus clause inside skill_target
                # ("Italian gender/agreement, verb conjugation, pronunciation,
                # and formal versus informal register"), so joining the whole
                # strings printed that one clause once per exercise — 84
                # identical sentences and about 840 words on the Italian B1
                # page alone, roughly a tenth of a page a reviewer reads as
                # templated. The exercise KIND is what differs between items,
                # so the kinds are listed and the shared focus is stated once.
                kinds, focus = [], []
                for it in prac:
                    t = (it.get("skill_target") or "").strip()
                    if not t:
                        continue
                    kind, _, tail = t.partition(": ")
                    kind = kind.strip()
                    if name and kind.lower().startswith(name.lower() + " "):
                        kind = kind[len(name) + 1:].strip()   # "Italian multiple choice" -> "multiple choice"
                    if kind and kind not in kinds:
                        kinds.append(kind)
                    tail = tail.strip()
                    if tail and tail not in focus:
                        focus.append(tail)
                if kinds and code != 'hi':
                    if len(focus) == 1:
                        note = ("%s. Every exercise works on %s."
                                % (", ".join(kinds), focus[0]))
                    elif focus:
                        note = ("%s. Between them they work on %s."
                                % (", ".join(kinds), " ".join(focus)))
                    else:
                        note = ", ".join(kinds) + "."
                    body.append('<p class="note"><b>What this %s practice tests.</b> %s</p>'
                                % (_clean(name), _clean(note)))
                body.append('<ol class="prac">%s</ol>'
                            % "".join(practice_item(i, k) for k, i in enumerate(prac)))
            quiz = l.get("quiz") or []
            if quiz:
                body.append("<p><b>Quick check (%d).</b></p>" % len(quiz))
                body.append('<ol class="quiz">%s</ol>' % "".join(quiz_item(i) for i in quiz))
            body.append(worksheet_block(l.get("worksheet")))
            srs = l.get("srs_candidates") or []
            if srs:
                body.append('<p class="note"><b>Review list.</b> %s</p>'
                            % _clean(" · ".join(srs)))

    body.append("<h2>Recall drills — %d more questions from the %s words</h2>"
                % (n["drills"], level))
    unit_titles = [_clean(u.get("title", "")) for u in units if u.get("title")]
    span = ((" — the words of “%s” through “%s”" % (unit_titles[0], unit_titles[-1]))
            if len(unit_titles) > 1 else
            (" — the words of “%s”" % unit_titles[0]) if unit_titles else "")
    body.append('<p class="note">These %d drills are generated from the %s %s vocabulary '
                "list%s, in both directions: recognition (word → meaning) and production "
                "(meaning → word). They re-ask what the course data already contains; no answer "
                "here was written by a machine, and a generated drill is practice, never a "
                "lesson.</p>" % (n["drills"], _clean(name), level, span))
    for u in units:
        rows = []
        for l in (u.get("lessons") or []):
            rows += drills_for(l, name)
        if rows:
            body.append('<details class="lv-drills"><summary>%s — %d drills</summary>%s</details>'
                        % (_clean(u.get("title", "")), len(rows), drill_table(rows)))

    test = (lv.get("test") or {}).get("items") or []
    if test:
        body.append("<h2>The %s test — %d items</h2>" % (level, len(test)))
        body.append("<p>The %d-item test closes %s %s. Answers are shown; in the course player "
                    "the same test decides whether %s unlocks.</p>"
                    % (len(test), _clean(name), level,
                       ("%s %s" % (_clean(name), levels[levels.index(level) + 1]))
                       if level in levels and levels.index(level) < len(levels) - 1
                       else "the next level"))
        body.append('<ol class="test">%s</ol>' % "".join(practice_item(i, k) for k, i in enumerate(test)))

    body.append(extra_block(lv.get("extra"), name, level, code))

    nxt = NEXT_RUNG.get(level, "")
    nxt_rung = rungmap.get(nxt) if nxt else None
    i = levels.index(level) if level in levels else -1
    nxt_level = levels[i + 1] if 0 <= i < len(levels) - 1 else ""
    if nxt_rung and code != "hi":
        body.append('<h2 id="checkpoint">After %s: the %s checkpoint</h2>'
                    % (level, _clean(nxt_rung["label"])))
        body.append("<p>%s is not a certificate — it is the half-step between %s %s and the "
                    "next level, and it is on this site’s ladder because language schools use it. "
                    "You are at %s when you can %s. Get there by working the recall drills above "
                    "and the review deck until nothing on this page surprises you%s.</p>"
                    % (_clean(nxt_rung["label"]), _clean(name), level, _clean(nxt_rung["label"]),
                       _clean(nxt_rung.get("can", "the level feels easy")).rstrip("."),
                       (", then open the <a href=\"../%s/\">%s pages</a>" % (nxt_level.lower(), nxt_level))
                       if nxt_level else ""))

    cards = []
    if targets["practice"]:
        cards.append('<div class="lv-card"><b>Practice lab</b><span>Quiz, typing, worksheets and '
                     "conversation scenarios for %s.</span><a href=\"%s\">Open the labs</a></div>"
                     % (_clean(name), href_of(targets["practice"])))
    if targets["quiz"]:
        cards.append('<div class="lv-card"><b>Topic quiz</b><span>Multiple-choice questions from '
                     'this course, with explanations.</span><a href="%s">Take the quiz</a></div>'
                     % href_of(targets["quiz"]))
    if targets["review"]:
        cards.append('<div class="lv-card"><b>Review deck</b><span>The core words ticked off until '
                     'they stick.</span><a href="%s">Open the deck</a></div>'
                     % href_of(targets["review"]))
    if targets["course"]:
        cards.append('<div class="lv-card"><b>Course pages</b><span>This language’s own pages — '
                     "alphabet, lessons and starter pack.</span><a href=\"%s\">Open the course</a>"
                     "</div>" % href_of(targets["course"]))
    cards.append('<div class="lv-card"><b>All levels</b><span>The ladder for %s: six levels and '
                 "the half-steps between them.</span><a href=\"../\">See every level</a></div>"
                 % _clean(name))
    cards.append('<div class="lv-card"><b>Play this level</b><span>Keeps score and unlocks the next '
                 'level on this device.</span><a href="/courses/#/%s/%s">Open the player</a></div>'
                 % (code, level.lower()))
    if code == "hi":
        sequence = ["A1", "A2", "B1", "B2", "C1", "C2"]
        links = '<nav class="lv-sequence" aria-label="Hindi course sequence"><a href="/learn/hindi/#hh-levels">← Hindi course</a>'
        if level in sequence[:-1]:
            following = sequence[sequence.index(level) + 1]
            links += ' · <a href="../%s/">Next · %s →</a>' % (following.lower(), following)
        elif level == "C2":
            links += ' · <a href="/learn/hindi/#hh-graded">Optional advanced practice →</a>'
        body.append(links + "</nav>")
    if code == "hi":
        body.append('<h2>अभ्यास · Practice</h2><div class="lv-cards">')
        for key, label in (("practice", "अभ्यास · Practice"), ("quiz", "प्रश्नोत्तरी · Quiz"), ("review", "दोहराव · Review")):
            if targets[key]:
                body.append('<div class="lv-card"><a href="%s">%s</a></div>' % (href_of(targets[key]), label))
        body.append('<div class="lv-card"><a href="/courses/#/hi/%s">Interactive lesson player</a></div></div>' % level.lower())
    else:
        body.append("<h2>Keep going</h2>")
        body.append('<div class="lv-cards">%s</div>' % "".join(cards))

    body.append("</div>")

    parent = href_of(targets["course"]) or "/languages/"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "Course", "@id": "%s/languages/%s/level/%s/#course" % (BASE, code, level.lower()),
         "name": title, "description": desc,
         "url": "%s/languages/%s/level/%s/" % (BASE, code, level.lower()),
         "inLanguage": code, "educationalLevel": level, "isAccessibleForFree": True,
         "provider": {"@type": "Organization", "name": "EkGuru", "url": BASE + "/"},
         "teaches": [g for g in goals][:6]},
        {"@type": "BreadcrumbList", "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": "EkGuru", "item": BASE + "/"},
            {"@type": "ListItem", "position": 2, "name": name, "item": BASE + parent},
            {"@type": "ListItem", "position": 3, "name": "%s levels" % name,
             "item": "%s/languages/%s/level/" % (BASE, code)},
            {"@type": "ListItem", "position": 4, "name": "%s %s" % (name, level),
             "item": "%s/languages/%s/level/%s/" % (BASE, code, level.lower())},
        ]},
    ]}
    body.append('<script type="application/ld+json">%s</script>'
                % json.dumps(ld, ensure_ascii=False, separators=(",", ":")))

    url = "languages/%s/level/%s/" % (code, level.lower())
    crumb = ('<a href="/">EkGuru</a> › <a href="/languages/">Languages</a> › '
             '<a href="%s">%s</a> › <a href="/languages/%s/level/">Levels</a> › %s'
             % (parent, _clean(name), code, level))
    return (title, desc, url, crumb, "".join(body)), None


# ---------------------------------------------------------------------------
# the ladder page for one language
# ---------------------------------------------------------------------------

def ladder_page(code, course, levels, loaded, rungmap, figs):
    name = course["name"]
    targets = lang_targets(code)
    if not levels:
        # Keep the historical URL useful without representing an empty shell as
        # an A1–C2 course. compose(..., index=False) adds noindex at the caller.
        title = "%s course — not published" % name
        desc = ("The %s course is still in research and editorial review. No lesson "
                "level is currently published." % name)
        url = "languages/%s/level/" % code
        parent = href_of(targets["course"]) or "/languages/"
        crumb = ('<a href="/">EkGuru</a> › <a href="/languages/">Languages</a> › '
                 "%s › Course status" % _clean(name))
        body = (
            '<div class="lv-main"><h1 id="lv-h1">%s course is not published</h1>'
            '<p class="lv-lede">This language remains in research and editorial review. '
            'EkGuru has not published an A1, A2, B1, B2, C1 or C2 course for it.</p>'
            '<div class="note"><b>No empty course claim.</b> Source files may remain in the '
            'internal research inventory, but they are excluded from search, sitemaps and the '
            'course player until their vocabulary, dialogues, questions and answer keys pass '
            'the publication gate.</div><p><a href="%s">Back to available language resources</a>'
            '</p></div>' % (_clean(name), parent)
        )
        return title, desc, url, crumb, body

    body = ['<div class="lv-main">']
    available_label = " to ".join((levels[0], levels[-1])) if len(levels) > 1 else levels[0]
    body.append('<h1 id="lv-h1">%s levels — %s available</h1>'
                % (_clean(name), _clean(available_label)))
    if set(CEFR_LEVELS).issubset(set(levels)):
        body.append('<p class="lv-lede">All six CEFR levels (A1–C2) are available for %s. '
                    "Extra tracks appear only when separately authored and are labelled as "
                    "EkGuru tracks, not CEFR levels.</p>" % _clean(name))
    else:
        body.append('<p class="lv-lede"><b>%s available.</b> This is a partial %s course, not an '
                    "A1–C2-complete course. Missing or blocked levels stay unpublished until "
                    "their lessons and tests pass the content gate.</p>"
                    % (_clean(", ".join(levels)), _clean(name)))

    total = dict(lessons=0, vocab=0, questions=0)
    cards = []
    published = []
    for lv, data in zip(levels, loaded):
        if data is None or not is_publishable(data, code, lv):
            continue
        published.append(lv)
        n = counts_of(data, code, name)
        total["lessons"] += n["lessons"]
        total["vocab"] += n["vocab"]
        total["questions"] += n["practice"] + n["quiz"] + n["drills"] + n["test"]
        cards.append(
            '<div class="lv-card"><b><a href="%s/">%s · %s</a></b>'
            "<span>%s</span><span>%d lessons · %d words · %d questions</span></div>"
            % (lv.lower(), lv, _clean(_level_title(data.get("level") or {}, name, lv)),
               _clean((rungmap.get(LEVEL_RUNG.get(lv, "")) or {}).get("can", "")),
               n["lessons"], n["vocab"], n["practice"] + n["quiz"] + n["test"]))
    body.append('<p class="note"><b>The whole %s course, counted.</b> %d lessons, %d words with '
                "romanisation and %d questions with answers across %s — every one of them readable "
                "on the level pages below.</p>"
                % (_clean(name), total["lessons"], total["vocab"], total["questions"],
                   _clean(", ".join(published)) if published else "no published level yet"))

    body.append("<h2>Published levels</h2>")
    body.append('<div class="lv-cards">%s</div>' % "".join(cards))

    body.append("<h2>The eleven rungs, in pictures</h2>")
    body.append("<p>CEFR has six levels. The %s ladder on this site also names the half-step after each of the "
                "first five — A1+, A2+, B1+, B2+, C1+ — because that is the honest label for the "
                "learner who has finished the lessons but is not yet ready for the next level. "
                "A3, B3 and C3–C5, when they appear on a course, are optional EkGuru extension "
                "tracks, not CEFR rungs, and they are published only with authored lessons. "
                "A page that prints empty extra levels as if an examiner set them is a page an "
                "examiner stops trusting. <a href=\"/how-levels-work/\">The full explanation is here.</a></p>"
                % _clean(name))
    cells = []
    for rid, r in rungmap.items():
        fig = figs.get("%s-%s" % (code, rid))
        if not fig:
            continue
        cells.append('<figure><img src="/%s" width="320" height="200" loading="lazy" '
                     'decoding="async" alt="%s"><figcaption><b>%s</b> %s · age %s</figcaption>'
                     "</figure>"
                     % (fig["path"], _clean(fig.get("alt", "")), _clean(r.get("label", rid)),
                        _clean(r.get("who", "")), fig.get("age", "")))
    if cells:
        body.append('<div class="lv-grid">%s</div>' % "".join(cells))

    cards = ['<div class="lv-card"><b>Not sure of your level?</b><span>Five questions, then a '
             'starting point.</span><a href="/start/">Find my level</a></div>']
    if targets["practice"]:
        cards.append('<div class="lv-card"><b>Practice lab</b><span>Quiz, typing, worksheets, '
                     'conversation.</span><a href="%s">Open the labs</a></div>'
                     % href_of(targets["practice"]))
    if targets["course"]:
        cards.append('<div class="lv-card"><b>Course pages</b><span>Alphabet, lessons and the '
                     "course home for %s.</span><a href=\"%s\">Open the course</a></div>"
                     % (_clean(name), href_of(targets["course"])))
    cards.append('<div class="lv-card"><b>Course player</b><span>Progress, scoring, unlocking — '
                 'kept on your own device.</span><a href="/courses/#/%s/a1">Open the player</a>'
                 "</div>" % code)
    cards.append('<div class="lv-card"><b>Levels across the site</b><span>How the ladder works, '
                 'and what every rung means.</span><a href="/how-levels-work/">The ladder</a>'
                 "</div>")
    body.append("<h2>Where to start</h2>")
    body.append('<div class="lv-cards">%s</div>' % "".join(cards))

    body.append("</div>")

    complete = set(CEFR_LEVELS).issubset(set(levels))
    level_label = "A1 to C2" if complete else ", ".join(levels) + " available"
    ld = {"@context": "https://schema.org", "@graph": [
        {"@type": "CollectionPage", "@id": "%s/languages/%s/level/#page" % (BASE, code),
         "name": "%s levels — %s" % (name, level_label),
         "description": "%s: %d lessons, %d words and %d questions with answers across %s."
                        % (name, total["lessons"], total["vocab"], total["questions"], level_label),
         "url": "%s/languages/%s/level/" % (BASE, code), "inLanguage": "en"},
        {"@type": "ItemList", "itemListElement": [
            {"@type": "ListItem", "position": i + 1, "name": "%s %s" % (name, lv),
             "url": "%s/languages/%s/level/%s/" % (BASE, code, lv.lower())}
            for i, lv in enumerate(levels)]},
    ]}
    body.append('<script type="application/ld+json">%s</script>'
                % json.dumps(ld, ensure_ascii=False, separators=(",", ":")))

    title = "%s levels — %s" % (name, level_label)
    desc = ("%s has %s: %d lessons, %d words with romanisation and %d questions with answers."
            % (name, level_label, total["lessons"], total["vocab"], total["questions"]))
    url = "languages/%s/level/" % code
    crumb = ('<a href="/">EkGuru</a> › <a href="/languages/">Languages</a> › '
             '<a href="%s">%s</a> › Levels'
             % (href_of(targets["course"]) or "/languages/", _clean(name)))
    return title, desc, url, crumb, "".join(body)


# ---------------------------------------------------------------------------
# the rail on the parent hub
# ---------------------------------------------------------------------------

def annotated_course_copy(text, code, language_name):
    """Return tagged title copy and standalone controls for target-script runs."""
    text = str(text or "")
    pattern = _lang_course.target_script_pattern(language_name)
    if not pattern:
        return _clean(text), ""
    parts, controls, cursor = [], [], 0
    for match in pattern.finditer(text):
        parts.append(_clean(text[cursor:match.start()]))
        foreign = _lang_course.explicit_foreign_voice(
            text, match.start(), match.end(), language_name)
        lang, spoken_name = foreign if foreign else (code, language_name)
        parts.append(_lang_course._tagged_language_text(match.group(0), lang))
        controls.append(_lang_course.speaker_button(match.group(0), lang, spoken_name))
        cursor = match.end()
    parts.append(_clean(text[cursor:]))
    return "".join(parts), "".join(controls)


def rail_block(code, course, levels, loaded):
    if code == 'hi':
        # Hindi's primary course sequence is already rendered by build-hindi-hub.py.
        return RAIL_START + '\n' + RAIL_END + '\n'
    rows = []
    for lv, data in zip(levels, loaded):
        if not is_publishable(data, code, lv):
            continue
        n = counts_of(data, code, course["name"])
        level_title = _level_title((data or {}).get("level") or {}, course.get("name", code), lv)
        marked_title, controls = annotated_course_copy(
            level_title, code, course.get("name", code))
        tag = " · EkGuru extension, not CEFR" if lv in EXTRA_LEVELS else ""
        rows.append('<li><a href="/languages/%s/level/%s/"><b>%s</b> %s'
                    "<span>%d lessons · %d questions%s</span></a>%s</li>"
                    % (code, lv.lower(), lv, marked_title,
                       n["lessons"], n["practice"] + n["quiz"] + n["test"], tag, controls))
    return (RAIL_START + "\n"
            '<section class="lv-levels" aria-labelledby="lv-levels-h">\n'
            '<h2 id="lv-levels-h">This course, level by level, in plain HTML</h2>\n'
            "<p>The player above keeps your progress; these pages keep the content. Each published "
            "level of the %s course — its lessons, vocabulary, grammar, dialogues, practice questions, "
            "quiz, worksheet and level test, with all the answers — is also a page you can read "
            "without JavaScript, print, or link to. Unpublished levels are not presented as complete. "
            '<a href="/languages/%s/level/">The %s ladder in full →</a></p>\n'
            '<ul class="lv-level-list">%s</ul>\n'
            "</section>\n" % (_clean(course["name"]), code, _clean(course["name"]), "".join(rows))
            + RAIL_END + "\n")


RAIL_STYLE = """
.lv-level-list{list-style:none;padding:0;margin:14px 0 0;display:grid;
  grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px}
.lv-level-list li{margin:0}
.lv-level-list a{display:block;border:1px solid var(--line);border-radius:12px;
  padding:12px 14px;text-decoration:none;background:#fff}
.lv-level-list a b{display:block;font-size:1rem}
.lv-level-list a span{display:block;color:var(--muted);font-size:.85rem;margin-top:3px}
.lv-levels{margin:26px 0 0}
"""


def splice_rail(path, block, check):
    """Put the rail into the hub, between markers this tool owns."""
    if not os.path.exists(path):
        return "missing"
    with open(path, encoding="utf-8") as f:
        html = f.read()
    if RAIL_START in html and RAIL_END in html:
        start = html.index(RAIL_START)
        end = html.index(RAIL_END) + len(RAIL_END)
        out = html[:start] + block.rstrip("\n") + html[end:]
    else:
        # A fresh hub: the block goes in before the level-visuals strip (written
        # by tools/build-visuals.py, which owns the end of <main>).
        for anchor in ("<!-- ekguru:level-visuals:start -->", "</main>"):
            if anchor in html:
                out = html.replace(anchor, block + anchor, 1)
                break
        else:
            return "no anchor"
    # The rail's CSS lives in css/experience.css (shared); it is not copied into
    # each hub. A per-page copy is page-only CSS to the one-design test.
    if out == html:
        return "ok"
    if check:
        print("STALE: %s needs tools/build-course-levels.py" % path)
        return "stale"
    with open(path, "w", encoding="utf-8") as f:
        f.write(out)
    return "wrote"


# ---------------------------------------------------------------------------
# the sitemap
# ---------------------------------------------------------------------------

def update_sitemap(urls, check):
    stamp = time.strftime("%Y-%m-%d", time.gmtime())
    body = "\n".join('  <url>\n    <loc>%s</loc>\n    <lastmod>%s</lastmod>\n'
                     "    <changefreq>monthly</changefreq>\n    <priority>0.7</priority>\n  </url>"
                     % (u, stamp) for u in urls)
    xml = ('<?xml version="1.0" encoding="UTF-8"?>\n'
           '<!-- Generated by tools/build-course-levels.py — do not hand-edit. -->\n'
           '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + body + "\n</urlset>\n")
    old = open(SITEMAP, encoding="utf-8").read() if os.path.exists(SITEMAP) else ""
    stale = []
    # lastmod is today's date, so a byte compare would call the sitemap stale
    # on every day after the build (and a rebuild would re-date every URL,
    # which is the mass-lastmod pattern search engines learn to ignore). The
    # sitemap is stale when its URL set changed, not when a day passed.
    undated = lambda s: re.sub(r"<lastmod>[^<]*</lastmod>", "<lastmod/>", s)
    if undated(old) != undated(xml):
        if check:
            stale.append(SITEMAP)
            print("STALE: %s needs tools/build-course-levels.py" % SITEMAP)
        else:
            with open(SITEMAP, "w", encoding="utf-8") as f:
                f.write(xml)
            print("sitemap: %s (%d URLs)" % (SITEMAP, len(urls)))
    with open(INDEX, encoding="utf-8") as f:
        idx = f.read()
    if "<loc>%s/%s</loc>" % (BASE, SITEMAP) not in idx:
        entry = ("  <sitemap>\n    <loc>%s/%s</loc>\n    <lastmod>%s</lastmod>\n"
                 "  </sitemap>\n" % (BASE, SITEMAP, stamp))
        if check:
            print("STALE: %s is missing %s" % (INDEX, SITEMAP))
            stale.append(INDEX)
        else:
            with open(INDEX, "w", encoding="utf-8") as f:
                f.write(idx.replace("</sitemapindex>", entry + "</sitemapindex>", 1))
            print("sitemap: %s declared in %s" % (SITEMAP, INDEX))
    return stale


# ---------------------------------------------------------------------------
# main
# ---------------------------------------------------------------------------

def main():
    check = "--check" in sys.argv
    only = sys.argv[sys.argv.index("--lang") + 1] if "--lang" in sys.argv else ""

    courses, _catalogue_levels = catalogue()
    levels = ALL_BUILD_LEVELS
    rungmap, figs = rungs(), figures()
    if not courses or not rungmap:
        raise SystemExit("ERROR: catalogue or level ladder unreadable")

    pages, stale, rails, problems = 0, [], {"wrote": 0, "ok": 0}, []
    site_urls = []

    for course in courses:
        code = course["code"]
        if only and code != only:
            continue
        phase = course.get("phase") or "phase-1"
        loaded = [level_data(code, phase, lv) for lv in levels]
        pub_levels = [lv for lv, data in zip(levels, loaded) if is_publishable(data, code, lv)]
        pub_loaded = [data for lv, data in zip(levels, loaded) if is_publishable(data, code, lv)]
        ladder_index = bool(pub_levels)
        title, desc, url, crumb, body = ladder_page(
            code, course, pub_levels, pub_loaded, rungmap, figs)
        pages += emit("languages/%s/level/index.html" % code,
                      compose("../../../", title, desc, url, crumb, body, index=ladder_index),
                      check, stale)
        if ladder_index:
            site_urls.append("%s/%s" % (BASE, url))

        for lv, data in zip(levels, loaded):
            if is_publishable(data, code, lv):
                made, why = level_page(code, course, lv, data, rungmap, figs,
                                       pub_levels or list(CEFR_LEVELS))
                if made is None:
                    title, desc, url, crumb, body = unpublished_page(code, course, lv)
                    pages += emit("languages/%s/level/%s/index.html" % (code, lv.lower()),
                                  compose("../../../../", title, desc, url, crumb, body, index=False),
                                  check, stale)
                    continue
                title, desc, url, crumb, body = made
                # Extension rungs (A3/B3/C3–C5) are published — linked from the
                # ladder, the hub rail and the player — but stay noindex and out
                # of the sitemap: tools/ultra/contract.py freezes every page's
                # original index/noindex state until the owner lifts it. Flipping
                # `index=` here is an owner decision, not a build decision.
                search_ok = lv in CEFR_LEVELS
                pages += emit("languages/%s/level/%s/index.html" % (code, lv.lower()),
                              compose("../../../../", title, desc, url, crumb, body, index=search_ok),
                              check, stale)
                if search_ok:
                    site_urls.append("%s/%s" % (BASE, url))
            else:
                title, desc, url, crumb, body = unpublished_page(code, course, lv)
                pages += emit("languages/%s/level/%s/index.html" % (code, lv.lower()),
                              compose("../../../../", title, desc, url, crumb, body, index=False),
                              check, stale)

        # The hub rail mirrors the release manifest: CEFR levels plus any
        # published extension rung (A3/B3/C3–C5), so the hub and
        # data/courses/index.json never disagree about what is public.
        hub_levels = list(pub_levels)
        hub_loaded = [level_data(code, phase, lv) for lv in hub_levels]
        hub = hub_for(code)
        if hub:
            r = splice_rail(hub, rail_block(code, course, hub_levels, hub_loaded), check)
            if r in ("wrote", "ok"):
                rails[r] += 1
            elif r == "stale":
                stale.append(hub)
            else:
                problems.append("%s: hub %s" % (code, r))
        # else: no hub page exists for this language yet. The /courses/
        # catalogue links its level pages, so nothing is orphaned.

    # Only a full run may rewrite the sitemap: a --lang run would otherwise
    # declare one language's pages and drop the other 38 from the file.
    if not only:
        stale += update_sitemap(sorted(site_urls), check)

    for p in problems:
        print("problem: %s" % p)
    print("levels: %d page(s) written · rails %d written / %d current · %d stale"
          % (pages, rails["wrote"], rails["ok"], len(set(stale))))
    if problems:
        return 1
    return 1 if (check and stale) else 0


if __name__ == "__main__":
    sys.exit(main())
