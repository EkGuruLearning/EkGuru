# EkGuru backend — scope fix + mail repair (owner's 20 minutes)

Everything below is a copy-paste. Nothing needs a new deployment, and the
`/exec` URL in `js/site-config.js` **must not change** — the site is
already pointed at the live one.

---

## 0. What is actually broken (read this first)

Booking mail fails with:

> `tutor:failed student:failed … MailApp.sendEmail permission … script.send_`

The Apps Script project was authorised without the **send mail** permission.
Every `GmailApp.sendEmail` / `MailApp.sendEmail` call is therefore refused by
Google before it reaches anyone. 12 booking rows are affected, 9 of them
students still waiting for a confirmation.

This is not a code bug. The code is correct. The **authorisation** is
incomplete, and authorisation is fixed by the manifest — not by editing code.

### Why it broke on 4 Dec but worked on 6 Dec

This matters, because it tells you whether the manifest below can make
things *worse*.

`apps-script/appsscript.json` was added to this repository on
13 Dec 2026 (commit `d2edec8`). Before that there was none, so Google
managed the scopes automatically, inferring them from whatever code it
found each time the project was saved.

The proof is in the `applications` tab, one row apart:

| Application | `email_status` |
|---|---|
| `EG-YDMRYT` (Shakshi, 4 Dec) | `received:failed … Required permissions` |
| `EG-T5G7JY` (your test, 6 Dec) | `received:sent 6 Dec, 14:01 IST` ✅ |

The same code, the same `MailApp` call, sent fine two days later. So this
was **not** a permanent missing permission — auto-inference had dropped
the mail scope, and saving the project again brought it back.

Which means the manifest in §1 is not just a patch: it **stops this from
happening again**, because a declared scope list cannot silently change
under you. That is the reason to add it even though mail may look
healthy right now.

### Good news: `retry_mail` is already there

I checked whether the retry code needed adding. It does not. It is already
in the deployed project:

| Piece | File | Present |
|---|---|---|
| `retry_mail` handling | `ApplicationIntake.gs:1213` | ✅ |
| `ekAdminUpdate_` (the endpoint) | `ApplicationIntake.gs:1273` | ✅ |
| `ekApplicationAction_` (the seam Unified calls) | `ApplicationIntake.gs:1338` | ✅ |

`Unified.gs` calls `ekApplicationAction_(body)` whenever that function
exists (`Unified.gs:754`). So a deployed project that already contains
`ApplicationIntake.gs` **and** `ApplicationSchema.gs` already understands
`retry_mail: true`. You only have to re-authorise and then make one call.

**If** you find `ApplicationIntake.gs` / `ApplicationSchema.gs` are *not*
in your project, stop and add them — see §5.

---

## 1. Put the manifest in (this is the actual fix)

1. Open the **EkGuru DB** sheet → **Extensions** → **Apps Script**.
   The project must open *from the sheet* (a bound project).
2. In the editor's left sidebar, click the **gear / Project Settings** icon.
3. Tick **"Show `appsscript.json` manifest file in editor"**.
4. Go back to **Editor** (the `<>` icon). A file called
   **`appsscript.json`** now appears in the file list.
5. Open it, **select all**, delete it, and paste the whole of
   `apps-script/appsscript.json` from this repository.
6. **Save** (`Ctrl+S`).

### Why these seven scopes

Each one is here because the code provably uses it. Nothing was removed
that the code touches; the first version of this list was wrong about two
of them (see the two warnings below).

| Scope | Needed by | Evidence |
|---|---|---|
| `spreadsheets` (**not** `.currentonly`) | every tab read/write **and** the `openById` fallback | `Unified.gs:931`, `Intake.gs:395`, `Code.gs:297` |
| `script.send_mail` | booking mail, application mail | `Unified.gs:1129`, `:1131`; `ApplicationIntake.gs:962` |
| `mail.google.com` | `GmailApp.sendEmail` — the leg that sends *as you* and files the copy in Sent | `Unified.gs:1128`; `ApplicationIntake.gs:966` |
| `script.scriptapp` | `installTriggers` → `ScriptApp.newTrigger` | `Unified.gs:1354` |
| `script.external_request` | the Razorpay health check + order call | `Code.gs:775`, `:1129` |
| `userinfo.email` | identifies the deploying account; harmless, **not** strictly required by current code | `Session.getScriptTimeZone()` only, `Unified.gs:554` |
| `script.container.ui` | the in-sheet **EkGuru menu** and the schema-health dialog | `ApplicationIntake.gs:246` (`createMenu`), `:257` (`alert`) |

