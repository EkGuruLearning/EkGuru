#!/usr/bin/env node
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname) && base.protocol === 'http:');
assert.ok(process.env.CHROME_PATH);
const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH, headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for (const js of [false,true]) for (const [slug,count] of [['australia',0],['india',8],['usa',1]]) {
    const p = await browser.newPage(); await p.setViewport({width:390,height:844});
    if (!js) await p.setJavaScriptEnabled(false);
    await p.setRequestInterception(true);
    p.on('request', r => new URL(r.url()).origin === base.origin ? r.continue() : r.abort());
    await p.goto(new URL(`/world-languages/${slug}/`,base).href, {waitUntil:'load', timeout:30000});
    await (await p.$('.ct-visual img')).scrollIntoView();
    await p.waitForFunction(() => document.querySelector('.ct-visual img').complete && document.querySelector('.ct-visual img').naturalWidth > 0, {timeout:10000});
    const panel = await p.$eval('.ct-visual', el => ({count:el.dataset.taught, text:el.textContent, loaded:el.querySelector('img').naturalWidth, alt:el.querySelector('img').alt}));
    assert.equal(Number(panel.count),count); assert.ok(panel.loaded > 0); assert.ok(panel.alt.includes(`${count} sourced course link`));
    if (!count) assert.ok(panel.text.includes('this does not mean courses are unavailable.'));
    await p.close(); console.log(`PASS ${slug}: ${count} sourced links, image loaded (${js ? 'JS':'no JS'})`);
  }
} finally { await browser.close(); }
