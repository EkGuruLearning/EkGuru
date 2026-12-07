import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {JSDOM} from 'jsdom';

const load = name => readFileSync(new URL('../../books/' + name, import.meta.url), 'utf8');
const products = [
  {id: 'bundle', title: 'Complete Hindi PDF Bundle', age: '10 books', bookCount: 10, amountMinor: 2000, baseMinor: 2000},
  {id: '02', title: 'My First Hindi Words', age: '12–24 months', bookCount: 1, amountMinor: 300, baseMinor: 300},
  {id: '03', title: 'My First Hindi Conversations', age: '18–36 months', bookCount: 1, amountMinor: 300, baseMinor: 300},
];
const turn = () => new Promise(resolve => setImmediate(resolve));

async function page({catalogueAvailable = true, ratesAvailable = true, query = '', gateways = []} = {}) {
  const dom = new JSDOM(load('index.html'), {url: 'https://ekguru.shop/books/' + query, runScripts: 'outside-only'});
  const {window} = dom;
  const requests = [];
  window.addEventListener('error', event => assert.fail(event.error || event.message));
  // jsdom has no modal top layer, so model its open/close state here.
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () { this.open = false; };
  window.fetch = async url => {
    if (url === 'https://checkout.ekguru.shop/catalog') {
      return {ok: catalogueAvailable, json: async () => ({products, gateways})};
    }
    assert.equal(url, 'https://api.frankfurter.dev/v2/rates?base=USD');
    return {ok: ratesAvailable, json: async () => [{base: 'USD', quote: 'INR', rate: 90}]};
  };
  window.EkGuruIntake = {
    ready: () => true,
    submit: async (...args) => {
      requests.push(args);
      return {ok: true, reference: 'EG-TEST123'};
    },
  };
  window.eval(load('shop.js'));
  window.eval(load('requests.js'));
  await turn();
  return {document: window.document, requests, close: () => window.close()};
}

test('book detail submits the selected title and contact details with the USD price kept separate', async () => {
  const {document, requests, close} = await page();
  try {
    const currency = document.getElementById('display-currency');
    currency.value = 'INR';
    currency.dispatchEvent(new document.defaultView.Event('change'));
    document.querySelector('#books .book-title-button').click();
    assert.ok(document.getElementById('book-details').open);
    assert.equal(document.getElementById('book-details-title').textContent, 'My First Hindi Words');
    assert.match(document.getElementById('book-details-price').textContent, /≈.*INR.*270/);
    assert.ok(document.getElementById('pay-book-now').hidden);
    assert.match(document.getElementById('book-details-preview').href, /previews\/02\.jpg$/);

    const form = document.getElementById('payment-link-request');
    form.elements.namedItem('name').value = 'Test Buyer';
    form.elements.namedItem('email').value = 'buyer@example.invalid';
    form.elements.namedItem('phone').value = '+1 202 555 0101';
    form.elements.namedItem('consent').checked = true;
    form.requestSubmit();
    await turn();
    assert.equal(requests.length, 1);
    const [kind, data, consent] = requests[0];
    assert.equal(kind, 'contact');
    assert.equal(consent, true);
    assert.equal(data.subject, 'My First Hindi Words');
    assert.match(data.message, /Product ID: 02/);
    assert.match(data.message, /Phone: \+12025550101/);
    assert.match(data.message, /Catalogue price: USD 3\.00/);
    assert.match(data.message, /Display currency selected: INR/);
    assert.match(document.getElementById('payment-link-status').textContent, /will email your payment link.*EG-TEST123/);
    assert.ok(form.hidden);
  } finally {
    close();
  }
});

test('the shareable form requests the last book or bundle selected', async () => {
  const {document, requests, close} = await page({query: '?request=payment#catalogue'});
  try {
    const modal = document.getElementById('book-details');
    const picker = document.getElementById('payment-link-product');
    const form = document.getElementById('payment-link-request');
    const change = () => picker.dispatchEvent(new document.defaultView.Event('change'));
    assert.ok(modal.open);
    assert.ok(form.hidden);
    assert.ok(modal.contains(document.getElementById('display-currency')));
    assert.deepEqual([...picker.options].map(option => option.value), ['', '02', '03', 'bundle']);

    picker.value = '03';
    change();
    assert.ok(!form.hidden);
    form.elements.namedItem('name').value = 'Test Buyer';
    form.elements.namedItem('email').value = 'buyer@example.invalid';
    form.elements.namedItem('phone').value = '+1 202 555 0101';
    form.elements.namedItem('consent').checked = true;
    picker.value = 'bundle';
    change();
    form.requestSubmit();
    await turn();

    assert.equal(requests.length, 1);
    assert.equal(requests[0][1].name, 'Test Buyer');
    assert.equal(requests[0][1].subject, 'Complete Hindi PDF Bundle');
    assert.match(requests[0][1].message, /Product ID: bundle/);
    assert.match(requests[0][1].message, /Catalogue price: USD 20\.00/);
    assert.ok(form.hidden);
  } finally {
    close();
  }
});

test('books stay requestable if live prices and rates are unavailable', async () => {
  const {document, close} = await page({catalogueAvailable: false, ratesAvailable: false});
  try {
    assert.equal(document.querySelectorAll('#books .book-card').length, 9);
    document.querySelector('#books .book-art').click();
    assert.equal(document.getElementById('book-details-price').textContent, 'Price confirmed by email');
    assert.ok(!document.getElementById('payment-link-request').querySelector('[type="submit"]').disabled);
    assert.ok(document.getElementById('pay-book-now').hidden);
    assert.match(document.getElementById('currency-status').textContent, /temporarily unavailable/);
  } finally {
    close();
  }
});

test('a Razorpay book link opens its book and only offers Razorpay when available', async () => {
  const query = '?book=03&gateway=razorpay';
  const unavailable = await page({query, gateways: ['cashfree']});
  try {
    const {document} = unavailable;
    assert.ok(document.getElementById('book-details').open);
    assert.equal(document.getElementById('book-details-title').textContent, 'My First Hindi Conversations');
    assert.ok(document.getElementById('pay-book-now').hidden);
    assert.ok(!document.getElementById('book-payment-availability').hidden);
    assert.ok(!document.getElementById('payment-link-request').hidden);
  } finally {
    unavailable.close();
  }
  const available = await page({query, gateways: ['cashfree', 'razorpay']});
  try {
    const {document} = available;
    const pay = document.getElementById('pay-book-now');
    assert.ok(!pay.hidden);
    assert.equal(pay.textContent, 'Pay with Razorpay');
    pay.click();
    assert.ok(document.getElementById('checkout').open);
    assert.deepEqual([...document.querySelectorAll('#payment-form select[name="gateway"] option')].map(option => option.value), ['razorpay']);
  } finally {
    available.close();
  }
});