**Warning 1 — `spreadsheets.currentonly` breaks this codebase.**
`intakeSpreadsheet_` (`Unified.gs:930`) tries `getActiveSpreadsheet()`
first, but if the project is ever opened standalone — or a trigger fires
without the sheet open — it falls back to
`SpreadsheetApp.openById(EKGURU_DB_SPREADSHEET_ID)`. `.currentonly`
grants access to the *current* spreadsheet only and does not cover a
by-id open. Use the full `spreadsheets` scope.

**Warning 2 — `container.ui` is not optional if you want the menu.**
The first version of this file told you to leave it out. That was wrong:
`ApplicationIntake.gs:244` defines `onOpen()`, which calls
`SpreadsheetApp.getUi().createMenu("EkGuru")`. Without `container.ui`
that call throws and **no EkGuru menu appears in the sheet at all**, so
"Migrate applications tab" and "Application schema health" become
unreachable from the UI.

**Correction on `userinfo.email`.** An earlier draft of this note
justified it with a function called `ekUnifiedRequireOwner_`. No such
function exists anywhere in `apps-script/*.gs`, and nothing calls
`Session.getActiveUser()`. The scope is kept because it identifies the
deploying account and costs nothing, not because the code needs it. If
you ever trim this list, this is the one that can go.

Deliberately **not** included:

- `drive` / `drive.readonly` — no `DriveApp` call exists anywhere in
  `apps-script/*.gs`. Photos arrive as URLs in the sheet, not as Drive
  objects. Adding it would be a permission you cannot explain.
- `gmail.readonly` / `gmail.modify` — the code only **sends**. Reading the
  mailbox is not required and would be a large, unnecessary ask.

`timeZone` is `Asia/Kolkata` on purpose: `Unified.gs:554` falls back to
`Session.getScriptTimeZone()` for date cells, and `:983` prints `IST`
times to students. A wrong project timezone shows students the wrong hour.

---

## 2. Re-authorise (this is the step that clears the error)

Editing the manifest changes what the script is allowed to do, so Google
must ask again.

1. In the toolbar function dropdown, choose **`selfTest_`** and click
   **Run**.
2. Google shows **"Authorisation required"** → **Review permissions** →
   pick the account.
3. It now lists **Send email as you** among the permissions. This is the
   one that was missing.
4. Click **Advanced** → **Go to EkGuru (unsafe)** → **Allow**.
   *(The warning is normal: the script is not published on Google's
   marketplace. You are the author; you are approving your own code.)*
5. **View → Logs.** It must print the feed tabs with row counts and
   intake health. If it does not, fix what it names before going on.

---

## 3. Redeploy the SAME URL (new version, same `/exec`)

1. **Deploy** → **Manage deployments**.
2. Find the live deployment — the one whose URL ends with
   `AKfycbwWJiuuZ5rqyPyEVd71svw-ggqW_kzjyXVl-7hE2lo8hPcgbAdkLjLl7hvmciTV3LtN`.
3. Click the **pencil / Edit** icon on that row.
4. **Version** → choose **New version**.
5. Leave **Execute as: Me** and **Who has access: Anyone** exactly as
   they are. Do not touch either.
6. **Deploy**.

⚠️ Do **not** click "New deployment". That mints a new URL, and the site
would keep posting to the old, still-broken version. The existing
deployment's URL is what `js/site-config.js` holds — twice, under
`feed.url` and `intake.url`.

**Prove it took:** open in a browser, with your own URL:

    https://script.google.com/macros/s/…/exec?action=health

`"mail": "on"` must appear. Then check the deployment's *Version* column
says the new number, not the old one.

---

## 4. Fix the 12 dead bookings, and send Prakrati her apology mail

### 4a. The token (once)

`ekAdminUpdate` refuses every call until this exists.

1. **Project Settings** → scroll to **Script Properties** → **Add property**.
2. Name: `EK_ADMIN_TOKEN`
3. Value: a long random string. Generate one you cannot guess, e.g.
   mash the keyboard for 40+ characters, or run this in the editor's
   console and copy the output:

   ```js
   function makeToken() { return Utilities.getUuid().replace(/-/g,"") + Utilities.getUuid().replace(/-/g,""); }
   ```

4. Save. **Treat this like a password.** It is the only credential for
   admin actions and must never appear in `js/`, in a page, or in a chat.

### 4b. Send Prakrati's missing approval mail

Her application `EG-MHHNV6` is already `approved`, so the status will
**not** move. `retry_mail: true` re-sends only the mail that never went.

