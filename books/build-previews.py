"""Render contents-only storefront previews for the current EkGuru PDF editions.

Update the page ranges after revising a PDF. Run using Pillow and Arial fonts.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont


BOOKS = [
    ("My First Hindi Photo Book", [
        ("My family, hello and smiles", "3–4"), ("My body and face", "5–6"),
        ("Friendly animals, forest and water friends", "7–9"), ("Birds", "10"),
        ("First foods and fruits", "11–13"), ("Home objects", "14"),
        ("Moon, sun, flowers and trees", "15–16"),
    ]),
    ("My First Hindi Words", [
        ("Wild, farm and pet animals", "3–4"), ("Fruits and vegetables", "5–6"),
        ("Kitchen and mealtime", "7"), ("Vehicles", "8"), ("Toys and outdoors", "9"),
        ("Nature and everyday colours", "10–11"), ("Counting from 1 to 3", "12"),
        ("Shapes and real objects", "13"),
    ]),
    ("My First Hindi Conversations", [
        ("Warm greetings", "3"), ("Home and feelings", "4"), ("Mealtime phrases", "5"),
        ("Park and outdoors", "6"), ("Sharing and affection", "7"),
        ("Playtime and bedtime", "8"), ("Point and connect oral game", "9"),
    ]),
    ("My First Hindi Actions and Opposites", [
        ("Laugh, jump, eat and drink", "3–4"), ("Run, sleep, see and listen", "5–6"),
        ("Read and cry", "7"), ("Up and down, full and empty", "8–9"),
        ("Open and closed, inside and outside", "10–11"),
        ("Thick and thin, more and less", "12–13"),
    ]),
    ("My First Hindi Stories and Rhymes", [
        ("The Tortoise and the Hare", "3"), ("The Thirsty Crow", "4"),
        ("The Lion and the Mouse", "5"), ("The Cap Seller and the Monkeys", "6"),
        ("Chanda Maamaa Door Ke", "7"), ("Baarish Aaee Chham-Chham", "8"),
        ("Machhlee Jal Kee Raanee Hai", "9"), ("Aaloo Kachaaloo Betaa", "10"),
    ]),
    ("Hindi Sound Play: Swar", [
        ("Eleven independent vowel sounds", "3–13"), ("Special sound helpers", "14"),
        ("Complete vowel sound chart", "15"),
    ]),
    ("Pre-Writing and Swar Companion", [
        ("Standing lines and horizontal top bars", "3–4"),
        ("Slant lines and half-curves", "5–6"), ("Waves, loops and zigzags", "7–8"),
        ("Match pictures to vowel sounds", "9–10"), ("Complete the vowel sequence", "11"),
    ]),
    ("Hindi Vyanjan and First Decoding", [
        ("Consonant sounds and word decoding", "3–20"),
        ("First decoding: two-letter words without matras", "21"),
    ]),
    ("Hindi Matras and Barakhadi", [
        ("Matra practice and word decoding", "3–7"), ("Barakhadi syllable charts", "8–24"),
    ]),
    ("Hindi Advanced Reading", [
        ("Half consonants, parts one and two", "3–4"),
        ("Chandrabindu and anusvara", "5"), ("Four conjunct consonants", "6"),
        ("Reph and paden", "7"), ("Nukta sounds", "8"), ("Reading comprehension", "9"),
    ]),
]

FONTS = Path("/System/Library/Fonts/Supplemental")
OUT = Path(__file__).parent / "previews"
INK = "#162744"


def font(size, bold=False):
    return ImageFont.truetype(str(FONTS / ("Arial Bold.ttf" if bold else "Arial.ttf")), size)


def render(number, title, chapters):
    width, height = 880, 1120
    page = Image.new("RGB", (width, height), "#fbf9f4")
    pattern = Image.new("RGBA", (width + 580, height + 580))
    stamp = ImageDraw.Draw(pattern)
    for y in range(20, pattern.height, 140):
        for x in range(-80 + (y // 140 % 2) * 140, pattern.width, 275):
            stamp.text((x, y), "EkGuru", font=font(57, True), fill=(31, 86, 127, 31))
    pattern = pattern.rotate(29, resample=Image.Resampling.BICUBIC)
    left = (pattern.width - width) // 2
    top = (pattern.height - height) // 2
    page.paste(pattern.crop((left, top, left + width, top + height)), (0, 0),
               pattern.crop((left, top, left + width, top + height)))
    draw = ImageDraw.Draw(page)
    draw.text((66, 59), f"EKGURU HINDI BOOKS   /   {number:02}", font=font(21, True), fill="#225b73")
    draw.text((66, 113), "Contents", font=font(64, True), fill=INK)
    draw.text((68, 202), title, font=font(34, True), fill=INK)
    draw.line((67, 276, width - 67, 276), fill="#9eacb8", width=2)
    draw.text((width - 68, 299), "PDF PAGE", font=font(17, True), fill="#34566a", anchor="ra")
    for index, (heading, pages) in enumerate([("Caregiver guide", "2"), *chapters]):
        y = 351 + index * 67
        draw.text((68, y), heading, font=font(25), fill=INK)
        draw.text((width - 68, y), pages, font=font(24, True), fill=INK, anchor="ra")
        draw.line((68, y + 43, width - 68, y + 43), fill="#c7cbd0")
    draw.text((68, height - 69), "Ekguru.shop  /  Contents preview", font=font(20), fill="#34566a")
    page.save(OUT / f"{number:02}.jpg", quality=89, optimize=True)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for number, (title, chapters) in enumerate(BOOKS, 1):
        render(number, title, chapters)
