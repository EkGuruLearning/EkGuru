'use strict';

const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
const api = local ? 'http://127.0.0.1:8787' : 'https://checkout.ekguru.shop';
const names = { razorpay: 'Razorpay', cashfree: 'Cashfree' };
const sdk = { razorpay: 'https://checkout.razorpay.com/v1/checkout.js', cashfree: 'https://sdk.cashfree.com/js/v3/cashfree.js' };
const byId = id => document.getElementById(id);
const dialog = byId('checkout');
const detailsDialog = byId('book-details');
const displayCurrency = byId('display-currency');
const requestButton = byId('open-payment-request');
const productPicker = byId('payment-link-product');
const payBookButton = byId('pay-book-now');
const catalogueRefreshMs = 60 * 60 * 1000;
const catalogueRetryMs = 60 * 1000;
const currencyPreferenceKey = 'ekguru:book-currency';
const rates = new Map([['USD', 1]]);
const chargeRates = new Map([['USD', 1]]);
let rateNote = '';
const razorpayCurrencies = new Set(['USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD', 'AED', 'NZD', 'JPY']);
const descriptions = {
  '02': 'Build everyday Hindi vocabulary with photographs, Roman pronunciation and English meanings.',
  '03': 'Practise simple greetings, questions and everyday phrases in Hindi.',
  '04': 'Explore familiar actions and opposite words through pictures and short prompts.',
  '05': 'Read short Hindi stories and rhymes aloud, with pronunciation and meaning to help you.',
  '06': 'Explore Hindi vowel sounds through pictures and simple activities.',
  '07': 'Get ready to write with strokes, patterns and introductory vowel practice.',
  '08': 'Explore Hindi consonants and practise putting sounds together to read simple words.',
  '09': 'Practise vowel signs and the barakhadi combinations used in Hindi reading.',
  '10': 'Practise reading with half letters, joined consonants and short passages.',
  '306-01': 'Meet Hindi vowels through pictures and read-aloud practice.',
  '306-02': 'Recognize, trace and practise writing Hindi vowels.',
  '306-03': 'Get to know Hindi consonants through pictures and first words.',
  '306-04': 'Build and read Hindi words as you practise vowel marks (matras).',
  '306-05': 'Read barakhadi and practise the sounds made by consonants and vowel signs.',
  '306-06': 'Recognize half letters and joined consonants in everyday Hindi words.',
  bundle: 'Get the complete collection of 10 printable Hindi PDFs, including the free photo book.',
};
// Keep requestable details available if the live pricing sheet is temporarily unreachable.
const printables = [
  ['bundle', 'Complete Hindi PDF Bundle', '10 PDF books', 10],
  ['02', 'My First Hindi Words', '12–24 months', 1],
  ['03', 'My First Hindi Conversations', '18–36 months', 1],
  ['04', 'My First Hindi Actions and Opposites', '24–36 months', 1],
  ['05', 'My First Hindi Stories and Rhymes', '12–36 months', 1],
  ['06', 'Hindi Sound Play: Swar', 'Vowel sounds', 1],
  ['07', 'Pre-Writing and Swar Companion', 'Pre-writing', 1],
  ['08', 'Hindi Vyanjan and First Decoding', 'First reading skills', 1],
  ['09', 'Hindi Matras and Barakhadi', 'Vowel signs and combinations', 1],
  ['10', 'Hindi Advanced Reading', 'Early reading practice', 1],
  ['306-01', 'Meri Pehli Hindi Swar Kitaab', '3–6 years', 1, 'ages-3-6'],
  ['306-02', 'Hindi Swar Practice', '3–6 years', 1, 'ages-3-6'],
  ['306-03', 'Meri Pehli Hindi Vyanjan Kitaab', '3–6 years', 1, 'ages-3-6'],
  ['306-04', 'Meri Pehli Hindi Shabd Aur Matra Kitaab', '3–6 years', 1, 'ages-3-6'],
  ['306-05', 'Meri Pehli Hindi Barakhadi Kitaab', '3–6 years', 1, 'ages-3-6'],
  ['306-06', 'Meri Pehli Hindi Aadhe Akshar Kitaab', '3–6 years', 1, 'ages-3-6'],
].map(([id, title, age, bookCount, collection]) => ({id, title, age, bookCount, collection}));
const form = byId('payment-form');
const submit = form.querySelector('[type="submit"]');
const gatewayField = form.elements.namedItem('gateway');
const phoneField = form.elements.namedItem('phone');
let selected;
let detailProduct;
let catalogue = [];
let methods = [];
let submitting = false;
let catalogueLoad;
let nextCatalogueRefresh = 0;
let preferredCurrency;
try {
  const saved = localStorage.getItem(currencyPreferenceKey);
  if (/^[A-Z]{3}$/.test(saved)) preferredCurrency = saved;
} catch {
  // Currency selection still works for the current page when storage is blocked.
}
const pageParams = new URLSearchParams(location.search);
const linkedBook = pageParams.get('book');
const razorpayLink = Boolean(linkedBook) && pageParams.get('gateway') === 'razorpay';
let openBookOnLoad = Boolean(linkedBook);
let openRequestOnLoad = pageParams.get('request') === 'payment';
let scrollToOlderBooks = location.hash === '#ages-3-6' && !openBookOnLoad && !openRequestOnLoad;
let activeOrder = pageParams.get('order');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function quote(cents, currency = displayCurrency.value, source = rates) {
  const rate = source.get(currency);
  if (rate === undefined || !Number.isSafeInteger(cents)) return;
  const format = new Intl.NumberFormat(undefined, { style: 'currency', currency });
  const digits = format.resolvedOptions().maximumFractionDigits;
  const amount = Math.round(cents * rate / 10 ** (2 - digits));
  if (Number.isSafeInteger(amount) && amount > 0) {
    return { amount, text: format.format(amount / 10 ** digits) + ' ' + currency };
  }
}

