#!/usr/bin/env node
/* Rebuild first-paint CSS for a supported page from the *same* full bundle.
 *
 * Start the local preview (npm start), set CHROME_PATH to a Chromium binary,
 * then run: node tools/build-hindi-hub-critical.mjs [--page materials|contact|tutor|learn|swar|swar-storybook|kids]
 * Apply the generated result with the relevant page builder afterwards.
 *
 * Samples three widths and light/dark/contrast themes. The ordinary bundle is
 * still loaded for every visitor; this is only a first-paint subset. Always
 * check responsive layout, navigation, no-JS and Lighthouse after updating.
 * External requests are blocked, and only a loopback preview is permitted.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import puppeteer from 'puppeteer-core';
import * as cssTree from 'css-tree';

const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) || base.protocol !== 'http:') {
  throw new Error('EKGURU_PREVIEW_URL must be an HTTP loopback preview');
}
if (!process.env.CHROME_PATH) throw new Error('Set CHROME_PATH to a local Chromium executable');
const pages = {
  hindi: {path: 'learn/hindi/index.html', route: '/learn/hindi/', output: 'css/hindi-hub-critical.css',
    marker: 'hindi-hub-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  materials: {path: 'materials/index.html', route: '/materials/', output: 'css/materials-hub-critical.css',
    marker: 'materials-hub-critical', link: '<link href="../css/style.min.css" rel="stylesheet"/>'},
  contact: {path: 'contact/index.html', route: '/contact/', output: 'css/contact-critical.css',
    marker: 'contact-critical', link: '<link href="../css/style.min.css" rel="stylesheet"/>'},
  tutor: {path: 'tutor/sushila-g/index.html', route: '/tutor/sushila-g/', output: 'css/sushila-profile-critical.css',
    marker: 'sushila-profile-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  preply: {path: 'ask/is-italki-or-preply-better-for-hindi/index.html', route: '/ask/is-italki-or-preply-better-for-hindi/', output: 'css/preply-question-critical.css',
    marker: 'preply-question-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  kids: {path: 'ask/hindi-for-kids-how-to-start/index.html', route: '/ask/hindi-for-kids-how-to-start/', output: 'css/kids-question-critical.css',
    marker: 'kids-question-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  learn: {path: 'learn/index.html', route: '/learn/', output: 'css/learn-index-critical.css',
    marker: 'learn-index-critical', link: '<link href="../css/style.min.css" rel="stylesheet"/>'},
  swar: {path: 'learn/hindi/foundation/swar/index.html', route: '/learn/hindi/foundation/swar/', output: 'css/swar-critical.css',
    marker: 'swar-critical', link: '<link rel="stylesheet" href="../../../../css/style.min.css">'},
  'swar-storybook': {path: 'learn/hindi/foundation/swar/index.html', route: '/learn/hindi/foundation/swar/', output: 'css/swar-storybook-critical.css',
    marker: 'swar-storybook-critical', link: '<link rel="stylesheet" href="../../../../css/storybook.css">', source: 'css/storybook.css'},
  worksheets: {path: 'learn/hindi/practice/worksheets/index.html', route: '/learn/hindi/practice/worksheets/', output: 'css/worksheets-critical.css',
    marker: 'worksheets-critical', link: '<link rel="stylesheet" href="../../../../css/style.min.css">'},
  'worksheets-storybook': {path: 'learn/hindi/practice/worksheets/index.html', route: '/learn/hindi/practice/worksheets/', output: 'css/worksheets-storybook-critical.css',
    marker: 'worksheets-storybook-critical', link: '<link rel="stylesheet" href="../../../../css/storybook.css">', source: 'css/storybook.css'},
  beginner: {path: 'learn/hindi/beginner/index.html', route: '/learn/hindi/beginner/', output: 'css/beginner-critical.css',
    marker: 'beginner-critical', link: '<link href="../../../css/style.min.css" rel="stylesheet"/>'},
  'beginner-storybook': {path: 'learn/hindi/beginner/index.html', route: '/learn/hindi/beginner/', output: 'css/beginner-storybook-critical.css',
    marker: 'beginner-storybook-critical', link: '<link href="../../../css/storybook.css" rel="stylesheet"/>', source: 'css/storybook.css'},
  alphabet: {path: 'learn/hindi-alphabet-for-beginners/index.html', route: '/learn/hindi-alphabet-for-beginners/', output: 'css/alphabet-critical.css',
    marker: 'alphabet-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  'alphabet-storybook': {path: 'learn/hindi-alphabet-for-beginners/index.html', route: '/learn/hindi-alphabet-for-beginners/', output: 'css/alphabet-storybook-critical.css',
    marker: 'alphabet-storybook-critical', link: '<link href="../../css/storybook.css" rel="stylesheet"/>', source: 'css/storybook.css'},
  vowels: {path: 'learn/hindi-how-to-write-vowels/index.html', route: '/learn/hindi-how-to-write-vowels/', output: 'css/vowels-critical.css',
    marker: 'vowels-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  'vowels-storybook': {path: 'learn/hindi-how-to-write-vowels/index.html', route: '/learn/hindi-how-to-write-vowels/', output: 'css/vowels-storybook-critical.css',
    marker: 'vowels-storybook-critical', link: '<link href="../../css/storybook.css" rel="stylesheet"/>', source: 'css/storybook.css'},
  consonants: {path: 'learn/hindi-how-to-write-consonants/index.html', route: '/learn/hindi-how-to-write-consonants/', output: 'css/consonants-critical.css',
    marker: 'consonants-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  'consonants-storybook': {path: 'learn/hindi-how-to-write-consonants/index.html', route: '/learn/hindi-how-to-write-consonants/', output: 'css/consonants-storybook-critical.css',
    marker: 'consonants-storybook-critical', link: '<link href="../../css/storybook.css" rel="stylesheet"/>', source: 'css/storybook.css'},
  barakhadi: {path: 'learn/hindi-barakhadi/index.html', route: '/learn/hindi-barakhadi/', output: 'css/barakhadi-critical.css',
    marker: 'barakhadi-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  'barakhadi-storybook': {path: 'learn/hindi-barakhadi/index.html', route: '/learn/hindi-barakhadi/', output: 'css/barakhadi-storybook-critical.css',
    marker: 'barakhadi-storybook-critical', link: '<link href="../../css/storybook.css" rel="stylesheet"/>', source: 'css/storybook.css'},
  name: {path: 'learn/write-your-name-in-hindi/index.html', route: '/learn/write-your-name-in-hindi/', output: 'css/name-guide-critical.css',
    marker: 'name-guide-critical', link: '<link href="../../css/style.min.css" rel="stylesheet"/>'},
  'name-storybook': {path: 'learn/write-your-name-in-hindi/index.html', route: '/learn/write-your-name-in-hindi/', output: 'css/name-guide-storybook-critical.css',
    marker: 'name-guide-storybook-critical', link: '<link href="../../css/storybook.css" rel="stylesheet"/>', source: 'css/storybook.css'},
  'bn-worksheets': {path: 'learn/bengali/practice/worksheets/index.html', route: '/learn/bengali/practice/worksheets/', output: 'css/bengali-worksheets-critical.css',
    marker: 'bengali-worksheets-critical', link: '<link rel="stylesheet" href="../../../../css/style.min.css">'},
  'bn-worksheets-storybook': {path: 'learn/bengali/practice/worksheets/index.html', route: '/learn/bengali/practice/worksheets/', output: 'css/bengali-worksheets-storybook-critical.css',
    marker: 'bengali-worksheets-storybook-critical', link: '<link rel="stylesheet" href="../../../../css/storybook.css">', source: 'css/storybook.css'},
  'gu-worksheets': {path: 'learn/gujarati/practice/worksheets/index.html', route: '/learn/gujarati/practice/worksheets/', output: 'css/gujarati-worksheets-critical.css',
    marker: 'gujarati-worksheets-critical', link: '<link rel="stylesheet" href="../../../../css/style.min.css">'},
  'gu-worksheets-storybook': {path: 'learn/gujarati/practice/worksheets/index.html', route: '/learn/gujarati/practice/worksheets/', output: 'css/gujarati-worksheets-storybook-critical.css',
    marker: 'gujarati-worksheets-storybook-critical', link: '<link rel="stylesheet" href="../../../../css/storybook.css">', source: 'css/storybook.css'},
  'kn-worksheets': {path: 'learn/kannada/practice/worksheets/index.html', route: '/learn/kannada/practice/worksheets/', output: 'css/kannada-worksheets-critical.css',
    marker: 'kannada-worksheets-critical', link: '<link rel="stylesheet" href="../../../../css/style.min.css">'},
  'kn-worksheets-storybook': {path: 'learn/kannada/practice/worksheets/index.html', route: '/learn/kannada/practice/worksheets/', output: 'css/kannada-worksheets-storybook-critical.css',
    marker: 'kannada-worksheets-storybook-critical', link: '<link rel="stylesheet" href="../../../../css/storybook.css">', source: 'css/storybook.css'},
  'ml-worksheets': {path: 'learn/malayalam/practice/worksheets/index.html', route: '/learn/malayalam/practice/worksheets/', output: 'css/malayalam-worksheets-critical.css',
    marker: 'malayalam-worksheets-critical', link: '<link rel="stylesheet" href="../../../../css/style.min.css">'},
  'ml-worksheets-storybook': {path: 'learn/malayalam/practice/worksheets/index.html', route: '/learn/malayalam/practice/worksheets/', output: 'css/malayalam-worksheets-storybook-critical.css',
    marker: 'malayalam-worksheets-storybook-critical', link: '<link rel="stylesheet" href="../../../../css/storybook.css">', source: 'css/storybook.css'},
  'mr-worksheets': {path: 'learn/marathi/practice/worksheets/index.html', route: '/learn/marathi/practice/worksheets/', output: 'css/marathi-worksheets-critical.css',
    marker: 'marathi-worksheets-critical', link: '<link rel="stylesheet" href="../../../../css/style.min.css">'},
  'mr-worksheets-storybook': {path: 'learn/marathi/practice/worksheets/index.html', route: '/learn/marathi/practice/worksheets/', output: 'css/marathi-worksheets-storybook-critical.css',
    marker: 'marathi-worksheets-storybook-critical', link: '<link rel="stylesheet" href="../../../../css/storybook.css">', source: 'css/storybook.css'},
};
const args = process.argv.slice(2);
if (args.length && (args.length !== 2 || args[0] !== '--page' || !pages[args[1]])) {
  throw new Error('Usage: node tools/build-hindi-hub-critical.mjs [--page hindi|materials|contact|tutor|learn|swar|swar-storybook|kids|preply|worksheets|worksheets-storybook|beginner|beginner-storybook|alphabet|alphabet-storybook|vowels|vowels-storybook|consonants|consonants-storybook|barakhadi|barakhadi-storybook|name|name-storybook|bn-worksheets|bn-worksheets-storybook|gu-worksheets|gu-worksheets-storybook|kn-worksheets|kn-worksheets-storybook|ml-worksheets|ml-worksheets-storybook|mr-worksheets|mr-worksheets-storybook]');
}
const selected = pages[args[1] || 'hindi'];
const sourcePath = selected.source || 'css/style.min.css';
const outputPath = selected.output;
const source = fs.readFileSync(sourcePath, 'utf8');
const hash = crypto.createHash('sha256').update(source).digest('hex');
const marker = new RegExp(`<!-- ekguru:${selected.marker}:start -->[\\s\\S]*?<!-- ekguru:${selected.marker}:end -->`);
let html = fs.readFileSync(selected.path, 'utf8');
if (marker.test(html)) html = html.replace(marker, selected.link);
if (!html.includes(selected.link)) throw new Error('Page stylesheet anchor missing');
const hub = new URL(selected.route, base);
const browser = await puppeteer.launch({executablePath: process.env.CHROME_PATH, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']});
const ranges = [];
try {
  for (const width of [390, 768, 1280]) {
    for (const theme of ['light', 'dark', 'contrast']) {
      const page = await browser.newPage();
      try {
        await page.setViewport({width, height: 844});
        await page.evaluateOnNewDocument(t => localStorage.setItem('ekguru:theme:v2', t), theme);
        await page.setRequestInterception(true);
        page.on('request', request => {
          if (request.isNavigationRequest() && request.url() === hub.href) {
            request.respond({status: 200, contentType: 'text/html; charset=utf-8', body: html});
          } else if (new URL(request.url()).origin === hub.origin) request.continue();
          else request.abort();
        });
        await page.coverage.startCSSCoverage();
        await page.goto(hub.href, {waitUntil: 'networkidle0', timeout: 45000});
        if (selected.marker === 'sushila-profile-critical') {
          // This page's privacy notice and runtime sections appear after load;
          // capture their rules consistently before sampling the menu behind it.
          const close = await page.waitForSelector('#consent-close', {timeout: 5000});
          await new Promise(resolve => setTimeout(resolve, 500));
          if (await close.isVisible()) await close.click();
        }
        // Capture the mobile menu and keyboard focus as well as the static
        // first paint, so navigation remains usable while the full CSS loads.
        const menu = await page.$('.burger');
        if (menu && await menu.isVisible()) {
          await menu.click();
          const navLink = await page.$('.nav a');
          if (navLink) await navLink.focus();
        }
        const disclosure = await page.$('main details');
        if (disclosure) await disclosure.evaluate(el => { el.open = true; });
        const coverage = await page.coverage.stopCSSCoverage();
        const entry = coverage.find(x => x.url === new URL('/' + sourcePath, base).href);
        if (!entry || entry.text !== source) throw new Error('Preview bundle differs from workspace source');
        ranges.push(...entry.ranges);
      } finally { await page.close(); }
    }
  }
} finally { await browser.close(); }
ranges.sort((a, b) => a.start - b.start);
const merged = [];
for (const range of ranges) {
  const last = merged.at(-1);
  if (last && last.end >= range.start) last.end = Math.max(last.end, range.end);
  else merged.push({...range});
}
const ast = cssTree.parse(source, {positions: true});
cssTree.walk(ast, {visit: 'Rule', enter(node, item, list) {
  const start = node.loc.start.offset, end = node.loc.end.offset;
  if (!merged.some(r => r.start < end && r.end > start)) list.remove(item);
}});
cssTree.walk(ast, {visit: 'Atrule', enter(node, item, list) {
  if (node.block && node.block.children && node.block.children.size === 0) list.remove(item);
}});
const result = cssTree.generate(ast);
if (!result || /<\/style/i.test(result)) throw new Error('Unsafe or empty critical CSS');
fs.writeFileSync(outputPath, `/* Source SHA-256: ${hash}; generated by tools/build-hindi-hub-critical.mjs */\n${result}\n`);
console.log(`Wrote ${outputPath}: ${result.length} characters from ${source.length}`);
