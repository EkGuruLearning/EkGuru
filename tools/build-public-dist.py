#!/usr/bin/env python3
"""
EkGuru — PUBLIC DEPLOY SET  (python3 tools/build-public-dist.py [--out DIR] [--check])

WHY THIS EXISTS (17 Nov 2026)
  GitHub Pages used to publish the repository root as-is, so every file in
  the repo was one URL away on ekguru.shop: tools/, reports/, docs/, the
  Apps Script sources, the Razorpay server, test fixtures, old sheet
  exports (live-sheets/tutors.csv carried email / notification_email /
  formKey columns). None of that is the website.

  This script copies ONLY the website into an output folder. The Pages
  workflow (.github/workflows/pages.yml) uploads that folder, nothing else.

WHAT STAYS PRIVATE (never copied)
  - build + test tooling          tools/ tests/ src/ playwright.config.mjs
                                  package.json package-lock.json node_modules/
  - internal reports and docs     reports/ docs/ research/ *.md at the root
  - server-side code              apps-script/ server/
  - sheet exports / upload packs  csv/ live-sheets/ *.csv at the root
  - repo plumbing                 .github/ .gitignore .git/ Arena notes

WHAT IS PUBLIC (copied verbatim except the HTML transforms described below)
  every other file: HTML, css/, js/, data/, images/, sitemaps, robots.txt,
  ads.txt, CNAME, .nojekyll, manifest, sw.js, verification files.
  Reviewed publication scope also copies four named, non-indexable course
  preview source files into the matching A1 directories and links them from
  the generated level pages. Other src/ content remains private.

  Browser code is public by nature — a browser can only run what it can
  download, so js/*.js is visible to anyone who asks for it. That is not a
  leak; secrets live in Apps Script Script Properties and the server's
  environment, never in js/.

--check  : build into a temp dir and verify
           (1) every URL in the sitemaps resolves to a copied file,
           (2) every sw.js precache entry is copied,
           (3) nothing copied references a private path,
           (4) no private file slipped in.
           Exit 1 on any failure. Run by tests/regression/test-public-surface.mjs and CI.
"""
import json
import os
import re
import shutil
import sys
import tempfile
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Top-level names that are NOT the website.
PRIVATE_DIRS = {
    ".git", ".github", ".arena", ".cache", ".local", ".playwright-cli",
    "node_modules", "tools", "tests", "src", "reports", "docs", "research",
    "apps-script", "server", "csv", "live-sheets", "uploads", "audit",
    "generators", "integrations", "config", "scripts", "_site", ".artifacts",
    "playwright-report", "test-results", "Unselected files",
    # Uploaded design/source packs are development inputs, not site pages.
    "A-Manually", "Arena latest command  arena",
}
PRIVATE_FILES = {
    ".gitignore", "package.json", "package-lock.json", "playwright.config.mjs", "Manually",
}
# Root-level files by extension that are never pages.
PRIVATE_ROOT_EXT = {".md", ".csv", ".log", ".py", ".mjs"}
# Anywhere in the tree.
PRIVATE_GLOBS = re.compile(r"(\.local\.(json|csv)$|\.local$|^deploy-secrets)")


def is_private(rel):
    """rel: path relative to ROOT using '/' separators."""
    top = rel.split("/", 1)[0]
    base = rel.rsplit("/", 1)[-1]
    if top in PRIVATE_DIRS:
        return True
    if "/" not in rel:
        if base in PRIVATE_FILES:
            return True
        if os.path.splitext(base)[1].lower() in PRIVATE_ROOT_EXT:
            return True
    if PRIVATE_GLOBS.search(base):
        return True
    return False


def iter_public():
    for dirpath, dirnames, filenames in os.walk(ROOT):
        rel_dir = os.path.relpath(dirpath, ROOT).replace(os.sep, "/")
        if rel_dir == ".":
            rel_dir = ""
        # prune private directories early
        dirnames[:] = [d for d in dirnames if not is_private((rel_dir + "/" if rel_dir else "") + d)]
        for f in filenames:
            rel = (rel_dir + "/" if rel_dir else "") + f
            if is_private(rel):
                continue
            yield rel


