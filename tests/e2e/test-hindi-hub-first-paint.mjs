#!/usr/bin/env node
/* Requires a running local preview and CHROME_PATH. No production traffic. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';

const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) && base.protocol === 'http:');
assert.ok(process.env.CHROME_PATH, 'CHROME_PATH must name a local Chromium binary');
const pages = {
  hindi: {url:'/learn/hindi/', path:'learn/hindi/index.html', marker:'hindi-hub-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','h1','.eg-byline','.eg-review-notice','.hh-intro'],
    link:'.hh-intro a', expected:'foundation/swar/'},
  materials: {url:'/materials/', path:'materials/index.html', marker:'materials-hub-critical', prefix:'../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.sb-hint','.meta','.sb-toc'],
    link:'[data-eg-static-toc] a', expected:'#beginner'},
  contact: {url:'/contact/', path:'contact/index.html', marker:'contact-critical', prefix:'../',
    selectors:['.hdr','.hdr-in','.logo','.pw','.contact-hero','h1','.lede','.contact-stats','.contact-grid','.cf-wrap','.cf-h','.cf-form','#cf-name','#cf-email'],
    link:'.contact-card a', expected:'mailto:support@ekguru.shop'},
  tutor: {url:'/tutor/sushila-g/', path:'tutor/sushila-g/index.html', marker:'sushila-profile-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.pr-wrap','.pr-note','.pr-article','.crumbs','.pr-head','.pr-photo','h1','.pr-role','.pr-headline','.pr-stats','.pr-cta'],
    link:'.pr-cta a', expected:'../../tutor.html?id=sushila-g'},
  preply: {url:'/ask/is-italki-or-preply-better-for-hindi/', path:'ask/is-italki-or-preply-better-for-hindi/index.html', marker:'preply-question-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.qw','.crumb','.sb-chapter','h1','.eg-byline','.sb-hint','.sb-toc','.answer'],
    link:'a[href="../../hindi/greetings/"]', expected:'../../hindi/greetings/'},
  kids: {url:'/ask/hindi-for-kids-how-to-start/', path:'ask/hindi-for-kids-how-to-start/index.html', marker:'kids-question-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.qw','.crumb','.sb-chapter','h1','.eg-byline','.sb-hint','.sb-toc','.answer'],
    link:'.answer ~ p a[href="../../books/#free-hindi-book"]', expected:'../../books/#free-hindi-book'},
  learn: {url:'/learn/', path:'learn/index.html', marker:'learn-index-critical', prefix:'../',
    selectors:['.hdr','.hdr-in','.logo','.lw','.crumb','.hero','h1','.eg-byline','.sb-hint','.lede','.li-nav','.li-hindi'],
    link:'.li-hindi', expected:'hindi/'},
  swar: {url:'/learn/hindi/foundation/swar/', path:'learn/hindi/foundation/swar/index.html', marker:'swar-critical', prefix:'../../../../',
    selectors:['.hdr','.hdr-in','.logo','.htr-nav','.htr-nav summary','.art','.bk-rail','.crumb','.sb-chapter','h1','.eg-byline','.eg-review-notice'],
    link:'.htr-context a', expected:'/learn/'},
  worksheets: {url:'/learn/hindi/practice/worksheets/', path:'learn/hindi/practice/worksheets/index.html', marker:'worksheets-critical', prefix:'../../../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','h1','.eg-byline','.eg-review-notice','.lede','.sb-band','#original-worksheets'],
    link:'#original-worksheets a', expected:'/learn/hindi/practice/worksheets/print/'},
  beginner: {url:'/learn/hindi/beginner/', path:'learn/hindi/beginner/index.html', marker:'beginner-critical', prefix:'../../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.eg-review-notice','.lede','#first-hindi-steps','#first-hindi-steps-title'],
    link:'#first-hindi-steps a', expected:'/toolbox/hindi-alphabet/'},
  alphabet: {url:'/learn/hindi-alphabet-for-beginners/', path:'learn/hindi-alphabet-for-beginners/index.html', marker:'alphabet-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.sb-toc','.pg-note'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  vowels: {url:'/learn/hindi-how-to-write-vowels/', path:'learn/hindi-how-to-write-vowels/index.html', marker:'vowels-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.sb-toc','.pg-note'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  consonants: {url:'/learn/hindi-how-to-write-consonants/', path:'learn/hindi-how-to-write-consonants/index.html', marker:'consonants-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.sb-toc','.pg-note'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  barakhadi: {url:'/learn/hindi-barakhadi/', path:'learn/hindi-barakhadi/index.html', marker:'barakhadi-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.sb-toc','.pg-note'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  name: {url:'/learn/write-your-name-in-hindi/', path:'learn/write-your-name-in-hindi/index.html', marker:'name-guide-critical', prefix:'../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.sb-toc','.pg-note'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  'bn-worksheets': {url:'/learn/bengali/practice/worksheets/', path:'learn/bengali/practice/worksheets/index.html', marker:'bengali-worksheets-critical', prefix:'../../../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.eg-review-notice','.sb-toc','.lede'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  'gu-worksheets': {url:'/learn/gujarati/practice/worksheets/', path:'learn/gujarati/practice/worksheets/index.html', marker:'gujarati-worksheets-critical', prefix:'../../../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.eg-review-notice','.sb-toc','.lede'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  'kn-worksheets': {url:'/learn/kannada/practice/worksheets/', path:'learn/kannada/practice/worksheets/index.html', marker:'kannada-worksheets-critical', prefix:'../../../../',
    selectors:['.hdr','.hdr-in','.logo','.language-status-notice','.art','.crumb','.sb-chapter','h1','.eg-byline','.eg-review-notice','.sb-toc','.lede'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  'ml-worksheets': {url:'/learn/malayalam/practice/worksheets/', path:'learn/malayalam/practice/worksheets/index.html', marker:'malayalam-worksheets-critical', prefix:'../../../../',
    selectors:['.hdr','.hdr-in','.logo','.language-status-notice','.art','.crumb','.sb-chapter','h1','.eg-byline','.eg-review-notice','.sb-toc','.lede'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},
  'mr-worksheets': {url:'/learn/marathi/practice/worksheets/', path:'learn/marathi/practice/worksheets/index.html', marker:'marathi-worksheets-critical', prefix:'../../../../',
    selectors:['.hdr','.hdr-in','.logo','.art','.crumb','.sb-chapter','h1','.eg-byline','.eg-review-notice','.sb-toc','.lede'],
    link:'[data-eg-static-toc] a', expected:'#sb-s1'},


};
const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 2 && args[0] === '--page' && pages[args[1]]));
const config = pages[args[1] || 'hindi'];
const url = new URL(config.url, base);
const page = fs.readFileSync(config.path, 'utf8');
const marker = new RegExp(`<!-- ekguru:${config.marker}:start -->[\\s\\S]*?<!-- ekguru:${config.marker}:end -->`);
assert.match(page, marker);
let original = page.replace(marker, `<link href="${config.prefix}css/style.min.css" rel="stylesheet"/>`);
if (['swar-critical','worksheets-critical','beginner-critical','alphabet-critical','vowels-critical','consonants-critical','barakhadi-critical','name-guide-critical','bengali-worksheets-critical','gujarati-worksheets-critical','kannada-worksheets-critical','malayalam-worksheets-critical','marathi-worksheets-critical'].includes(config.marker)) {
  const name = config.marker.replace('-critical', '');
  const storybookMarker = new RegExp(`<!-- ekguru:${name}-storybook-critical:start -->[\\s\\S]*?<!-- ekguru:${name}-storybook-critical:end -->`);
  assert.match(original, storybookMarker);
  original = original.replace(storybookMarker, `<link rel="stylesheet" href="${config.prefix}css/storybook.css">`);
}
const browser = await puppeteer.launch({executablePath: process.env.CHROME_PATH, headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage']});
async function visit(width, theme, mode) {
  const p = await browser.newPage();
  await p.setViewport({width, height: 844});
  if (mode === 'nojs') await p.setJavaScriptEnabled(false);
  else await p.evaluateOnNewDocument(t => {
    localStorage.setItem('ekguru:theme:v2', t);
    localStorage.removeItem('ekguru.book./learn/hindi/foundation/swar/');
  }, theme);
  await p.setRequestInterception(true);
  let blockFullCSS = mode === 'critical';
  p.on('request', req => {
    if (req.isNavigationRequest() && mode === 'baseline')
      req.respond({status:200, contentType:'text/html; charset=utf-8', body:original});
    else if (blockFullCSS && (new URL(req.url()).pathname === '/css/style.min.css' ||
      (['swar-critical','worksheets-critical','beginner-critical','alphabet-critical','vowels-critical','consonants-critical','barakhadi-critical','name-guide-critical','bengali-worksheets-critical','gujarati-worksheets-critical','kannada-worksheets-critical','malayalam-worksheets-critical','marathi-worksheets-critical'].includes(config.marker) && new URL(req.url()).pathname === '/css/storybook.css'))) req.abort();
    else if (new URL(req.url()).origin === url.origin) req.continue();
    else req.abort();
  });
  try {
    await p.goto(url.href, {waitUntil:'networkidle0', timeout:45000});
    const result = await p.evaluate((selectors, link) => {
      return {
        positions: Object.fromEntries(selectors.map(s => {
          const el = document.querySelector(s);
          if (!el) return [s, null];
          const r = el.getBoundingClientRect();
          return [s, [r.x, r.y, r.width, r.height]];
        })),
        stylesheet: [...document.styleSheets].some(s => s.href && new URL(s.href).pathname === '/css/style.min.css'),
        storybookStylesheet: [...document.styleSheets].some(s => s.href && new URL(s.href).pathname === '/css/storybook.css'),
        firstLink: document.querySelector(link).getAttribute('href'),
      };
    }, config.selectors, config.link);
    if (mode === 'critical' && width === 390) {
      await p.click('.burger');
      await new Promise(resolve => setTimeout(resolve, 500)); // allow the drawer transition
      const open = await p.evaluate(() => ({expanded: document.querySelector('.burger').getAttribute('aria-expanded'),
        rect: document.querySelector('.nav').getBoundingClientRect().toJSON()}));
      assert.equal(open.expanded, 'true');
      assert.ok(open.rect.left < width && open.rect.right > 0, 'mobile menu visible with critical CSS');
      await p.keyboard.press('Escape');
      assert.equal(await p.$eval('.burger', el => el.getAttribute('aria-expanded')), 'false');
      await new Promise(resolve => setTimeout(resolve, 500)); // drawer/backdrop exit transition
      if (config.marker === 'materials-hub-critical') {
        // The privacy notice appears after a delay; dismiss without changing
        // consent before testing controls underneath it.
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        assert.ok(await p.$eval('[data-eg-static-toc]', el => el.open));
        await p.click('[data-eg-static-toc] a[href="#alphabet"]');
        assert.equal(new URL(p.url()).hash, '#alphabet');
        assert.equal(await p.$eval('#alphabet', el => el.textContent), 'Alphabet');
      }
      if (config.marker === 'preply-question-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$eval('.sb-toc', els => els.length), 1);
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        assert.ok(await p.$eval('[data-eg-static-toc]', el => el.open));
        await p.click('[data-eg-static-toc] a[href="#teaching-notes"]');
        assert.equal(new URL(p.url()).hash, '#teaching-notes');
        assert.equal(await p.$eval('#teaching-notes', el => el.textContent), 'Hindi teaching notes for online lessons');
        assert.ok(await p.$('[data-sb-say]'), 'Hindi speaking controls still mount');
      }
      if (config.marker === 'kids-question-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$('.sb-toc').then(items => items.length), 1);
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        assert.ok(await p.$eval('[data-eg-static-toc]', el => el.open));
        await p.click('[data-eg-static-toc] a[href="#books-and-support"]');
        assert.equal(new URL(p.url()).hash, '#books-and-support');
        assert.equal(await p.$eval('#books-and-support', el => el.textContent), 'Hindi books and support for parents and teachers');
      }
      if (config.marker === 'barakhadi-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$eval('.sb-toc', els => els.length), 1);
        assert.ok(await p.$('[data-eg-keys-anchor] + .sb-keys'));
        assert.ok(await p.evaluate(() => Boolean(window.EkGuruGlobalSRS && window.EkGuruSRS && window.EkGuruSRS._shared)));
        assert.equal(await p.$$eval('table.bara tbody tr', els => els.length), 33);
        assert.equal(await p.$$eval('table.bara tbody td button', els => els.length), 429);
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        await p.click('[data-eg-static-toc] a[href="#sb-s2"]');
        assert.equal(new URL(p.url()).hash, '#sb-s2');
        assert.ok(await p.$eval('.bara-wrap', el => el.scrollWidth > el.clientWidth), 'wide chart stays inside a scrollable wrapper');
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no document-wide mobile overflow');
        const button = await p.$('#lesson-complete button');
        await button.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'true');
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'false');
      }
      if (config.marker === 'consonants-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$eval('.sb-toc', els => els.length), 1);
        assert.ok(await p.$('[data-eg-keys-anchor] + .sb-keys'));
        assert.ok(await p.evaluate(() => Boolean(window.EkGuruGlobalSRS && window.EkGuruSRS && window.EkGuruSRS._shared)));
        assert.equal(await p.$$eval('.trace-grid .trace-cell', els => els.length), 33);
        assert.equal(await p.$$eval('.trace-grid button[data-sb-say]', els => els.length), 33);
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        await p.click('[data-eg-static-toc] a[href="#sb-s7"]');
        assert.equal(new URL(p.url()).hash, '#sb-s7');
        const button = await p.$('#lesson-complete button');
        await button.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'true');
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'false');
      }
      if (config.marker === 'vowels-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$eval('.sb-toc', els => els.length), 1);
        assert.ok(await p.$('[data-eg-keys-anchor] + .sb-keys'));
        assert.ok(await p.evaluate(() => Boolean(window.EkGuruGlobalSRS && window.EkGuruSRS && window.EkGuruSRS._shared)));
        assert.equal(await p.$$eval('.trace-grid .trace-cell', els => els.length), 13);
        assert.equal(await p.$$eval('.trace-grid button[data-sb-say]', els => els.length), 13);
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        await p.click('[data-eg-static-toc] a[href="#sb-s2"]');
        assert.equal(new URL(p.url()).hash, '#sb-s2');
        const button = await p.$('#lesson-complete button');
        await button.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'true');
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'false');
      }
      if (config.marker === 'alphabet-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$eval('.sb-toc', els => els.length), 1);
        assert.ok(await p.$('[data-eg-keys-anchor] + .sb-keys'), 'the generated word strip stays beside the lesson exercise');
        assert.ok(await p.evaluate(() => Boolean(window.EkGuruGlobalSRS && window.EkGuruSRS && window.EkGuruSRS._shared)));
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        await p.click('[data-eg-static-toc] a[href="#sb-s2"]');
        assert.equal(new URL(p.url()).hash, '#sb-s2');
        assert.equal(await p.$eval('#sb-s2', el => el.textContent), 'The vowels — 11 to learn');
        const firstCard = await p.$('.vcard');
        await firstCard.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await firstCard.click();
        assert.ok(await firstCard.evaluate(el => el.classList.contains('flip')), 'vowel cards remain interactive');
        const button = await p.$('#lesson-complete button');
        await button.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'true');
        await button.click();
        assert.equal(await button.evaluate(el => el.getAttribute('aria-pressed')), 'false');
      }
      if (config.marker === 'beginner-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$eval('.sb-toc', els => els.length), 1);
        await p.$eval('[data-eg-static-toc] summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('[data-eg-static-toc] summary');
        assert.ok(await p.$eval('[data-eg-static-toc]', el => el.open));
        await p.click('[data-eg-static-toc] a[href="#sb-s3"]');
        assert.equal(new URL(p.url()).hash, '#sb-s3');
        assert.equal(await p.$eval('#sb-s3', el => el.textContent), 'The order to learn in');
        await p.waitForFunction(() => document.querySelector('.sb-hero img').naturalWidth > 0);
        const image = await p.$eval('.sb-hero img', el => ({lazy: el.loading, ratio: el.naturalWidth / el.naturalHeight}));
        assert.equal(image.lazy, 'lazy');
        assert.ok(Math.abs(image.ratio - 1.5) < 0.01);
      }
      if (config.marker === 'learn-index-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.equal(await p.$$eval('.li-card', cards => cards.length), 17);
        assert.ok(await p.$('.li-nav a[href="#li-world"]'));
        await p.$eval('.li-hindi', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        blockFullCSS = false;
        await Promise.all([p.waitForNavigation({waitUntil:'networkidle0'}), p.click('.li-hindi')]);
        assert.equal(new URL(p.url()).pathname, '/learn/hindi/');
      }
      if (config.marker === 'swar-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        await p.$eval('.bk-next', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        assert.match(await p.$eval('.bk-label', el => el.textContent), /^Step 1 /);
        await p.click('.bk-next');
        assert.match(await p.$eval('.bk-label', el => el.textContent), /^Step 2 /);
        await p.$eval('.bk-toggle', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('.bk-toggle');
        assert.equal(await p.$eval('.bk-toggle', el => el.getAttribute('aria-pressed')), 'true');
        assert.ok(await p.$eval('.bk-leaf:not([hidden])', el => !!el));
        await p.$eval('.htr-nav summary', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('.htr-nav summary');
        assert.ok(await p.$eval('.htr-nav details', el => el.open));
      }
      if (config.marker === 'sushila-profile-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        assert.ok(await p.$('[data-eg-review-form] input[name="booking_id"]'));
        assert.ok((await p.$eval('.pr-cta a:nth-child(2)', el => el.getAttribute('href'))).startsWith('mailto:'));
        blockFullCSS = false; // the destination must load its normal styles
        await Promise.all([p.waitForNavigation({waitUntil:'networkidle0'}), p.click('.pr-cta a')]);
        assert.equal(new URL(p.url()).pathname, '/tutor.html');
        assert.equal(new URL(p.url()).searchParams.get('id'), 'sushila-g');
        const closeNext = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNext && await closeNext.isVisible()) await closeNext.click();
        await p.$eval('#profile [data-book="sushila-g"]', el => el.scrollIntoView({block:'center',behavior:'instant'}));
        await new Promise(resolve => setTimeout(resolve, 500));
        await p.click('#profile [data-book="sushila-g"]');
        await p.waitForSelector('.bk-modal[role="dialog"]', {visible:true,timeout:10000});
        // Deliberately stop before completing or sending an enquiry.
      }
      if (config.marker === 'contact-critical' && theme === 'light') {
        const closeNotice = await p.waitForSelector('#consent-close', {timeout:4000}).catch(() => null);
        if (closeNotice && await closeNotice.isVisible()) await closeNotice.click();
        // No message leaves the test: reject a mocked relay and check the
        // validation and recovery path while the full CSS is blocked.
        await p.evaluate(() => {
          window.EkGuruMail.contact = data => { window.__sent = data; return Promise.reject(new Error('Network unavailable')); };
        });
        await p.click('.cf-send');
        assert.equal(await p.$eval('#cf-name', el => el.getAttribute('aria-invalid')), 'true');
        assert.equal(await p.evaluate(() => !!window.__sent), false);
        await p.type('#cf-name', 'Test Person');
        await p.type('#cf-email', 'test@example.com');
        await p.type('#cf-message', 'A test message that is not sent.');
        assert.equal(await p.$eval('.cf-count', el => el.textContent), '32 / 4000');
        await p.click('.cf-send');
        await p.waitForFunction(() => !document.querySelector('.cf-err').hidden);
        assert.equal(await p.$eval('#cf-message', el => el.value), 'A test message that is not sent.');
        assert.ok((await p.$eval('.cf-err a', el => el.getAttribute('href'))).startsWith('mailto:'));
        assert.equal(await p.$eval('.cf-send', el => el.disabled), false);
        assert.equal(await p.evaluate(() => window.__sent.email), 'test@example.com');
      }
    }
    if (mode === 'nojs' && config.marker === 'preply-question-critical') {
      assert.ok(await p.$eval('[data-eg-static-toc]', el => !el.open));
      await p.click('[data-eg-static-toc] summary');
      assert.ok(await p.$eval('[data-eg-static-toc]', el => el.open));
      await p.click('[data-eg-static-toc] a[href="#teaching-notes"]');
      assert.equal(new URL(p.url()).hash, '#teaching-notes');
    }
    if (mode === 'nojs' && config.marker === 'kids-question-critical') {
      assert.ok(await p.$eval('[data-eg-static-toc]', el => !el.open));
      await p.click('[data-eg-static-toc] summary');
      assert.ok(await p.$eval('[data-eg-static-toc]', el => el.open));
      await p.click('[data-eg-static-toc] a[href="#books-and-support"]');
      assert.equal(new URL(p.url()).hash, '#books-and-support');
    }
    if (mode === 'nojs' && config.marker === 'barakhadi-critical') {
      assert.ok(await p.$eval('[data-eg-static-toc]', el => !el.open));
      await p.click('[data-eg-static-toc] summary');
      await p.click('[data-eg-static-toc] a[href="#sb-s2"]');
      assert.equal(new URL(p.url()).hash, '#sb-s2');
      assert.equal(await p.$$eval('table.bara tbody tr', els => els.length), 33);
      assert.match(await p.$eval('table.bara tbody tr', el => el.innerText), /क/);
      assert.ok(await p.$('.quiz details summary'));
    }
    if (mode === 'nojs' && config.marker === 'consonants-critical') {
      assert.ok(await p.$eval('[data-eg-static-toc]', el => !el.open));
      await p.click('[data-eg-static-toc] summary');
      await p.click('[data-eg-static-toc] a[href="#sb-s1"]');
      assert.equal(new URL(p.url()).hash, '#sb-s1');
      assert.match(await p.$eval('.trace-grid', el => el.innerText), /क.*ख/);
      assert.equal(await p.$$eval('.trace-grid noscript p', els => els.length), 6);
      assert.ok(await p.$('.quiz details summary'));
    }
    if (mode === 'nojs' && config.marker === 'vowels-critical') {
      assert.ok(await p.$eval('[data-eg-static-toc]', el => !el.open));
      await p.click('[data-eg-static-toc] summary');
      await p.click('[data-eg-static-toc] a[href="#sb-s2"]');
      assert.equal(new URL(p.url()).hash, '#sb-s2');
      assert.match(await p.$eval('.trace-grid', el => el.innerText), /अ.*आ/);
      assert.equal(await p.$$eval('.trace-grid noscript p', els => els.length), 5);
      assert.ok(await p.$('.quiz details summary'));
    }
    if (mode === 'nojs' && config.marker === 'alphabet-critical') {
      assert.ok(await p.$eval('[data-eg-static-toc]', el => !el.open));
      await p.click('[data-eg-static-toc] summary');
      await p.click('[data-eg-static-toc] a[href="#sb-s3"]');
      assert.equal(new URL(p.url()).hash, '#sb-s3');
      assert.ok(await p.$('table tbody tr'));
      assert.ok(await p.$('.quiz details summary'));
    }
    if (mode === 'nojs' && config.marker === 'swar-critical') {
      assert.ok(await p.$('.fd-letter'));
      assert.ok(await p.$eval('.htr-nav details', el => !el.open));
      assert.equal(await p.$('.bk-next'), null);
    }
    if (mode === 'nojs' && config.marker === 'contact-critical') {
      assert.ok((await p.$eval('.cf-form', el => el.getAttribute('action'))).startsWith('mailto:'));
      assert.ok(await p.$('#cf-message'));
    }
    return result;
  } finally { await p.close(); }
}
try {
  for (const width of [390, 1280]) for (const theme of ['light', 'dark', 'contrast']) {
    const baseline = await visit(width, theme, 'baseline');
    const critical = await visit(width, theme, 'critical');
    for (const [selector, dims] of Object.entries(baseline.positions)) {
      assert.ok(dims && critical.positions[selector], `${selector} must exist in both JS views`);
      dims.forEach((value, i) => assert.ok(Math.abs(value - critical.positions[selector][i]) <= 3,
        `${width}/${theme}: ${selector} shifts before full CSS (baseline ${dims}, critical ${critical.positions[selector]})`));
    }
  }
  const nojs = await visit(390, 'light', 'nojs');
  assert.ok(nojs.stylesheet, 'no-JS visitors receive the full stylesheet');
  if (['swar-critical','worksheets-critical','beginner-critical','alphabet-critical','vowels-critical','consonants-critical','barakhadi-critical','name-guide-critical','bengali-worksheets-critical','gujarati-worksheets-critical','kannada-worksheets-critical','malayalam-worksheets-critical','marathi-worksheets-critical'].includes(config.marker)) assert.ok(nojs.storybookStylesheet, 'no-JS visitors receive the full storybook stylesheet');
  assert.equal(nojs.firstLink, config.expected);
  console.log(`PASS ${config.url} first paint: mobile/desktop, themes, menu and no-JS fallback`);
} finally { await browser.close(); }
