"""Original beginner worksheet and answer key, shared by the hub and print view."""
import re


def hindi_spans(text):
    """Keep Hindi text in its own language run for assistive technology."""
    return re.sub(r'[\u0900-\u097f]+', lambda m: '<span lang="hi">' + m.group(0) + '</span>', text)

WORKSHEETS = [
    ("first-words", "First words: match and recall",
     "Say each Hindi word, then write the English meaning. Example: पानी (pānī) = water.",
     ["माँ (mā̃) = ______", "आम (ām) = ______", "नाम (nām) = ______", "पानी (pānī) = ______"],
     ["mother", "mango", "name", "water"]),
    ("swar-vyanjan", "Swar and vyanjan: sort the signs",
     "Swar are vowels; vyanjan are consonants. Example: अ is a swar, क is a vyanjan. Write S for swar or V for vyanjan.",
     ["आ = ______", "म = ______", "इ = ______", "न = ______"],
     ["S (swar)", "V (vyanjan)", "S (swar)", "V (vyanjan)"]),
    ("matras", "Matras: build a syllable",
     "A matra is a dependent vowel sign used with a consonant. Example: क + ा = का (kā). Copy the completed syllable.",
     ["म + ा = ______", "न + ी = ______", "क + ि = ______", "म + ु = ______"],
     ["मा (mā)", "नी (nī)", "कि (ki): the ि sign is written to the left of the consonant but sounded after it", "मु (mu)"]),
    ("reading", "Beginner reading: read and understand",
     "Read aloud or silently. Use the meanings in the first-words activity for help. Example: आम (ām) = mango.",
     ["Write the English meaning of नाम (nām): ______", "Write the English meaning of पानी (pānī): ______", "Circle the word for mango: आम / माँ", "Read aloud: मामा (māmā). How many मा syllables do you see? ______"],
     ["name", "water", "आम", "two: मा + मा"]),
]


def worksheet_content(print_view=False):
    out = ['<div class="eg-worksheet-activities">']
    for ident, title, introduction, questions, answers in WORKSHEETS:
        out.append(f'<section class="eg-practice-sheet" id="{ident}"><h3>{title}</h3><p>{hindi_spans(introduction)}</p><ol>')
        out.extend('<li>' + hindi_spans(q) + '</li>' for q in questions)
        out.append('</ol></section>')
    if print_view:
        out.append('<section class="eg-answer-key"><h2>Answer key</h2><p>Check after completing the activities.</p>')
    else:
        out.append('<details class="eg-answer-key"><summary>Show answer key for all four activities</summary>')
    for _, title, _, _, answers in WORKSHEETS:
        out.append('<h3>' + title + '</h3><ol>')
        out.extend('<li>' + hindi_spans(answer) + '</li>' for answer in answers)
        out.append('</ol>')
    out.append('</section>' if print_view else '</details>')
    out.append('</div>')
    return '\n'.join(out)


def hub_block():
    return '''<!-- ekguru:original-hindi-worksheets:start -->
<section id="original-worksheets" aria-labelledby="original-worksheets-title">
<h2 id="original-worksheets-title">Free Hindi worksheets for beginners</h2>
<p>Practise first words, swar and vyanjan, matras and reading. Choose a comfortable starting point; a parent or teacher can read the instructions aloud. These activities are EkGuru drafts, not yet independently reviewed by a native speaker.</p>
<p><a href="/learn/hindi/practice/worksheets/print/">Open the printable activity pack and answer key</a> · <a href="/materials/hindi-teaching-resources/">Hindi teaching lesson plan</a> · <a href="/books/#free-hindi-book">Free Hindi photo book for babies</a></p>
<p>For a child aged 3–6, try the <a href="/learn/hindi-how-to-write-vowels/#free-swar-worksheet">free Hindi swar tracing PDF</a>. For vowels, consonants and early reading, <a href="/books/hindi-alphabet-books-for-kids/">preview the printable Hindi alphabet books</a>.</p>
<p>In the printable view use your browser’s Print command or Save as PDF. Choose A4 or Letter, portrait, and use the page-range setting if you want only some activities or the answer key. The quiz builder below prints its own generated sheet separately.</p>
''' + worksheet_content() + '''
</section>
<!-- ekguru:original-hindi-worksheets:end -->'''
