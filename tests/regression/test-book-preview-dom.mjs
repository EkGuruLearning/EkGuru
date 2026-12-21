import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const html = fs.readFileSync('books/index.html', 'utf8');
const shop = fs.readFileSync('books/shop.js', 'utf8');
const product = {
  id: '02', title: 'My First Hindi Words', age: '12–24 months', bookCount: 1,
  amountMinor: 300, baseMinor: 300, collection: 'hindi-letters',
};
const dom = new JSDOM(html, { url: 'https://ekguru.shop/books/', runScripts: 'outside-only' });
const { window } = dom;
window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
window.HTMLDialogElement.prototype.close = function () { this.open = false; };
window.fetch = async (url) => {
  assert.equal(url, 'https://checkout.ekguru.shop/catalog?localPrices=1');
  return { ok: true, json: async () => ({
    products: [product], gateways: [], sampleVisible: true,
    fx: { rates: { USD: 1 }, defaultCurrency: 'USD' },
  }) };
};
window.EkGuruIntake = { ready: () => true, submit: async () => ({ ok: true }) };
window.eval(shop);
await new Promise((resolve) => setTimeout(resolve, 20));

const previewLink = window.document.querySelector('#letter-books .contents-preview');
assert.ok(previewLink, 'catalogue card includes a contents-preview affordance');
assert.equal(previewLink.href, 'https://ekguru.shop/books/previews/02.jpg');
previewLink.click();
const dialog = window.document.getElementById('quick-book-preview');
const image = window.document.getElementById('quick-preview-image');
assert.equal(dialog.open, true, 'preview opens in an accessible dialog');
assert.equal(image.getAttribute('src'), './previews/02.jpg');
assert.equal(image.alt, 'My First Hindi Words — Sample pages');
assert.equal(window.document.getElementById('quick-preview-original').hidden, false);
assert.match(window.document.getElementById('quick-preview-original').href, /\/previews\/02\.jpg$/);

window.document.getElementById('quick-preview-cover').click();
assert.equal(image.getAttribute('src'), './covers/02.jpg');
assert.equal(image.alt, 'My First Hindi Words — Front cover');
assert.equal(window.document.getElementById('quick-preview-cover').getAttribute('aria-pressed'), 'true');
assert.equal(window.document.getElementById('quick-preview-sample').getAttribute('aria-pressed'), 'false');
window.document.getElementById('quick-preview-close').click();
assert.equal(dialog.open, false);
window.close();
console.log('ok: Books preview dialog switches between sample pages and cover with accessible labels');
