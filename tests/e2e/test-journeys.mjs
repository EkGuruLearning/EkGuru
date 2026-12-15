/**
 * Five public journeys, run in CI with Playwright when Chromium is installed.
 * This file does not pretend a pass if the browser is missing.
 *
 *   npx playwright test tests/e2e/test-journeys.mjs
 */
import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const base = process.env.EKGURU_BASE || "http://127.0.0.1:4173";

test("J1 home to learn to a guide", async ({ page }) => {
  await page.goto(base + "/");
  await expect(page.locator("h1")).toHaveCount(1);
  /* The stat is honest in BOTH states (U0): with public tutors it equals the
     number of cards; with zero it shows 0 and the hero carries the empty
     state with the free course — never a stale face or a fake count. */
  const stat = (await page.locator("#stat-tutors").textContent()).trim();
  if (stat === "0") {
    await expect(page.locator("#hero-tutor[data-eg-empty='1']")).toHaveCount(1);
    await expect(page.locator("#hero-tutor").getByRole("link", { name: /free course/i })).toBeVisible();
  } else {
    await expect(page.locator(".tcard").first()).toBeVisible();
  }
  await page.locator("header nav").getByRole("link", { name: "Learn", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/$/);
  await page.locator('a.li-hindi[href="hindi/"]').click();
  await expect(page).toHaveURL(/\/learn\/hindi\/$/);
  await page.locator('#hh-guides summary').click();
  await page.locator('#hh-guides a[href="../hindi-alphabet-for-beginners/"]').click();
  await expect(page).toHaveURL(/hindi-alphabet-for-beginners/);
  await expect(page.locator("h1")).toHaveCount(1);
});

test("J2 home to tutors", async ({ page }) => {
  await page.goto(base + "/find-tutors.html");
  await expect(page.locator("h1")).toHaveCount(1);
  /* The live Sheet can approve and activate sheet-only tutors without a
     deploy. Do not hard-code names as unpublished: active approved rows may
     appear here and must link to the working dynamic profile route. A
     placeholder-photo row (Tara in the current Sheet) must still stay out. */
  const hemlataCard = page.locator('.tcard[data-id="hemlata"]');
  if (await hemlataCard.count()) {
    const profileLink = hemlataCard.first().getByRole("link").first();
    await expect(profileLink).toHaveAttribute("href", /tutor\.html\?id=hemlata/);
    await profileLink.click();
    await expect(page).toHaveURL(/tutor\.html\?id=hemlata/);
    await expect(page.locator('meta[name="robots"]'))
      .toHaveAttribute("content", /noindex/);
    await page.goto(base + "/find-tutors.html");
  }
  await expect(page.locator('.tcard[data-id="tara"]')).toHaveCount(0);
  /* The directory shows either a live roster or its honest empty state; both
     paths keep the journey usable. */
  const sushila = page.getByRole("link", { name: /Sushila/i });
  if (await sushila.count()) {
    await sushila.first().click();
    await expect(page).toHaveURL(/sushila-g/);
  } else {
    await expect(page.locator("[data-eg-empty='1']").first()).toBeVisible();
    await page.locator("main, #main").getByRole("link", { name: /free course|Learn Hindi|courses/i }).first().click();
    await expect(page).toHaveURL(/learn\/|courses\//);
  }
});

test("J3 countries directory", async ({ page }) => {
  await page.goto(base + "/learn/countries/");
  await expect(page.locator("h1")).toContainText("Published country guides");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /index/);
});

test("J4 about privacy terms contact", async ({ page }) => {
  await page.goto(base + "/about/");
  await expect(page.getByText("24 hours")).toHaveCount(0);
  await page.goto(base + "/privacy/");
  await expect(page.getByText(/Advertising is disabled/i).first()).toBeVisible();
  await page.goto(base + "/terms/");
  await expect(page.locator("h1")).toHaveCount(1);
  await page.goto(base + "/contact/");
  await expect(page.getByRole("link", { name: "support@ekguru.shop" }).first()).toBeVisible();
  await expect(page.locator("#cf-name")).toBeVisible();
});

test("J5 mobile menu to learn", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/");
  await page.getByRole("button", { name: "Menu" }).click();
  await page.locator("header nav").getByRole("link", { name: "Learn", exact: true }).click();
  await expect(page).toHaveURL(/\/learn\/$/);
});

