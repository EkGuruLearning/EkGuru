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
const collections = [
  ...products,
  ...Array.from({length: 7}, (_, i) => ({
    ...products[1], id: String(i + 4).padStart(2, '0'), title: 'First years book ' + (i + 4),
  })),
  ...Array.from({length: 6}, (_, i) => ({
    id: '306-0' + (i + 1), title: 'Hindi practice ' + (i + 1), age: '3–6 years', bookCount: 1,
    amountMinor: 1000, baseMinor: 1000, collection: 'ages-3-6',
  })),
];
const fx = {rates: {USD: 1, INR: 90, JPY: 153.25}, defaultCurrency: 'INR'};
const turn = () => new Promise(resolve => setImmediate(resolve));

async function page({catalogueAvailable = true, catalogFx = fx, catalogue = products, rememberedCurrency, query = '', gateways = []} = {}) {
  const dom = new JSDOM(load('index.html'), {url: 'https://ekguru.shop/books/' + query, runScripts: 'outside-only'});
  const {window} = dom;
  const requests = [];
  const orders = [];
  const checkouts = [];
  const scrolledSections = [];
  window.Element.prototype.scrollIntoView = function () { scrolledSections.push(this.id); };
  if (rememberedCurrency) window.localStorage.setItem('ekguru:book-currency', rememberedCurrency);
  window.addEventListener('error', event => assert.fail(event.error || event.message));
  // jsdom has no modal top layer, so model its open/close state here.
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    setImmediate(() => this.dispatchEvent(new window.Event('close')));
  };
  window.fetch = async (url, options) => {
    if (url === 'https://checkout.ekguru.shop/catalog') {
      return {ok: catalogueAvailable, json: async () => ({products: catalogue, gateways, fx: catalogFx})};
    }
    assert.equal(url, 'https://checkout.ekguru.shop/orders');
    const fields = JSON.parse(options.body);
    orders.push(fields);
    return {ok: true, json: async () => ({
      gateway: 'razorpay', id: 'mock-id', access: 'mock-access', keyId: 'mock-key', providerId: 'mock-provider',
      currency: fields.currency, amountMinor: fields.chargeMinor,
    })};
  };
  window.Razorpay = function (options) {
    this.open = () => checkouts.push(options);
  };
  const append = window.document.head.append.bind(window.document.head);
  window.document.head.append = (...items) => {
    if (items.length === 1 && items[0].src === 'https://checkout.razorpay.com/v1/checkout.js') {
      queueMicrotask(() => items[0].onload());
    } else {
      append(...items);
    }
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
  return {document: window.document, requests, orders, checkouts, scrolledSections, close: () => window.close()};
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
    assert.match(document.getElementById('book-details-price').textContent, /270.*INR/);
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
    assert.match(data.message, /Preferred payment currency: INR/);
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

test('both age collections stay requestable if live prices and rates are unavailable', async () => {
  const {document, close} = await page({catalogueAvailable: false, rememberedCurrency: 'INR'});
  try {
    assert.equal(document.querySelectorAll('#books .book-card').length, 9);
    assert.equal(document.querySelectorAll('#books-ages-3-6 .book-card').length, 6);
    document.querySelector('#books .book-art').click();
    assert.equal(document.getElementById('book-details-price').textContent, 'Price confirmed by email');
    assert.ok(!document.getElementById('payment-link-request').querySelector('[type="submit"]').disabled);
    assert.ok(document.getElementById('pay-book-now').hidden);
    assert.match(document.getElementById('currency-status').textContent, /INR is temporarily unavailable/);
  } finally {
    close();
  }
});

test('the ages 3–6 collection link scrolls to the books after the catalogue loads', async () => {
  const {document, scrolledSections, close} = await page({catalogue: collections, query: '#ages-3-6'});
  try {
    assert.ok(!document.getElementById('browse-ages-3-6').hidden);
    assert.deepEqual(scrolledSections, ['ages-3-6']);
  } finally {
    close();
  }
});

test('the ages 3–6 PDFs are separate from the ages 0–3 bundle and can open directly', async () => {
  const {document, close} = await page({catalogue: collections, query: '?book=306-06'});
  try {
    assert.equal(document.querySelectorAll('#books .book-card').length, 9);
    assert.equal(document.querySelectorAll('#books-ages-3-6 .book-card').length, 6);
    assert.match(document.querySelector('#books-ages-3-6 img').getAttribute('src'), /covers\/306-01\.jpg$/);
    assert.equal(document.getElementById('book-details-title').textContent, 'Hindi practice 6');
    assert.match(document.getElementById('book-details-preview').href, /previews\/306-06\.jpg$/);
    assert.match(document.getElementById('book-details-price').textContent, /900.*INR/);
    assert.equal(document.querySelector('#request-book option[value="Hindi practice 6"]').textContent, 'Hindi practice 6');
    document.getElementById('close-book-details').click();
    await turn();
    document.querySelector('#bundle .book-title-button').click();
    assert.equal(document.querySelectorAll('#book-details-included li').length, 10);
    assert.doesNotMatch(document.getElementById('book-details-included').textContent, /Hindi practice/);
  } finally {
    close();
  }
});

test('checkout persists currency, requires a compatible gateway, and uses the Razorpay order amount', async () => {
  const {document, orders, checkouts, close} = await page({catalogue: collections, gateways: ['cashfree', 'razorpay']});
  try {
    const currency = document.getElementById('display-currency');
    const change = node => node.dispatchEvent(new document.defaultView.Event('change'));
    assert.equal(currency.value, 'INR');
    document.querySelector('#books-ages-3-6 .book-art').click();
    assert.equal(currency.parentElement.parentElement.id, 'book-details-currency');
    document.getElementById('pay-book-now').click();
    await turn();
    assert.equal(currency.parentElement.parentElement.id, 'checkout-currency');
    const form = document.getElementById('payment-form');
    const gateway = form.elements.namedItem('gateway');
    const submit = form.querySelector('button[type="submit"]');
    assert.equal(gateway.value, 'razorpay');
    gateway.value = 'cashfree';
    change(gateway);
    assert.ok(submit.disabled);
    assert.match(document.getElementById('currency-status').textContent, /Cashfree accepts USD/);
    gateway.value = 'razorpay';
    change(gateway);

    currency.value = 'JPY';
    change(currency);
    assert.match(document.getElementById('checkout-summary').textContent, /1,533 JPY/);
    form.elements.namedItem('name').value = 'Test Buyer';
    form.elements.namedItem('email').value = 'buyer@example.invalid';
    form.requestSubmit();
    await turn();
    assert.equal(orders.length, 1);
    assert.equal(orders[0].productId, '306-01');
    assert.equal(orders[0].amountMinor, 1000);
    assert.equal(orders[0].currency, 'JPY');
    assert.equal(orders[0].chargeMinor, 1533);
    assert.equal(checkouts[0].currency, 'JPY');
    assert.equal(checkouts[0].amount, 1533);
    assert.equal(document.defaultView.localStorage.getItem('ekguru:book-currency'), 'JPY');
    const returning = await page({rememberedCurrency: 'JPY'});
    try { assert.equal(returning.document.getElementById('display-currency').value, 'JPY'); } finally { returning.close(); }
  } finally {
    close();
  }
});

test('an old catalogue stays in USD and checkout keeps a previously selected unavailable currency visible', async () => {
  const old = await page({catalogFx: null, gateways: ['cashfree']});
  const returning = await page({catalogFx: null, gateways: ['cashfree'], rememberedCurrency: 'INR'});
  try {
    assert.equal(old.document.getElementById('display-currency').value, 'USD');
    const {document} = returning;
    assert.equal(document.getElementById('display-currency').value, 'INR');
    document.querySelector('#books .book-title-button').click();
    assert.match(document.getElementById('book-details-price').textContent, /3\.00 USD/);
    document.getElementById('pay-book-now').click();
    assert.ok(document.querySelector('#payment-form button[type="submit"]').disabled);
    assert.match(document.getElementById('currency-status').textContent, /INR is temporarily unavailable/);
  } finally {
    old.close();
    returning.close();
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
