import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const clean = fs.readFileSync(path.join(root, 'join/index.html'), 'utf8');
const legacy = fs.readFileSync(path.join(root, 'join.html'), 'utf8');
assert.match(clean, /<link href="https:\/\/ekguru\.shop\/join\/" rel="canonical"\/>/);
assert.match(clean, /<form[^>]+id="jw-form"/);
assert.match(clean, /src="\/js\/join-wizard\.js"/);
assert.match(clean, /href="https:\/\/ekguru\.shop\/join\/" hreflang="en"/);
assert.match(legacy, /<link href="https:\/\/ekguru\.shop\/join\/" rel="canonical"\/>/);
assert.match(legacy, /<link href="https:\/\/ekguru\.shop\/join\/" rel="canonical"\/>/);
assert.match(fs.readFileSync(path.join(root, 'tools/build-shell.js'), 'utf8'), /join: "join\/"/);
for (const locale of ['es', 'fr', 'de', 'pt', 'ja', 'ar']) {
  const translated = fs.readFileSync(path.join(root, locale, 'join.html'), 'utf8');
  assert.match(translated, /href="https:\/\/ekguru\.shop\/join\/" hreflang="en"/);
  assert.match(translated, /href="https:\/\/ekguru\.shop\/join\/" hreflang="x-default"/);
}
assert.match(fs.readFileSync(path.join(root, 'js/seo.js'), 'utf8'), /route === "\/join\/" \|\| route === "\/join\.html"/);
assert.ok(fs.readFileSync(path.join(root, 'sitemap-core.xml'), 'utf8').includes('<loc>https://ekguru.shop/join/</loc>'));

const refs = [...clean.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
const broken = [];
for (const href of refs) {
  if (/^(?:https?:|mailto:|tel:|javascript:|data:|#|\/\/)/i.test(href)) continue;
  const local = href.startsWith('/')
    ? path.resolve(root, `.${href.split('#')[0].split('?')[0]}`)
    : path.resolve(root, 'join', href.split('#')[0].split('?')[0]);
  const target = href.endsWith('/') ? path.join(local, 'index.html') : local;
  if (!fs.existsSync(target)) broken.push(href);
}
assert.deepEqual(broken, [], `clean join route has broken relative references: ${broken.join(', ')}`);
console.log('ok: /join/ canonical route, form, SEO routing, sitemap, and legacy URL consolidation');