/* J6 — the lesson reader lays out as a page, on a phone and on a laptop.
   17 Nov 2026: the booking modal's `.bk-step{display:flex}` collided with
   the reader's step class, so every level/lesson step rendered as a flex
   ROW and the text was pinched into letter-wide columns. jsdom cannot see
   layout; only a real browser can — hence this journey. */
for (const vp of [{ name: "phone", width: 390, height: 844 }, { name: "laptop", width: 1366, height: 900 }]) {
  test("J6 level reader is readable on a " + vp.name, async ({ page }) => {
    await page.setViewportSize({ width: vp.width, height: vp.height });
    await page.goto(base + "/languages/hi/level/a1/");
    const art = page.locator(".lv-main.bk-on");
    await expect(art).toBeVisible();
    const m = await page.evaluate(() => {
      const art = document.querySelector(".lv-main.bk-on");
      const step = art.querySelector(".bk-leaf:not([hidden])");
      const cs = getComputedStyle(step);
      const aw = art.getBoundingClientRect().width;
      const kids = [...step.children].filter((k) => k.getBoundingClientRect().height > 0);
      const narrow = kids.filter((k) => k.getBoundingClientRect().width < aw * 0.6).map((k) => k.tagName + "." + k.className);
      const rail = document.querySelector(".bk-rail"), hdr = document.querySelector(".hdr");
      window.scrollTo(0, 1200);
      return new Promise((r) => setTimeout(() => r({
        display: cs.display, aw, narrow,
        railTop: rail.getBoundingClientRect().top, hdrBottom: hdr.getBoundingClientRect().bottom,
        railH: rail.getBoundingClientRect().height,
        docWider: document.documentElement.scrollWidth > window.innerWidth + 1
      }), 300));
    });
    expect(m.display).toBe("block");
    expect(m.narrow, "pinched children: " + m.narrow.join(", ")).toEqual([]);
    expect(m.railTop, "rail slid behind the sticky header").toBeGreaterThanOrEqual(m.hdrBottom - 1);
    expect(m.railH, "sticky rail too tall").toBeLessThan(vp.height * 0.3);
    expect(m.docWider, "page scrolls sideways").toBe(false);
    /* Next turns the page; Whole lesson shows everything and drops the nav */
    await page.getByRole("button", { name: "Next →" }).click();
    await expect(page.locator(".bk-label")).toContainText("Step 2 of");
    await page.getByRole("button", { name: "Whole lesson" }).click();
    await expect(page.locator(".bk-nav")).toBeHidden();
    await expect(page.locator(".bk-leaf[hidden]")).toHaveCount(0);
  });
}

/* Old shared bookmarks must reach the real conversation content without JS.
   The second case simulates a client that suppresses automatic refresh. */
test("J7 retired country phrase bookmark redirects without JavaScript", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(base + "/learn-hindi-from-ghana/daily-phrases/", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(base + "/learn/hindi/conversation/");
  await expect(page.locator("h1")).toContainText("Conversation");
  await context.close();
});

test("J8 redirect fallback is keyboard usable when refresh is unavailable", async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.route("**/learn-hindi-from-philippines/daily-phrases/", async route => {
    const response = await route.fetch();
    const body = (await response.text()).replace(/<meta http-equiv="refresh"[^>]*>/, "");
    await route.fulfill({ response, body });
  });
  await page.goto(base + "/learn-hindi-from-philippines/daily-phrases/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hindi daily phrases have moved");
  const link = page.getByRole("link", { name: "Open Hindi greetings and conversation" });
  await expect(link).toBeVisible();
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(base + "/learn/hindi/conversation/");
  await context.close();
});

