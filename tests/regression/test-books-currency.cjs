const assert = require('node:assert/strict');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require('jsdom');
const dir = new URL('../../books/', pathToFileURL(__filename));
const dom = new JSDOM(fs.readFileSync(new URL('index.html', dir),'utf8'), { url:'https://ekguru.shop/books/',runScripts:'outside-only',pretendToBeVisual:true });
const w=dom.window, d=w.document, id=x=>d.getElementById(x);
let minute=0, calls=0, tick, ratesVersion=0;
const time=Date.now();
w.Date.now=()=>time+minute*60000;
w.setInterval=(fn,period)=>{assert.equal(period,60000);tick=fn;};
w.HTMLDialogElement.prototype.showModal=function(){this.open=true;};
w.HTMLDialogElement.prototype.close=function(){this.open=false;this.dispatchEvent(new w.Event('close'));};
w.fetch=async (url, opts)=>{
  assert.ok(url.endsWith('/catalog')); assert.equal(opts.cache,'no-store'); calls++;
  return {ok:true,json:async()=>({
    gateways:['razorpay'],products:[{id:'02',title:'Book test',age:'2',bookCount:1,amountMinor:500,baseMinor:500}],
    fx: {rates:{USD:1,INR:ratesVersion?86:85},displayRates:{USD:1,INR:500,MXN:20},defaultCurrency:'INR',asOf:'2026-12-08T18:00:00Z',cadence:'hourly'}
  })};
};
const wait=()=>new Promise(setImmediate);
(async()=>{
w.eval(fs.readFileSync(new URL('shop.js', dir),'utf8'));
await wait(); assert.equal(calls,1);
const select=id('display-currency'); assert.equal(select.value,'INR');
assert.match(d.querySelector('#catalogue .price').textContent,/425/);
minute=59; tick(); await wait(); assert.equal(calls,1);
minute=60; ratesVersion=1; tick(); w.dispatchEvent(new w.Event('focus')); await wait(); assert.equal(calls,2);
assert.match(d.querySelector('#catalogue .price').textContent,/430/);
select.value='MXN'; select.dispatchEvent(new w.Event('change'));
assert.match(id('currency-status').textContent,/Estimated price only/);
const details=[...d.querySelectorAll("#catalogue .purchase button")][0]; assert.ok(details); details.click(); const buy=id("pay-book-now");
assert.ok(buy); buy.click(); assert.equal(id('checkout').open,true);
assert.equal(id('payment-form').querySelector('[type=submit]').disabled,true);
minute=121; tick(); await wait(); assert.equal(calls,2);
id('checkout').close(); tick(); await wait(); assert.equal(calls,3); assert.equal(select.value,'MXN');
dom.window.close(); console.log('Books browser regression: timing, deduplication, strict quote rates, currency preference and no refresh during checkout passed.');
})().catch(e=>{console.error(e);process.exit(1);});
