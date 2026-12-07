#!/usr/bin/env node
/* Real Chromium, loopback only; never sends a booking or external traffic. */
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname) && base.protocol==='http:');
assert.ok(process.env.CHROME_PATH,'Set CHROME_PATH');
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
async function visit(width,nojs){
  const p=await browser.newPage();
  try {
    await p.setViewport({width,height:844});
    if(nojs) await p.setJavaScriptEnabled(false);
    await p.setRequestInterception(true);
    p.on('request',r=>new URL(r.url()).origin===base.origin?r.continue():r.abort());
    await p.goto(new URL('/find-tutors.html?q=Sushila',base).href,{waitUntil:'networkidle0',timeout:45000});
    if(nojs){
      assert.equal(await p.$eval('#find-filters',e=>getComputedStyle(e).display),'none');
      assert.ok(await p.$eval('noscript + #find-filters',e=>e.previousElementSibling.textContent.includes('Search and filters need JavaScript')));
      assert.ok((await p.$$('#find-list .tcard')).length>0,'static profiles remain visible');
      assert.ok(await p.$eval('#find-list .tcard-link',e=>e.getAttribute('href').startsWith('tutor/')));
      return;
    }
    const notice=await p.waitForSelector('#consent-close',{timeout:4000}).catch(()=>null);
    if(notice && await notice.isVisible())await notice.click();
    if(width===390){
      await p.click('.burger');assert.equal(await p.$eval('.burger',e=>e.getAttribute('aria-expanded')),'true');
      await p.keyboard.press('Escape');assert.equal(await p.$eval('.burger',e=>e.getAttribute('aria-expanded')),'false');
      await new Promise(r=>setTimeout(r,500));
    }
    assert.equal(await p.$eval('#f-q',e=>e.value),'Sushila');
    assert.equal(await p.$eval('#f-sort option[value="rating"]',e=>e.textContent),'Suggested order');
    assert.equal(await p.$eval('#f-count',e=>e.getAttribute('role')),'status');
    assert.ok((await p.$eval('#find-list',e=>e.textContent)).includes('Sushila'));
    await p.$eval('#f-q',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await p.$eval('#f-q',e=>{e.value='';e.dispatchEvent(new Event('input',{bubbles:true}));});
    await p.type('#f-q','Shikha');
    assert.ok((await p.$eval('#find-list',e=>e.textContent)).includes('Shikha'));
    await p.evaluate(()=>window.EkGuruRepaint({loaded:true,changed:1}));
    assert.equal(await p.$eval('#f-q',e=>e.value),'Shikha');
    assert.ok((await p.$eval('#find-list',e=>e.textContent)).includes('Shikha'));
    // Reset, then filter and sort via native select controls.
    await p.click('#f-reset');
    await p.evaluate(()=>window.EkGuruRepaint({loaded:true,changed:1}));
    assert.equal(await p.$eval('#f-q',e=>e.value),'');
    await p.select('#f-level','Beginner');
    assert.ok((await p.$$('#find-list .tcard')).length>0);
    await p.select('#f-sort','price-low');
    assert.equal(await p.$eval('#f-sort',e=>e.value),'price-low');
    assert.ok(await p.$eval('#find-list .tcard a',e=>!!e.getAttribute('href')));
    await p.click('#f-reset');
    const chip=await p.$('#topic-chips .chip-btn:not(.chip-clear)');
    assert.ok(chip,'topic chips render');
    await chip.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await chip.click();
    const topic=await p.$eval('#f-q',e=>e.value);
    assert.ok(topic);
    assert.equal(await chip.evaluate(e=>e.getAttribute('aria-pressed')),'true');
    await p.evaluate(()=>window.EkGuruRepaint({loaded:true,changed:1}));
    assert.equal(await p.evaluate(topic=>[...document.querySelectorAll('#topic-chips .chip-btn')].find(e=>e.dataset.q===topic)?.getAttribute('aria-pressed'),topic),'true');
    await p.$eval('#f-reset',e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await p.click('#f-reset');
    assert.equal(await p.$eval('#f-q',e=>e.value),'');
    assert.equal(await p.evaluate(topic=>[...document.querySelectorAll('#topic-chips .chip-btn')].find(e=>e.dataset.q===topic)?.getAttribute('aria-pressed'),topic),'false');
  } finally {await p.close();}
}
try {for(const width of [390,1280])for(const nojs of [false,true])await visit(width,nojs);console.log('PASS tutor directory mobile/desktop, search, live repaint, filters, navigation and no-JS');}
finally {await browser.close();}
