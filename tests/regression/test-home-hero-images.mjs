#!/usr/bin/env node
/* Verify the homepage image optimization preserves live roster updates. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {JSDOM} from 'jsdom';

const html = fs.readFileSync('index.html','utf8');
const original = fs.statSync('images/sushila.jpg').size;
const small = fs.statSync('images/sushila-176.jpg').size;
assert.ok(small < original, 'smaller shipped portrait must save bytes');
const dom = new JSDOM(html, {url:'https://ekguru.shop/',pretendToBeVisual:true,runScripts:'outside-only'});
const w = dom.window;
try {
  const staticImage = w.document.querySelector('#hero-tutor img');
  assert.equal(staticImage.getAttribute('src'),'images/sushila-176.jpg');
  assert.equal(staticImage.getAttribute('loading'),'lazy');
  assert.equal(staticImage.getAttribute('width'),'96');
  assert.equal(staticImage.getAttribute('height'),'96');
  assert.equal(w.document.querySelector('.xp-world').getAttribute('loading'),'lazy');
  w.EKGURU_TUTORS=[{id:'sushila-g',name:'Sushila G.',country:'India',photo:'images/sushila.jpg',thumb:'images/sushila.jpg'}];
  w.eval(fs.readFileSync('js/main.js','utf8'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  assert.equal(w.document.querySelector('#hero-tutor img').getAttribute('src'),'images/sushila-176.jpg');
  w.EKGURU_TUTORS[0].photo='images/new-portrait.jpg';
  w.EkGuruRepaint({loaded:true,changed:1});
  const img=w.document.querySelector('#hero-tutor img');
  assert.equal(img.getAttribute('src'),'images/new-portrait.jpg');
  assert.equal(img.getAttribute('loading'),'lazy');
  img.dispatchEvent(new w.Event('error'));
  assert.ok(img.getAttribute('src').includes('placeholder-tutor'));
  assert.ok(w.document.querySelectorAll('#tutor-list .tcard').length <= 6);
  assert.ok(w.document.querySelectorAll('#faq-list details').length > 0, 'static FAQ survives absent dynamic data');
  assert.equal(w.document.querySelector('#quick-tools a').getAttribute('href'), 'learn/hindi/practice/');
  console.log(`PASS home static and live hero images (${original} → ${small} bytes), photo updates and fallback`);
} finally { w.close(); }
