import assert from 'node:assert/strict';
import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const script = fs.readFileSync('js/storybook.js', 'utf8');
function boot(html) {
  const dom = new JSDOM(html, {url:'https://ekguru.shop/materials/', runScripts:'outside-only', pretendToBeVisual:true});
  const w = dom.window;
  w.matchMedia = () => ({matches:false, addEventListener(){}, removeEventListener(){}});
  w.eval(script);
  return dom;
}
{
  const dom = boot('<!doctype html><body><main><div class="art"><h1>Test</h1><span id="sb-s2"></span><h2 id="existing">First</h2><h2>Second</h2><h2 id="हिन्दी">Third</h2></div></main></body>');
  const d = dom.window.document;
  const headings = [...d.querySelectorAll('.art h2')];
  assert.equal(headings[0].id, 'existing', 'authored anchors must survive JS boot');
  assert.equal(headings[1].id, 'sb-s2-2', 'generated ids must not collide');
  assert.equal(headings[2].id, 'हिन्दी');
  const links = [...d.querySelectorAll('.sb-toc a')];
  assert.equal(links.length, 3);
  links.forEach((link, i) => assert.equal(d.getElementById(decodeURIComponent(link.hash.slice(1))), headings[i]));
  dom.window.close();
}
{
  const html = fs.readFileSync('materials/index.html', 'utf8');
  const dom = boot(html), d = dom.window.document;
  assert.equal(d.querySelectorAll('.sb-toc').length, 1, 'static contents must not be duplicated');
  for (const a of d.querySelectorAll('[data-eg-static-toc] a')) {
    assert.ok(d.getElementById(decodeURIComponent(a.hash.slice(1))), `missing ${a.hash}`);
  }
  assert.equal(d.querySelector('h2#alphabet').textContent, 'Alphabet');
  dom.window.close();
}
console.log('PASS: storybook keeps existing fragment ids and static materials navigation');
