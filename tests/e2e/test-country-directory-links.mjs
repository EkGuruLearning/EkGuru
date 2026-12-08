#!/usr/bin/env node
// Test real click navigation to both a sourced card and the unsourced fallback.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) && base.protocol === 'http:');
assert.ok(process.env.CHROME_PATH);
const browser = await puppeteer.launch({executablePath: process.env.CHROME_PATH, headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage']});
try {
  for (const js of [false, true]) for (const [path, selector, hash] of [
    ['/world-languages/india/', '.pw-next .btn-ghost', '#country-IN'],
    ['/world-languages/australia/', '.pw-next .btn-ghost', '#countries'],
    ['/learn-hindi-from-india/', '.ct-visual a', '#country-IN'],
    ['/learn-hindi-from-australia/', '.ct-visual a', '#countries'],
  ]) {
    const p = await browser.newPage();
    await p.setViewport({width: 390, height: 844});
    if (!js) await p.setJavaScriptEnabled(false);
    await p.setRequestInterception(true);
    p.on('request', r => new URL(r.url()).origin === base.origin ? r.continue() : r.abort());
    await p.goto(new URL(path, base).href, {waitUntil:'load', timeout:30000});
    const link = await p.$(selector); assert.ok(link, path);
    await Promise.all([p.waitForNavigation({waitUntil:'load', timeout:30000}), link.click()]);
    assert.equal(new URL(p.url()).pathname, '/courses/by-country/');
    assert.equal(new URL(p.url()).hash, hash);
    assert.equal(await p.$eval(hash, el => !el.hidden && el.getBoundingClientRect().height > 0), true);
    await p.close();
    console.log(`PASS ${path} → ${hash} (${js ? 'JS' : 'no JS'})`);
  }
} finally { await browser.close(); }
