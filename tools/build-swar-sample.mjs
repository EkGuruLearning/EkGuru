import { execFileSync } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'books/samples');
const font = await readFile(path.join(root, 'images/fonts/noto-sans-devanagari-700.woff2'), 'base64');
const sheets = [
  [
    { letter: 'अ', sound: 'a', word: 'अनार', gloss: 'anaar · pomegranate' },
    { letter: 'आ', sound: 'aa', word: 'आम', gloss: 'aam · mango' },
  ],
  [
    { letter: 'इ', sound: 'i', word: 'इमली', gloss: 'imli · tamarind' },
    { letter: 'ई', sound: 'ee', word: 'ईख', gloss: 'eekh · sugarcane' },
  ],
];
const learn = 'https://ekguru.shop/learn/hindi-how-to-write-vowels/#free-swar-worksheet';
const workbook = 'https://ekguru.shop/books/?book=306-02&amp;gateway=razorpay';

function practice({ letter, sound, word, gloss }) {
  return `<section class="practice">
    <div class="example">
      <span lang="hi" class="letter">${letter}</span>
      <div><p class="word"><span lang="hi">${word}</span><span class="transcript">${gloss}</span></p><p class="sound">Say the sound <strong>${sound}</strong></p></div>
    </div>
    <p class="instruction">Trace the three light letters. Then try two on your own.</p>
    <div class="targets" aria-label="Three tracing boxes and two empty boxes"><span lang="hi">${letter}</span><span lang="hi">${letter}</span><span lang="hi">${letter}</span><span></span><span></span></div>
  </section>`;
}

const pages = sheets.map((letters, i) => `<article>
  <header>
    <p class="brand">EkGuru Learning</p>
    <h1>Hindi Swar Tracing</h1>
    <p class="subtitle"><span lang="hi">हिंदी स्वर</span> · Ages 3–6 · Sheet ${i + 1} of ${sheets.length}</p>
    <p class="intro">Say each letter and word together. Trace with a finger first and use a pencil when ready.</p>
    <p class="name">Name <span></span></p>
  </header>
  ${letters.map(practice).join('')}
  <footer><a href="${learn}">Free worksheet and vowel guide</a><a href="${workbook}">Full Hindi Swar Practice workbook</a></footer>
</article>`).join('');

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Hindi Swar Tracing Worksheet | EkGuru</title>
<style>
  @font-face { font-family:NotoDevanagari; src:url(data:font/woff2;base64,${font}) format("woff2"); font-weight:700; }
  @page { size:A4 portrait; margin:0; }
  * { box-sizing:border-box; }
  body { margin:0; color:#1e2329; font:12pt Arial,sans-serif; }
  article { position:relative; width:210mm; height:296.8mm; padding:15mm 15mm 14mm; break-inside:avoid; }
  article + article { break-before:page; }
  [lang="hi"] { font-family:NotoDevanagari,sans-serif; font-weight:700; }
  p,h1 { margin:0; }
  header { border-bottom:1px solid #9aa2a4; padding-bottom:7mm; margin-bottom:9mm; }
  .brand { color:#2e4c40; font-size:10pt; font-weight:700; letter-spacing:.10em; text-transform:uppercase; }
  h1 { margin:4mm 0 .5mm; font-size:33pt; letter-spacing:-.035em; }
  .subtitle { font-size:12pt; color:#484f53; }
  .subtitle span { font-size:15pt; }
  .intro { margin-top:5mm; }
  .name { display:flex; align-items:baseline; gap:3mm; margin-top:5mm; }
  .name span { display:inline-block; width:65mm; border-bottom:1px solid #747d7c; }
  .practice { margin-bottom:9mm; padding:5mm 5.5mm 6mm; border:1px solid #a9b1ac; border-radius:3mm; }
  .example { display:grid; grid-template-columns:33mm 1fr; align-items:center; gap:6mm; }
  .letter { display:grid; place-items:center; height:34mm; font-size:59pt; line-height:1.06; border:1px solid #a9b1ac; background:#f4f7f4; border-radius:3mm; padding-top:2mm; }
  .word > span:first-child { display:block; font-size:31pt; line-height:1.17; }
  .transcript { font-size:11pt; color:#41494d; }
  .sound { margin-top:3mm; font-size:11pt; }
  .instruction { margin:5mm 0 3mm; font-size:11pt; }
  .targets { display:grid; grid-template-columns:repeat(5,1fr); gap:2.5mm; }
  .targets span { display:grid; place-items:center; border:1px solid #a9b1ac; border-radius:2mm; height:26mm; padding-top:2mm; font-size:45pt; line-height:1.06; color:#a1a7a6; }
  footer { display:flex; justify-content:space-between; gap:4mm; border-top:1px solid #9aa2a4; padding:4mm 0; position:absolute; left:15mm; right:15mm; bottom:10mm; font-size:10pt; }
  footer a { color:#244c40; text-underline-offset:.18em; }
</style></head><body>${pages}</body></html>`;

if (!process.env.CHROME_PATH) throw new Error('Set CHROME_PATH to a Chromium or Chrome executable.');
execFileSync('pdftoppm', ['-v'], { stdio: 'ignore' });
await mkdir(output, { recursive: true });
const pdf = path.join(output, 'hindi-swar-tracing-worksheet.pdf');
const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH, headless: true });
try {
  const page = await browser.newPage();
  await page.setContent(html);
  await page.evaluate(() => document.fonts.ready);
  await page.pdf({
    path: pdf,
    preferCSSPageSize: true,
    printBackground: true,
  });
} finally {
  await browser.close();
}
execFileSync('pdftoppm', [
  '-f', '1', '-l', '1', '-r', '83', '-singlefile', '-jpeg',
  pdf, path.join(output, 'hindi-swar-tracing-preview'),
]);
