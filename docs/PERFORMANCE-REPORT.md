# Performance — poora site, 13 Dec 2026

Branch `arena/810a5d71-ekguru`, commits `4a747f4` + `05332bd`.
Ye report repo me hai taki numbers bhool na jayein.

---

## Ek line me

**Pehle:** har page ko 361 KB CSS aur 7 blocking scripts ka intezaar karna
padta tha — 5 round trips, phir pehla pixel.
**Ab:** 19 KB inline CSS, zero extra requests — pehla pixel turant.

---

## Numbers (1,565 live pages — sitemap se liye)

| | Pehle | Ab | Farak |
|---|---|---|---|
| Blocking `<script src>` | 956 | **0** | 100% khatam |
| Blocking `<link rel=stylesheet>` | 5,022 | **733** | 85% khatam |
| Pages jahan kuch bhi block nahi karta | 0 | **1,435** | — |
| First-paint CSS (lesson page) | 70 KB gzip, 5 requests | **19.4 KB, 0 requests** | 72% kam |
| Homepage blocking sheets | 5 | **0** | — |

### 733 blocking sheets — kahan hain aur kyun

| Kitne | Kahan | Kyun chhoda |
|---|---|---|
| 660 | `languages/<code>/level/*` (110 pages) | `test-course-levels.mjs` **zaroori** kehta hai ki in pages pe apna `<style>` na ho. Test sahi hai, main usse nahi todunga. |
| 73 | 20 pages jinke apne hand-written critical blocks hain (contact, 5 swar guides, worksheets, materials) | Unke generators woh markup own karte hain; `test-contact-first-paint.py` pattern ko guard karta hai. |

---

## Kya kiya

### 1. `tools/defer-normalize.py` (naya)
Har `<script src>` pe `defer` lagata hai, order bachate hue.
**960 scripts, 734 pages.**

Chhoda:
- `async` wale (defer unki meaning badal deta)
- `type="module"`, `nomodule`
- AdSense ka loader (vendor ka snippet jaisa hai waisa hi rehna chahiye)
- **Jo page `document.write` wali file load karta hai** — usko chhua hi nahi,
  aur report me chhap diya. Warna document corrupt ho jata.

`scroll-restore.js` bhi isme hai — 676 pages pe yahi sabse bada culprit tha.
Comment kehta tha "blocking chahiye taki browser pehle restore na kare", par
script **har page pe `<body>` ke end se** load hoti hai, toh woh pehle paint
se pehle kabhi chali hi nahi. `history.scrollRestoration` abhi bhi set hota
hai, bas paint ke baad.

### 2. `tools/build-critical-css.py` (naya)
Har page ki **first screen ka CSS inline**, baaki `preload → onload` se.
`<noscript>` fallback hai — JS band ho toh bhi page styled rahega.
Wahi pattern jo contact page aur 5 swar guides pe haath se tha.

Critical set **per page** chuna jata hai: shell header, hero, h1/h2, `:root`,
resets. Isse zyada gehri koi bhi selector (`.phr tbody tr:nth-child(2n)`)
deferred sheet me chala jata hai. `@keyframes` bhi.

Do filters jo block ko aadha kar dete hain:
- **Doosri languages ke palette rules** — 20 languages ke `html[lang="ja"]`
  blocks, page pe sirf apni lang ka match ho sakta hai.
- **Inactive theme palettes** — `html[data-theme="dark"]` / `contrast` rules.
  Cold load pe hamesha light start hota hai (theme script pehle paint ke baad
  chalti hai), toh woh rules match hi nahi kar sakte.

Result: **178 KB → 20 KB**. 20 KB pehla pixel deta hai, baaki 340 KB background
me aata hai jab user padh raha hota hai.

### 3. Chhoti cheezein (jahan asli thi)
- **8 tutor profiles**: `<link rel="preconnect">` avatar origin pe
  (`lh3.googleusercontent.com`, `nehasharma.me`) — ek poora round trip bachta hai
- **Book covers (3 pages, 8 images)**: `loading="lazy"` — 438×620, hamesha
  below-fold. Header logo, world map, tutor avatar **eager hi hain** (wahan
  lazy lagana LCP kharab karta hai)
- **12 meta descriptions** jo 200+ chars thi, trailing sentences hata ke chhoti

---

## Jo jaan-boojh ke nahi kiya

**92 documents 150 KB se bade** (`languages/hi/level/c2` = 240 KB).
Isme 103 KB **asli Hindi lesson text** hai. Todne ka matlab hai learner ko
wahi page nahi milna jo woh padhne aaya. **Nahi todunga.**

**144 descriptions 161-175 chars** — 2-3 char over. Google trailing clause
kaat deta hai, koi searcher farak nahi dekhta. Chhoda.

---

## Jo main verify nahi kar sakta

**Lighthouse ka asli score.** Is sandbox me browser binary nahi hai
(`libnspr4` missing, apt blocked) aur network band hai. Toh maine Lighthouse
ke **jo checks static source se decide ho sakte hain** woh likhe:
`tools/audit-lighthouse-100.py`.

Ye **score nahi** deta. Ye batata hai ki Lighthouse kaunsi cheez flag karega.
Score 85 hai ya 95 — woh tumhe PageSpeed Insights pe dekhna padega, deploy ke
baad.

**Jo pakka hai:** 956 → 0 blocking scripts, 5,022 → 733 blocking sheets, aur
first-paint payload 70 KB → 19 KB. Ye teen cheezein **directly** FCP/LCP par
lagti hain, aur Lighthouse performance score ka sabse bada hissa yahi hai.

---

## Tests — sab pass

```
test-contact-first-paint.py      PASS
test-phase6-seo.py               PASS  (21 pages)
test-course-levels               PASS  (37)
test-browser-qa                  PASS  (26)
test-home-practice               PASS
test-home-tutor-reveal           PASS
test-menu-search                 PASS
test-defect-regressions          PASS
test-consent-release             PASS
test-script-map                  PASS  (59)
test-analytics-lifecycle         PASS
test-join-wizard                 PASS
```

`test-ad-policy` aur `test-monetization-disclosures` **pehle se fail hain** —
`git stash` karke `ded6142` par bhi wahi fail hote hain. Mere change se nahi.

---

## Deploy ke baad kya karna hai

1. Vercel deploy (branch merge hone ke baad automatic)
2. https://pagespeed.web.dev pe daalo: `ekguru.shop`
3. Mobile + Desktop dono dekho
4. Thoda scroll karke dekho — header/hero **turant** dikhna chahiye,
   neeche ka content CSS aane ke baad (aankh ko farak nahi padega)
5. Agar koi page **bilkul unstyled** dikhe — batao, us page ka naam, main
   usko `HAND_WRITTEN` list me daal dunga

**Rollback:** `git revert 05332bd 4a747f4` — 2 commands, 1 minute.
```
python3 tools/build-critical-css.py --force   # regenerate after a filter change
```

## Dobara chalane ke liye

```
python3 tools/defer-normalize.py      # scripts
python3 tools/build-critical-css.py   # to add missing blocks
python3 tools/build-critical-css.py --force   # to re-derive existing blocks
python3 tools/audit-lighthouse-100.py         # what still fails
```

Dono `tools/build-all.py` me wired hain — `python3 tools/build-all.py` chalane
par khud chalti hain, `copy index` se pehle. Toh aage koi bhi generator chalega,
ye dobara lag jayengi.
