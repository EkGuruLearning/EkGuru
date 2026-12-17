import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const source = fs.readFileSync('js/onboarding.js', 'utf8');
const listeners = new Map();
const nodes = new Map();
const host = {};
function node(id) {
  if (!nodes.has(id)) nodes.set(id, { innerHTML: '', hidden: false, textContent: '', addEventListener() {}, scrollIntoView() {} });
  return nodes.get(id);
}
const document = {
  readyState: 'loading',
  addEventListener(type, callback) { listeners.set(type, callback); },
  getElementById(id) { return id === 'onboarding-app' ? host : node(id); },
};
const window = {
  EKGURU_LANGUAGES: [
    { id: 'hi', name: 'Hindi', productionStatus: 'PRODUCTION' },
    { id: 'es', name: 'Spanish', productionStatus: 'BETA', starterPack: true },
    { id: 'fr', name: 'French', productionStatus: 'PLANNED' },
  ],
  EKGURU_PATHS: [],
};
vm.runInNewContext(source, { window, document, console });
listeners.get('DOMContentLoaded')();

const step = node('ob-step1').innerHTML;
const options = [...step.matchAll(/<option\b[^>]*value="([^"]+)"[^>]*>([^<]*)<\/option>/g)];
assert.equal(options.length, 1, 'only one target language is offered');
assert.equal(options[0][1], 'hi');
assert.match(options[0][2], /^Hindi — full course$/);
assert.doesNotMatch(step, /Spanish|French|beta starter|coming/i);
console.log('ok: onboarding exposes only the full Hindi course, not starter or planned languages');
