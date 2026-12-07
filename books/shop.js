'use strict';

const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
const api = local ? 'http://127.0.0.1:8787' : 'https://checkout.ekguru.shop';
const names = { razorpay: 'Razorpay', cashfree: 'Cashfree' };
const sdk = { razorpay: 'https://checkout.razorpay.com/v1/checkout.js', cashfree: 'https://sdk.cashfree.com/js/v3/cashfree.js' };
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const priceText = cents => money.format(cents / 100);
const byId = id => document.getElementById(id);
const dialog = byId('checkout');
const detailsDialog = byId('book-details');
const displayCurrency = byId('display-currency');
const requestButton = byId('open-payment-request');
const productPicker = byId('payment-link-product');
const payBookButton = byId('pay-book-now');
const rates = new Map([['USD', 1]]);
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
].map(([id, title, age, bookCount]) => ({id, title, age, bookCount}));
const form = byId('payment-form');
const submit = form.querySelector('[type="submit"]');
const gatewayField = form.elements.namedItem('gateway');
const phoneField = form.elements.namedItem('phone');
let selected;
let detailProduct;
let catalogue = [];
let methods = [];
const pageParams = new URLSearchParams(location.search);
const linkedBook = pageParams.get('book');
const razorpayLink = Boolean(linkedBook) && pageParams.get('gateway') === 'razorpay';
let openBookOnLoad = Boolean(linkedBook);
let openRequestOnLoad = pageParams.get('request') === 'payment';
let activeOrder = pageParams.get('order');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function displayPrice(cents) {
  const code = displayCurrency.value || 'USD';
  if (code === 'USD' || !rates.has(code)) return priceText(cents) + ' USD';
  const amount = new Intl.NumberFormat(undefined, { style: 'currency', currency: code, currencyDisplay: 'code' });
  return '≈ ' + amount.format(cents / 100 * rates.get(code));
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

async function loadCurrencies() {
  const note = byId('currency-status');
  try {
    const response = await fetch('https://api.frankfurter.dev/v2/rates?base=USD', {
      signal: AbortSignal.timeout(5500), credentials: 'omit', referrerPolicy: 'no-referrer',
    });
    if (!response.ok) throw new Error('rates_unavailable');
    const quotes = await response.json();
    const supported = new Set(Intl.supportedValuesOf?.('currency') || []);
    for (const {base, quote, rate} of quotes) {
      if (base === 'USD' && /^[A-Z]{3}$/.test(quote) && quote !== 'USD'
          && (!supported.size || supported.has(quote)) && Number.isFinite(rate) && rate > 0) rates.set(quote, rate);
    }
    if (rates.size < 2) throw new Error('rates_unavailable');
    const labels = new Intl.DisplayNames(undefined, {type: 'currency'});
    for (const currency of [...rates.keys()].filter(code => code !== 'USD').sort()) {
      displayCurrency.add(new Option(currency + ' · ' + labels.of(currency), currency));
    }
  } catch {
    note.textContent = 'Currency conversion is temporarily unavailable. Showing USD base prices. Your payment link confirms the final amount and currency.';
  }
}

displayCurrency.addEventListener('change', () => {
  for (const node of document.querySelectorAll('#catalogue .price[data-amount-minor], #book-details-price[data-amount-minor]')) {
    renderPrice(node, { amountMinor: Number(node.dataset.amountMinor), baseMinor: Number(node.dataset.baseMinor) });
  }
});

async function request(path, options) {
  const response = await fetch(api + path, { ...options, signal: AbortSignal.timeout(20000) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'temporarily_unavailable');
  return data;
}

function openCheckout(product) {
  selected = product;
  byId('checkout-summary').textContent = product.title + ' · ' + priceText(product.amountMinor) + ' USD';
  byId('checkout-status').textContent = '';
  gatewayField.replaceChildren(...methods.map(method => new Option(names[method], method)));
  showPhone();
  dialog.showModal();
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
  const listedBooks = catalogue.filter(item => item.id !== 'bundle' && item.id !== '01');
  included.hidden = !bundle || listedBooks.length + 1 !== product.bookCount;
  included.replaceChildren(...(!included.hidden
    ? [element('li', 'My First Hindi Photo Book (also free)'), ...listedBooks
        .map(item => element('li', item.title))]
    : []));
}

function openBookDetails(product) {
  const chooseProduct = !product;
  byId('payment-link-book-picker').hidden = !chooseProduct;
  byId(chooseProduct || razorpayLink ? 'book-details-currency' : 'catalogue-currency').append(byId('currency-options'));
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
  const heading = element('h3');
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
  const requestable = bundle ? [...books, bundle] : books;
  productPicker.replaceChildren(new Option('Choose a book or bundle', ''),
    ...requestable.map(product => new Option(product.title, product.id)));
  requestButton.hidden = !requestable.length;
  byId('bundle').replaceChildren(...(bundle ? [productCard(bundle)] : []));
  byId('books').replaceChildren(...books.map(productCard));
  if (requestable.length && (openBookOnLoad || openRequestOnLoad)) {
    const linkedProduct = openBookOnLoad && requestable.find(product => product.id === linkedBook);
    if (linkedProduct || openRequestOnLoad) openBookDetails(linkedProduct || undefined);
    openBookOnLoad = false;
    openRequestOnLoad = false;
  }
}

async function loadCatalogue() {
  const message = byId('catalogue-status');
  message.textContent = 'Loading books…';
  byId('retry-catalogue').hidden = true;
  try {
    const { products, gateways } = await request('/catalog');
    methods = gateways.filter(gateway => Object.hasOwn(names, gateway) && (!razorpayLink || gateway === 'razorpay'));
    renderCatalogue(products);
    message.textContent = products.length ? '' : 'There are no books available right now.';
  } catch {
    methods = [];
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
  const fields = Object.fromEntries(new FormData(form));
  const product = selected;
  const message = byId('checkout-status');
  submit.disabled = true;
  message.textContent = 'Opening secure payment…';
  try {
    await loadGateway(fields.gateway);
    const order = await request('/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, productId: product.id, amountMinor: product.amountMinor }),
    });
    sessionStorage.setItem('ekguru-pdf-' + order.id, order.access);
    if (order.gateway === 'cashfree') {
      const result = await window.Cashfree({ mode: order.mode }).checkout({ paymentSessionId: order.sessionId, redirectTarget: '_self' });
      if (result?.error) throw new Error('gateway_unavailable');
    } else {
      dialog.close();
      const checkout = new window.Razorpay({
        key: order.keyId, order_id: order.providerId, amount: product.amountMinor, currency: product.currency,
        name: 'EkGuru', description: product.title,
        prefill: { name: fields.name, email: fields.email },
        handler() { recordOrder(order.id); void showReceipt(5); },
        modal: { ondismiss() { recordOrder(order.id); void showReceipt(); } },
      });
      checkout.open();
    }
  } catch (error) {
    if (!dialog.open) dialog.showModal();
    if (error.message === 'price_changed') {
      dialog.close();
      await loadCatalogue();
      byId('catalogue-status').textContent = 'The price changed. Choose your book again to see the current total.';
      byId('catalogue-heading').scrollIntoView();
    } else if (error.message === 'invalid_customer') {
      message.textContent = 'Check your name, email and phone number, then try again.';
    } else {
      message.textContent = 'Checkout is temporarily unavailable. Please try again.';
    }
  } finally {
    submit.disabled = false;
  }
});

gatewayField.addEventListener('change', showPhone);
byId('close-checkout').addEventListener('click', () => { if (!submit.disabled) dialog.close(); });
dialog.addEventListener('cancel', event => { if (submit.disabled) event.preventDefault(); });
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
detailsDialog.addEventListener('close', () => {
  if (!detailsDialog.open) byId('catalogue-currency').append(byId('currency-options'));
});
payBookButton.addEventListener('click', () => {
  if (!detailProduct || !methods.length || byId('payment-link-request').hasAttribute('aria-busy')) return;
  detailsDialog.close();
  openCheckout(detailProduct);
});
byId('retry-catalogue').addEventListener('click', loadCatalogue);
byId('check-payment').addEventListener('click', () => void showReceipt(3));
void loadCatalogue();
void loadCurrencies();
if (/^[a-f0-9-]{36}$/.test(activeOrder || '')) void showReceipt(5);
