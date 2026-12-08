#!/usr/bin/env node
import assert from 'node:assert/strict';
import puppeteer from 'puppeteer-core';
const base=new URL(process.env.EKGURU_PREVIEW_URL || 'http://127.0.0.1:3000/');
assert.ok(['localhost','127.0.0.1','[::1]'].includes(base.hostname)&&base.protocol==='http:');assert.ok(process.env.CHROME_PATH);
const browser=await puppeteer.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
 for(const [width,height] of [[390,844],[768,1024],[1366,900],[1920,1080]]){
  const p=await browser.newPage();await p.setViewport({width,height});await p.evaluateOnNewDocument(()=>localStorage.removeItem('ekguru.book./languages/hi/level/a1/')); await p.setRequestInterception(true);p.on('request',r=>new URL(r.url()).origin===base.origin?r.continue():r.abort());
  await p.goto(new URL('/languages/hi/level/a1/',base).href,{waitUntil:'networkidle0',timeout:45000});await p.waitForSelector('.lv-main.bk-on .bk-dot');
  const metrics=await p.evaluate(async()=>{window.scrollTo(0,1200);await new Promise(r=>setTimeout(r,300));const rail=document.querySelector('.bk-rail'),hdr=document.querySelector('.hdr'),dots=document.querySelector('.bk-dots');return {height:rail.getBoundingClientRect().height,top:rail.getBoundingClientRect().top,header:hdr.getBoundingClientRect().bottom,scroll:dots.scrollWidth,client:dots.clientWidth,overflow:document.documentElement.scrollWidth>innerWidth+1,count:dots.children.length};});
  assert.ok(metrics.count>40);assert.ok(metrics.height<height*.3,`${width}: ${JSON.stringify(metrics)}`);assert.ok(metrics.top>=metrics.header-1);assert.equal(metrics.overflow,false);assert.ok(metrics.scroll>metrics.client);
  await p.$eval('.bk-dots li:last-child .bk-dot',e=>e.focus());
  const focused=await p.evaluate(()=>{const d=document.activeElement,r=d.getBoundingClientRect(),c=document.querySelector('.bk-dots').getBoundingClientRect();return {label:d.getAttribute('aria-label'),width:r.width,height:r.height,visible:r.right>c.left&&r.left<c.right}});
  assert.match(focused.label,/^Step /);assert.ok(focused.width>=44&&focused.height>=44&&focused.visible);
  await p.keyboard.press('Enter');assert.equal(await p.$eval('.bk-dot.now',e=>e.getAttribute('aria-label')),focused.label);
  await p.$eval('.bk-next',e=>e.click());assert.match(await p.$eval('.bk-label',e=>e.textContent),/^Step /);
  await p.$eval('.bk-toggle',e=>e.click());assert.equal(await p.$eval('.bk-nav',e=>e.hidden),true);assert.equal(await p.$$eval('.bk-leaf[hidden]',e=>e.length),0);
  await p.close();console.log(`PASS ${width}x${height}: rail ${metrics.height.toFixed(1)}px, ${metrics.count} reachable steps`);
 }
}finally{await browser.close()}
