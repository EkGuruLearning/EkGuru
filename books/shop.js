'use strict';

const local = ['127.0.0.1', 'localhost'].includes(location.hostname);
const api = local ? 'http://127.0.0.1:8787' : 'https://checkout.ekguru.shop';
const names = { razorpay: 'Razorpay', cashfree: 'Cashfree' };
const sdk = { razorpay: 'https://checkout.razorpay.com/v1/checkout.js', cashfree: 'https://sdk.cashfree.com/js/v3/cashfree.js' };
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });
const priceText = cents => money.format(cents / 100);
const byId = id => document.getElementById(id);
const dialog = byId('checkout');
const form = byId('payment-form');
const submit = form.querySelector('[type="submit"]');
const gatewayField = form.elements.namedItem('gateway');
const phoneField = form.elements.namedItem('phone');
let selected;
let methods = [];
let activeOrder = new URLSearchParams(location.search).get('order');

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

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

function productCard(product) {
  const bundle = product.id === 'bundle';
  const card = element('article', null, bundle ? 'bundle' : 'book-card');
  const description = element('div', null, bundle ? 'bundle-meta' : 'book-meta');
  const price = element('span', null, 'price');
  if (product.baseMinor > product.amountMinor) price.append(element('del', priceText(product.baseMinor)));
  price.append(document.createTextNode(priceText(product.amountMinor)));
  const action = element('button', bundle ? 'Buy bundle' : 'Buy PDF', 'button');
  action.type = 'button';
  action.disabled = !methods.length;
  action.setAttribute('aria-label', action.textContent + ' · ' + product.title + ' · ' + priceText(product.amountMinor) + ' USD');
  action.addEventListener('click', () => openCheckout(product));
  const purchase = element('div', null, 'purchase');
  purchase.append(price, action);
  description.append(element('h3', product.title), element('p', product.age, 'detail'));
  if (bundle) {
    card.append(description, purchase);
  } else {
    const art = element('div', null, 'book-art');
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

async function loadCatalogue() {
  const message = byId('catalogue-status');
  message.textContent = 'Loading books…';
  byId('retry-catalogue').hidden = true;
  try {
    const { products, gateways } = await request('/catalog');
    methods = gateways.filter(gateway => Object.hasOwn(names, gateway));
    document.dispatchEvent(new CustomEvent('ekguru:book-catalogue', { detail: products }));
    const bundle = products.find(product => product.id === 'bundle');
    byId('bundle').replaceChildren(...(bundle ? [productCard(bundle)] : []));
    byId('books').replaceChildren(...products.filter(product => /^\d\d$/.test(product.id) && product.id !== '01').map(productCard));
    message.textContent = products.length ? (methods.length ? '' : 'Checkout is currently closed.') : 'There are no books available right now.';
  } catch {
    methods = [];
    byId('bundle').replaceChildren();
    byId('books').replaceChildren();
    message.textContent = 'Book prices are temporarily unavailable.';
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
byId('retry-catalogue').addEventListener('click', loadCatalogue);
byId('check-payment').addEventListener('click', () => void showReceipt(3));
void loadCatalogue();
if (/^[a-f0-9-]{36}$/.test(activeOrder || '')) void showReceipt(5);
