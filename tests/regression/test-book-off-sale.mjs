/* A book switched off in the sheet must stay switched off everywhere.

   This is the bug that made "I disabled it in the sheet and nothing
   happened" true: the page kept a live buy button, because the static
   `printables` fallback was painted over the sheet's answer. A fallback
   is for "the feed did not reply", never for "the feed replied and this
   book is not for sale". */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {JSDOM} from 'jsdom';

const ROOT = path.resolve(import.meta.dirname, '../..');

function boot(page, catalogueHandler) {
  /* `page` may carry a query string (?book=03) — that is a URL, not a file. */
  const file = page.split('?')[0];
  const query = page.includes('?') ? page.slice(page.indexOf('?')) : '';
  const dom = new JSDOM(fs.readFileSync(path.join(ROOT, file), 'utf8'),
    {runScripts: 'outside-only', url: 'https://ekguru.shop/books/' + query});
  const {window} = dom;
  window.localStorage.clear();
  window.fetch = (url) => catalogueHandler(url, window);
  window.eval(fs.readFileSync(path.join(ROOT, 'js/site-config.js'), 'utf8'));
  window.eval(fs.readFileSync(path.join(ROOT, 'books/shop.js'), 'utf8'));
  return window;
}

const product = (id, extra = {}) => ({
  id, title: 'Book ' + id, age: '3–6 years', bookCount: 1,
  amountMinor: 4900, baseMinor: 4900, enabled: true, ...extra
});

const catalog = (products) => () => Promise.resolve({
  json: async () => ({
    products,
    gateways: ['razorpay'],
    fx: {defaultCurrency: 'INR', rates: {INR: 83}}
  }),
  ok: true
});

const tick = () => new Promise(r => setTimeout(r, 60));

test('a book with enabled:false is not requestable, and its card says so', async () => {
  const w = boot('books/index.html', catalog([
    product('02'), product('03', {enabled: false}), product('bundle')
  ]));
  await tick();
  const cards = [...w.document.querySelectorAll('#books .book-card')];
  assert.equal(cards.length, 2, 'the switched-off book is not painted as a live card');

  /* Ask the picker directly: the disabled id must not be in it. */
  const picker = w.document.getElementById('payment-link-product');
  const values = [...picker.options].map(o => o.value);
  assert.ok(values.includes('02'));
  assert.ok(!values.includes('03'), 'a disabled book must not be requestable');
});

test('price zeroed in the sheet means not for sale', async () => {
  const w = boot('books/index.html', catalog([product('02', {amountMinor: 0}), product('04')]));
  await tick();
  const picker = w.document.getElementById('payment-link-product');
  const values = [...picker.options].map(o => o.value);
  assert.ok(!values.includes('02'), 'amountMinor 0 is a withdrawal, not a free book');
  assert.ok(values.includes('04'));
});

test('a status that is not live means not for sale', async () => {
  const w = boot('books/index.html', catalog([
    product('02', {status: 'paused'}),
    product('03', {status: 'draft'}),
    product('04', {status: 'live'}),
    product('05')
  ]));
  await tick();
  const values = [...w.document.getElementById('payment-link-product').options].map(o => o.value);
  assert.ok(!values.includes('02'));
  assert.ok(!values.includes('03'));
  assert.ok(values.includes('04'));
  assert.ok(values.includes('05'), 'no status at all still means on sale');
});

test('a disabled book keeps its card but loses the price', async () => {
  const w = boot('books/index.html', catalog([
    product('02'), product('03', {enabled: false})
  ]));
  await tick();
  const d = w.document;
  const card = d.querySelector('#books [data-book="03"]');
  assert.ok(card, 'a withdrawn book keeps its card; vanishing reads as a broken shop');
  assert.equal(card.dataset.offSale, 'true');
  assert.ok(card.classList.contains('is-off-sale'), 'the card is styled as off sale');
  assert.match(card.querySelector('.price').textContent, /not for sale/i);
  assert.doesNotMatch(card.querySelector('.price').textContent, /₹|Rs|\$|\d/, 'no number is shown for a withdrawn book');

  /* the on-sale neighbour is untouched */
  const live = d.querySelector('#books [data-book="02"]');
  assert.equal(live.dataset.offSale, undefined);
  assert.doesNotMatch(live.querySelector('.price').textContent, /not for sale/i);
});

test('a withdrawn book is not in the request picker', async () => {
  const w = boot('books/index.html', catalog([
    product('02'), product('03', {enabled: false})
  ]));
  await tick();
  const values = [...w.document.getElementById('payment-link-product').options].map(o => o.value);
  assert.ok(values.includes('02'));
  assert.ok(!values.includes('03'), 'you cannot request a payment link for a withdrawn book');
});

test('the details panel shows the withdrawal instead of a buy box', async () => {
  const w = boot('books/index.html?book=03', catalog([
    product('02'), product('03', {enabled: false})
  ]));
  await tick();
  const d = w.document;
  assert.match(d.getElementById('book-details-price').textContent, /not for sale/i);
  assert.equal(d.getElementById('pay-book-now').hidden, true, 'the buy button is gone');
  assert.ok(d.getElementById('book-details-title').textContent.length > 0, 'the book still has its page');
});

test('an on-sale book still sells', async () => {
  const w = boot('books/index.html?book=02', catalog([product('02')]));
  await tick();
  const d = w.document;
  assert.doesNotMatch(d.getElementById('book-details-price').textContent, /not for sale/i);
  assert.equal(d.getElementById('book-details-price').hasAttribute('data-amount-minor'), true);
});
