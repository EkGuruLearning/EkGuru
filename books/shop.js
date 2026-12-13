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
const currencyPreferenceKey = 'ekguru:book-currency';
const rates = new Map([['USD', 1]]);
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
/* What the sheet says about a book it no longer sells.
   The owner disables a book by setting its price to 0 or blank, or its
   status to anything that is not "live". The Worker answers /catalog with
   either `enabled: false` on the row or leaves the book out entirely.
   Both must mean the SAME thing on screen: this book is readable, and it
   cannot be bought. The old code treated "missing from the feed" as "the
   feed is broken" and painted the whole static fallback back in — which is
   why a book switched off in the sheet kept a live buy button. */
const OFF_SALE = new Set();

function isOnSale(product) {
  if (!product) return false;
  if (product.enabled === false) return false;
  if (product.priceEnabled === false || product.purchasable === false) return false;
  const status = String(product.status || '').trim().toLowerCase();
  if (status && !['live', 'active', 'published', 'on', 'yes', 'true', '1'].includes(status)) return false;
  if (product.amountMinor === 0) return false;      /* price zeroed in the sheet */
  return true;
}

/* Ids that have a generated page under /books/<id>/. Kept in sync with
   tools/build-book-pages.py; a row added to the sheet with a new id simply
   opens the dialog until its page exists. */
const PRODUCT_PAGES = new Set([
  'bundle', '01', '02', '03', '04', '05', '06', '07', '08', '09', '10',
  '306-01', '306-02', '306-03', '306-04', '306-05', '306-06',
]);

/* The checkout form lives on the shop hub only. A product page
   (/books/<id>/) has a buy button and no form, so every use of `form`
   below is guarded. Reading `.querySelector` off null used to throw on
   line 63 and stop the whole file — the gallery, the price fetch and
   the buy button all died with it. */
const form = byId('payment-form');
const submit = form ? form.querySelector('[type="submit"]') : null;
const gatewayField = form ? form.elements.namedItem('gateway') : null;
const phoneField = form ? form.elements.namedItem('phone') : null;
let selected;
let detailProduct;
let catalogue = [];
let methods = [];
let submitting = false;
let preferredCurrency;
try {
  const saved = localStorage.getItem(currencyPreferenceKey);
  if (/^[A-Z]{3}$/.test(saved)) preferredCurrency = saved;
} catch {
  // Currency selection still works for the current page when storage is blocked.
}
const pageParams = new URLSearchParams(location.search);
const orderId = pageParams.get('order');
const orderUuid = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
let activeOrder = orderUuid.test(orderId) ? { id: orderId, token: readOrderToken(orderId) } : null;
const linkedBook = pageParams.get('book');
const razorpayLink = !activeOrder && Boolean(linkedBook) && pageParams.get('gateway') === 'razorpay';
let openBookOnLoad = !activeOrder && Boolean(linkedBook);
let openRequestOnLoad = !activeOrder && pageParams.get('request') === 'payment';
let scrollToOlderBooks = !activeOrder && location.hash === '#ages-3-6' && !openBookOnLoad && !openRequestOnLoad;

/* A listener that does not need its node to exist. Product pages carry
   only the buy button and the gallery, so most of the hub's controls
   are absent there — that must not stop the file from running. */