# Extend the generated public header at publish time, so every shared-shell
# page gets the same link without a checked-in rewrite of thousands of pages.
# Only the shared main navigation is matched; page content and footers are untouched.
SHELL_HEADER = re.compile(rb"<!-- ekguru:shell-header:start -->.*?<!-- ekguru:shell-header:end -->", re.S)
SHELL_FOOTER = re.compile(rb"<!-- ekguru:shell-footer:start -->.*?<!-- ekguru:shell-footer:end -->", re.S)
MAIN_NAV = re.compile(rb'(<nav class="nav" aria-label="Main">)(.*?)(</nav>)', re.S)
LEARN_LINK = re.compile(rb'(?m)^([ \t]*)<a href="((?:\.\./)*)learn/"[^>]*>[^<]*</a>')
BOOKS_LINK = re.compile(rb'<a\b[^>]*\bhref="(?:\.\./|/)*books/"')
KIDS_NOTES_LINK = re.compile(rb'<a\b[^>]*\bhref="(?:\.\./|/)*kids-notes/"')
BOOKS_LABEL = {
    "ar": "الكتب", "de": "Bücher", "es": "Libros",
    "fr": "Livres", "ja": "書籍", "pt": "Livros",
}


def add_books_to_navigation(html, rel):
    label = BOOKS_LABEL.get(rel.split("/", 1)[0], "Books").encode("utf-8")

    def update_nav(match):
        opening, links, closing = match.groups()
        if BOOKS_LINK.search(links):
            return match[0]

        def insert(learn):
            indent, prefix = learn.groups()
            return learn[0] + b'\n' + indent + b'<a href="' + prefix + b'books/">' + label + b'</a>'

        return opening + LEARN_LINK.sub(insert, links, count=1) + closing

    return SHELL_HEADER.sub(lambda shell: MAIN_NAV.sub(update_nav, shell[0], count=1), html, count=1)


# Course generators can regenerate the A1 parents, so edit only deployed HTML.
# Standalone previews are explicit build inputs, not generated course levels.
COURSE_PREVIEWS = {
    "hi": ("first-introduction", "Your first introduction"),
    "bn": ("polite-introduction", "A polite first conversation"),
    "gu": ("tea-counter", "At the tea counter"),
    "mr": ("find-your-way", "Asking for directions"),
}
# Add only completed, checked pages. Put planned lesson titles on the
# roadmap without linking them until a source is ready.
COURSE_SEQUENCE_PAGES = {
    "hi": (
        ("guided-practice", "hi-roadmap", "Hindi A1 guided practice roadmap"),
        ("where-are-you-from", "hi-02", "02 · Ask where someone is from"),
        ("introduce-someone", "hi-03", "03 · Introduce someone else"),
    ),
}

def preview_files():
    for code, (slug, _) in COURSE_PREVIEWS.items():
        yield code, slug, code
        for extra_slug, source, _ in COURSE_SEQUENCE_PAGES.get(code, ()):
            yield code, extra_slug, source

A1_PARENT = re.compile(r"^languages/([a-z]{2})/level/a1/index\.html$")
LESSON_CONTROLS = re.compile(rb'<section class="eg-lesson-controls"(?=\s|>)')
PUBLIC_ORIGIN = "https://ekguru.shop"


def preview_paths(code, slug):
    parent = "languages/%s/level/a1/" % code
    return "/" + parent, "/" + parent + slug + "/"


def add_course_preview_link(html, rel):
    page = A1_PARENT.fullmatch(rel)
    if not page or page[1] not in COURSE_PREVIEWS:
        return html
    slug, label = COURSE_PREVIEWS[page[1]]
    _, url = preview_paths(page[1], slug)
    extras = "".join('<p><a href="%s">%s</a></p>' % (preview_paths(page[1], extra_slug)[1], extra_label)
                     for extra_slug, _, extra_label in COURSE_SEQUENCE_PAGES.get(page[1], ()))
    link = ('<section class="eg-lesson-controls" aria-labelledby="eg-a1-practice-preview">'
            '<h2 id="eg-a1-practice-preview">Extra A1 practice</h2>'
            '<p><a href="%s">%s</a> · Practice preview; native-speaker review pending.</p>'
            '%s</section>\n') % (url, label, extras)
    needle = ('href="%s"' % url).encode("utf-8")
    if needle in html:
        return html
    updated, n = LESSON_CONTROLS.subn(lambda match: link.encode("utf-8") + match[0], html, count=1)
    if n != 1:
        raise ValueError("Missing lesson controls anchor for practice preview: " + rel)
    return updated


