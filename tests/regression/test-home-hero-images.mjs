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
  assert.deepEqual(Array.from(w.document.querySelectorAll('.hero-tutor-mini img')).map((img) => img.getAttribute('src')), [
    'images/neha-sharma.webp', 'images/shakshi-jain.jpg', 'images/sabitha-mamunuri.jpg'
  ]);
  assert.equal(w.document.querySelector('.xp-world').getAttribute('loading'),'lazy');
  w.EKGURU_TUTORS=[
    {id:'sushila-g',name:'Sushila G.',country:'India',photo:'images/sushila.jpg',thumb:'images/sushila.jpg'},
    {id:'neha-sharma',name:'Neha Sharma',photo:'images/neha-sharma.webp',thumb:'images/neha-sharma.webp'},
    {id:'shakshi-jain',name:'Shakshi Jain',photo:'images/shakshi-jain.jpg',thumb:'images/shakshi-jain.jpg'},
    {id:'sabitha-mamunuri',name:'Sabitha Mamunuri',photo:'images/sabitha-mamunuri.jpg',thumb:'images/sabitha-mamunuri.jpg'}
  ];
  w.eval(fs.readFileSync('js/main.js','utf8'));
  w.document.dispatchEvent(new w.Event('DOMContentLoaded'));
  assert.equal(w.document.querySelector('#hero-tutor img').getAttribute('src'),'images/sushila-176.jpg');
  assert.deepEqual(Array.from(w.document.querySelectorAll('.hero-tutor-mini img')).map((img) => img.getAttribute('src')), [
    'images/neha-sharma.webp', 'images/shakshi-jain.jpg', 'images/sabitha-mamunuri.jpg'
  ]);
  w.EKGURU_TUTORS[0].photo='images/new-portrait.jpg';
  w.EkGuruRepaint({loaded:true,changed:1});
  const img=w.document.querySelector('#hero-tutor img');
  assert.equal(img.getAttribute('src'),'images/new-portrait.jpg');
  assert.equal(img.getAttribute('loading'),'lazy');
  img.dispatchEvent(new w.Event('error'));
  assert.ok(img.getAttribute('src').includes('placeholder-tutor'));
  console.log(`PASS home static and live hero images (${original} → ${small} bytes), photo updates and fallback`);
} finally { w.close(); }
