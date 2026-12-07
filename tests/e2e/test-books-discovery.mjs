#!/usr/bin/env node
/* Local Chromium checks for the free book path; no payment or request is sent. */
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname) && base.protocol === 'http:');
assert.ok(process.env.CHROME_PATH);
const pdf = await fetch(new URL('/books/my-first-hindi-photo-book.pdf', base));
assert.equal(pdf.status, 200);
assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0, 5).toString(), '%PDF-');
const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for (const width of [390,1280]) for (const js of [true,false]) {
    const page = await browser.newPage();
    try {
      await page.setViewport({width,height:844});
      if (!js) await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on('request', r => new URL(r.url()).origin === base.origin ? r.continue() : r.abort());
      await page.goto(new URL('/books/',base).href,{waitUntil:'networkidle0'});
      const result=await page.evaluate(() => {
        const link=document.querySelector('.hero-actions a[download]'), rect=link.getBoundingClientRect();
        return {href:link.getAttribute('href'),visible:rect.width>0&&rect.height>=44,
          within:document.documentElement.scrollWidth<=innerWidth+1,
          preview:!!document.querySelector('#free-hindi-book a[href="./previews/01.jpg"]'),
          worksheets:!!document.querySelector('#free-hindi-book a[href="../learn/hindi/practice/worksheets/"]')};
      });
      assert.deepEqual(result,{href:'./my-first-hindi-photo-book.pdf',visible:true,within:true,preview:true,worksheets:true});
      if (js) {
        await page.waitForFunction(() => /unavailable|closed|available|Loading/.test(document.querySelector('#catalogue-status').textContent));
        assert.ok(await page.$('#book-request-form'));
      }
    } finally { await page.close(); }
  }
  console.log('PASS Books: mobile/desktop, JS/no-JS, free PDF and related links; no checkout attempted');
} finally { await browser.close(); }
