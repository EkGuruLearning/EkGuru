#!/usr/bin/env node
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname) && base.protocol === 'http:');
assert.ok(process.env.CHROME_PATH);
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for (const width of [320,390,1366]) for (const slug of ['australia','india','usa']) {
    const p=await browser.newPage(); await p.setViewport({width,height:800});
    await p.setRequestInterception(true); p.on('request',r=>new URL(r.url()).origin===base.origin?r.continue():r.abort());
    await p.goto(new URL(`/world-languages/${slug}/`,base).href,{waitUntil:'load',timeout:30000});
    assert.equal(await p.$eval('.facts .fact span',e=>e.textContent),'Official or national (preliminary)');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth <= innerWidth));
    await p.close(); console.log(`PASS ${slug} ${width}px`);
  }
} finally {await browser.close();}