function displayPrice(cents) {
  return (quote(cents) || quote(cents, 'USD'))?.text || '';
}

function renderPrice(node, {amountMinor, baseMinor}) {
  if (!Number.isSafeInteger(amountMinor)) {
    delete node.dataset.amountMinor;
    delete node.dataset.baseMinor;
    node.textContent = 'Price confirmed by email';
    return;
  }
  node.dataset.amountMinor = amountMinor;
  node.dataset.baseMinor = baseMinor;
  node.replaceChildren();
  if (baseMinor > amountMinor) node.append(element('del', displayPrice(baseMinor)));
  node.append(document.createTextNode(displayPrice(amountMinor)));
}

function supportsCurrency(gateway, currency) {
  return gateway === 'razorpay' ? chargeRates.has(currency) : gateway === 'cashfree' && currency === 'USD';
}

function loadCurrencies(fx) {
  rates.clear();
  chargeRates.clear();
  rates.set('USD', 1);
  chargeRates.set('USD', 1);
  const validRate = rate => Number.isFinite(rate) && rate > 0;
  for (const [currency, rate] of Object.entries(fx?.displayRates || {})) {
    if (currency !== 'USD' && /^[A-Z]{3}$/.test(currency) && validRate(rate)) rates.set(currency, rate);
  }
  for (const [currency, rate] of Object.entries(fx?.rates || {})) {
    if (currency !== 'USD' && razorpayCurrencies.has(currency) && validRate(rate)) {
      chargeRates.set(currency, rate);
      rates.set(currency, rate);
    }
  }
  const asOf = typeof fx?.asOf === 'string' && Date.parse(fx.asOf);
  rateNote = Number.isFinite(asOf) && fx.cadence === 'hourly'
    ? 'Rate as of ' + new Date(asOf).toLocaleString() + '.'
    : Number.isFinite(asOf) && fx.cadence === 'daily'
      ? 'Daily reference rates: ' + new Date(asOf).toISOString().slice(0, 10) + ' (UTC).'
      : '';
  const labels = new Intl.DisplayNames(undefined, {type: 'currency'});
  const codes = ['USD', ...[...rates.keys()].filter(code => code !== 'USD').sort()];
  displayCurrency.replaceChildren(...codes.map(code => new Option(code + ' · ' + labels.of(code), code)));
  if (preferredCurrency && !rates.has(preferredCurrency)) {
    displayCurrency.add(new Option(preferredCurrency + ' · temporarily unavailable', preferredCurrency));
  }
  displayCurrency.value = preferredCurrency || (rates.has(fx?.defaultCurrency) ? fx.defaultCurrency : 'USD');
  renderCurrencyStatus();
}

