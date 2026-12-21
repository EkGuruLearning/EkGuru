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
const orderId = '6e232721-9412-4bad-91b1-7dff52a20000';
const orderToken = '2cc5f57e-e900-42ae-b975-debd9827a03e9c9f7eee-8ab0-4e45-8a7b-4529d70c80eb';
const orderKey = 'ekguru-pdf-' + orderId;
const bookDownload = {
  title: 'My First Hindi Words',
  url: 'https://checkout.ekguru.shop/download/' + orderId + '/02/' + 'a'.repeat(64),
};

async function page({catalogueAvailable = true, catalogFx = fx, catalogue = products, rememberedCurrency,
  query = '', gateways = [], savedOrderToken, blockedStorage = false, getOrderStatus} = {}) {
  const dom = new JSDOM(load('index.html'), {url: 'https://ekguru.shop/books/' + query, runScripts: 'outside-only'});
  const {window} = dom;
  const requests = [];
  const orders = [];
  const statusRequests = [];
  const checkouts = [];
  const scrolledSections = [];
  window.Element.prototype.scrollIntoView = function () { scrolledSections.push(this.id); };
  if (rememberedCurrency) window.localStorage.setItem('ekguru:book-currency', rememberedCurrency);
  if (blockedStorage) {
    Object.defineProperty(window, 'sessionStorage', {
      get() { throw new window.DOMException('Storage blocked', 'SecurityError'); },
    });
  } else if (savedOrderToken) {
    window.sessionStorage.setItem(orderKey, savedOrderToken);
  }
  const schedule = window.setTimeout.bind(window);
  window.setTimeout = (callback, delay, ...args) => schedule(callback, delay < 4000 ? 0 : delay, ...args);
  window.addEventListener('error', event => assert.fail(event.error || event.message));
  // jsdom has no modal top layer, so model its open/close state here.
  window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  window.HTMLDialogElement.prototype.show = function () { this.open = true; };
  window.HTMLDialogElement.prototype.close = function () {
    this.open = false;
    setImmediate(() => this.dispatchEvent(new window.Event('close')));
  };
  window.fetch = async (url, options) => {
    if (url === 'https://checkout.ekguru.shop/catalog?localPrices=1') {
      return {ok: catalogueAvailable, json: async () => ({products: catalogue, gateways, fx: catalogFx})};
    }
    if (url === 'https://checkout.ekguru.shop/orders/' + orderId) {
      statusRequests.push(options.headers.Authorization);
      return {ok: true, json: () => getOrderStatus(statusRequests.length)};
    }
    assert.equal(url, 'https://checkout.ekguru.shop/orders');
    const fields = JSON.parse(options.body);
    orders.push(fields);
    return {ok: true, json: async () => ({
      gateway: fields.gateway, id: orderId, access: orderToken, keyId: 'mock-key', providerId: 'mock-provider',
      sessionId: 'mock-session', mode: 'sandbox',
      currency: fields.currency, amountMinor: fields.chargeMinor,
    })};
  };
  window.Razorpay = function (options) {
    this.open = () => checkouts.push({...options, searchAtOpen: window.location.search});
  };
  window.Cashfree = () => ({ checkout: async options => checkouts.push(options) });
  const append = window.document.head.append.bind(window.document.head);
  window.document.head.append = (...items) => {
    if (items.length === 1 && ['https://checkout.razorpay.com/v1/checkout.js', 'https://sdk.cashfree.com/js/v3/cashfree.js'].includes(items[0].src)) {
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
  return {document: window.document, requests, orders, statusRequests, checkouts, scrolledSections, close: () => window.close()};
}

function submitCheckout(document) {
  const form = document.getElementById('payment-form');
  document.getElementById('pay-book-now').click();
  form.elements.namedItem('name').value = 'Test Buyer';
  form.elements.namedItem('email').value = 'buyer@example.invalid';
  form.elements.namedItem('phone').value = '+12025550101';
  form.requestSubmit();
}

async function waitFor(predicate) {
  for (let attempt = 0; attempt < 25; attempt++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail('Timed out waiting for the receipt');
}

test('a shareable book URL opens details and submits contact details with catalogue USD kept separate', async () => {
  const {document, requests, close} = await page({query: '?book=02'});
  try {
    const currency = document.getElementById('display-currency');
    currency.value = 'INR';
    currency.dispatchEvent(new document.defaultView.Event('change'));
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
    assert.deepEqual([...picker.options].map(option => option.value), ['', 'bundle', '02', '03']);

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

test('a failed live catalogue shows a retry state rather than stale availability or prices', async () => {
  const {document, close} = await page({catalogueAvailable: false, rememberedCurrency: 'INR'});
  try {
    assert.equal(document.querySelectorAll('#books [data-book]').length, 0);
    assert.equal(document.querySelectorAll('#books-ages-3-6 [data-book]').length, 0);
    assert.equal(document.getElementById('retry-catalogue').hidden, false);
    assert.match(document.getElementById('catalogue-status').textContent, /could not load/i);
    assert.equal(document.getElementById('payment-link-request').hidden, true);
    assert.equal(document.getElementById('pay-book-now').hidden, true);
    assert.equal(document.getElementById('payment-link-product').options.length, 1);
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

test('individual ages 3–6 books and bundle previews stay separate on direct URLs', async () => {
  const individual = await page({catalogue: collections, query: '?book=306-06'});
  const bundle = await page({catalogue: collections, query: '?book=bundle'});
  try {
    const {document} = individual;
    assert.equal(document.getElementById('book-details-title').textContent, 'Hindi practice 6');
    assert.match(document.getElementById('book-details-preview').href, /previews\/306-06\.jpg$/);
    assert.match(document.getElementById('book-details-price').textContent, /900.*INR/);
    assert.equal(document.querySelector('#request-book option[value="Hindi practice 6"]').textContent, 'Hindi practice 6');

    const bundleDocument = bundle.document;
    assert.equal(bundleDocument.getElementById('book-details-title').textContent, 'Complete Hindi PDF Bundle');
    assert.equal(bundleDocument.querySelectorAll('#bundle-preview-grid .bundle-preview-card').length, 10);
    assert.match(bundleDocument.getElementById('bundle-preview-summary').textContent, /10 included titles/);
    assert.equal(bundleDocument.getElementById('book-details-included').hidden, true);
    assert.doesNotMatch(bundleDocument.getElementById('bundle-preview-grid').textContent, /Hindi practice/);
  } finally {
    individual.close();
    bundle.close();
  }
});

test('checkout persists currency, requires a compatible gateway, and uses the Razorpay order amount', async () => {
  const {document, orders, checkouts, close} = await page({catalogue: collections, query: '?book=306-01', gateways: ['cashfree', 'razorpay']});
  try {
    const currency = document.getElementById('display-currency');
    const change = node => node.dispatchEvent(new document.defaultView.Event('change'));
    assert.equal(currency.value, 'INR');
    assert.ok(document.getElementById('book-details').open);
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
  const returning = await page({catalogFx: null, gateways: ['cashfree'], rememberedCurrency: 'INR', query: '?book=02'});
  try {
    assert.equal(old.document.getElementById('display-currency').value, 'USD');
    const {document} = returning;
    assert.equal(document.getElementById('display-currency').value, 'INR');
    assert.ok(document.getElementById('book-details').open);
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

test('Razorpay checks the saved order and unlocks only the verified book for online reading, even after a transient failure', async () => {
  const result = await page({gateways: ['razorpay'], query: '?book=02&gateway=razorpay', getOrderStatus(attempt) {
    if (attempt === 1) throw new Error('Network error');
    if (attempt === 2) return {paid: false, downloads: [bookDownload]};
    return {productTitle: bookDownload.title, paid: true, emailStatus: 'pending', downloads: [bookDownload]};
  }});
  try {
    const {document, checkouts, statusRequests} = result;
    submitCheckout(document);
    await waitFor(() => checkouts.length === 1);
    assert.equal(checkouts[0].searchAtOpen, '?order=' + orderId);
    assert.equal(document.defaultView.sessionStorage.getItem(orderKey), orderToken);

    checkouts[0].handler();
    checkouts[0].modal.ondismiss();
    assert.ok(document.getElementById('receipt-downloads').hidden);
    await waitFor(() => !document.getElementById('receipt-downloads').hidden);
    assert.deepEqual(statusRequests, Array(3).fill('Bearer ' + orderToken));
    assert.equal(document.getElementById('receipt-heading').textContent, 'Order for ' + bookDownload.title);
    assert.match(document.getElementById('receipt-message').textContent, /use your code below to read while we send your email/i);
    const links = [...document.querySelectorAll('#downloads a')];
    assert.deepEqual(links.map(link => link.href), [bookDownload.url]);
    assert.match(links[0].textContent, /Read online/);
  } finally {
    result.close();
  }
});

test('reloading a paid bundle receipt shows every included reading link and skips the original book dialog', async () => {
  const bundleLinks = Array.from({length: 10}, (_, index) => ({
    title: 'Included PDF ' + (index + 1),
    url: bookDownload.url.replace('/02/', '/' + String(index + 1).padStart(2, '0') + '/'),
  }));
  const reopened = await page({query: '?book=03&order=' + orderId, savedOrderToken: orderToken,
    getOrderStatus: () => ({productTitle: products[0].title, paid: true, emailStatus: 'sent', downloads: bundleLinks})});
  try {
    const {document, statusRequests} = reopened;
    assert.ok(!document.getElementById('book-details').open);
    assert.deepEqual(statusRequests, ['Bearer ' + orderToken]);
    assert.equal(document.getElementById('receipt-heading').textContent, 'Order for ' + products[0].title);
    assert.match(document.getElementById('receipt-message').textContent, /emailed your book links and reading code/i);
    assert.ok(!document.getElementById('receipt-download-heading').hidden);
    assert.deepEqual([...document.querySelectorAll('#downloads a')].map(link => link.href), bundleLinks.map(link => link.url));
  } finally {
    reopened.close();
  }
});

test('a browser with blocked storage can still open checkout and download from the current page', async () => {
  const result = await page({gateways: ['razorpay'], query: '?book=02', blockedStorage: true,
    getOrderStatus: () => ({paid: true, emailSent: false, downloads: [bookDownload]})});
  try {
    const {document, checkouts, statusRequests} = result;
    submitCheckout(document);
    await waitFor(() => checkouts.length === 1);
    checkouts[0].handler();
    await waitFor(() => !document.getElementById('receipt-downloads').hidden);
    assert.deepEqual(statusRequests, ['Bearer ' + orderToken]);
    assert.equal(document.querySelector('#downloads a').href, bookDownload.url);
  } finally {
    result.close();
  }
});

test('INR list prices stay in rupees on direct book links', async () => {
  for (const [id, amountMinor] of [['dhoopgaon-50', 2500], ['baalgeet-50', 2000]]) {
    const catalogue = [{...products[1], id, amountMinor, baseMinor: amountMinor, currency: 'INR'}];
    const {document, close} = await page({catalogue, query: '?book=' + id, rememberedCurrency: 'INR'});
    try {
      assert.ok(document.getElementById('book-details').open);
      assert.equal(document.getElementById('book-details-price').textContent, '₹' + (amountMinor / 100).toFixed(2) + ' INR');
    } finally {close();}
  }
});
