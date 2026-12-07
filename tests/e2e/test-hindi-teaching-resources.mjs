#!/usr/bin/env node
/* Real browser coverage, including print media, no-JS and the old quiz builder. */
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base = new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname) && base.protocol === 'http:');
assert.ok(process.env.CHROME_PATH, 'set CHROME_PATH');
const browser = await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  for (const width of [390, 1280]) for (const js of [true, false]) {
    const page = await browser.newPage();
    try {
      await page.setViewport({width, height:844});
      if (!js) await page.setJavaScriptEnabled(false);
      await page.setRequestInterception(true);
      page.on('request', r => new URL(r.url()).origin === base.origin ? r.continue() : r.abort());
      const visit = async path => page.goto(new URL(path,base).href,{waitUntil:'networkidle0'});
      await visit('/learn/hindi/practice/worksheets/');
      assert.equal(await page.$$eval('#w-sheet', els => els.length), 1);
      assert.equal(await page.$$eval('#original-worksheets .eg-practice-sheet', els => els.length), 4);
      assert.equal(await page.$eval('#original-worksheets details', el => el.open), false);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.click('#original-worksheets summary');
      assert.equal(await page.$eval('#original-worksheets details', el => el.open), true);
      if (js) {
        await page.waitForSelector('#w-make');
        assert.equal(await page.$$eval('.sb-toc', els => els.length), 1);
        assert.equal(await page.$eval('#worksheet-builder', el => el.nextElementSibling?.className), 'sb-mastery');
        await page.click('#w-make');
        assert.ok(await page.$eval('#w-sheet', el => el.textContent.includes('Answers')));
        assert.ok(await page.evaluate(() => window.EKGURU_PRINT_SHEET.build()));
        assert.ok(await page.$eval('#ekguru-print-root', el => el.textContent.includes('Answers')));
        assert.ok(!(await page.$eval('#ekguru-print-root', el => el.textContent.includes('First words: match and recall'))));
        await page.evaluate(() => window.EKGURU_PRINT_SHEET.clear());
        await page.click('#w-ans');
        await page.click('#w-make');
        assert.ok(!(await page.$eval('#w-sheet', el => el.textContent.includes('Answers'))));
      }
      await visit('/learn/hindi/practice/worksheets/print/');
      assert.equal(await page.$$eval('.eg-practice-sheet', els => els.length), 4);
      await page.emulateMediaType('print');
      const printed = await page.evaluate(() => ({
        header:getComputedStyle(document.querySelector('.eg-resource-header')).display,
        main:getComputedStyle(document.querySelector('main')).display,
        key:getComputedStyle(document.querySelector('.eg-answer-key')).display,
        keyBreak:getComputedStyle(document.querySelector('.eg-answer-key')).breakBefore,
        sections:[...document.querySelectorAll('.eg-practice-sheet')].map(el=>getComputedStyle(el).display),
      }));
      assert.equal(printed.header, 'none'); assert.notEqual(printed.main,'none'); assert.notEqual(printed.key,'none');
      assert.equal(printed.keyBreak,'page'); assert.ok(printed.sections.every(x => x !== 'none'));
      const pdf=await page.pdf({format:'A4',printBackground:true});
      assert.equal(Buffer.from(pdf).subarray(0,5).toString(),'%PDF-');
      await page.emulateMediaType('screen');
      await visit('/materials/hindi-teaching-resources/');
      assert.ok(await page.$('#lesson')); assert.ok(await page.$('#homework + p + ol + details'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
      await page.click('#homework + p + ol + details summary');
      assert.equal(await page.$eval('details', el => el.open), true);
    } finally { await page.close(); }
  }
  console.log('PASS Hindi worksheets, answer key, isolated print, builder and tutor guide on mobile/desktop with and without JS');
} finally { await browser.close(); }
