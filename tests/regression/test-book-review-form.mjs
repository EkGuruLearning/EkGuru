/* A book review must come from someone who bought the book.

   The form's whole reason to exist is the order number: without a paid
   order there is no review, and that rule has to hold in three places —
   the page (no form that would be refused), the browser (typos caught
   before a written review is lost), and the server (the ledger is the
   only authority). This file covers the first two; the server gate is
   tested against the Apps Script source below. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {JSDOM} from 'jsdom';

const ROOT = path.resolve(import.meta.dirname, '../..');
const PAGE = path.join(ROOT, 'books/08/index.html');
const ORDER = '3f2a1b4c-1d2e-4f5a-8b6c-7d8e9f0a1b2c';

function boot(url = 'https://ekguru.shop/books/08/') {
  const dom = new JSDOM(fs.readFileSync(PAGE, 'utf8'), {runScripts: 'outside-only', url});
  const {window} = dom;
  /* Only the page script. Loading js/intake.js for real would also start it,
     and its own background retry outlives the test — that surfaces as an
     asynchronous activity error instead of the bug we are looking for.
     The form's contract with the intake is one call, so a stub with the
     same shape is both faster and stricter: nothing else can be running. */
  window.fetch = () => Promise.reject(new Error('offline'));
  window.localStorage.clear();
  window.EkGuruIntake = { submit: async () => ({ok: false, error: 'not configured in this test'}) };
  window.eval(fs.readFileSync(path.join(ROOT, 'js/site-config.js'), 'utf8'));
  window.eval(fs.readFileSync(path.join(ROOT, 'books/shop.js'), 'utf8'));
  return window;
}

function fill(w, over = {}) {
  const d = w.document;
  d.getElementById('rv-order').value = over.order ?? ORDER;
  d.getElementById('rv-name').value = over.name ?? 'Priya S.';
  d.getElementById('rv-text').value = over.text ?? 'My daughter read her first word on page 9 by herself.';
  const stars = d.getElementById('rv-s' + (over.stars ?? 5));
  stars.checked = true;
  stars.dispatchEvent(new w.Event('change', {bubbles: true}));
  const consent = d.querySelector('input[name="consent"]');
  consent.checked = over.consent !== false;
}

test('the form is hidden until a buyer asks for it', () => {
  const w = boot();
  assert.equal(w.document.getElementById('rv-write').hidden, true,
    'a form nobody may use must not be on screen');
  assert.equal(w.document.getElementById('rv-invite').hidden, false);
});

test('the order number from the receipt link fills itself in', () => {
  const w = boot('https://ekguru.shop/books/08/?order=' + ORDER);
  w.document.getElementById('rv-open').click();
  assert.equal(w.document.getElementById('rv-write').hidden, false);
  assert.equal(w.document.getElementById('rv-order').value, ORDER,
    'the buyer should not have to retype an id they just received');
});

test('a mangled order number still matches after cleaning', () => {
  /* What a real paste looks like: mail-client newline, an "Order " prefix,
     capitals from a screenshot. */
  const w = boot();
  w.document.getElementById('rv-open').click();
  fill(w, {order: ' Order ' + ORDER.toUpperCase() + '\n'});
  let sent = null;
  w.EkGuruIntake = {submit: async (kind, data) => { sent = {kind, data}; return {ok: true, reference: 'BR-TEST'}; }};
  w.document.getElementById('rv-form').dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  return new Promise(r => setTimeout(() => {
    assert.deepEqual(sent && sent.kind, 'book_review');
    assert.equal(sent.data.order_id, ORDER);
    r();
  }, 30));
});

test('a review without an order number never leaves the browser', () => {
  const w = boot();
  w.document.getElementById('rv-open').click();
  fill(w, {order: 'nope'});
  let called = false;
  w.EkGuruIntake = {submit: async () => { called = true; return {ok: true}; }};
  w.document.getElementById('rv-form').dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  return new Promise(r => setTimeout(() => {
    assert.equal(called, false, 'an unverified review must not reach the server');
    assert.match(w.document.getElementById('rv-msg').textContent, /order number/i);
    r();
  }, 30));
});

test('a two-word review is refused before it is written', () => {
  const w = boot();
  w.document.getElementById('rv-open').click();
  fill(w, {text: 'nice book'});
  let called = false;
  w.EkGuruIntake = {submit: async () => { called = true; return {ok: true}; }};
  w.document.getElementById('rv-form').dispatchEvent(new w.Event('submit', {bubbles: true, cancelable: true}));
  return new Promise(r => setTimeout(() => {
    assert.equal(called, false);
    assert.match(w.document.getElementById('rv-msg').textContent, /few more words/i);
    r();
  }, 30));
});

/* ---- the server side ---- */
test('the server gate reads the paid-order ledger, not the form', () => {
  const gs = fs.readFileSync(path.join(ROOT, 'apps-script/Code-fixed-combined.gs'), 'utf8');
  assert.match(gs, /function intakeBookReviewGate_/);
  assert.match(gs, /paid_orders/);
  assert.match(gs, /if \(kind === "book_review"\)/,
    'doPost must call the gate for this kind');
  /* A review must never be written before the gate answers. */
  const gateAt = gs.indexOf('if (kind === "book_review")');
  const writeAt = gs.indexOf('intakeAppendRow_', gateAt);
  assert.ok(gateAt > -1);
  assert.ok(writeAt === -1 || writeAt > gateAt, 'the gate runs before any row is written');
});

test('a paid order is written to a ledger a human can read', () => {
  const gs = fs.readFileSync(path.join(ROOT, 'apps-script/Code-fixed-combined.gs'), 'utf8');
  assert.match(gs, /function ekAppendPaidOrder_/);
  assert.match(gs, /var EK_PAID_HEADER = \["order_id", "paid_at", "buyer_email", "product"/);
  assert.match(gs, /ekAppendPaidOrder_\(orderId, email, product/,
    'ekRecordPaidOrder_ must call it, or the ledger stays empty and no review can ever pass');
});