function optionalListener(id, type, handler) {
  const node = byId(id);
  if (node) node.addEventListener(type, handler);
  return node;
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/* The currency picker is hub furniture. Product pages still price in the
   visitor's saved currency, so every read of the select goes through here. */
function currentCurrency() {
  return displayCurrency ? displayCurrency.value : (preferredCurrency || 'USD');
}

function quote(cents, currency = currentCurrency()) {
  const rate = rates.get(currency);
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
  return gateway === 'razorpay' ? razorpayCurrencies.has(currency) : currency === 'USD';
}

function loadCurrencies(fx) {
  rates.clear();
  rates.set('USD', 1);
  for (const [currency, rate] of Object.entries(fx?.rates || {})) {
    if (currency !== 'USD' && razorpayCurrencies.has(currency) && Number.isFinite(rate) && rate > 0) {
      rates.set(currency, rate);
    }
  }
  const labels = new Intl.DisplayNames(undefined, {type: 'currency'});
  const codes = ['USD', ...[...rates.keys()].filter(code => code !== 'USD').sort()];
  /* A product page has no currency select: the price still renders in the
     visitor's saved currency, but there is no picker to fill in. Guarded
     rather than assumed, for the same reason as loadCatalogue above. */
  if (displayCurrency) {
    displayCurrency.replaceChildren(...codes.map(code => new Option(code + ' · ' + labels.of(code), code)));
    if (preferredCurrency && !rates.has(preferredCurrency)) {
      displayCurrency.add(new Option(preferredCurrency + ' · temporarily unavailable', preferredCurrency));
    }
    displayCurrency.value = preferredCurrency || (rates.has(fx?.defaultCurrency) ? fx.defaultCurrency : 'USD');
  }
  renderCurrencyStatus();
}

function renderCurrencyStatus() {
  const currency = currentCurrency();
  const note = byId('currency-status');
  if (!note) return;                     /* product pages have no status line */
  if (!rates.has(currency)) {
    note.textContent = currency + ' is temporarily unavailable. Prices are shown in USD. Choose an available currency to check out.';
  } else if (dialog && dialog.open && gatewayField && !supportsCurrency(gatewayField.value, currency)) {
    note.textContent = 'Cashfree accepts USD. Choose USD or select Razorpay if available.';
  } else if (!methods.some(method => supportsCurrency(method, currency))) {
    note.textContent = 'Your payment link will confirm the amount and currency.';
  } else {
    note.textContent = '';
  }
}

if (displayCurrency) displayCurrency.addEventListener('change', () => {
  preferredCurrency = displayCurrency.value;
  try { localStorage.setItem(currencyPreferenceKey, preferredCurrency); } catch {
    // Currency selection still works for the current page when storage is blocked.
  }
  for (const node of document.querySelectorAll('#catalogue .price[data-amount-minor], #book-details-price[data-amount-minor]')) {
    renderPrice(node, { amountMinor: Number(node.dataset.amountMinor), baseMinor: Number(node.dataset.baseMinor) });
  }
  if (dialog && dialog.open) renderCheckout();
  else renderCurrencyStatus();
});

async function request(path, options) {
  const response = await fetch(api + path, { ...options, signal: options?.signal ?? AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'temporarily_unavailable');
  return data;
}

function openCheckout(product) {
  /* The buy button on a product page calls this. Without a dialog there is
     nothing to show, so send the buyer to the hub with the book preselected
     rather than doing nothing at all. */
  if (!dialog) {
    location.href = './?book=' + encodeURIComponent(product && product.id ? product.id : '');
    return;
  }
  selected = product;
  byId('checkout-status').textContent = '';
  gatewayField.replaceChildren(...methods.map(method => new Option(names[method], method)));
  const compatible = methods.find(method => supportsCurrency(method, currentCurrency()));
  if (compatible) gatewayField.value = compatible;
  byId('checkout-currency').append(byId('currency-options'));
  dialog.showModal();
  renderCheckout();
}

function renderCheckout() {
  const currency = currentCurrency();
  const checkoutQuote = supportsCurrency(gatewayField.value, currency) && quote(selected.amountMinor);
  byId('checkout-summary').textContent = selected.title + (checkoutQuote ? ' · ' + checkoutQuote.text : '');
  if (submit) submit.disabled = submitting || !checkoutQuote;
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
  const onSale = isOnSale(product);
  const card = element('article', null, bundle ? 'bundle' : 'book-card');
  if (!onSale) card.classList.add('is-off-sale');
  const description = element('div', null, bundle ? 'bundle-meta' : 'book-meta');
  const price = element('span', null, 'price');
  if (onSale) {
    renderPrice(price, product);
  } else {
    /* Say it plainly. A book that silently disappears from the grid reads
       as a missing page; "not for sale right now" reads as a decision. */
    price.textContent = 'Not for sale right now';
    price.classList.add('price-off');
  }

  /* Every book has its own page now (tools/build-book-pages.py), so the
     whole card is a link to it. The dialog stays as the fallback for a
     product id that has no page — an unknown or future row in the sheet
     still opens something instead of 404ing. */
  const href = './' + encodeURIComponent(product.id) + '/';
  const hasPage = PRODUCT_PAGES.has(product.id);
  const actionLabel = !onSale ? 'Read about it'
    : (bundle ? 'See the bundle' : 'View details');
  const action = element(hasPage ? 'a' : 'button', actionLabel, 'button');
  if (hasPage) {
    action.href = href;
    action.setAttribute('aria-label', 'View details for ' + product.title);
  } else {
    action.type = 'button';
    action.setAttribute('aria-label', action.textContent + ' · ' + product.title);
    action.addEventListener('click', () => openBookDetails(product));
  }
  const purchase = element('div', null, 'purchase');
  purchase.append(price, action);
  const heading = element('h4');
  let title;
  if (hasPage) {
    title = element('a', product.title, 'book-title-button');
    title.href = href;
  } else {
    title = element('button', product.title, 'book-title-button');
    title.type = 'button';
    title.addEventListener('click', () => openBookDetails(product));
  }
  heading.append(title);
  description.append(heading, element('p', product.age, 'detail'));
  if (bundle) {
    card.append(description, purchase);
  } else {
    const art = element(hasPage ? 'a' : 'button', null, 'book-art');
    if (hasPage) {
      art.href = href;
      art.setAttribute('aria-label', 'Open ' + product.title);
    } else {
      art.type = 'button';
      art.setAttribute('aria-label', 'Open ' + product.title);
      art.addEventListener('click', () => openBookDetails(product));
    }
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
  /* The fallback list is for "the feed did not answer", never for "the feed
     answered and left a book out". Rewriting a disabled book back into the
     catalogue is the bug this guard exists for: a live buy button on a book
     the owner had already switched off. */
  if (OFF_SALE.size) {
    products = products.filter(product => !OFF_SALE.has(product.id));
  }
  catalogue = products;
  document.dispatchEvent(new CustomEvent('ekguru:book-catalogue', { detail: products }));
  const bundle = products.find(product => product.id === 'bundle');
  const books = products.filter(product => /^\d\d$/.test(product.id) && product.id !== '01');
  const olderBooks = products.filter(product => product.collection === 'ages-3-6');
  /* A book switched off in the sheet is NOT requestable and NOT buyable,
     but it keeps its place in the grid so an existing reader who comes
     back for it is not told it never existed. */
  const requestable = [...books, ...(bundle ? [bundle] : []), ...olderBooks]
    .filter(product => isOnSale(product));
  for (const product of [...books, ...(bundle ? [bundle] : []), ...olderBooks]) {
    if (!isOnSale(product)) OFF_SALE.add(product.id);
    else OFF_SALE.delete(product.id);
  }

  /* The grid, the picker and the collection headings are the hub's. A
     product page fetches /catalog only to price its own buy box, and the
     old code died here — after the fetch succeeded — on every one of its
     17 pages. Left early rather than guarding eight separate nodes. */
  if (!byId('books')) {
    if (scrollToOlderBooks) scrollToOlderBooks = false;
    openBookOnLoad = false;
    openRequestOnLoad = false;
    return;
  }

  if (productPicker) productPicker.replaceChildren(new Option('Choose a book or bundle', ''),
    ...requestable.map(product => new Option(product.title, product.id)));
  requestButton.hidden = !requestable.length;
  byId('bundle').replaceChildren(...(bundle ? [productCard(bundle)] : []));
  byId('books').replaceChildren(...books.map(productCard));
  byId('ages-0-3').hidden = !bundle && !books.length;
  byId('books-ages-3-6').replaceChildren(...olderBooks.map(productCard));
  byId('ages-3-6').hidden = !olderBooks.length;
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

/* Read the baked sheet state and merge it over a fallback list.
   Missing file, bad JSON and an empty list all mean "no opinion" — the
   fallback is used exactly as it was. Never throws: this runs on the
   failure path, where a second failure would leave the page blank. */
async function withSheetBake(list) {
  try {
    const res = await fetch('./_sheet.json', {cache: 'no-cache'});
    if (!res.ok) return list;
    const data = await res.json();
    const rows = Array.isArray(data && data.books) ? data.books : [];
    if (!rows.length) return list;
    const byId = new Map(rows.map(r => [String(r.id), r]));
    return list.map(item => {
      const row = byId.get(item.id);
      if (!row) return item;
      return {
        ...item,
        enabled: row.enabled !== false,
        ...(Number.isSafeInteger(row.priceMinor) ? {amountMinor: row.priceMinor, baseMinor: row.priceMinor} : {})
      };
    });
  } catch {
    return list;
  }
}

async function loadCatalogue() {
  /* The status line and retry button are hub furniture. A product page
     fetches the catalogue too — for the price in its buy box — but has
     nowhere to write "Loading books…", and reading .textContent off null
     threw before the fetch even started. */
  const message = byId('catalogue-status');
  if (message) message.textContent = 'Loading books…';
  const retry = byId('retry-catalogue');
  if (retry) retry.hidden = true;
  try {
    const { products, gateways, fx } = await request('/catalog');
    methods = gateways.filter(gateway => Object.hasOwn(names, gateway) && (!razorpayLink || gateway === 'razorpay'));
    loadCurrencies(fx);
    renderCatalogue(products);
    if (message) message.textContent = products.length ? '' : 'There are no books available right now.';
  } catch {
    methods = [];
    loadCurrencies();
    /* The sheet bake (books/_sheet.json, written by sheet-sync) knows which
       books the owner switched off even when the Worker is unreachable. It
       is applied to the fallback list BEFORE rendering, so a disabled book
       is never painted back with a live button. */
    renderCatalogue(await withSheetBake(printables));
    if (message) message.textContent = 'Live prices are temporarily unavailable. You can still request a book and confirm the price by email.';
    const retry = byId('retry-catalogue');
    if (retry) retry.hidden = false;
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

function readOrderToken(id) {
  try { return sessionStorage.getItem('ekguru-pdf-' + id); } catch { return null; }
}

function saveOrderToken({ id, access }) {
  try { sessionStorage.setItem('ekguru-pdf-' + id, access); } catch {
    // Keep the checkout usable. The same-page receipt can use the token in memory.
  }
}

function showVerifiedReceipt(result) {
  if (result.productTitle) byId('receipt-heading').textContent = 'Order for ' + result.productTitle;
  const message = byId('receipt-message');
  const downloads = Array.isArray(result.downloads) ? result.downloads : [];

  /* Payment is confirmed — that is the one fact the page may never soften.
     What varies is how the links are arriving, so each case says the true
     thing and then names the safety net the buyer actually has.

     `queued` is the new one: the Worker stored the order somewhere the owner
     can see it but could not finish its own bookkeeping (D1 full, D1 down,
     a timeout). The buyer has paid, the file exists, and a human is now in
     the loop. Telling them "unavailable, contact support" in that state was
     both alarming and inaccurate — the order did not vanish. */
  if (!downloads.length) {
    if (result.emailStatus === 'queued') {
      message.textContent = 'Payment received. Your download link is being prepared — it will also arrive by email within a few minutes. Keep this order reference if you need to write to us.';
    } else {
      message.textContent = 'Payment confirmed. Your download links are unavailable. Contact EkGuru with your order reference for help.';
    }
    return;
  }
  if (result.emailStatus === 'sent' || result.emailSent) {
    message.textContent = 'Payment confirmed. We’ve also emailed your download links.';
  } else if (result.emailStatus === 'queued') {
    message.textContent = 'Payment confirmed. Download below — we’re also preparing an email copy of these links.';
  } else if (result.emailStatus === 'unavailable') {
    message.textContent = 'Payment confirmed. Download below, or contact EkGuru if you need help getting your links by email.';
  } else {
    message.textContent = 'Payment confirmed. You can download below while we send your email.';
  }
  byId('downloads').replaceChildren(...downloads.map(({ title, url }) => {
    const link = element('a', 'Download PDF · ' + title, 'button');
    link.href = url;
    const item = element('li');
    item.append(link);
    return item;
  }));
  byId('receipt-download-heading').hidden = downloads.length === 1;
  byId('receipt-downloads').hidden = false;
}

async function showReceipt() {
  const order = activeOrder;
  if (!order || order.checking || order.verified) return;
  /* The receipt panel lives on the hub. A product page can carry ?order=
     too — the review form reads it — and that made this function write to
     a panel that is not in the document. Nothing to show, nothing to do. */
  if (!byId('receipt')) return;
  const message = byId('receipt-message');
  const check = byId('check-payment');
  const heading = byId('receipt-heading');
  heading.textContent = order.title ? 'Order for ' + order.title : 'Your order';
  byId('receipt-order-id').textContent = order.id;
  byId('receipt').hidden = false;
  check.hidden = true;
  heading.focus();
  if (!order.token) {
    message.textContent = 'If you completed payment, look for the PDF download email at the address you used at checkout.';
    return;
  }
  order.checking = true;
  message.textContent = 'Checking your payment…';
  let checked = false;
  const deadline = Date.now() + 30000;
  try {
    for (const delay of [0, 650, 1100, 1800, 2800, 5000, 8000]) {
      if (Date.now() + delay >= deadline) break;
      if (delay) await new Promise(resolve => setTimeout(resolve, delay));
      if (activeOrder !== order) return;
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      try {
        const result = await request('/orders/' + encodeURIComponent(order.id), {
          headers: { Authorization: 'Bearer ' + order.token }, signal: AbortSignal.timeout(Math.min(10000, remaining)),
        });
        if (activeOrder !== order) return;
        checked = true;
        if (!order.title && result.productTitle) {
          order.title = result.productTitle;
          heading.textContent = 'Order for ' + order.title;
        }
        if (result.paid === true) {
          showVerifiedReceipt(result);
          order.verified = true;
          return;
        }
      } catch (error) {
        if (error.message === 'order_unavailable') break;
      }
    }
    if (activeOrder !== order) return;
    message.textContent = checked
      ? 'We’re still waiting for payment confirmation. If you completed payment, check again in a moment. Your download links will also arrive by email once payment is confirmed.'
      : 'We couldn’t check your payment right now. Try again in a moment, or look for your download email if you completed payment.';
    check.hidden = false;
  } finally {
    order.checking = false;
  }
}

function recordOrder(order, title) {
  activeOrder = { id: order.id, token: order.access, title };
  byId('receipt').hidden = true;
  byId('receipt-downloads').hidden = true;
  byId('downloads').replaceChildren();
  history.replaceState(null, '', '?order=' + encodeURIComponent(order.id));
  return activeOrder;
}

if (form) form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  const product = selected;
  const currency = currentCurrency();
  const chargeMinor = quote(product.amountMinor, currency).amount;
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
    saveOrderToken(order);
    if (order.gateway === 'cashfree') {
      const result = await window.Cashfree({ mode: order.mode }).checkout({ paymentSessionId: order.sessionId, redirectTarget: '_self' });
      if (result?.error) throw new Error('gateway_unavailable');
    } else {
      dialog.close();
      const receipt = recordOrder(order, product.title);
      const checkReturnedOrder = () => {
        if (activeOrder === receipt) void showReceipt();
      };
      const checkout = new window.Razorpay({
        key: order.keyId, order_id: order.providerId, amount: orderAmount, currency: orderCurrency,
        name: 'EkGuru', description: product.title,
        prefill: { name: fields.name, email: fields.email },
        handler: checkReturnedOrder,
        modal: { ondismiss: checkReturnedOrder },
      });
      checkout.open();
    }
  } catch (error) {
    if (dialog && !dialog.open) dialog.showModal();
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

if (gatewayField) gatewayField.addEventListener('change', renderCheckout);
optionalListener('close-checkout', 'click', () => { if (!submitting && dialog) dialog.close(); });
if (dialog) dialog.addEventListener('cancel', event => { if (submitting) event.preventDefault(); });
if (requestButton) requestButton.addEventListener('click', () => openBookDetails());
if (productPicker) productPicker.addEventListener('change', () => {
  renderBookDetails(catalogue.find(product => product.id === productPicker.value));
});
optionalListener('close-book-details', 'click', () => {
  if (!byId('payment-link-request').hasAttribute('aria-busy')) detailsDialog.close();
});
if (detailsDialog) detailsDialog.addEventListener('cancel', event => {
  if (byId('payment-link-request').hasAttribute('aria-busy')) event.preventDefault();
});
function restoreCatalogueCurrency() {
  const picker = byId('catalogue-currency');
  const options = byId('currency-options');
  if (picker && options && (!detailsDialog || !detailsDialog.open) && (!dialog || !dialog.open)) {
    picker.append(options);
    renderCurrencyStatus();
  }
}
if (detailsDialog) detailsDialog.addEventListener('close', restoreCatalogueCurrency);
if (dialog) dialog.addEventListener('close', restoreCatalogueCurrency);
if (payBookButton) payBookButton.addEventListener('click', () => {
  if (!detailProduct || !methods.length || byId('payment-link-request').hasAttribute('aria-busy')) return;
  detailsDialog.close();
  openCheckout(detailProduct);
});
optionalListener('retry-catalogue', 'click', loadCatalogue);
optionalListener('check-payment', 'click', () => void showReceipt());
void loadCatalogue();
if (activeOrder) void showReceipt();

/* =========================================================
   PRODUCT PAGE (/books/<id>/)
   ---------------------------------------------------------
   The same catalogue call the shop uses, filtered to one
   product. Kept in this file rather than a second script so
   there is one place that knows how a price is rendered and
   how checkout is opened — a second copy of that logic is how
   a shop starts showing two different prices for one book.
   ========================================================= */
(() => {
  const main = document.getElementById('pdp-price');
  if (!main) return;                       // not a product page

  const bookId = main.dataset.book;
  const buy = byId('pdp-buy');

  /* Gallery: swap the large image when a thumbnail is chosen.
     No lightbox — the inside pages open full size in a new tab
     from the "Look inside" button, which is the same thing a
     lightbox does minus the code and the focus trap. */
  const galImage = byId('gal-image');
  for (const thumb of document.querySelectorAll('.gal-thumb')) {
    thumb.addEventListener('click', () => {
      const src = thumb.dataset.src;
      if (!src || !galImage) return;
      galImage.src = src;
      document.querySelectorAll('.gal-thumb').forEach(t => t.classList.toggle('is-on', t === thumb));
    });
  }

  let product = null;

  const stickyPrice = byId('pdp-sticky-price');
  const stickyBuy = byId('pdp-sticky-buy');

  /* A book the sheet has switched off keeps its page — links to it exist,
     search engines have it, a reader may have it bookmarked — but every way
     of buying it is closed. Saying "not for sale" on the page is the honest
     version of deleting the page. */
  function markOffSale() {
    const actions = byId('pdp-actions');
    const note = byId('pdp-note');
    if (buy) {
      buy.disabled = true;
      buy.textContent = 'Not for sale right now';
      buy.setAttribute('aria-disabled', 'true');
    }
    if (stickyBuy) {
      stickyBuy.disabled = true;
      stickyBuy.textContent = 'Not for sale right now';
    }
    const stock = document.querySelector('.pdp-stock');
    if (stock) {
      stock.textContent = 'Currently not for sale';
      stock.classList.add('is-off');
    }
    if (byId('pdp-price')) byId('pdp-price').classList.add('is-off');
    if (stickyPrice) stickyPrice.textContent = 'Not for sale right now';
    if (note) {
      note.textContent = 'This book is not on sale at the moment. ' +
        'If you already bought it, your download link is in the email you were sent.';
    }
    const sticky = byId('pdp-sticky');
    if (sticky) sticky.classList.add('is-off');
  }

  function paintPrice(product) {
    const node = main.querySelector('.price') || element('span', null, 'price');
    node.replaceChildren();
    let text = 'Price confirmed by email';
    if (Number.isSafeInteger(product.amountMinor)) {
      if (product.baseMinor > product.amountMinor) node.append(element('del', displayPrice(product.baseMinor)));
      const shown = displayPrice(product.amountMinor);
      node.append(document.createTextNode(shown));
      text = shown;
    } else {
      node.textContent = text;
    }
    main.replaceChildren(node);
    /* The sticky bar must never show a different number from the buy box —
       two prices for one book is the bug this whole file exists to avoid,
       so they are written together, in one function. */
    if (stickyPrice) stickyPrice.textContent = text;
  }

  if (stickyBuy) {
    /* The bar lives outside the buy box, so it gets the same handler rather
       than a second copy of the checkout logic. */
    stickyBuy.addEventListener('click', () => { if (buy) buy.click(); });
  }

  /* The catalogue comes from the Worker, so a failure here must not leave a
     dead buy button — the request-a-link path already exists for exactly
     this state and is one line below. */
  (async () => {
    try {
      const data = await request('/catalog');
      const products = Array.isArray(data.products) ? data.products : [];
      loadCurrencies(data.fx);
      product = products.find(p => p.id === bookId) || null;
      if (product && !isOnSale(product)) {
        /* Present in the feed and switched off — the sheet is the truth. */
        markOffSale();
        paintPrice(product);
        return;
      }
      if (product) paintPrice(product);
    } catch (e) {
      main.replaceChildren(element('span', null, 'price', 'Price confirmed by email'));
    }
  })();

  if (buy) {
    buy.addEventListener('click', () => {
      if (product) { openCheckout(product); return; }
      /* No catalogue: fall back to the request form in the dialog, which is
         the same path a buyer takes when a gateway is down. */
      openBookDetails(undefined);
    });
  }
})();

/* =====================================================================
   THE REVIEW FORM  (product pages)
   ---------------------------------------------------------------------
   Only a buyer can review, and the only thing that proves a purchase is
   the order number from the receipt. That number is not checked here —
   the server checks it against the paid_orders ledger before it writes
   a row, and refuses the whole submission if it does not match. This
   file's job is to catch typos early and to say plainly what happened.

   A review is never published by this code. It goes to
   book_reviews_pending, the owner reads it, and a row marked live in the
   reviews sheet is what appears on the page. That is deliberate: the
   reviewer's word is the owner's to publish, not the browser's.
   ===================================================================== */
(() => {
  const form = byId('rv-form');
  if (!form) return;                       /* not a product page */

  const panel  = byId('rv-write');
  const invite = byId('rv-invite');
  const openBtn = byId('rv-open');
  const cancel = byId('rv-cancel');
  const msg    = byId('rv-msg');
  const submit = byId('rv-submit');
  const chars  = byId('rv-chars');
  const text   = byId('rv-text');
  const order  = byId('rv-order');

  const ORDER_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[a-f0-9]{12}$/i;

  const say = (text, kind) => {
    msg.textContent = text;
    msg.className = 'rv-msg' + (kind ? ' is-' + kind : '');
  };

  /* The order number is long and people paste it with a trailing space, a
     leading "Order ", or from a mail client that adds a newline. Cleaning
     what a real paste looks like is kinder than refusing it. */
  function cleanOrder(v) {
    let s = String(v || '').trim().replace(/\s+/g, '');
    s = s.replace(/^(order|ref|reference|#)[:.\s]*/i, '');
    return s.toLowerCase();
  }

  function open() {
    panel.hidden = false;
    if (invite) invite.hidden = true;
    /* A buyer who just paid already has the order number in the page URL
       (?order=…) or in sessionStorage from the receipt. Filling it in for
       them is the difference between a review and a shrug. */
    if (order && !order.value) {
      const fromUrl = pageParams.get('order');
      const remembered = fromUrl ? fromUrl : (activeOrder && activeOrder.id);
      if (remembered) order.value = String(remembered);
    }
    try { panel.scrollIntoView({behavior: 'smooth', block: 'start'}); } catch {}
    const first = order && !order.value ? order : byId('rv-name');
    if (first) try { first.focus({preventScroll: true}); } catch {}
  }

  function close() {
    panel.hidden = true;
    if (invite) invite.hidden = false;
  }

  if (openBtn) openBtn.addEventListener('click', e => { e.preventDefault(); open(); });
  if (cancel) cancel.addEventListener('click', close);

  if (text && chars) {
    const left = () => {
      const n = 800 - text.value.length;
      chars.textContent = String(Math.max(0, n));
      chars.parentElement.classList.toggle('is-low', n < 60);
    };
    text.addEventListener('input', left);
    left();
  }

  /* Only the stars the reviewer chose, and the rest dimmed — a row of five
     identical open stars does not show a rating at all. */
  const picker = form.querySelector('.rv-star-pick');
  if (picker) {
    const paint = () => {
      const chosen = form.querySelector('input[name="stars"]:checked');
      const n = chosen ? Number(chosen.value) : 0;
      picker.querySelectorAll('label').forEach(l => {
        const v = Number(l.getAttribute('for').replace('rv-s', ''));
        l.classList.toggle('is-on', v <= n);
      });
    };
    picker.addEventListener('change', paint);
    paint();
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!window.EkGuruIntake || typeof window.EkGuruIntake.submit !== 'function') {
      say('The form is not available on this page right now. Please email us and we will add your review by hand.', 'error');
      return;
    }

    const stars = form.querySelector('input[name="stars"]:checked');
    const data = {
      product:       form.elements.namedItem('product').value,
      order_id:      cleanOrder(order ? order.value : ''),
      reviewer_name: String(form.elements.namedItem('reviewer_name').value || '').trim(),
      stars:         stars ? Number(stars.value) : 0,
      text:          String(text ? text.value : '').trim(),
      contact_email: String(form.elements.namedItem('contact_email').value || '').trim(),
      consent:       form.elements.namedItem('consent').checked === true
    };

    /* The same checks the server makes, so nobody loses a written review to
       a validation error they could have been told about first. */
    if (!ORDER_RE.test(data.order_id)) {
      say('That order number does not look complete. It is on your receipt and in your email, in the form 3f2a1b4c-1d2e-4f5a-….', 'error');
      if (order) try { order.focus(); } catch {}
      return;
    }
    if (!data.reviewer_name) { say('Please add the name the review should appear under.', 'error'); return; }
    if (!data.stars)         { say('Please choose a star rating.', 'error'); return; }
    if (data.text.length < 20) {
      say('A few more words, please — at least 20 characters, so the review helps the next parent.', 'error');
      if (text) try { text.focus(); } catch {}
      return;
    }
    if (!data.consent) { say('Please tick the box to confirm the review is yours.', 'error'); return; }

    submit.disabled = true;
    say('Sending…');

    const res = await window.EkGuruIntake.submit('book_review', data);
    submit.disabled = false;

    if (res && res.ok) {
      form.reset();
      if (picker) picker.querySelectorAll('label').forEach(l => l.classList.remove('is-on'));
      if (chars) { chars.textContent = '800'; chars.parentElement.classList.remove('is-low'); }
      say('Thank you — your review is with us. It goes up on this page once we have read it' +
          (res.reference ? ' (reference ' + res.reference + ').' : '.'), 'ok');
      submit.disabled = true;
      return;
    }
    say(String((res && res.error) || 'We could not save that. Please email us and we will add it by hand.'), 'error');
  });
})();