test("J9 home Hindi practice validates the displayed phrase", async ({ page }) => {
  await page.goto(base + "/");
  const card = page.locator('[data-hf-practice]');
  const input = card.getByLabel('Type the phrase above (Hindi or Roman letters)');
  const feedback = card.locator('[data-hf-type-msg]');
  await input.fill('this is wrong');
  await card.getByRole('button', { name: 'Check answer' }).click();
  await expect(input).toHaveAttribute('aria-invalid', 'true');
  await expect(feedback).toContainText('Not quite');
  const phrase = await card.locator('[data-hf-word]').textContent();
  await input.fill(phrase);
  await expect(feedback).toBeEmpty();
  await input.press('Enter');
  await expect(feedback).toContainText('Correct!');
  await expect(card.locator('[data-hf-word]')).toHaveText(phrase);
  await card.getByRole('button', { name: 'Next word' }).click();
  await expect(input).toHaveValue('');
  await expect(feedback).toBeEmpty();
  await input.fill(phrase);
  await input.press('Enter');
  await expect(input).toHaveAttribute('aria-invalid', 'true');
});

for (const width of [390, 1280]) {
  test(`J10 join wizard ships its real stylesheet at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const cssResponse = page.waitForResponse((r) => new URL(r.url()).pathname === '/css/join-wizard.css');
    await page.goto(base + '/join.html');
    expect((await cssResponse).status()).toBe(200);
    await expect(page.locator('#jw')).toHaveClass(/jw-on/);
    await expect(page.locator('.jw-next')).toBeVisible();
    await expect(page.locator('.jw-fallback')).toBeHidden();
    const layout = await page.locator('#jw').evaluate((el) => ({
      maxWidth: getComputedStyle(el).maxWidth,
      overflow: document.documentElement.scrollWidth > innerWidth + 1,
      nextHeight: el.querySelector('.jw-next').getBoundingClientRect().height,
    }));
    expect(layout.maxWidth).toBe('1120px');
    expect(layout.overflow).toBe(false);
    expect(layout.nextHeight).toBeGreaterThanOrEqual(44);
    await page.locator('.jw-next').click();
    await expect(page.locator('#jw-step-1')).toBeVisible();
    await expect(page.locator('#jw-step-1 [data-jw-summary]')).toBeVisible();
  });
}

// Learners can distinguish free self-study from optional Hindi tutoring on
// both layouts, without any popup, login, payment or invented availability.
for (const width of [390, 1280]) {
  test(`Hindi learner next step stays optional at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    for (const route of ['/learn/', '/learn/hindi/']) {
      await page.goto(base + route);
      const offer = page.locator('[data-eg-hindi-help]');
      if(route==='/learn/hindi/')await page.locator('details.hh-resource').filter({has:offer}).locator('summary').first().click();
      await expect(offer.getByRole('heading', { name: 'Want help speaking Hindi?' })).toBeVisible();
      await expect(offer).toContainText(/a request is not a confirmed booking/i);
      await expect(offer.getByRole('link', { name: 'continue learning Hindi for free' })).toBeVisible();
      const cta = offer.getByRole('link', { name: 'Compare Hindi tutor profiles' });
      await cta.scrollIntoViewIfNeeded();
      const box = await cta.boundingBox();
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
      await cta.click();
      await expect(page).toHaveURL(/find-tutors\.html$/);
      await expect(page.locator('#f-q')).toBeVisible();
    }
  });
}

