"""Shared original introduction for the existing beginner Hindi landing page."""

DESCRIPTION = ('Start learning Hindi with a greeting, first words and a simple study routine. '
               'Explore beginner lessons, worksheets and optional tutor support.')
OUTCOMES = ('Practise reading Devanagari, counting, greetings, simple sentence order '
            'and choosing a respectful form of “you”. Progress depends on practice.')


def intro():
    return '''<!-- ekguru:beginner-first-steps:start -->
<section id="first-hindi-steps" aria-labelledby="first-hindi-steps-title">
<h2 id="first-hindi-steps-title">Your first Hindi lesson</h2>
<p>Start with two useful words. Read the Devanagari, use the Roman guide as an approximation, and listen to a fluent speaker when you can.</p>
<ul><li><span lang="hi">नमस्ते</span> (namaste) — hello; a respectful greeting.</li>
<li><span lang="hi">पानी</span> (pānī) — water.</li></ul>
<p><strong>Try it:</strong> Say <span lang="hi">नमस्ते</span>, then point to a glass of water and say <span lang="hi">पानी</span>. Cover the English meanings and see which word you remember. Listening before speaking is fine too.</p>
<h3>A flexible 15-minute practice routine</h3>
<ol><li>Spend five minutes reviewing one greeting or a few familiar words.</li><li>Spend five minutes exploring one letter or vowel sign using the <a href="/toolbox/hindi-alphabet/">alphabet tool</a> or a <a href="/learn/hindi/practice/worksheets/#original-worksheets">printable worksheet</a>.</li><li>For the last five minutes, use a word in context, then check what you remember tomorrow. Adjust the time to your needs.</li></ol>
<p>For a child or family member, choose age-appropriate activities and supervise online learning. The <a href="/books/#free-hindi-book">free photo book</a> is for babies aged 0–12 months; the <a href="/materials/hindi-teaching-resources/">teacher lesson plan</a> can be adapted for other beginners. <a href="/find-tutors.html">Compare independent tutor profiles</a> if you want one-to-one support; tutor lessons are separate from free materials.</p>
</section>
<details class="sb-toc" data-eg-static-toc><summary>Explore the beginner collection</summary><ol><li><a href="#first-hindi-steps">Your first Hindi lesson</a></li><li><a href="#sb-s3">Learning order</a></li><li><a href="#sb-s4">Practice</a></li><li><a href="#sb-s5">Printable materials</a></li><li><a href="#sb-s6">Learning paths</a></li></ol></details>
<!-- ekguru:beginner-first-steps:end -->'''