function renderCurrencyStatus() {
  const currency = displayCurrency.value;
  const note = byId('currency-status');
  if (!rates.has(currency)) {
    note.textContent = currency + ' is temporarily unavailable. Prices are shown in USD. Choose an available currency to check out.';
  } else if (!methods.length) {
    note.textContent = 'Your payment link will confirm the amount and currency.';
  } else if (!methods.some(method => supportsCurrency(method, currency))) {
    note.textContent = 'Estimated price only. Choose a supported payment currency to check out.';
  } else if (dialog.open && !supportsCurrency(gatewayField.value, currency)) {
    note.textContent = 'Choose a payment method that supports this currency.';
  } else {
    note.textContent = currency === 'USD' ? '' : rateNote;
  }
}

displayCurrency.addEventListener('change', () => {
  preferredCurrency = displayCurrency.value;
  try { localStorage.setItem(currencyPreferenceKey, preferredCurrency); } catch {
    // Currency selection still works for the current page when storage is blocked.
  }
  for (const node of document.querySelectorAll('#catalogue .price[data-amount-minor], #book-details-price[data-amount-minor]')) {
    renderPrice(node, { amountMinor: Number(node.dataset.amountMinor), baseMinor: Number(node.dataset.baseMinor) });
  }
  if (dialog.open) renderCheckout();
  else renderCurrencyStatus();
});

