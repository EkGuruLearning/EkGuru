#!/usr/bin/env python3
"""Build the original Hindi tutor guide and the worksheet print view.

The same worksheet source is rendered on the hub by build-hindi-pages.py and
here for printing. No network service, login, or JavaScript is needed to print.
"""
from pathlib import Path
from html import escape
import importlib.util
import sys

from lib.hindi_resources import worksheet_content, hindi_spans

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('ultra', ROOT / 'tools/apply-ultra.py')
ultra = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ultra)
ads_spec = importlib.util.spec_from_file_location('ads', ROOT / 'tools/inject-ads.py')
ads = importlib.util.module_from_spec(ads_spec)
ads_spec.loader.exec_module(ads)
metadata = ultra.load('data/editorial/page-metadata.json', {'pages': {}})['pages']

TUTOR = '''<h1>Hindi teaching resources: a beginner lesson plan</h1>
<p>Use this original EkGuru lesson outline for a one-to-one Hindi class at home or online. It can be adapted for a Preply lesson or another platform; it is independent material, not official Preply content, affiliation or endorsement. Check the platform’s current rules before sharing materials.</p>
<p><strong>Editorial note:</strong> This guide is a draft and has not been independently reviewed by a native speaker. Adapt to the learner and <a href="/review/">suggest corrections</a>.</p>
<nav aria-label="On this page"><a href="#lesson">30-minute lesson</a> · <a href="#read-aloud">Read-aloud</a> · <a href="#pronunciation">Pronunciation</a> · <a href="#checklist">Checklist</a> · <a href="#homework">Homework and answers</a></nav>
<h2 id="lesson">A 30-minute Hindi lesson: greetings and first words</h2>
<p><strong>Goal:</strong> The learner can recognise नमस्ते (namaste, hello), माँ (mā̃, mother), आम (ām, mango) and पानी (pānī, water), and use नमस्ते in a greeting. Materials: this page, paper, pencil and, optionally, the free photo book. The Roman guide is approximate; listen to a fluent speaker when possible.</p>
<table><thead><tr><th scope="col">Time</th><th scope="col">Teacher action</th><th scope="col">Learner action</th></tr></thead><tbody>
<tr><td>0–3 min</td><td>Greet with नमस्ते; explain that it is a greeting.</td><td>Reply or wave; listen before speaking if preferred.</td></tr>
<tr><td>3–8 min</td><td>Show or point to familiar pictures or objects for माँ, आम and पानी. Give each English meaning.</td><td>Point to the named item or say the word. Use a substitute family word if appropriate.</td></tr>
<tr><td>8–14 min</td><td>Say each word slowly, pause, then model it naturally. Invite repetition without pressure.</td><td>Listen, repeat or indicate which word was heard.</td></tr>
<tr><td>14–20 min</td><td>Display the written words; point to the print as you say them. For a reader ready for script, find आ in आम.</td><td>Match a word to its object or picture; trace आ if ready.</td></tr>
<tr><td>20–26 min</td><td>Play a three-word matching game: say पानी, आम or माँ and ask the learner to identify it.</td><td>Point, draw, say or write an answer; switch roles if useful.</td></tr>
<tr><td>26–30 min</td><td>Review each meaning and say नमस्ते together. Note one word to revisit and explain optional homework.</td><td>Choose a favourite word and share it in a comfortable way.</td></tr>
</tbody></table>
<p>With very young children use shorter playful sessions rather than expecting a 30-minute seated lesson. An adult should supervise children’s online classes and communication.</p>
<h2 id="read-aloud">Picture-book read-aloud routine</h2>
<ol><li>Open the <a href="/books/#free-hindi-book">free My First Hindi Photo Book</a>, designed for babies aged 0–12 months, and choose a familiar picture.</li><li>Point and say the Hindi word. Use the book’s Roman pronunciation guide and English meaning to support the adult reader.</li><li>Pause for a look, gesture or sound. Repeat the word naturally, then stop or change activity when the child loses interest.</li></ol>
<h2 id="pronunciation">Pronunciation notes</h2>
<ul><li>आ is a long ā sound; compare the short inherent vowel in म (ma) with मा (mā). Roman letters are only an aid, not an exact pronunciation system.</li><li>Hindi consonants such as क and ख differ in aspiration: ख has a stronger puff of air. Model the contrast without forcing the learner to master it in one lesson.</li><li>In कि, the ि sign appears before क but is pronounced after it: ki. The full word पानी is pā-nī.</li><li>For माँ (mā̃), the tilde indicates nasalisation; imitate a fluent speaker where possible. Family terms and pronunciation can vary.</li></ul>
<h2 id="checklist">Before and after class checklist</h2>
<ul><li>Ask the learner’s goal, prior knowledge and preferred pace; use age-appropriate activities.</li><li>Prepare pictures or objects and decide whether speaking, listening or script is the priority.</li><li>Use the learner’s responses to adjust; do not treat a correct match as proof of fluency.</li><li>Agree on one small practice task and a time to review it. Share no child’s personal details in public materials.</li></ul>
<h2 id="homework">Short homework and answers</h2>
<p>Ask the learner to try these without looking at the answers, then revisit them together.</p>
<ol><li>Which greeting did we practise?</li><li>What does पानी mean?</li><li>Which word means mango: आम or माँ?</li><li>Write or point to आ in आम.</li></ol>
<details><summary>Show homework answers</summary><ol><li>नमस्ते (namaste, hello).</li><li>Water.</li><li>आम (ām).</li><li>आ is the first character of आम.</li></ol></details>
<h2>More independent Hindi teaching notes</h2>
<p><a href="/learn/hindi/practice/worksheets/#original-worksheets">First words, swar, vyanjan and matra worksheets with answers</a> · <a href="/learn/hindi/">Hindi learning hub</a> · <a href="/ask/is-italki-or-preply-better-for-hindi/#teaching-notes">Notes for online Hindi tutoring</a> · <a href="/materials/">More free materials</a>.</p>'''


