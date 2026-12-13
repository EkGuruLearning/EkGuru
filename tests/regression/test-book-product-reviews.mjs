/* Product-page reviews come from the spreadsheet, and nothing else.

   The rule this test protects is the one that costs most if broken:
   a review on a book page must be a row a real buyer wrote. So we
   check three things — a good row paints, a bad row is refused with a
   reason, and an empty sheet leaves the honest "No reviews yet". */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {JSDOM} from 'jsdom';

const ROOT = path.resolve(import.meta.dirname, '../..');
const PAGE = path.join(ROOT, 'books/08/index.html');

function boot(rows) {
  const html = fs.readFileSync(PAGE, 'utf8');
  const dom = new JSDOM(html, {runScripts: 'outside-only', url: 'https://ekguru.shop/books/08/'});
  const {window} = dom;
  window.fetch = () => new Promise(() => {});   /* never resolve: no network */
  window.localStorage.clear();
  window.eval(fs.readFileSync(path.join(ROOT, 'js/reviews.js'), 'utf8'));
  window.EkGuruReviews.applyRows(rows);
  return window;
}

const good = {
  product: '08', name: 'Priya S.', date: '2026-11-02', stars: '5',
  text: 'My daughter read her first two-letter word on page 9 without help.',
  source: 'website'
};

test('a valid sheet row paints on the product page', () => {
  const w = boot([good]);
  const host = w.document.querySelector('[data-eg-product-reviews="08"]');
  assert.ok(host, 'the product page carries a live review host');
  assert.equal(host.getAttribute('data-reviews-loaded'), '1');
  assert.match(host.textContent, /Priya S\./);
  assert.match(host.textContent, /5\.0/);
  assert.match(host.textContent, /1 review(?!s)/);
  assert.doesNotMatch(host.textContent, /No reviews yet/);
});

test('an empty sheet leaves the honest empty state', () => {
  const w = boot([]);
  const host = w.document.querySelector('[data-eg-product-reviews="08"]');
  assert.equal(host.getAttribute('data-reviews-loaded'), null);
  assert.match(host.textContent, /No reviews yet/);
});

test('a row that breaks the rules is refused, not rendered', () => {
  const w = boot([
    {...good, name: 'Impossible Stars', stars: '9'},
    {...good, name: 'Marketplace Copy', source: 'preply'},
    {...good, name: 'No Date Given', date: 'sometime in May'}
  ]);
  const host = w.document.querySelector('[data-eg-product-reviews="08"]');
  assert.equal(host.getAttribute('data-reviews-loaded'), null, 'every row is bad for book 08');
  assert.match(host.textContent, /No reviews yet/);
  assert.doesNotMatch(host.textContent, /Impossible Stars/);
  assert.doesNotMatch(host.textContent, /Marketplace Copy/);
  assert.doesNotMatch(host.textContent, /No Date Given/);
});

test('a short review is allowed — the owner reads every row before it goes live', () => {
  /* MIN_TEXT is 1 on purpose: the sheet's `status` column is the gate,
     not a character count. Asserting a minimum here would mean editing
     the owner's policy to make a test pass. */
  const w = boot([{...good, name: 'Short But Real', text: 'Good for my son.'}]);
  const host = w.document.querySelector('[data-eg-product-reviews="08"]');
  assert.equal(host.getAttribute('data-reviews-loaded'), '1');
  assert.match(host.textContent, /Short But Real/);
});

test('a row for another book never appears on this page', () => {
  const w = boot([{...good, product: '09', name: 'Someone Else'}]);
  const host = w.document.querySelector('[data-eg-product-reviews="08"]');
  assert.doesNotMatch(host.textContent, /Someone Else/);
});
