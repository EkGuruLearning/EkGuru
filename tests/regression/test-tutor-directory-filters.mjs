#!/usr/bin/env node
/* Exercises real directory code against an isolated roster; no network. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';
const html=fs.readFileSync('find-tutors.html','utf8');
const dom=new JSDOM(html,{url:'https://ekguru.shop/find-tutors.html?q=kids',runScripts:'outside-only',pretendToBeVisual:true});
const w=dom.window;
try {
  if(w.document.readyState==='loading') await new Promise(resolve=>w.document.addEventListener('DOMContentLoaded',resolve,{once:true}));
  w.EKGURU_TUTORS=[
    {id:'a',name:'Asha',headline:'Hindi for kids',city:'Jaipur',country:'India',photo:'images/avatar-deepika.svg',teaches:['Children'],tags:[],levels:['Beginner'],priceUSD:5,rating:4.9,about:[]},
    {id:'b',name:'Ravi',headline:'Business Hindi',city:'Delhi',country:'India',photo:'images/avatar-utkarsh.svg',teaches:['Business'],tags:[],levels:['Advanced'],priceUSD:8,rating:4.7,about:[]},
  ];
  w.eval(fs.readFileSync('js/i18n.js','utf8'));
  const summary = w.document.querySelector('[data-i18n="find.sub"]');
  const summaryTextNode = summary.firstChild;
  w.eval(fs.readFileSync('js/main.js','utf8'));
  w.eval(fs.readFileSync('js/features.js','utf8'));
  assert.equal(summary.firstChild,summaryTextNode,'matching static translation must not be repainted on boot');
  const d=w.document,q=d.querySelector('#f-q'),count=d.querySelector('#f-count'),list=d.querySelector('#find-list');
  const ev=(el,name)=>el.dispatchEvent(new w.Event(name,{bubbles:true}));
  assert.equal(q.value,'kids');
  assert.match(list.textContent,/Asha/);
  assert.doesNotMatch(list.textContent,/Ravi/);
  assert.equal(count.getAttribute('role'),'status');
  assert.equal(count.getAttribute('aria-live'),'polite');
  assert.equal(d.querySelector('#f-sort option[value="rating"]').textContent,'Suggested order');
  q.value='business';ev(q,'input');
  assert.match(list.textContent,/Ravi/);
  for(let i=0;i<3;i++) w.EkGuruRepaint({loaded:true,changed:1});
  assert.equal(summary.firstChild,summaryTextNode,'unchanged translation survives live repaints');
  assert.equal(q.value,'business','live updates must not restore the initial URL search');
  assert.match(list.textContent,/Ravi/);
  assert.doesNotMatch(list.textContent,/Asha/);
  d.querySelector('#f-reset').click();
  assert.equal(q.value,'');
  w.EkGuruRepaint({loaded:true,changed:1});
  assert.equal(q.value,'','a live update must not undo Reset');
  assert.match(list.textContent,/Asha/);assert.match(list.textContent,/Ravi/);
  let mutations=new w.MutationObserver(()=>{});mutations.observe(list,{childList:true});
  const level=d.querySelector('#f-level');level.value='Advanced';ev(level,'input');ev(level,'change');
  assert.equal(mutations.takeRecords().length,1,'one select action rebuilds results once');
  assert.match(list.textContent,/Ravi/);assert.doesNotMatch(list.textContent,/Asha/);
  d.querySelector('#f-reset').click();mutations.takeRecords();
  let inputs=0;q.addEventListener('input',()=>inputs++);
  const chip=[...d.querySelectorAll('#topic-chips .chip-btn')].find(b=>b.dataset.q==='Children');
  assert.ok(chip);chip.click();
  assert.equal(inputs,1,'one chip click dispatches exactly one input after repaints');
  assert.equal(q.value,'Children');assert.match(list.textContent,/Asha/);assert.doesNotMatch(list.textContent,/Ravi/);
  assert.equal(chip.getAttribute('aria-pressed'),'true');
  w.EkGuruRepaint({loaded:true,changed:1});
  assert.equal(q.value,'Children','live updates preserve chip selection');
  assert.equal(d.querySelector('#topic-chips [data-q="Children"]').getAttribute('aria-pressed'),'true');
  q.value='Business';ev(q,'input');
  assert.equal(d.querySelector('#topic-chips [data-q="Children"]').getAttribute('aria-pressed'),'false');
  const businessChip=d.querySelector('#topic-chips [data-q="Business"]');
  assert.equal(businessChip.getAttribute('aria-pressed'),'true');
  businessChip.click();
  assert.equal(q.value,'','activating the selected topic again clears the search');
  assert.equal(businessChip.getAttribute('aria-pressed'),'false');
  businessChip.click();
  d.querySelector('#f-reset').click();
  assert.equal(q.value,'');
  assert.equal(businessChip.getAttribute('aria-pressed'),'false');
  w.EKGURU_I18N.en['find.sub']='Updated translation';
  w.EkGuruRepaint({loaded:true,changed:1});
  assert.equal(summary.textContent,'Updated translation','changed translations still update');
  summary.innerHTML='<span>Updated translation</span>';
  w.EkGuruRepaint({loaded:true,changed:1});
  assert.equal(summary.children.length,0,'nested markup keeps the prior text replacement contract');
  console.log('PASS directory search, reset, select, chip, live repaint and status');
} finally {w.close();}
