#!/usr/bin/env node
// Representative country guide and language inventory plus all 9 worksheet
// runtimes and JS-free print fallbacks. Never contact third-party services.
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname) && base.protocol==='http:');
assert.ok(process.env.CHROME_PATH);
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
async function pageFor(path,nojs=false){
 const p=await browser.newPage();await p.setViewport({width:390,height:844});if(nojs)await p.setJavaScriptEnabled(false);
 await p.setRequestInterception(true);p.on('request',r=>new URL(r.url()).origin===base.origin?r.continue():r.abort());
 await p.goto(new URL(path,base).href,{waitUntil:'load',timeout:30000});return p;
}
try {
 for(const slug of ['bengali','gujarati','kannada','malayalam','marathi','punjabi','tamil','telugu','urdu']){
  const path=`/learn/${slug}/practice/worksheets/`;
  let p=await pageFor(path,true);assert.equal(await p.$$eval('#w-sheet',x=>x.length),1);
  assert.equal(await p.$$eval('#w-sheet .ws-page',x=>x.length),1);
  await p.emulateMediaType('print');
  assert.equal(await p.$eval('#w-sheet .ws-page',x=>getComputedStyle(x).display!=='none'),true);
  assert.match(await p.$eval('#w-sheet',x=>x.textContent),/Answers/);await p.close();
  p=await pageFor(path);await p.waitForSelector('#w-make',{timeout:10000});
  assert.equal(await p.$$eval('#w-sheet',x=>x.length),1);await p.click('#w-make');
  assert.match(await p.$eval('#w-sheet',x=>x.textContent),/Answers/);
  if(slug==='kannada') {
   const voice=await p.$('.sb-speed');
   if(voice) {
    const before=await voice.evaluate(el=>({text:el.textContent.replace(/\s+/g,' ').trim().replace(/^\S+\s*/,''),label:el.getAttribute('aria-label')}));
    assert.ok(before.label.includes(before.text),'speed control name contains visible text');
    await voice.focus();await p.keyboard.press('Enter');
    const after=await voice.evaluate(el=>({text:el.textContent.replace(/\s+/g,' ').trim().replace(/^\S+\s*/,''),label:el.getAttribute('aria-label')}));
    assert.notEqual(after.text,before.text);assert.ok(after.label.includes(after.text));
    const dock=await p.$('.sb-dock-btn');if(dock) {
     const r=await dock.evaluate(el=>{const x=el.getBoundingClientRect();return {width:x.width,height:x.height}});
     assert.ok(r.width>=24&&r.height>=24,'storybook dock has a usable target');
    }
   }
  }
  const print=await p.evaluate(()=>{window.EKGURU_PRINT_SHEET.build();return document.querySelectorAll('#ekguru-print-root .ws-page').length});
  assert.equal(print,1);await p.close();console.log(`PASS ${slug}: no-JS print and interactive builder`);
 }
 let p=await pageFor('/learn-hindi-from-australia/',true);assert.match(await p.$eval('main',x=>x.textContent),/month is a suggestion, not a fluency promise/);await p.close();
 p=await pageFor('/world-languages/australia/',true);assert.match(await p.$eval('[data-eg-inventory-caveat]',x=>x.textContent),/may be incomplete or outdated/);await p.close();
 console.log('PASS representative country and world-language notices without JS');
}finally{await browser.close()}