def page(title, description, path, body, noindex=False):
    canonical = 'https://ekguru.shop/' + path.removesuffix('index.html')
    robots = 'noindex, follow' if noindex else 'index, follow, max-snippet:-1, max-image-preview:large'
    title, description = escape(title), escape(description, quote=True)
    raw = f'''<!doctype html>
<html lang="en" dir="ltr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{title} | EkGuru</title><meta name="description" content="{description}"><meta name="robots" content="{robots}">
<link rel="canonical" href="{canonical}"><meta property="og:type" content="article"><meta property="og:title" content="{title} | EkGuru"><meta property="og:description" content="{description}"><meta property="og:url" content="{canonical}"><meta property="og:image" content="https://ekguru.shop/images/og-cover.jpg">
<link rel="icon" href="/favicon.ico"><link rel="stylesheet" href="/css/hindi-resources.css">
</head><body>
<!-- ekguru:shell-header:start -->
<a class="skip" href="#main">Skip to content</a>
<header class="hdr"><div class="hdr-in"><a class="brand" href="/">EkGuru</a></div></header>
<!-- ekguru:shell-header:end -->
<main id="main" class="eg-resource">{body}</main>
<!-- ekguru:shell-footer:start -->
<footer class="ftr"><a href="/contact/">Contact</a> · <a href="/editorial-policy/">Editorial policy</a> · EkGuru — One Student. One Goal. One Guru.</footer>
<!-- ekguru:shell-footer:end -->
</body></html>
'''
    raw, _ = ads.apply_policy(path, raw)
    return ultra.transform(raw, path, metadata)


def outputs():
    print_body = '''<h1>Printable Hindi activities and answer key</h1>
<p class="eg-screen-only">Use your browser’s Print command or Save as PDF. Choose A4 or Letter and portrait. To print selected activities or just the answer key, choose the relevant page range in print preview. <a href="/learn/hindi/practice/worksheets/">Back to the worksheet hub</a>.</p>
<p>Beginner practice · EkGuru — One Student. One Goal. One Guru. · Name: ____________________ &nbsp; Date: __________</p>
<p>These activities are drafts and have not yet been independently reviewed by a native speaker.</p>''' + worksheet_content(True) + '<p>EkGuru · ekguru.shop/learn/hindi/practice/worksheets/</p>'
    return {
        'materials/hindi-teaching-resources/index.html': page('Hindi Teaching Resources & Beginner Lesson Plan', 'A free 30-minute Hindi lesson plan, read-aloud routine, pronunciation notes, teacher checklist and homework with answers.', 'materials/hindi-teaching-resources/index.html', hindi_spans(TUTOR)),
        'learn/hindi/practice/worksheets/print/index.html': page('Printable Hindi Worksheets and Answer Key', 'Print beginner Hindi activities on first words, vowels, consonants, matras and reading with answers.', 'learn/hindi/practice/worksheets/print/index.html', print_body, noindex=True),
    }


SHELL_START = '<!-- ekguru:shell-header:start -->'
SHELL_END = '<!-- ekguru:shell-header:end -->'
FOOT_START = '<!-- ekguru:shell-footer:start -->'
FOOT_END = '<!-- ekguru:shell-footer:end -->'
CRIT_START = '<!-- ekguru:critical:start -->'
CRIT_END = '<!-- ekguru:critical:end -->'


def without_shell(html):
    """Drop the shared site chrome so the generator's own content can be compared.

    These two pages are written by this generator and then decorated by
    tools/build-shell.js, which replaces their header and footer with the site
    chrome. Comparing the decorated file with fresh generator output therefore
    always failed, even when nothing this generator owns had changed. What it
    owns is everything between the shell markers: the title, the description,
    the canonical, the worksheet body, the answer key and the print notice.
    """
    for start, end in ((SHELL_START, SHELL_END), (FOOT_START, FOOT_END),
                       (CRIT_START, CRIT_END)):
        i, j = html.find(start), html.find(end)
        if i != -1 and j != -1:
            html = html[:i] + html[j + len(end):]
    # tools/defer-normalize.py turns the render-blocking stylesheet in <head>
    # into a non-blocking one below the fold. That move is correct and is not
    # this generator's business, so the link is compared by presence, not place.
    return html.replace('<link rel="stylesheet" href="/css/hindi-resources.css">', '')


def main():
    check = '--check' in sys.argv
    stale = []
    for name, text in outputs().items():
        path = ROOT / name
        current = path.read_text(encoding='utf-8') if path.exists() else ''
        if not path.exists() or without_shell(current) != without_shell(text):
            stale.append(name)
            if not check:
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_text(text, encoding='utf-8')
    print('Hindi resources:', ('stale ' if check else 'written ') + str(len(stale)))
    for name in stale: print(name)
    return int(check and bool(stale))

if __name__ == '__main__':
    sys.exit(main())
