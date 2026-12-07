import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
const read=p=>readFileSync(p,'utf8');
for (const slug of ['bengali','gujarati','kannada','malayalam','marathi','punjabi','tamil','telugu','urdu']) {
  const html=read(`learn/${slug}/practice/worksheets/index.html`);
  const dom=new JSDOM(html,{url:`https://ekguru.shop/learn/${slug}/practice/worksheets/`,runScripts:'outside-only'});
  const w=dom.window,d=w.document;
  assert.equal(d.querySelectorAll('#w-sheet').length,1,`${slug} static`);
  assert.equal(d.querySelectorAll('#w-sheet .ws-page').length,1,`${slug} printable sample`);
  assert.match(d.querySelector('#w-sheet').textContent,/Answers/);
  for(const f of [`js/${slug}-quiz-bank.js`,'js/hindi-tools.js','js/print-sheet.js'])w.eval(read(f));
  d.dispatchEvent(new w.Event('DOMContentLoaded',{bubbles:true}));
  assert.equal(d.querySelectorAll('#w-sheet').length,1,`${slug} mounted`);
  const before=d.querySelector('#w-sheet').textContent;
  assert.ok(before.includes('Answers'));
  const make=d.querySelector('#w-make');assert.ok(make,`${slug} make button`);make.click();
  assert.ok(d.querySelector('#w-sheet .ws-page').textContent.includes('Answers'),`${slug} generated answers`);
  assert.equal(w.EKGURU_PRINT_SHEET.build(),true,`${slug} print builder`);
  assert.equal(d.querySelectorAll('#ekguru-print-root .ws-page').length,1,`${slug} one printed sheet`);
  assert.equal(d.querySelectorAll('#ekguru-print-root button, #ekguru-print-root select').length,0);
  w.EKGURU_PRINT_SHEET.clear();w.close();console.log(`PASS ${slug}: static fallback, builder and print`);
}
