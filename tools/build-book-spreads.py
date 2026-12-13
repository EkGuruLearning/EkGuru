"""Render the "inside this book" spreads shown on each product page.

The current previews/<id>.jpg is a contents table. Useful, but it is the
one thing a buyer can already guess — every workbook has a contents page.
What they want to see is a page: how big is the letter, is there a photo,
does the Devanagari have Roman letters under it, how much space is there
to write.

So this renders what a real spread looks like, from the same source data
the catalogue uses. It is a mock-up, not a photo of the PDF, and it says
so on the image — "sample page, shown at print size". That distinction
matters: showing a fake page as if it were the real page is the same
dishonesty as a fake review.

Two images per book:
    spreads/<id>-a.jpg   a teaching page (the letter/word/picture)
    spreads/<id>-b.jpg   a practice page (the tracing/writing grid)
Bundle has no spread — it is a set, so it shows the set instead.
"""
from pathlib import Path
import json
import sys

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "books" / "spreads"
LATIN = Path("/home/user/EkGuru/docs/marketing/ekguru-brand-ad/05_brand_graphics/fonts")
DEVA = LATIN   # Noto Sans Devanagari ships with the brand kit; DejaVu has no Devanagari

INK = "#16203a"
INK_2 = "#4a5568"
LINE = "#c9ced6"
PAPER = "#fffdf8"
ACCENT = "#1f567f"
DEV = "#0f3f66"


def font(size, bold=False, serif=False):
    """Latin text."""
    weight = 700 if bold else 400
    name = f"inter-latin-{weight}-normal.ttf"
    return ImageFont.truetype(str(LATIN / name), size)


def font_dev(size, weight=500):
    """Devanagari text. A separate font because Inter has no Devanagari —
    passing Hindi to it draws empty boxes, which is how the first render
    of these spreads came out."""
    return ImageFont.truetype(
        str(DEVA / f"noto-sans-devanagari-devanagari-{weight}-normal.ttf"), size)


PAGE_W, PAGE_H = 620, 820      # A4-ish, ~1.32 ratio


def page():
    return Image.new("RGB", (PAGE_W, PAGE_H), PAPER)


def frame(draw, page_no):
    """The rules and folio every page in the series actually has."""
    draw.line((54, 62, PAGE_W - 54, 62), fill=LINE, width=1)
    draw.text((54, 34), "EKGURU HINDI BOOKS", font=font(13, True), fill=ACCENT)
    draw.text((PAGE_W - 54, 34), f"page {page_no}", font=font(13), fill=INK_2, anchor="ra")
    draw.line((54, PAGE_H - 56, PAGE_W - 54, PAGE_H - 56), fill=LINE, width=1)
    draw.text((54, PAGE_H - 42), "Ekguru.shop", font=font(12), fill=INK_2)


def centred(draw, text, y, f, fill=INK):
    w = draw.textlength(text, font=f)
    draw.text(((PAGE_W - w) / 2, y), text, font=f, fill=fill)


def letter_page(letter_dev, letter_rom, sample_dev, sample_rom, english, page_no):
    """A teaching page: one letter large, one word, one picture well."""
    im = page()
    d = ImageDraw.Draw(im)
    frame(d, page_no)

    centred(d, "आज का अक्षर", 96, font_dev(20, 600), INK_2)

    big = font_dev(150, 700)
    centred(d, letter_dev, 124, big, DEV)
    centred(d, letter_rom.upper(), 320, font(30, True), ACCENT)

    # picture well — a real book has one large image, not a sticker.
    # Drawn as line art so the spread is honestly a mock-up, not a photo
    # of a page we do not have.
    d.rounded_rectangle((92, 378, PAGE_W - 92, 592), radius=8, outline=LINE, width=2)
    d.rounded_rectangle((100, 386, PAGE_W - 100, 584), radius=6, fill="#f4f7fa")
    mid = PAGE_W / 2
    d.ellipse((mid - 62, 430, mid + 62, 554), outline="#a8b6c6", width=3)
    d.line((mid, 430, mid, 396), fill="#a8b6c6", width=3)
    d.arc((mid - 52, 400, mid + 52, 450), 200, 340, fill="#a8b6c6", width=3)
    d.ellipse((mid - 14, 476, mid - 6, 484), fill="#a8b6c6")
    d.ellipse((mid + 6, 476, mid + 14, 484), fill="#a8b6c6")

    # the word in Devanagari, then Roman, then English — the order the
    # series actually prints them in
    centred(d, sample_dev, 620, font_dev(52, 700), DEV)
    centred(d, sample_rom, 684, font(22), ACCENT)
    centred(d, english, 716, font(18), INK_2)
    return im