def copy_course_previews(out):
    count = 0
    for code, slug, stem in preview_files():
        _, url = preview_paths(code, slug)
        source = os.path.join(ROOT, "src", "course-practice-previews", stem + ".html")
        target = os.path.join(out, url.lstrip("/"), "index.html")
        if os.path.exists(target):
            raise ValueError("Duplicate practice preview output: " + url)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        shutil.copy2(source, target)
        count += 1
    return count


def copy_colour_book(out):
    """Publish only the two public PDFs and the numbered WebP pages, never the source folder."""
    import hashlib
    import json
    import tempfile
    import zipfile
    from pathlib import Path
    source = Path(ROOT, 'tools', 'drawing-release')
    dest = Path(out, 'books', 'drawing')
    manifest = json.loads((source / 'manifest.json').read_text(encoding='utf-8'))
    count = manifest['pages']
    if count != len(json.loads((dest / 'pages.json').read_text(encoding='utf-8'))['items']):
        raise ValueError('Drawing page count mismatch')
    for item, filename in [('print', 'EkGuru-Kids-Drawing-A4.pdf'), ('lite', 'EkGuru-Kids-Drawing-Lite.pdf'), ('preview', 'pages.zip')]:
        spec = manifest[item]
        with tempfile.TemporaryFile() as stream:
            digest = hashlib.sha256()
            for index in range(1, spec['parts'] + 1):
                chunk = (source / f'{item}-{index:03d}.part').read_bytes()
                digest.update(chunk)
                stream.write(chunk)
            if digest.hexdigest() != spec['sha256'] or stream.tell() != spec['bytes']:
                raise ValueError('Drawing asset mismatch: ' + item)
            stream.seek(0)
            if item != 'preview':
                with (dest / filename).open('wb') as target:
                    shutil.copyfileobj(stream, target)
                continue
            with zipfile.ZipFile(stream) as archive:
                if len(archive.infolist()) != 2 * count:
                    raise ValueError('Unexpected drawing page total')
                for size in ['web', 'thumb']:
                    (dest / size).mkdir(exist_ok=True)
                    for i in range(1, count + 1):
                        name = f'{size}/{i}.webp'
                        info = archive.getinfo(name)
                        if info.file_size > 4000000:
                            raise ValueError('Excessive page size: ' + name)
                        page = archive.read(info)
                        if page[:4] != b'RIFF' or page[8:12] != b'WEBP':
                            raise ValueError('Invalid drawing page: ' + name)
                        (dest / name).write_bytes(page)
    return 2 + count * 2


def build(out):
    if os.path.isdir(out):
        shutil.rmtree(out)
    os.makedirs(out)
    n = 0
    for rel in iter_public():
        src = os.path.join(ROOT, rel)
        dst = os.path.join(out, rel)
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        shutil.copy2(src, dst)
        if rel.endswith(".html"):
            with open(src, "rb") as f:
                html = f.read()
            updated = add_course_preview_link(add_books_to_navigation(html, rel), rel)
            if updated != html:
                with open(dst, "wb") as f:
                    f.write(updated)
        n += 1
    return n + copy_course_previews(out) + copy_colour_book(out)


PRIVATE_REF = re.compile(
    r"""(?:href|src|action|url)\s*[=(]\s*["']?(?:https?://ekguru\.shop)?/(?:tools|reports|docs|research|apps-script|server|csv|live-sheets|tests|src|generators|integrations|config|scripts)/""",
    re.I,
)


def check_ads_txt(out):
    """Check the deployed root seller file, not merely its repository source."""
    path = os.path.join(out, 'ads.txt')
    if not os.path.isfile(path):
        return ['missing root ads.txt in public artifact']
    try:
        with open(path, encoding='utf-8-sig') as f:
            records = [line.strip() for line in f if line.strip() and not line.lstrip().startswith('#')]
        with open(os.path.join(ROOT, 'data/monetization/google-monetization.json'), encoding='utf-8') as f:
            publisher = json.load(f)['publisher']
        expected = ', '.join(publisher[k] for k in ('seller_domain', 'ads_txt_id', 'relationship', 'certification_authority_id'))
        if records != [expected]:
            return ['root ads.txt seller record missing, duplicated or incorrect in public artifact']
    except (OSError, UnicodeError, ValueError, KeyError):
        return ['unreadable root ads.txt or publisher configuration']
    return []