async function request(path, options) {
  const response = await fetch(api + path, { ...options, signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'temporarily_unavailable');
  return data;
}

function openCheckout(product) {
  selected = product;
  byId('checkout-status').textContent = '';
  gatewayField.replaceChildren(...methods.map(method => new Option(names[method], method)));
  const compatible = methods.find(method => supportsCurrency(method, displayCurrency.value));
  if (compatible) gatewayField.value = compatible;
  byId('checkout-currency').append(byId('currency-options'));
  dialog.showModal();
  renderCheckout();
}

function renderCheckout() {
  const currency = displayCurrency.value;
  const checkoutQuote = supportsCurrency(gatewayField.value, currency) && quote(selected.amountMinor, currency, chargeRates);
  byId('checkout-summary').textContent = selected.title + (checkoutQuote ? ' · ' + checkoutQuote.text : '');
  submit.disabled = submitting || !checkoutQuote;
  gatewayField.disabled = submitting;
  displayCurrency.disabled = submitting;
  showPhone();
  renderCurrencyStatus();
}

function renderBookDetails(product, resetForm = false) {
  detailProduct = product;
  byId('book-details-title').textContent = product?.title || 'Request a payment link';
  byId('book-details-product').hidden = !product;
  payBookButton.hidden = !product || !methods.length;
  byId('book-payment-availability').hidden = !product || !razorpayLink || Boolean(methods.length);
  payBookButton.textContent = razorpayLink ? 'Pay with Razorpay' : 'Pay now';
  document.dispatchEvent(new CustomEvent('ekguru:payment-link-selection', {
    detail: { product, resetForm },
  }));
  if (!product) return;
  byId('book-details-age').textContent = product.age;
  byId('book-details-description').textContent = descriptions[product.id] || 'Printable Hindi learning PDF.';
  renderPrice(byId('book-details-price'), product);
  const bundle = product.id === 'bundle';
  const preview = byId('book-details-preview');
  preview.hidden = bundle;
  if (!bundle) preview.href = './previews/' + product.id + '.jpg';
  else preview.removeAttribute('href');
  const included = byId('book-details-included');
  const listedBooks = catalogue.filter(item => /^0[2-9]$|^10$/.test(item.id));
  included.hidden = !bundle || listedBooks.length + 1 !== product.bookCount;
  included.replaceChildren(...(!included.hidden
    ? [element('li', 'My First Hindi Photo Book (also free)'), ...listedBooks
        .map(item => element('li', item.title))]
    : []));
}

function openBookDetails(product) {
  const chooseProduct = !product;
  byId('payment-link-book-picker').hidden = !chooseProduct;
  byId('book-details-currency').append(byId('currency-options'));
  if (chooseProduct) productPicker.value = '';
  renderBookDetails(product, true);
  detailsDialog.showModal();
  if (chooseProduct) productPicker.focus();
}

function productCard(product) {
  const bundle = product.id === 'bundle';
  const card = element('article', null, bundle ? 'bundle' : 'book-card');
  const description = element('div', null, bundle ? 'bundle-meta' : 'book-meta');
  const price = element('span', null, 'price');
  renderPrice(price, product);
  const action = element('button', bundle ? 'Bundle details' : 'Book details', 'button');
  action.type = 'button';
  action.setAttribute('aria-label', action.textContent + ' · ' + product.title);
  action.addEventListener('click', () => openBookDetails(product));
  const purchase = element('div', null, 'purchase');
  purchase.append(price, action);
  const heading = element('h4');
  const title = element('button', product.title, 'book-title-button');
  title.type = 'button';
  title.addEventListener('click', () => openBookDetails(product));
  heading.append(title);
  description.append(heading, element('p', product.age, 'detail'));
  if (bundle) {
    card.append(description, purchase);
  } else {
    const art = element('button', null, 'book-art');
    art.type = 'button';
    art.setAttribute('aria-label', 'Open ' + product.title);
    art.addEventListener('click', () => openBookDetails(product));
    const image = element('img');
    image.src = './covers/' + product.id + '.jpg';
    image.width = 438;
    image.height = 620;
    image.loading = 'lazy';
    image.alt = '';
    art.append(image);
    const preview = element('a', 'Preview contents', 'contents-preview');
    preview.href = './previews/' + product.id + '.jpg';
    preview.target = '_blank';
    preview.rel = 'noopener';
    preview.setAttribute('aria-label', 'Preview contents of ' + product.title + ' (opens in a new tab)');
    description.append(preview, purchase);
    card.append(art, description);
  }
  return card;
}

function renderCatalogue(products) {
  catalogue = products;
  document.dispatchEvent(new CustomEvent('ekguru:book-catalogue', { detail: products }));
  const bundle = products.find(product => product.id === 'bundle');
  const books = products.filter(product => /^\d\d$/.test(product.id) && product.id !== '01');
  const olderBooks = products.filter(product => product.collection === 'ages-3-6');
  const requestable = [...books, ...(bundle ? [bundle] : []), ...olderBooks];
  productPicker.replaceChildren(new Option('Choose a book or bundle', ''),
    ...requestable.map(product => new Option(product.title, product.id)));
  requestButton.hidden = !requestable.length;
  byId('bundle').replaceChildren(...(bundle ? [productCard(bundle)] : []));
  byId('books').replaceChildren(...books.map(productCard));
  byId('ages-0-3').hidden = !bundle && !books.length;
  byId('books-ages-3-6').replaceChildren(...olderBooks.map(productCard));
  byId('ages-3-6').hidden = !olderBooks.length;
  byId('browse-ages-3-6').hidden = !olderBooks.length;
  if (scrollToOlderBooks && olderBooks.length) {
    scrollToOlderBooks = false;
    byId('ages-3-6').scrollIntoView();
  }
  if (requestable.length && (openBookOnLoad || openRequestOnLoad)) {
    const linkedProduct = openBookOnLoad && requestable.find(product => product.id === linkedBook);
    if (linkedProduct || openRequestOnLoad) openBookDetails(linkedProduct || undefined);
    openBookOnLoad = false;
    openRequestOnLoad = false;
  }
}

function refreshCatalogueIfDue() {
  if (!document.hidden && !dialog.open && !detailsDialog.open && !submitting
      && Date.now() >= nextCatalogueRefresh) void loadCatalogue(true);
}

function loadCatalogue(background = false) {
  if (!catalogueLoad) {
    catalogueLoad = updateCatalogue(background === true).finally(() => { catalogueLoad = undefined; });
  }
  return catalogueLoad;
}

async function updateCatalogue(background) {
  const message = byId('catalogue-status');
  if (!background) {
    message.textContent = 'Loading books…';
    byId('retry-catalogue').hidden = true;
  }
  try {
    const { products, gateways, fx } = await request('/catalog', { cache: 'no-store' });
    if (background && (dialog.open || detailsDialog.open || submitting)) {
      nextCatalogueRefresh = Date.now() + catalogueRetryMs;
      return;
    }
    nextCatalogueRefresh = Date.now() + catalogueRefreshMs;
    methods = gateways.filter(gateway => Object.hasOwn(names, gateway) && (!razorpayLink || gateway === 'razorpay'));
    loadCurrencies(fx);
    renderCatalogue(products);
    message.textContent = products.length ? '' : 'There are no books available right now.';
  } catch {
    nextCatalogueRefresh = Date.now() + catalogueRetryMs;
    if (background && (dialog.open || detailsDialog.open || submitting)) return;
    methods = [];
    loadCurrencies();
    renderCatalogue(printables);
    message.textContent = 'Live prices are temporarily unavailable. You can still request a book and confirm the price by email.';
    byId('retry-catalogue').hidden = false;
  }
}

function showPhone() {
  const required = gatewayField.value === 'cashfree';
  byId('phone-label').hidden = !required;
  phoneField.required = required;
}

const scripts = new Map();
function loadGateway(gateway) {
  if (!scripts.has(gateway)) {
    const promise = new Promise((resolve, reject) => {
      const script = element('script');
      script.src = sdk[gateway];
      const timer = setTimeout(() => {
        script.remove();
        reject(new Error('gateway_unavailable'));
      }, 10000);
      script.onload = () => { clearTimeout(timer); resolve(); };
      script.onerror = () => { clearTimeout(timer); script.remove(); reject(new Error('gateway_unavailable')); };
      document.head.append(script);
    }).catch(error => { scripts.delete(gateway); throw error; });
    scripts.set(gateway, promise);
  }
  return scripts.get(gateway);
}

async function showReceipt(attempts = 1) {
  if (!activeOrder) return;
  const id = activeOrder;
  const token = sessionStorage.getItem('ekguru-pdf-' + id);
  const receipt = byId('receipt');
  const message = byId('receipt-message');
  const check = byId('check-payment');
  receipt.hidden = false;
  check.hidden = true;
  byId('receipt-heading').focus();
  if (!token) {
    message.textContent = 'If payment succeeded, look for the download email sent to your checkout address. Order ' + id + '.';
    return;
  }
  message.textContent = 'Checking your payment…';
  try {
    for (let attempt = 0; attempt < attempts; attempt++) {
      const result = await request('/orders/' + encodeURIComponent(id), { headers: { Authorization: 'Bearer ' + token } });
      if (activeOrder !== id) return;
      if (result.paid) {
        message.textContent = result.downloads.length
          ? (result.emailSent ? 'Payment verified. Your download email has been sent.' : 'Payment verified. You can download now while we send your email.')
          : 'Payment verified. Your download links have expired. Contact EkGuru with order ' + id + '.';
        byId('downloads').replaceChildren(...result.downloads.map(({ title, url }) => {
          const link = element('a', title);
          link.href = url;
          const item = element('li');
          item.append(link);
          return item;
        }));
        return;
      }
      if (attempt + 1 < attempts) await new Promise(resolve => setTimeout(resolve, 2400));
    }
    message.textContent = 'Payment is unconfirmed. If you were charged, check again or contact EkGuru with order ' + id + '.';
  } catch {
    message.textContent = 'Payment status is temporarily unavailable. Order ' + id + '.';
  }
  check.hidden = false;
}

function recordOrder(id) {
  activeOrder = id;
  byId('downloads').replaceChildren();
  history.replaceState(null, '', '?order=' + encodeURIComponent(id));
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  const product = selected;
  const currency = displayCurrency.value;
  const chargeMinor = quote(product.amountMinor, currency, chargeRates).amount;
  const message = byId('checkout-status');
  submitting = true;
  renderCheckout();
  message.textContent = 'Opening secure payment…';
  try {
    await loadGateway(fields.gateway);
    const order = await request('/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, productId: product.id, amountMinor: product.amountMinor, currency, chargeMinor }),
    });
    const orderCurrency = order.currency || (currency === 'USD' ? 'USD' : undefined);
    const orderAmount = order.amountMinor ?? (currency === 'USD' ? product.amountMinor : undefined);
    if (orderCurrency !== currency || orderAmount !== chargeMinor) throw new Error('price_changed');
    sessionStorage.setItem('ekguru-pdf-' + order.id, order.access);
    if (order.gateway === 'cashfree') {
      const result = await window.Cashfree({ mode: order.mode }).checkout({ paymentSessionId: order.sessionId, redirectTarget: '_self' });
      if (result?.error) throw new Error('gateway_unavailable');
    } else {
      dialog.close();
      const checkout = new window.Razorpay({
        key: order.keyId, order_id: order.providerId, amount: orderAmount, currency: orderCurrency,
        name: 'EkGuru', description: product.title,
        prefill: { name: fields.name, email: fields.email },
        handler() { recordOrder(order.id); void showReceipt(5); },
        modal: { ondismiss() { recordOrder(order.id); void showReceipt(); } },
      });
      checkout.open();
    }
  } catch (error) {
    if (!dialog.open) dialog.showModal();
    if (['price_changed', 'quote_changed', 'currency_unavailable', 'unsupported_currency'].includes(error.message)) {
      dialog.close();
      await loadCatalogue();
      byId('catalogue-status').textContent = 'The price or currency availability changed. Choose your book again to see the current total.';
      byId('catalogue-heading').scrollIntoView();
    } else if (error.message === 'invalid_customer') {
      message.textContent = 'Check your name, email and phone number, then try again.';
    } else {
      message.textContent = 'Checkout is temporarily unavailable. Please try again.';
    }
  } finally {
    submitting = false;
    renderCheckout();
  }
});

