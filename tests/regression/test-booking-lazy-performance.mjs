import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const source = fs.readFileSync('js/lazy.js', 'utf8');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));
function setup() {
  const dom = new JSDOM('<!doctype html><head><script src="js/lazy.js"></script></head><body><p id="content">Content</p><button data-book="sample">Book</button></body>', { url: 'https://ekguru.shop/', runScripts: 'outside-only' });
  const w = dom.window;
  const idle = [];
  w.requestIdleCallback = fn => idle.push(fn);
  w.eval(source);
  return { w, idle, close: () => w.close() };
}
const added = w => [...w.document.querySelectorAll('script[src]')].map(s => s.getAttribute('src')).filter(s => !s.endsWith('lazy.js'));
async function complete(w) {
  for (let i = 0; i < 12; i++) {
    await tick();
    for (const s of w.document.querySelectorAll('script[src]')) {
      if (!s.src.endsWith('lazy.js') && !s._done) { s._done = true; s.dispatchEvent(new w.Event('load')); }
    }
  }
}
{
  const { w, idle, close } = setup();
  idle.forEach(fn => fn());
  w.document.querySelector('#content').dispatchEvent(new w.Event('touchstart', { bubbles: true }));
  await tick();
  assert.deepEqual(added(w), [], 'idle and ordinary scrolling must not fetch booking scripts');
  w.document.querySelector('[data-book]').dispatchEvent(new w.FocusEvent('focusin', { bubbles: true }));
  await complete(w);
  assert.equal(w.EkGuruLazy.state(), 'ready');
  assert.deepEqual(added(w), ['js/email-templates.js', 'js/mailer.js', 'js/schedule.js', 'js/calendar.js']);
  close();
}
{
  const { w, close } = setup();
  const p1 = w.EkGuruLazy.load();
  const p2 = w.EkGuruLazy.load();
  assert.equal(p1, p2, 'concurrent callers share a single load');
  await tick();
  const failed = w.document.querySelector('script[src="js/email-templates.js"]');
  failed.dispatchEvent(new w.Event('error'));
  const results = await Promise.allSettled([p1, p2]);
  assert.ok(results.every(r => r.status === 'rejected'), 'both callers must hear about load failure');
  assert.equal(w.document.querySelector('script[src="js/email-templates.js"]'), null);
  const retry = w.EkGuruLazy.load();
  await complete(w);
  await retry;
  assert.equal(w.EkGuruLazy.state(), 'ready', 'failed script can be retried');
  close();
}
{
  const { w, close } = setup();
  let clicks = 0;
  const button = w.document.querySelector('[data-book]');
  button.addEventListener('click', () => { clicks++; });
  button.click();
  assert.equal(button.disabled, true);
  await complete(w);
  assert.equal(button.disabled, false);
  assert.equal(clicks, 1, 'click is delivered once after loading');
  close();
}
console.log('PASS: booking scripts load on intent, share failures, retry and deliver clicks');