for (const width of [390, 1280]) {
  test(`Hindi name card is a real free PNG at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    // Exercise deterministic offline spelling, not the availability of Google.
    await page.route('https://inputtools.google.com/**', route => route.abort());
    await page.goto(base + '/name-in-hindi/');
    await page.locator('#nameIn').fill('Sarah');
    await expect(page.locator('#out .big')).not.toHaveText('आपका नाम');
    const button = page.getByRole('button', { name: 'Download name card (PNG)' });
    await expect(button).toBeVisible();
    const pending = page.waitForEvent('download');
    await button.click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe('ekguru-name-card.png');
    const png = readFileSync(await download.path());
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect(png.readUInt32BE(16)).toBe(1200);
    expect(png.readUInt32BE(20)).toBe(630);
    expect(png.length).toBeGreaterThan(10000);
    await expect(page.locator('#name-card-status')).toContainText('download started');
    await expect(button).toBeEnabled();
    const support = page.getByRole('link', { name: 'Support EkGuru — optional', exact: true });
    await expect(support).toHaveAttribute('href', '../support/');
    expect(await page.locator('script[src*="adsbygoogle"]').count()).toBe(0);
  });
}

const cartFixture = {
  products:[
    {id:'ginti',title:'Hindi Numbers',age:'128 pages',collection:'hindi-letters',bookCount:1,amountMinor:500,baseMinor:500},
    {id:'barakhadi',title:'Hindi Barakhadi',age:'100 pages',collection:'hindi-letters',bookCount:1,amountMinor:400,baseMinor:400},
    {id:'02',title:'My First Hindi Words',age:'12–24 months',bookCount:1,amountMinor:300,baseMinor:300},
    {id:'bundle',title:'Complete Hindi PDF Bundle',age:'0–3 years',bookCount:10,amountMinor:2000,baseMinor:2000}
  ], gateways:['razorpay'],fx:{rates:{USD:1,INR:90},defaultCurrency:'USD'},sampleVisible:false
};
async function cartMocks(page, enabled, state) {
  // Deny every payment/checkout provider request except these synthetic fixtures.
  await page.route(/https?:\/\/(?:127\.0\.0\.1:8787|checkout\.ekguru\.shop)\//,async route=>{
    const req=route.request(), path=new URL(req.url()).pathname;
    const cors={'access-control-allow-origin':'*','access-control-allow-headers':'authorization,content-type','access-control-allow-methods':'GET,POST,OPTIONS'};
    if(req.method()==='OPTIONS')return route.fulfill({status:204,headers:cors});
    const respond=(json,status=200)=>route.fulfill({status,json,headers:cors});
    if(path==='/catalog')return respond({...cartFixture,cartCheckout:enabled});
    if(path==='/cart-orders'){
      const body=req.postDataJSON();state.requests.push(body);
      if(state.rejectFirst&&state.requests.length===1)return respond({error:'temporarily_unavailable'},503);
      state.id=body.requestId;
      return respond({id:state.id,access:'a'.repeat(72),gateway:'razorpay',currency:body.currency,amountMinor:body.chargeMinor,keyId:'rzp_test_fixture',providerId:'order_fixture'},201);
    }
    if(path==='/orders/'+state.id)return respond({productTitle:'Shopping bag',paid:state.paid===true,emailSent:state.paid===true,downloads:state.paid?[{title:'Hindi Numbers',url:'https://checkout.ekguru.shop/download/fixture/ginti'},{title:'Hindi Barakhadi',url:'https://checkout.ekguru.shop/download/fixture/barakhadi'}]:[],purchasedProductIds:state.paid?['ginti','barakhadi']:[],receipt:state.paid?{items:[{id:'ginti',title:'Hindi Numbers',amountMinor:500,bookCount:1},{id:'barakhadi',title:'Hindi Barakhadi',amountMinor:400,bookCount:1}],subtotalMinor:900,baseCurrency:'USD',totalMinor:900,currency:'USD'}:undefined});
    return respond({error:'not_found'},404);
  });
  await page.route('https://checkout.razorpay.com/**',route=>route.fulfill({contentType:'application/javascript',body:'window.Razorpay=class { constructor(options){window.fixturePayment=options;} open(){window.fixturePaymentOpened=true;} };'}));
  await page.route('https://sdk.cashfree.com/**',route=>route.abort());
}
async function addCartBooks(page, ids) {
  for(const id of ids) await page.locator('#catalogue [data-book="'+id+'"] [data-shop-action="bag"]').click();
  await page.locator('[data-shop-open="bag"]').first().click();
}
for(const width of [390,1280]){
  test('secure combined bag checkout '+width,async({page})=>{
    await page.setViewportSize({width,height:844});
    const state={requests:[],rejectFirst:true};
    await cartMocks(page,true,state);
    await page.goto(base+'/books/');
    await addCartBooks(page,['ginti','barakhadi']);
    const buy=page.getByRole('button',{name:'Buy entire bag'});
    await expect(buy).toBeEnabled();await buy.click();
    await expect(page.locator('#checkout-items')).toContainText('Hindi Numbers');
    await expect(page.locator('#checkout-items')).toContainText('Hindi Barakhadi');
    await page.locator('#payment-form [name="name"]').fill('Synthetic Buyer');
    await page.locator('#payment-form [name="email"]').fill('fixture@example.invalid');
    const submit=page.locator('#payment-form [type="submit"]');
    await submit.click();
    await expect(page.locator('#checkout-status')).toContainText('Retry with the same details');
    await submit.click();
    await expect.poll(()=>state.requests.length).toBe(2);
    expect(state.requests[0].requestId).toBe(state.requests[1].requestId);
    expect(state.requests[0].requestKey).toBe(state.requests[1].requestKey);
    expect(state.requests[1].productIds).toEqual(['barakhadi','ginti']);
    expect(state.requests[1].amountMinor).toBe(900);
    expect(state.requests[1].chargeMinor).toBe(900);
    await expect.poll(()=>page.evaluate(()=>window.fixturePaymentOpened)).toBe(true);
    expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('ekguru:book-shopping:v1')).bag)).toHaveLength(2);
    // A browser callback is not payment proof. Only the status response can clear the bag.
    await page.evaluate(()=>{window.fixturePayment.handler();});
    await expect(page.locator('#receipt-message')).toContainText('Checking your payment');
    await expect(page.locator('#receipt-downloads')).toBeHidden();
    await expect(page.locator('#receipt-billing')).toBeHidden();
    state.paid=true;
    await expect(page.locator('#receipt-downloads')).toBeVisible({timeout:15000});
    await expect(page.locator('#downloads a')).toHaveCount(2);
    await expect(page.locator('#receipt-billing')).toBeVisible();
    await expect(page.locator('#receipt-billing-items li')).toHaveCount(2);
    await expect(page.locator('#receipt-billing-total')).toContainText('9.00');
    await expect.poll(()=>page.evaluate(()=>JSON.parse(localStorage.getItem('ekguru:book-shopping:v1')).bag.length)).toBe(0);
  });
}
test('combined bag hides payment until capability is enabled',async({page})=>{
  await cartMocks(page,false,{requests:[]});
  await page.goto(base+'/books/');
  await addCartBooks(page,['ginti','barakhadi']);
  await expect(page.getByRole('button',{name:'Buy entire bag'})).toHaveCount(0);
  await expect(page.locator('#shopping-panel-content')).toContainText('currently unavailable');
});
test('combined bag rejects overlap before checkout',async({page})=>{
  const state={requests:[]};await cartMocks(page,true,state);
  await page.goto(base+'/books/');
  await addCartBooks(page,['02','bundle']);
  await expect(page.getByRole('button',{name:'Buy entire bag'})).toBeDisabled();
  await expect(page.locator('#shopping-panel-content')).toContainText('Some books are included more than once');
  expect(state.requests).toHaveLength(0);
});

test('Hindi course roadmap leads from Foundation to Advanced without gaps', async ({page})=>{
  await page.goto(base+'/learn/hindi/');
  const levels=page.locator('#hh-sequence .hh-stage');
  await expect(levels).toHaveCount(7);
  for(const [i,url] of ['foundation/','../../languages/hi/level/a1/','../../languages/hi/level/a2/','../../languages/hi/level/b1/','../../languages/hi/level/b2/','../../languages/hi/level/c1/','../../languages/hi/level/c2/'].entries()){
    await expect(levels.nth(i)).toHaveAttribute('href',url);
  }
  await page.goto(base+'/learn/hindi/foundation/');
  await expect(page.locator('.fd-ladder li[data-n]')).toHaveCount(18);
  await expect(page.locator('main a[href="swar/"]').first()).toBeVisible();
  await page.goto(base+'/learn/hindi/foundation/pahli-kahani/');
  await expect(page.locator('main a[href="../../../../languages/hi/level/a1/"]')).toHaveCount(1);
  for(const [from,to] of [['beginner','elementary'],['elementary','intermediate'],['intermediate','advanced']]){
    await page.goto(base+'/learn/hindi/'+from+'/');
    await expect(page.locator('main a[href="../'+to+'/"]').first()).toBeVisible();
  }
});

test('Hindi hub unifies Academy and proficiency course, with optional resources collapsed',async({page})=>{
  await page.goto(base+'/learn/hindi/');
  await expect(page.locator('#hh-sequence .hh-stage')).toHaveCount(7);
  await expect(page.locator('#hh-graded a[href*="/level/a3/"]')).toBeHidden();
  await page.locator('#hh-graded summary').click();
  await expect(page.locator('#hh-graded a[href*="/level/a3/"]')).toBeVisible();
  await page.locator('#hh-daily summary').first().click();
  await page.locator('.hh-days summary').click();
  const days=page.locator('.hh-day-list a');await expect(days).toHaveCount(30);
  for(let i=0;i<30;i++)await expect(days.nth(i)).toHaveAttribute('href','../../daily-hindi/day-'+(i+1)+'/');
  await page.goto(base+'/learn/hindi/academy/');
  await expect(page).toHaveURL(/\/learn\/hindi\/$/);
});

test('compact home prioritises learning and books',async({page})=>{
  for(const width of [390,1280]){
    await page.setViewportSize({width,height:844});await page.goto(base+'/');
    await expect(page.locator('main.home-clean')).toHaveCount(1);
    await expect(page.locator('.xp-hero a[href="learn/hindi/"]')).toBeVisible();
    await expect(page.locator('.xp-hero a[href="books/"]')).toBeVisible();
    await expect(page.locator('.xp-hero a[href="learn/hindi/academy/"]')).toHaveCount(0);
    await expect(page.locator('.xp-rail')).toHaveCount(0);
    await expect(page.locator('#quick-tools .home-action-grid a')).toHaveCount(6);
    expect(await page.locator('#hindi-pdf-books').evaluate(el=>el.getBoundingClientRect().top)).toBeLessThan(await page.locator('#tutors').evaluate(el=>el.getBoundingClientRect().top));
  }
});

test('homepage primary destinations and compact tutor preview',async({page})=>{
  await page.goto(base+'/');
  expect(await page.locator('#tutor-list .tcard').count()).toBeLessThanOrEqual(6);
  await expect(page.locator('#quick-tools a[href="learn/hindi/practice/"]')).toBeVisible();
  await page.locator('#quick-tools a[href="learn/hindi/practice/"]').click();
  await expect(page).toHaveURL(/\/learn\/hindi\/practice\/$/);
  await expect(page.locator('h1')).toContainText('Hindi practice');
  await page.goto(base+'/');
  await page.locator('.xp-hero a[href="books/"]').click();
  await expect(page).toHaveURL(/\/books\/$/);
  await expect(page.locator('h1')).toBeVisible();
});