Run this in the Apps Script editor (paste into a scratch function, Run,
then delete the function):

```js
function fixPrakrati() {
  var out = ekAdminUpdate_({
    token: PropertiesService.getScriptProperties().getProperty("EK_ADMIN_TOKEN"),
    reference: "EG-MHHNV6",
    status: "approved",
    retry_mail: true
  });
  Logger.log(out);
}
```

Expected: `{ ok: true, unchanged: true, status: "approved", mail: "sent…", retried: true }`

If it answers `mail: "already sent"` — the mail did go out at some point
and the sheet's `email_status` is stale; nothing to do.
If it answers `not authorised` — the token is missing or wrong (§4a).

> **Heads-up:** I already emailed Prakrati by hand today, so she is no
> longer waiting. Running this sends her a *second* approval mail. Skip it
> if you would rather not duplicate; it is included because it is the
> mechanism you asked for and it is the correct repair for anyone else in
> the same state.

### 4c. The booking rows — there are no real students waiting

I checked every row in `bookings` before writing this. **Every one of them
is your own test.** Not one is a real learner:

| Ref | Name | Address | Whose |
|---|---|---|---|
| `EK-TE3WYA` | PRAKASH | itstheprakash@gmail.com | owner |
| `EK-D8QFW4` | PRAKASH | itstheprakash@gmail.com | owner |
| `EK-SM7J7Y` | PRakadh | itstheprakash@gmail.com | owner |
| `EK-QZC64X` | test | ekgurulearning@gmail.com | status `test` |
| `EK-P795GZ` | Ankit | prkigothwal@gmail.com | owner |
| `EK-G6322G` | PRAKASH | itstheprakash@gmail.com | owner |
| `EK-VRX96M` | PRAKASH | itstheprakash@gmail.com | owner |
| `EK-SZ226E` | test | ekgurulearning@gmail.com | test |
| `EK-BU64QR` | test | ekgurulearning@gmail.com | test |
| `EK-K9UYB3` | PRAKASH | itstheprakash@gmail.com | owner |

So **nobody was ever left waiting**, and there is nothing to apologise to
a student for. The failure looks bad in the sheet but it has not cost
anyone a lesson yet.

Two corrections to what the dashboard tells you, so the numbers do not
mislead you later:

- The dashboard says **"9 booking requests open"**. Read row by row on
  13 Dec 2026, the real split of those 9 is **8 `requested` + 1 `test`**,
  not 6 + 3. Only `EK-QZC64X` is `test`; `EK-SZ226E` and `EK-BU64QR` say
  `requested` even though the student is `test` at your own address. Either
  way treat the 9 as a formula to revisit, not a queue of people.
- `bookingMail_` does **not** skip the owner's own address. When it cannot
  reach the tutor it sends a `[FORWARD TO …]` fallback to the owner
  (`Unified.gs:1187`–`1191`). So those rows failed on *both* legs — the
  permission error is real and total.

The important consequence stands: **the first real student booking will
fail the same way** until §2 + §3 are done. That is what this repair buys
you.

Nothing to do here. Move on. The real test is §6's last item.

---

## 5. Only if the application files are missing from your project

`Unified.gs` silently skips the application backend when
`ekApplicationAction_` is undefined (`Unified.gs:754`) — applications then
fall through to the generic intake path and **no approval mail is ever
sent**. If §4b answers `ekAdminUpdate_ is not defined`:

1. In the editor, **+** → **Script** → name it `ApplicationSchema` →
   paste all of `apps-script/ApplicationSchema.gs`.
2. **+** → **Script** → name it `ApplicationIntake` → paste all of
   `apps-script/ApplicationIntake.gs`.
3. **Save.** No red error may remain.
4. Redo §2 (authorise) and §3 (new version on the same deployment).

`ApplicationIntake.gs` does not redefine `ekMailSent_`, `ekTemplate_` or
`ekApplicationAction_` anywhere in `Unified.gs`, so the two files coexist
in one project without collisions.

---

## 6. Order of operations, as a checklist

- [ ] §1 manifest pasted, saved
- [ ] §2 `selfTest_` run, **Send email** permission granted
- [ ] §3 same deployment → **New version** → Deploy
- [ ] `?action=health` shows `"mail":"on"`
- [ ] §4a `EK_ADMIN_TOKEN` set
- [ ] §4b Prakrati's retry run (optional, see the heads-up)
- [ ] Make one real test booking and confirm both mails arrive

If §3 is skipped, §2 looks like it worked but the live URL still runs the
**old version** with the old permissions. That is the single most common
way this repair appears to fail. Do both.