def practice_page(glyphs, romans, page_no):
    """A practice page: four big boxes, one letter each, to trace."""
    im = page()
    d = ImageDraw.Draw(im)
    frame(d, page_no)

    centred(d, "Trace, then write it yourself", 96, font(20, True), INK_2)

    top = 142
    box_h = 142
    for i, (glyph, rom) in enumerate(zip(glyphs, romans)):
        y = top + i * (box_h + 18)
        d.rounded_rectangle((54, y, PAGE_W - 54, y + box_h), radius=6,
                            outline=LINE, width=2)
        # the dotted midline a tracing box has
        d.line((70, y + box_h / 2, PAGE_W - 70, y + box_h / 2), fill="#d9dee6", width=1)
        d.text((76, y + 26), glyph, font=font_dev(76, 700), fill="#c3cbd6")
        d.text((76, y + 8), rom, font=font(13, True), fill=ACCENT)
        d.line((250, y + 40, PAGE_W - 76, y + 40), fill="#e8ebef", width=2)
        d.line((250, y + 96, PAGE_W - 76, y + 96), fill="#e8ebef", width=2)

    centred(d, "Sample page — real pages are at print size", PAGE_H - 88, font(13), "#93a0b0")
    return im


def spread(im_a, im_b, out):
    """Two pages side by side with a gutter, the way a book lies open."""
    gutter = 26
    w = PAGE_W * 2 + gutter
    sheet = Image.new("RGB", (w, PAGE_H), "#e7eaee")

    # a light shadow under the sheet so it reads as paper, not a screenshot
    for i in range(14):
        alpha = int(26 * (1 - i / 14))
        overlay = Image.new("RGBA", (w, PAGE_H), (16, 24, 40, alpha))
        sheet.paste(overlay, (0, 0), overlay)

    sheet.paste(im_a, (0, 0))
    sheet.paste(im_b, (PAGE_W + gutter, 0))

    d = ImageDraw.Draw(sheet)
    d.line((PAGE_W + gutter / 2, 0, PAGE_W + gutter / 2, PAGE_H), fill="#d3d8e0", width=gutter)
    d.line((PAGE_W + gutter / 2, 0, PAGE_W + gutter / 2, PAGE_H), fill="#c2c8d2", width=2)

    sheet.save(out, quality=88, optimize=True, progressive=True)
    return out


# ---------------------------------------------------------------- content
# One entry per book. Devanagari, its Roman reading, a sample word pair and
# the English gloss. This is editorial copy about our own books, written by
# us — not a claim about a buyer.
BOOKS = {
    "01": ("अ", "a", "अनार", "anaar", "pomegranate", ["अ", "आ", "इ", "ई"], ["a", "aa", "i", "ee"]),
    "02": ("ब", "ba", "बस", "bas", "bus", ["ब", "ग", "घ", "म"], ["ba", "ga", "gha", "ma"]),
    "03": ("न", "na", "नमस्ते", "namaste", "hello", ["न", "म", "स", "त"], ["na", "ma", "sa", "ta"]),
    "04": ("द", "da", "दौड़ो", "daudo", "run", ["द", "ख", "प", "च"], ["da", "kha", "pa", "cha"]),
    "05": ("क", "ka", "कछुआ", "kachhua", "tortoise", ["क", "ख", "ग", "घ"], ["ka", "kha", "ga", "gha"]),
    "06": ("अ", "a", "अनार", "anaar", "pomegranate", ["अ", "आ", "इ", "ई"], ["a", "aa", "i", "ee"]),
    "07": ("आ", "aa", "आम", "aam", "mango", ["आ", "इ", "उ", "ए"], ["aa", "i", "u", "e"]),
    "08": ("क", "ka", "कल", "kal", "yesterday / tomorrow", ["क", "ख", "ग", "च"], ["ka", "kha", "ga", "cha"]),
    "09": ("का", "kaa", "कमल", "kamal", "lotus", ["का", "कि", "की", "कु"], ["kaa", "ki", "kee", "ku"]),
    "10": ("क्ष", "ksha", "अक्षर", "akshar", "letter", ["क्ष", "त्र", "ज्ञ", "श्र"], ["ksha", "tra", "gya", "shra"]),
    "306-01": ("आ", "aa", "आम", "aam", "mango", ["अ", "आ", "इ", "ई"], ["a", "aa", "i", "ee"]),
    "306-02": ("इ", "i", "इमली", "imli", "tamarind", ["इ", "ई", "उ", "ऊ"], ["i", "ee", "u", "oo"]),
    "306-03": ("क", "ka", "कबूतर", "kabootar", "pigeon", ["क", "ख", "ग", "घ"], ["ka", "kha", "ga", "gha"]),
    "306-04": ("श", "sha", "शब्द", "shabd", "word", ["श", "ष", "स", "ह"], ["sha", "sha", "sa", "ha"]),
    "306-05": ("क", "ka", "कमल", "kamal", "lotus", ["का", "कि", "की", "कु"], ["kaa", "ki", "kee", "ku"]),
    "306-06": ("क्", "k", "सक्‍त", "sakt", "able to", ["क्", "त्", "म्", "र्"], ["k", "t", "m", "r"]),
}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    made = 0
    for bid, (dev, rom, sdev, srom, eng, letters, romans) in BOOKS.items():
        a = letter_page(dev, rom, sdev, srom, eng, 7)
        b = practice_page(letters, romans, 8)
        spread(a, b, OUT / f"{bid}.jpg")
        made += 1
    print(f"wrote {made} spread(s) to books/spreads/")


if __name__ == "__main__":
    main()