def check_course_previews(out, sitemap_urls):
    failures = []
    for code, slug, _ in preview_files():
        parent, url = preview_paths(code, slug)
        try:
            with open(os.path.join(out, parent.lstrip("/"), "index.html"), "rb") as f:
                parent_html = f.read()
            with open(os.path.join(out, url.lstrip("/"), "index.html"), encoding="utf-8") as f:
                lesson = f.read()
        except (OSError, UnicodeError):
            failures.append("missing parent or practice preview: " + url)
            continue
        parent_link = ('href="%s"' % url).encode("utf-8")
        if parent_html.count(parent_link) != 1:
            failures.append("missing or duplicated link on course page: " + url)
        if ('<meta name="robots" content="noindex, follow">' not in lesson
                or '<link rel="canonical" href="%s">' % (PUBLIC_ORIGIN + url) not in lesson
                or 'href="%s"' % (PUBLIC_ORIGIN + parent) not in lesson):
            failures.append("practice preview robots, canonical or backlink incorrect: " + url)
        if PUBLIC_ORIGIN + url in sitemap_urls:
            failures.append("noindex practice preview in sitemap: " + url)
    return failures



# Owner-approved discovery on 2026-12-23, limited to these two public routes.
REQUIRED_BOOK_CATEGORIES = (
    "books/hindi-books-bundle/",
    "books/hindi-alphabet-books-for-kids/",
)


class PublicBookHead(HTMLParser):
    def __init__(self, source):
        super().__init__()
        self.canonicals = []
        self.directives = set()
        self.feed(re.split(r"</head\s*>", source, maxsplit=1, flags=re.I)[0])

    def handle_starttag(self, tag, attrs):
        fields = {key: value or "" for key, value in attrs}
        if tag == "link" and "canonical" in fields.get("rel", "").lower().split():
            self.canonicals.append(fields.get("href", ""))
        if tag == "meta" and fields.get("name", "").lower() in {
            "robots", "googlebot", "bingbot", "googlebot-news",
        }:
            self.directives.update(re.findall(r"[a-z]+", fields.get("content", "").lower()))


def check_book_discovery(out):
    """Fail deployment if either exact approved category loses discovery signals."""
    root = Path(out)
    ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
    errors = []
    def locations(name, member):
        xml = ET.parse(root / name)
        return [node.text.strip() for node in xml.findall(f"{ns}{member}/{ns}loc") if node.text]

    try:
        index = locations("sitemap-index.xml", "sitemap")
        core = locations("sitemap-core.xml", "url")
        search = json.loads((root / "search-index.json").read_text(encoding="utf-8"))
    except (OSError, ValueError, ET.ParseError) as exc:
        return [f"public Books discovery files unreadable: {exc}"]
    if index.count(PUBLIC_ORIGIN + "/sitemap-core.xml") != 1:
        errors.append("public Books categories require sitemap-core.xml once in sitemap-index.xml")
    for page in REQUIRED_BOOK_CATEGORIES:
        url = PUBLIC_ORIGIN + "/" + page
        try:
            head = PublicBookHead((root / page / "index.html").read_text(encoding="utf-8"))
        except (OSError, UnicodeError):
            errors.append("owner-approved public Books category missing: " + url)
        else:
            if head.canonicals != [url]:
                errors.append("public Books category requires exactly one self-canonical: " + url)
            if head.directives.intersection({"noindex", "none"}):
                errors.append("public Books category must stay indexable: " + url)
        if core.count(url) != 1:
            errors.append("public Books category required once in sitemap-core.xml: " + url)
        hits = [entry for entry in search if entry.get("u") == page]
        if len(hits) != 1 or hits[0].get("s") != "Book":
            errors.append("public Books category required once as a Book in search-index.json: " + url)
    return errors