gatewayField.addEventListener('change', renderCheckout);
byId('close-checkout').addEventListener('click', () => { if (!submitting) dialog.close(); });
dialog.addEventListener('cancel', event => { if (submitting) event.preventDefault(); });
requestButton.addEventListener('click', () => openBookDetails());
productPicker.addEventListener('change', () => {
  renderBookDetails(catalogue.find(product => product.id === productPicker.value));
});
byId('close-book-details').addEventListener('click', () => {
  if (!byId('payment-link-request').hasAttribute('aria-busy')) detailsDialog.close();
});
detailsDialog.addEventListener('cancel', event => {
  if (byId('payment-link-request').hasAttribute('aria-busy')) event.preventDefault();
});
function restoreCatalogueCurrency() {
  if (!detailsDialog.open && !dialog.open) {
    byId('catalogue-currency').append(byId('currency-options'));
    renderCurrencyStatus();
  }
}
detailsDialog.addEventListener('close', restoreCatalogueCurrency);
dialog.addEventListener('close', restoreCatalogueCurrency);
payBookButton.addEventListener('click', () => {
  if (!detailProduct || !methods.length || byId('payment-link-request').hasAttribute('aria-busy')) return;
  detailsDialog.close();
  openCheckout(detailProduct);
});
byId('retry-catalogue').addEventListener('click', () => void loadCatalogue());
document.addEventListener('visibilitychange', refreshCatalogueIfDue);
window.addEventListener('focus', refreshCatalogueIfDue);
setInterval(refreshCatalogueIfDue, catalogueRetryMs);
byId('check-payment').addEventListener('click', () => void showReceipt(3));
void loadCatalogue();
if (/^[a-f0-9-]{36}$/.test(activeOrder || '')) void showReceipt(5);
