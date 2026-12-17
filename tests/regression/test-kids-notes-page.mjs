import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

const root = process.cwd();
const kids = fs.readFileSync(path.join(root, 'kids-notes/index.html'), 'utf8');
const materialGuide = fs.readFileSync(path.join(root, 'materials/hindi-teaching-resources/index.html'), 'utf8');
const marathiPreview = fs.readFileSync(path.join(root, 'src/course-practice-previews/mr.html'), 'utf8');
const about = fs.readFileSync(path.join(root, 'about/index.html'), 'utf8');
const books = fs.readFileSync(path.join(root, 'books/index.html'), 'utf8');

function schemaFrom(html, label) {
  const match = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/i);
  assert.ok(match, `${label}: JSON-LD block exists`);
  return JSON.parse(match[1]);
}

const kidsGraph = schemaFrom(kids, 'kids notes')['@graph'];
const learningResource = kidsGraph.find((node) => node['@type'] === 'LearningResource');
const kidsFaq = kidsGraph.find((node) => node['@type'] === 'FAQPage');
assert.ok(learningResource, 'kids notes: LearningResource schema exists');
assert.equal(learningResource.isAccessibleForFree, true);
assert.equal(kidsFaq.mainEntity.length, 3, 'kids notes: all three visible FAQs are structured');
assert.match(kids, /<meta name="robots" content="noindex,follow">/);
assert.match(kids, /<link rel="canonical" href="https:\/\/ekguru\.shop\/kids-notes\/">/);
assert.match(kids, /Hindi teaching notes for English-medium kids/);
assert.match(kids, /mini worksheet/);
assert.match(kids, /href="\/learn\/hindi-how-to-write-vowels\/#free-swar-worksheet"/);
assert.match(kids, /href="\/books\/"[^>]*>Browse all books<\/a>/, 'kids notes: explicit link opens the main Books catalogue');
assert.match(kids, /href="\/books\/hindi-alphabet-books-for-kids\/">Explore Hindi books for kids<\/a>/, 'kids notes: child-specific books link remains available');
const kidsMenu = kids.match(/<nav class="nav"[\s\S]*?<\/nav>/);
assert.ok(kidsMenu, 'kids notes: shared menu exists');
assert.doesNotMatch(kidsMenu[0], /kids-notes\//, 'Kids’ Notes is removed from the header menu');
for (const [label, html] of [['teaching resources', materialGuide], ['Marathi practice preview source', marathiPreview]]) {
  const headerNav = html.match(/<nav class="nav"[\s\S]*?<\/nav>/);
  assert.ok(headerNav, `${label}: shared menu exists`);
  assert.doesNotMatch(headerNav[0], /kids-notes\//, `${label}: Kids’ Notes is absent from menu`);
}
assert.match(kids, /href="\/hindi\/for-kids\/"/);
assert.match(kids, /id="print-kids-notes"[^>]*hidden/);
assert.match(kids, /Explore 1-on-1 Hindi tutors for children/);
const kidsCss = fs.readFileSync(path.join(root, 'css/kids-notes.css'), 'utf8');
assert.match(kidsCss, /@page\{size:A4 portrait/);
assert.match(kidsCss, /\.kids-worksheet details> :not\(summary\)\{display:block!important\}/);
const resourceCss = fs.readFileSync(path.join(root, 'css/hindi-resources.css'), 'utf8');
assert.match(resourceCss, /@page\s*\{\s*size:\s*A4 portrait;\s*margin:\s*14mm;\s*\}/);
assert.match(fs.readFileSync(path.join(root, 'learn/hindi/practice/worksheets/print/index.html'), 'utf8'), /href="\/css\/hindi-resources\.css"/);
const printJs = fs.readFileSync(path.join(root, 'js/kids-notes.js'), 'utf8');
assert.match(printJs, /button\.hidden = false/);
assert.match(printJs, /window\.print\(\)/);
const printDom = new JSDOM('<button id="print-kids-notes" hidden>Print / Save as PDF</button>', { runScripts: 'outside-only' });
let printCalls = 0;
printDom.window.print = () => { printCalls += 1; };
printDom.window.eval(printJs);
assert.equal(printDom.window.document.getElementById('print-kids-notes').hidden, false, 'print control is exposed after its handler loads');
printDom.window.document.getElementById('print-kids-notes').click();
assert.equal(printCalls, 1, 'the print control invokes the browser print dialog once');
printDom.window.close();

const aboutGraph = schemaFrom(about, 'about')['@graph'];
const org = aboutGraph.find((node) => Array.isArray(node['@type']) && node['@type'].includes('EducationalOrganization'));
assert.equal(org['@id'], 'https://ekguru.shop/#org');
assert.equal(org.founder.url, 'https://ekguru.shop/about/');
assert.ok(org.founder.sameAs.includes('https://www.linkedin.com/in/itstheprakash/'));
assert.match(about, /href="\/kids-notes\/"/);
assert.match(about, /id="founder"/);

assert.match(books, /Learn Hindi with Devanagari, Roman Hindi and English/);
const booksGraph = schemaFrom(books, 'books')['@graph'];
const freeBook = booksGraph.find((node) => node['@type'] === 'Book');
assert.equal(freeBook.name, 'My First Hindi Photo Book');
assert.equal(freeBook.isAccessibleForFree, true);
assert.ok(fs.existsSync(path.join(root, 'books/my-first-hindi-photo-book.pdf')));
assert.match(books, /Download free PDF/);
assert.match(books, /Want guided conversation practice alongside a book\?/);
assert.match(books, /href="\/find-tutors\.html">Explore independent Hindi tutor profiles/);
for (const href of ['/learn/hindi-alphabet-for-beginners/', '/learn/hindi-sentence-structure/', '/learn/hindi-phrases-for-travel/', '/daily-hindi/']) {
  assert.ok(books.includes(`href="${href}"`), `books page links to ${href}`);
  assert.ok(fs.existsSync(path.join(root, href.slice(1), 'index.html')), `${href} target exists`);
}

const searchIndex = JSON.parse(fs.readFileSync(path.join(root, 'search-index.json'), 'utf8'));
assert.ok(!searchIndex.some((row) => row.u === 'kids-notes/'), 'new noindex kids-notes page stays out of site search until owner approval');

const sitemapText = fs.readdirSync(root).filter((name) => /^sitemap.*\.xml$/.test(name)).map((name) => fs.readFileSync(path.join(root, name), 'utf8')).join('\n');
assert.ok(sitemapText.includes('<loc>https://ekguru.shop/books/</loc>'), '/books/ is discoverable in a sitemap');
assert.ok(!sitemapText.includes('<loc>https://ekguru.shop/kids-notes/</loc>'), 'new kids-notes page remains out of sitemaps until owner approval');

console.log('ok: kids notes content, print rules, metadata, schema, discovery CTAs, internal links, About founder entity, book pathways and sitemap entries');