def check(out):
    fails = check_ads_txt(out)
    # 1. sitemap URLs -> files
    sitemap_files = [f for f in os.listdir(out) if f.startswith("sitemap") and f.endswith(".xml")]
    urls = set()
    for sm in sitemap_files:
        try:
            tree = ET.parse(os.path.join(out, sm))
        except ET.ParseError as e:
            fails.append("sitemap parse: %s (%s)" % (sm, e))
            continue
        for el in tree.iter():
            # only <loc> of the sitemap namespace — <image:loc> may be off-site
            if el.tag == "{http://www.sitemaps.org/schemas/sitemap/0.9}loc" and el.text:
                urls.add(el.text.strip())
    missing = []
    for u in sorted(urls):
        if u.endswith(".xml") and "/sitemap" in u:
            continue
        p = re.sub(r"^https?://[^/]+", "", u)
        p = p.split("#", 1)[0].split("?", 1)[0]
        if p.endswith("/"):
            p += "index.html"
        if p.startswith("/"):
            p = p[1:]
        if not os.path.isfile(os.path.join(out, p)):
            missing.append(u)
    if missing:
        fails.append("%d sitemap URL(s) have no file in the public set, e.g. %s" % (len(missing), missing[:5]))
    # 2. sw.js precache entries
    sw = os.path.join(out, "sw.js")
    if os.path.isfile(sw):
        body = open(sw, encoding="utf-8").read()
        body = re.sub(r"/\*.*?\*/", "", body, flags=re.S)
        body = re.sub(r"//[^\n]*", "", body)
        m = re.search(r"PRECACHE\s*=\s*\[(.*?)\]", body, re.S)
        if m:
            entries = re.findall(r"[\"']([^\"']+)[\"']", m.group(1))
            for e in entries:
                p = e.split("?", 1)[0]
                if p.endswith("/"):
                    p += "index.html"
                p = p.lstrip("/")
                if p and not os.path.isfile(os.path.join(out, p)):
                    fails.append("sw.js precache entry missing from public set: " + e)
    # 3. no public html/js/css references a private path; 4. no private file present
    for dirpath, _, filenames in os.walk(out):
        for f in filenames:
            rel = os.path.relpath(os.path.join(dirpath, f), out).replace(os.sep, "/")
            if is_private(rel):
                fails.append("private file in public set: " + rel)
            if f == "admin.html" or rel.startswith("js/admin-stats"):
                continue  # owner dashboard talks about the repo layout in prose
            if os.path.splitext(f)[1].lower() in (".html", ".js", ".css", ".webmanifest", ".xml", ".txt"):
                try:
                    txt = open(os.path.join(dirpath, f), encoding="utf-8", errors="ignore").read()
                except OSError:
                    continue
                if PRIVATE_REF.search(txt):
                    fails.append("public file links a private path: " + rel)
    for rel in ("index.html", "learn/index.html", "books/index.html", "kids-notes/index.html", "es/index.html"):
        path = os.path.join(out, rel)
        if not os.path.isfile(path):
            fails.append("missing resource page for navigation check: " + rel)
            continue
        with open(path, "rb") as f:
            raw = f.read()
        shell = SHELL_HEADER.search(raw)
        nav = MAIN_NAV.search(shell[0]) if shell else None
        footer_match = SHELL_FOOTER.search(raw)
        prefix = b"../" * rel.count("/")
        books_href = b'href="' + prefix + b"books/"
        kids_notes_href = b'href="' + prefix + b"kids-notes/"
        if not nav or len(BOOKS_LINK.findall(nav[2])) != 1 or books_href not in nav[2]:
            fails.append("missing, incorrect or duplicated Books link in public navigation: " + rel)
        if nav and KIDS_NOTES_LINK.search(nav[2]):
            fails.append("Kids’ Notes must stay out of the public header navigation: " + rel)
        for label, pattern, expected in (("Books", BOOKS_LINK, books_href), ("Hindi notes for kids", KIDS_NOTES_LINK, kids_notes_href)):
            if not footer_match or len(pattern.findall(footer_match[0])) != 1 or expected not in footer_match[0]:
                fails.append("missing, incorrect or duplicated " + label + " link in public footer: " + rel)
    return fails + check_course_previews(out, urls) + check_book_discovery(out), len(urls)


def main():
    args = sys.argv[1:]
    out = None
    if "--out" in args:
        out = args[args.index("--out") + 1]
    if "--check" in args:
        tmp = out or tempfile.mkdtemp(prefix="ekguru-public-")
        n = build(tmp)
        fails, nurls = check(tmp)
        if not out:
            shutil.rmtree(tmp, ignore_errors=True)
        if fails:
            for f in fails:
                print("FAIL  " + f)
            print("\npublic deploy set: %d files, %d sitemap URLs — %d problem(s)" % (n, nurls, len(fails)))
            sys.exit(1)
        print("ok    public deploy set: %d files, every one of %d sitemap URLs present, no private path inside" % (n, nurls))
        return
    out = out or os.path.join(ROOT, "_site")
    n = build(out)
    print("wrote %s (%d files)" % (out, n))


if __name__ == "__main__":
    main()
