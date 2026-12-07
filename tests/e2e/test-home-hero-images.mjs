#!/usr/bin/env node
/* Local-only homepage image checks. Never contacts external services. */
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';

const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname) && base.protocol === 'http:');
assert.ok(process.env.CHROME_PATH, 'Set CHROME_PATH');
const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
async function visit(width, nojs) {
  const p = await browser.newPage();
  try {
    await p.setViewport({width,height:844,deviceScaleFactor:2});
    if (nojs) await p.setJavaScriptEnabled(false);
    await p.setRequestInterception(true);
    p.on('request', r => new URL(r.url()).origin === base.origin ? r.continue() : r.abort());
    await p.goto(base.href, {waitUntil:'networkidle0',timeout:45000});
    await p.$eval('#hero-tutor', e => e.scrollIntoView({block:'center',behavior:'instant'}));
    await p.waitForFunction(() => {
      const hero=document.querySelector('#hero-tutor img'), world=document.querySelector('.xp-world');
      return hero?.complete && hero.naturalWidth > 0 && world &&
        (getComputedStyle(world).display === 'none' || (world.complete && world.naturalWidth > 0));
    }, {timeout:10000});
    assert.equal(await p.$eval('#hero-tutor img', e => new URL(e.currentSrc).pathname), '/images/sushila-176.jpg');
    assert.equal(await p.$eval('#hero-tutor img', e => e.getAttribute('loading')), 'lazy');
    assert.equal(await p.$eval('.xp-world', e => e.getAttribute('loading')), 'lazy');
    assert.ok(await p.$eval('#hero-tutor a.hc-link', e => !!e.href));
    const r=await p.$eval('#hero-tutor img',e=>e.getBoundingClientRect().toJSON());
    assert.ok(r.width >= 90 && r.height >= 90 && r.width <= 100 && r.height <= 100);
    if (!nojs) {
      // Simulate a later roster update with another local image. The exact
      // Sushila optimization must not replace or cache a newly supplied photo.
      await p.evaluate(() => { window.EKGURU_TUTORS[0].photo='images/logo.svg'; window.EkGuruRepaint({loaded:true,changed:1}); });
      await p.waitForFunction(() => document.querySelector('#hero-tutor img')?.getAttribute('src') === 'images/logo.svg');
      await p.waitForFunction(() => {const e=document.querySelector('#hero-tutor img'); return e.complete && e.naturalWidth > 0;});
      // A broken replacement retains the existing image error fallback.
      await p.evaluate(() => { window.EKGURU_TUTORS[0].photo='images/nonexistent-test.jpg'; window.EkGuruRepaint({loaded:true,changed:1}); });
      await p.waitForFunction(() => {const e=document.querySelector('#hero-tutor img'); return e?.dataset.fbk === '1' && e.complete && e.naturalWidth > 0;});
    }
  } finally { await p.close(); }
}
try {
  for (const width of [390,1280]) for (const nojs of [false,true]) await visit(width,nojs);
  console.log('PASS home hero images: mobile/desktop, JS/no-JS, changed photo and error fallback');
} finally { await browser.close(); }
