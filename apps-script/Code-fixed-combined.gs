/**
 * ============================================================================
 * EkGuru — TUTOR APPLICATION + LIVE FEED BACKEND  (single-file, consolidated)
 * ============================================================================
 *
 * GENERATED FILE — do not hand-edit.
 * Rebuild with:  node tools/build-combined-code.mjs
 *
 * WHAT THIS IS
 * The complete EkGuru *form* Apps Script backend in ONE file, made by
 * concatenating these three source files verbatim, in this order:
 *
 *   1. ApplicationSchema.gs   -> PART 1  (schema, 69 columns)
 *   2. ApplicationIntake.gs   -> PART 2  (application backend)
 *   3. Unified.gs             -> PART 3  (the one doGet / doPost)
 *
 * Nothing was rewritten: every function, constant, comment and blank line from
 * the three files is present. The only edits are this header, a banner before
 * each part, and the duplicate `"use strict";` directives (see below).
 *
 * NOTE ON NUMBERING: the three parts below are labelled PART 1/2/3. Inside
 * PART 3, Unified.gs numbers its own internal sections "SECTION 1 EK_ CONFIG",
 * "SECTION 2 THE ROUTER", "SECTION 3 FUTURE MODULES" — those are unrelated to
 * the PART numbers and are left exactly as their author wrote them.
 *
 * WHY THIS FILE EXISTS
 * Apps Script puts every .gs file in a project into ONE global scope, so the
 * three sources could not simply be pasted side by side — each opened with its
 * own `"use strict";`, and a repeated directive is a parse error. They are
 * otherwise collision-free: 0 shared function names, 0 shared global vars,
 * exactly one doGet() and one doPost().
 *
 * "use strict"
 * Only the FIRST `"use strict";` is kept, as the first statement of the file,
 * so it applies to the whole script. The other two are commented out. This is
 * the only semantic difference from the separate files, and it is a STRICTER
 * outcome, not a looser one: all three sections now run in strict mode, which
 * each of them asked for individually anyway.
 *
 * ---------------------------------------------------------------------------
 * WHICH APPS SCRIPT PROJECT THIS GOES INTO
 * ---------------------------------------------------------------------------
 * This is the FORM project — also called "EkGuru Unified" — the project bound
 * to the EkGuru DB workbook (tutors / reviews / settings / bookings / contacts /
 * signups / applications). It is the project whose Code.gs serves:
 *
 *   ?tab=tutors|reviews|settings|support      ?action=health
 *   POST kinds: booking | contact | review | signup | application
 *
 * This is NOT the payments project. The payments backend lives in
 * apps-script/Code.gs and talks about Razorpay, Payments, Customers, Refunds
 * and WebhookEvents. It stays a SEPARATE project on purpose — see
 * apps-script/LIVE-FEED-SETUP.md and apps-script/UNIFIED-SETUP.md
 * ("Each backend is its own project; mixing them breaks both").
 * Do NOT paste this file into the payments project, and do not paste the
 * payments Code.gs in here.
 *
 * ---------------------------------------------------------------------------
 * SETUP  (full walkthrough: apps-script/UNIFIED-SETUP.md)
 * ---------------------------------------------------------------------------
 * 1. Open the EkGuru DB sheet -> Extensions -> Apps Script.
 *    The project MUST be created from that sheet (a bound project).
 * 2. Delete the sample code. Paste ALL of this file into Code.gs. Save.
 *    The editor must show no red error.
 * 3. Run the function `selfTest_` once and authorise. View -> Logs shows every
 *    feed tab with its row count, plus intake and application health.
 * 4. Deploy -> Manage deployments -> Edit the EXISTING deployment ->
 *    Version: New version -> Deploy.
 *    Never "New deployment" — it mints a new URL and both feed.url and
 *    intake.url in js/site-config.js go stale.
 * 5. Check ?action=health — the "application" block must not say "absent".
 *
 * SCRIPT PROPERTIES (File -> Project Settings -> Script Properties)
 *   EKGURU_DB_SPREADSHEET_ID  only if the project is not bound to the sheet
 *   EK_ADMIN_TOKEN            required for the owner/admin actions
 *   EK_ADMIN_NAME             optional, written into reviewed_by
 *   APPLICATION_MAIL_ENABLED  optional, "false" stops applicant email
 *   APPLICATION_OWNER_INBOX   optional, reply-to on applicant emails
 *   APPLICATION_SENDER_NAME   optional, display name of the sender
 *   APPLICATION_SITE_URL      optional, used in the email footer
 *
 * PUBLIC ENTRY POINTS (contracts unchanged from the separate files)
 *   doGet(e)   ?tab=tutors|reviews|settings|support  -> CSV
 *              ?tab=health | bare                     -> combined health JSON
 *              ?action=health                         -> intake health
 *              ?action=ping&token=...                 -> admin ping
 *              ?action=ekHealth                       -> application health
 *   doPost(e)  JSON body, kind: booking|contact|review|signup|application
 *              action: markReplied | ekAdminUpdate | ekStatus | ekHealth
 *   onOpen(e)  adds the EkGuru menu to the spreadsheet
 *   onEdit(e)  installable edit hook (unchanged from LiveFeed.gs)
 *   selfTest_(), installTriggers(), clearFeedCache()   <- run manually
 *
 * SIZE
 * ~3,300 lines / ~160 KB. Well inside the Apps Script per-file limit
 * (about 500 KB of code), so no splitting is needed.
 * ============================================================================
 */

"use strict";


/* ==========================================================================
   PART 1 of 3 — SCHEMA  (source: ApplicationSchema.gs)
   -----------------------------------------------------------------------
   The 69-column application schema: field definitions, limits, statuses,
   allowed status moves, which transition sends which email, and the
   server-only column list. This is the single source of truth that
   js/join-schema.js is generated from.
   ========================================================================== */

/**
 * ============================================================================
 * EkGuru — APPLICATION SCHEMA (single source of truth)
 * ============================================================================
 * This file is loaded by BOTH sides:
 *
 *   · the browser  — join.html → js/join-schema.js is a generated copy of
 *                    this file (tools/build-join-schema.mjs), so the page
 *                    never needs a second request;
 *   · Apps Script  — pasted into the intake project as ApplicationSchema.gs,
 *                    which is what makes server-side validation impossible
 *                    to drift from what the wizard can send.
 *
 * It holds NO secrets: no spreadsheet id, no deployment url, no key. It is
 * a description of fields, limits and column names, nothing else.
 *
 * ---------------------------------------------------------------------------
 * THE ONE RULE THIS FILE EXISTS TO ENFORCE
 * ---------------------------------------------------------------------------
 * Every field the wizard collects is written to a NAMED COLUMN or into the
 * documented `details_json` column. Nothing is silently dropped. The server
 * builds its stored row FROM THIS TABLE, so a field that exists in the table
 * but not in a submitted payload is stored as "" (never as a missing column),
 * and a field in the payload but not in the table is refused loudly — not
 * quietly ignored, which is what happened before this file existed
 * (Intake.gs v1.2.0 dropped any unknown key with no error, so a renamed
 * wizard field lost the applicant's text and nobody found out).
 *
 * ---------------------------------------------------------------------------
 * COMPATIBILITY, DELIBERATELY
 * ---------------------------------------------------------------------------
 * The first 17 columns are EXACTLY the pre-existing applications header:
 *
 *   timestamp, reference, status, approved, name, email, city, country,
 *   subject, experience, rate_usd, availability, bio, photo_link,
 *   video_link, languages, notes
 *
 * So a row written by Intake.gs v1.2.0 (13 fields) and a row written by this
 * schema (60+ fields) live in the same tab, in the same shape, and the
 * dashboard formulas (dashboard!B3 = COUNTIF(applications!C:C,"pending") …)
 * keep working untouched. New columns are ADDED after `notes`; existing
 * columns are never moved, renamed or removed.
 *
 * Column ORDER here is only the order new columns are appended in. Reading
 * and writing is by HEADER NAME at runtime (intakeHeaderMap_), never by a
 * hardcoded index — so if the owner inserts a column by hand in the middle
 * of the tab, nothing breaks.
 * ============================================================================
 */

/* "use strict"; — hoisted to the top of this file (one directive for the whole script) */

var EKGURU_SCHEMA_VERSION = "2.1.0";

/* ---------------------------------------------------------------------------
   Column types understood by both sides
     text    plain single-line text, HTML-stripped, formula-injection-safe
     long    multi-line text (bio, notes, json blobs)
     email   RFC-ish mailbox check
     url     must be https://
     phone   contact number, digits only after cleaning, 7-15 digits so both
             an Indian 10-digit number and an international one fit
     int     whole number inside [min, max]
     enum    one of values (case-insensitive on the way in, stored as given)
     bool    "yes" / "no"
     list    array of strings, stored as JSON, each item <= itemMax
     json    free-form JSON object, stored as a JSON string
     date    YYYY-MM-DD
     stamp   ISO timestamp, server-set only
   --------------------------------------------------------------------------- */

/* The availability contract. One object per day, MONDAY FIRST
   (JavaScript's getDay() is Sunday-first — this list is not indexed by it).
   A day with no teaching time simply has no entry; an empty array means the
   tutor is not available at all. Times are 24-hour "HH:MM" in the tutor's
   own timezone, which is stored in the `timezone` column next to it, so
   nothing has to be guessed later. */
var EKGURU_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/* Submission statuses. These are the ONLY values the state machine allows.
   `pending`, `approved`, `rejected` already exist in the live tab and in
   Intake.gs v1.2.0, so they are kept verbatim. The rest are additions that
   do not change the meaning of a single existing row:
     pending            → submitted, waiting for a human (dashboard counts it)
     needs_information  → a reviewer asked the applicant for corrections
     under_review       → someone has opened it; no decision yet
     approved           → reviewed and accepted (dashboard!B4 counts approved=yes)
     rejected           → reviewed and refused, WITH A REASON in review notes
     superseded         → an older row replaced by a newer submission
                          (written by intakeMarkDuplicateApplications, kept) */
var EKGURU_STATUSES = [
  "pending", "needs_information", "under_review", "approved", "rejected", "superseded"
];

/* Allowed status moves. Anything not listed is refused by the server, so a
   stray edit or a replayed request cannot walk an application backwards
   from rejected to approved without going through review again. */
var EKGURU_STATUS_MOVES = {
  pending:           ["under_review", "needs_information", "approved", "rejected"],
  under_review:      ["needs_information", "approved", "rejected"],
  needs_information: ["under_review", "approved", "rejected"],
  approved:          ["rejected"],
  rejected:          ["under_review"],
  superseded:        []
};

/* Which transition an applicant should be emailed about, and the template
   key that produces it. `null` = change the sheet, send nothing. Keeping
   this table here (not inside the mailer) means "do we email on this
   transition?" is one visible list, not a fact buried in an if-statement. */
var EKGURU_MAIL_ON = {
  pending:           "received",
  needs_information: "needs_information",
  approved:          "approved",
  rejected:          "rejected"
};

/* ---------------------------------------------------------------------------
   THE COLUMNS
   ---------------------------------------------------------------------------
   col      header written into row 1 of `applications`
   src      the key the wizard sends inside `fields` ("" = server fills it)
   group    wizard step, for documentation and the admin view
   type     see above
   max      character limit (hard: the server refuses, it does not truncate)
   --------------------------------------------------------------------------- */
var EKGURU_APPLICATION_FIELDS = [
  /* -------- 1–17: the pre-existing header, unchanged, same order -------- */
  { col: "timestamp",    src: "",                group: "system",   type: "stamp" },
  { col: "reference",    src: "",                group: "system",   type: "text",  max: 20 },
  { col: "status",       src: "",                group: "system",   type: "enum",  values: EKGURU_STATUSES },
  { col: "approved",     src: "",                group: "system",   type: "bool" },
  { col: "name",         src: "name",            group: "personal", type: "text",  max: 80,  required: true },
  { col: "email",        src: "email",           group: "personal", type: "email", max: 120, required: true },
  { col: "city",         src: "city",            group: "personal", type: "text",  max: 80,  required: true },
  { col: "country",      src: "country",         group: "personal", type: "text",  max: 60,  required: true },
  { col: "subject",      src: "subject",         group: "teaching", type: "text",  max: 60,  required: true },
  { col: "experience",   src: "experience",      group: "teaching", type: "text",  max: 300 },
  { col: "rate_usd",     src: "rate_usd",        group: "pricing",  type: "int",   min: 1, max: 200, required: true },
  { col: "availability", src: "availability",    group: "schedule", type: "text",  max: 400 },
  { col: "bio",          src: "bio",             group: "profile",  type: "long",  max: 1500, required: true },
  { col: "photo_link",   src: "photo_link",      group: "profile",  type: "url",   max: 300 },
  { col: "video_link",   src: "video_link",      group: "profile",  type: "url",   max: 300 },
  { col: "languages",    src: "languages",       group: "teaching", type: "text",  max: 120 },
  { col: "notes",        src: "notes",           group: "review",   type: "long",  max: 2000 },

  /* -------- 18+: every field the six-step wizard actually collects ------ */
  { col: "display_name",   src: "display_name",   group: "personal", type: "text", max: 60 },
  { col: "state",          src: "state",          group: "personal", type: "text", max: 80 },
  { col: "contact_pref",   src: "contact_pref",   group: "personal", type: "enum",
    values: ["Email", "WhatsApp", "Video call"] },
  { col: "intro",          src: "intro",          group: "personal", type: "long", max: 400 },
  /* Personal WhatsApp number. Genuinely optional, PRIVATE (never printed on
     the public profile and never in a feed), and stored in E.164-ish text so
     the country code is never guessed away. `phone` keeps its own separate
     role in the feed's private-column list; this is a distinct column. */
  { col: "whatsapp",       src: "whatsapp",       group: "personal", type: "phone", max: 24 },

  { col: "subjects_json",  src: "subjects",       group: "teaching", type: "list", itemMax: 60, maxItems: 11 },
  { col: "levels_json",    src: "levels",         group: "teaching", type: "list", itemMax: 40, maxItems: 7 },
  { col: "methods_json",   src: "methods",        group: "teaching", type: "list", itemMax: 40, maxItems: 7 },
  { col: "teach_langs_json", src: "teach_langs",  group: "teaching", type: "list", itemMax: 40, maxItems: 6 },
  { col: "hindi_level",    src: "hindi_level",    group: "teaching", type: "enum",
    values: ["Native", "Fluent", "Advanced"] },
  { col: "english_level",  src: "english_level",  group: "teaching", type: "enum",
    values: ["Beginner", "Intermediate (B1)", "Upper intermediate (B2)", "Advanced (C1)",
             "Native / bilingual"] },
  { col: "other_langs",    src: "other_langs",    group: "teaching", type: "text", max: 100 },
  { col: "years",          src: "years",          group: "teaching", type: "enum",
    values: ["Less than 1 year", "1-2 years", "3-5 years", "6-10 years", "More than 10 years"] },
  { col: "online_years",   src: "online_years",   group: "teaching", type: "text", max: 20 },
  { col: "less_exp",       src: "less_exp",       group: "teaching", type: "long", max: 300 },
  { col: "platforms",      src: "platforms",      group: "teaching", type: "text", max: 160 },

  { col: "edu_qual",       src: "edu_qual",       group: "education", type: "enum",
    values: ["Secondary school", "Higher secondary / 12th", "Bachelor's degree", "Master's degree",
             "M.Phil or PhD", "Teaching diploma (B.Ed / D.El.Ed / equivalent)", "Other"] },
  { col: "edu_inst",       src: "edu_inst",       group: "education", type: "text", max: 120 },
  { col: "edu_year",       src: "edu_year",       group: "education", type: "int", min: 1950, max: 2100 },
  { col: "edu_extra",      src: "edu_extra",      group: "education", type: "long", max: 400 },
  { col: "certs",          src: "certs",          group: "education", type: "long", max: 400 },
  { col: "bed_detail",     src: "bed_detail",     group: "education", type: "text", max: 160 },
  { col: "doc_refs",       src: "doc_refs",       group: "education", type: "text", max: 300 },

  { col: "headline",       src: "headline",       group: "profile", type: "text", max: 120 },
  { col: "why",            src: "why",            group: "profile", type: "long", max: 500 },
  { col: "video_thumb",    src: "video_thumb",    group: "profile", type: "url", max: 300 },
  { col: "sample_link",    src: "sample_link",    group: "profile", type: "url", max: 300 },
  { col: "website",        src: "website2",       group: "profile", type: "url", max: 300 },
  { col: "linkedin",       src: "linkedin",       group: "profile", type: "url", max: 300 },
  { col: "profile_url",    src: "profile_url",    group: "profile", type: "url", max: 300 },

  { col: "currency",       src: "currency",       group: "pricing", type: "enum",
    values: ["USD", "INR"], default: "USD" },
  { col: "duration",       src: "duration",       group: "pricing", type: "enum",
    values: ["30 min", "50 min", "60 min", "90 min"], default: "50 min" },
  { col: "trial",          src: "trial",          group: "pricing", type: "enum",
    values: ["Free short trial", "Discounted trial", "Full price from the first lesson"] },

  { col: "timezone",       src: "timezone",       group: "schedule", type: "enum",
    values: ["Asia/Kolkata", "Asia/Karachi", "Asia/Dhaka", "Asia/Kathmandu", "Asia/Dubai",
             "Asia/Riyadh", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney",
             "Europe/London", "Europe/Paris", "Europe/Berlin", "America/New_York",
             "America/Chicago", "America/Denver", "America/Los_Angeles", "America/Toronto",
             "America/Vancouver", "America/Sao_Paulo", "Africa/Nairobi"] },
  { col: "availability_json", src: "availability_slots", group: "schedule", type: "json", max: 2000 },
  { col: "availability_meta", src: "availability_meta", group: "schedule", type: "json", max: 400 },

  { col: "consent_privacy", src: "",              group: "consent", type: "bool" },
  { col: "consent_terms",   src: "",              group: "consent", type: "bool" },
  { col: "declaration",     src: "",              group: "consent", type: "text", max: 120 },
  { col: "consent_at",      src: "",              group: "consent", type: "stamp" },

  { col: "schema_version",  src: "",              group: "system", type: "text", max: 12 },
  { col: "created_at",      src: "",              group: "system", type: "stamp" },
  { col: "updated_at",      src: "",              group: "system", type: "stamp" },
  { col: "email_status",    src: "",              group: "system", type: "text", max: 300 },
  { col: "email_sent_at",   src: "",              group: "system", type: "stamp" },
  { col: "review_notes",    src: "",              group: "review", type: "long", max: 2000 },
  { col: "rejection_reason", src: "",             group: "review", type: "long", max: 1000 },
  { col: "reviewed_by",     src: "",              group: "review", type: "text", max: 120 },
  { col: "reviewed_at",     src: "",              group: "review", type: "stamp" },
  { col: "previous_status", src: "",              group: "review", type: "text", max: 20 },
  { col: "source",          src: "source",        group: "system", type: "text", max: 40 },
  { col: "details_json",    src: "details",       group: "system", type: "long", max: 4000 }
];

/* Columns the server owns. A browser that sends one of these is ignored on
   that key (never merged into the row), so a visitor cannot mark themselves
   approved, write their own reference, or forge an email_status. */
var EKGURU_SERVER_ONLY = [
  "timestamp", "reference", "status", "approved", "consent_privacy", "consent_terms",
  "declaration", "consent_at", "schema_version", "created_at", "updated_at",
  "email_status", "email_sent_at", "review_notes", "rejection_reason",
  "reviewed_by", "reviewed_at", "previous_status"
];

/* The header this schema wants, in order. The migration appends whatever is
   missing at the END and never reorders what is already there. */
var EKGURU_APPLICATION_HEADER = EKGURU_APPLICATION_FIELDS.map(function (f) { return f.col; });

/* Payload size guard. The wizard's biggest realistic payload (every field
   filled, all boxes ticked) is roughly 6 KB; 16 KB leaves room without
   letting a hostile client post a megabyte. Apps Script's own postData
   ceiling is ~50 MB, so this is our limit, not theirs. */
var EKGURU_MAX_BYTES = 16000;

/* Details JSON is the documented overflow bucket (see Phase 2 of the
   brief: "a structured, documented additional-data field"). Anything the
   wizard wants to send that has no column of its own lands here as
   {key: value}, and the server keeps it verbatim after length checks. */
var EKGURU_DETAILS_MAX_KEYS = 30;
var EKGURU_DETAILS_MAX_VALUE = 300;

/* ---------------------------------------------------------------------------
   Small helpers shared by both sides. Deliberately ES5: Apps Script's V8
   runtime accepts ES2019, but the browser copy also has to run in whatever
   the visitor's phone has, and this file must stay paste-safe.
   --------------------------------------------------------------------------- */

function ekSchemaField(srcOrCol) {
  for (var i = 0; i < EKGURU_APPLICATION_FIELDS.length; i++) {
    var f = EKGURU_APPLICATION_FIELDS[i];
    if (f.col === srcOrCol || (f.src && f.src === srcOrCol)) return f;
  }
  return null;
}

/* Fields a browser may send (everything with a src that is not server-only). */
function ekSchemaClientFields() {
  var out = [];
  for (var i = 0; i < EKGURU_APPLICATION_FIELDS.length; i++) {
    var f = EKGURU_APPLICATION_FIELDS[i];
    if (!f.src) continue;
    if (EKGURU_SERVER_ONLY.indexOf(f.col) !== -1) continue;
    out.push(f.src);
  }
  return out;
}

/* Which header a given payload key lands in. null = no dedicated column,
   so it belongs in details_json (never silently dropped). */
function ekSchemaColumnFor(src) {
  var f = ekSchemaField(src);
  return f ? f.col : null;
}

/* "1-2 years" as typed in some places, "1–2 years" as the page renders it
   with an en dash. Normalise en/em dashes to a hyphen so an option list
   cannot fail on typography. */
function ekNormDash(s) {
  return String(s == null ? "" : s).replace(/[\u2010-\u2015\u2212]/g, "-");
}

/* The status a submitted application starts in. */
function ekInitialStatus() { return "pending"; }

/* Can `from` move to `to`? Pure, so the frontend tests and the server agree. */
function ekCanMove(from, to) {
  var allowed = EKGURU_STATUS_MOVES[String(from || "")] || [];
  return allowed.indexOf(String(to || "")) !== -1;
}

/* The mail template for a transition, or "" when nothing should be sent. */
function ekMailFor(to) {
  return EKGURU_MAIL_ON[String(to || "")] || "";
}

/* Exported for Node tests and for the Apps Script project. In Apps Script
   every top-level function is global already, so this is a no-op there. */
if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    VERSION: EKGURU_SCHEMA_VERSION,
    DAYS: EKGURU_DAYS,
    STATUSES: EKGURU_STATUSES,
    MOVES: EKGURU_STATUS_MOVES,
    MAIL_ON: EKGURU_MAIL_ON,
    FIELDS: EKGURU_APPLICATION_FIELDS,
    HEADER: EKGURU_APPLICATION_HEADER,
    SERVER_ONLY: EKGURU_SERVER_ONLY,
    MAX_BYTES: EKGURU_MAX_BYTES,
    field: ekSchemaField,
    clientFields: ekSchemaClientFields,
    columnFor: ekSchemaColumnFor,
    canMove: ekCanMove,
    mailFor: ekMailFor,
    normDash: ekNormDash
  };
}


/* ==========================================================================
   PART 2 of 3 — APPLICATION BACKEND  (source: ApplicationIntake.gs)
   -----------------------------------------------------------------------
   Validation, row building, dedupe/retry identity, the four applicant
   emails, the owner-only admin API and the status lookup. Called from the
   router in Section 3 through the two seams ekApplicationAction_() and
   ekApplicationGet_().
   ========================================================================== */

/**
 * ============================================================================
 * EkGuru — APPLICATION INTAKE v2 (six-step wizard backend)
 * ============================================================================
 * The application half of the intake backend. It replaces nothing: it sits
 * BESIDE apps-script/Intake.gs and is reached through two small delegation
 * seams that Intake.gs / Unified.gs already call (see "HOW IT PLUGS IN").
 * If this file is missing from the project, the old behaviour is exactly
 * what it is today.
 *
 * FILES THIS DEPENDS ON (all in the same Apps Script project)
 *   ApplicationSchema.gs   the field table, limits, statuses, moves
 *   Unified.gs             the router (or Intake.gs + LiveFeed.gs)
 *
 * ---------------------------------------------------------------------------
 * HOW IT PLUGS IN
 * ---------------------------------------------------------------------------
 * In Unified.gs (and in Intake.gs) intakePost_ does this immediately after
 * it has parsed the request body:
 *
 *     if (typeof ekApplicationAction_ === "function") {
 *       var ekHandled = ekApplicationAction_(body);
 *       if (ekHandled) return ekHandled;
 *     }
 *
 * and doGet answers `?action=ekHealth` the same way. Nothing else in those
 * files is touched, so the feed, bookings, reviews, contacts and sign-ups
 * keep running exactly as they do now.
 *
 * ---------------------------------------------------------------------------
 * ACTIONS
 * ---------------------------------------------------------------------------
 *   GET  ?action=ekHealth
 *        → {ok, schema, applications, columns:{expected, present, missing}, mail}
 *
 *   POST {kind:"application", consent:true, website:"",
 *         fields:{…}, submission_id:"…"}
 *        → {ok:true, reference:"EG-XXXXXX", duplicate:false, mail:"sent"|"skipped"}
 *        → {ok:false, error:"…", fields:{name:"…"}}   (field-level messages)
 *
 *   POST {action:"ekStatus", reference:"EG-XXXXXX", email:"…"}
 *        → {ok:true, status, submitted_at, note}
 *        Applicant lookup needs the reference AND the email that applied.
 *        A reference on its own is not authorisation, and the answer never
 *        contains the row's contents.
 *
 *   POST {action:"ekAdminUpdate", token:"…", reference:"EG-XXXXXX",
 *         status:"approved", reason:"…", note:"…"}
 *        Owner-only. `token` must equal the EK_ADMIN_TOKEN script property.
 * ============================================================================
 */

/* "use strict"; — hoisted to the top of this file (one directive for the whole script) */

var EK_APP_VERSION = "2.0.2";

/* How long a second submission from the same email is treated as "the same
   application, corrected" rather than a fresh one. Anything older is a new
   application (people do apply again a year later). */
var EK_DEDUPE_HOURS = 72;

/* A guard so one script execution cannot mail a whole tab. */
var EK_MAIL_MAX_PER_RUN = 10;

/** The workbook. Reuses the intake project's own resolver when present, so
 *  there is ONE place that knows about the bound sheet / script property. */
function ekSheet_() {
  if (typeof intakeSpreadsheet_ === "function") return intakeSpreadsheet_();
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error("no spreadsheet");
  return ss;
}

/* `create` defaults to true for every write path. Health and any other
   read-only caller passes false: asking "is my tab healthy?" must not
   CREATE the tab it is asking about, or a typo'd monitoring URL silently
   adds an empty sheet to the owner's workbook. */
function ekTab_(create) {
  var ss = ekSheet_();
  var tab = ss.getSheetByName("applications");
  if (tab) return tab;
  if (create === false) return null;
  return ss.insertSheet("applications");
}

function ekNow_() { return new Date(); }

function ekIso_(d) {
  try { return Utilities.formatDate(d, "Asia/Kolkata", "yyyy-MM-dd'T'HH:mm:ss") + "+05:30"; }
  catch (err) { return String(d); }
}

function ekStamp_(d) {
  try { return Utilities.formatDate(d, "Asia/Kolkata", "d MMM yyyy, HH:mm") + " IST"; }
  catch (err) { return String(d); }
}

/* ---------------------------------------------------------------------------
   Script properties. Nothing is hard-coded: no spreadsheet id, no token, no
   inbox. See apps-script/APPLICATION-BACKEND.md for the setup table.
   -------------------------------------------------------------------------- */
function ekProp_(name, fallback) {
  try {
    var v = PropertiesService.getScriptProperties().getProperty(name);
    return v == null || v === "" ? (fallback || "") : String(v);
  } catch (err) { return fallback || ""; }
}

function ekAdminToken_() { return ekProp_("EK_ADMIN_TOKEN", ""); }

function ekMailEnabled_() {
  return String(ekProp_("APPLICATION_MAIL_ENABLED", "true")).toLowerCase() !== "false";
}

function ekOwnerInbox_() {
  return ekProp_("APPLICATION_OWNER_INBOX", ekProp_("BOOKING_OWNER_INBOX", "EkGuruLearning@gmail.com"));
}

function ekFromName_() { return ekProp_("APPLICATION_SENDER_NAME", "EkGuru"); }

function ekSiteUrl_() {
  var u = ekProp_("APPLICATION_SITE_URL", "https://ekguru.shop/");
  return /^https:\/\//.test(u) ? u : "https://ekguru.shop/";
}

/* ---------------------------------------------------------------------------
   HEADER MAP + MIGRATION
   ---------------------------------------------------------------------------
   Reading and writing go through a {header: 0-based column} map built from
   row 1, never from a hardcoded index. If the owner inserts a column by
   hand, or an old tab is missing the new columns entirely, this fixes the
   shape once and every later write is by name.

   Migration policy:
     · an existing header cell is NEVER moved, renamed or cleared;
     · missing columns are APPENDED to the right, in schema order;
     · a duplicated header name keeps its FIRST column (the one that already
       holds data) and the later copy is left untouched and unused;
     · a tab with no rows at all gets the full header;
     · nothing is written into data rows — old applications simply have
       blank cells in the columns that did not exist when they arrived.
   -------------------------------------------------------------------------- */
/* PURE READ. Never writes. Used by health, by the status lookup and by the
   row reader — a GET must not add 51 header cells to the owner's sheet. */
function ekHeaderRead_(tab) {
  var header = [];
  var last = tab.getLastColumn();
  if (tab.getLastRow() >= 1 && last >= 1) {
    header = tab.getRange(1, 1, 1, last).getValues()[0].map(function (h) {
      return String(h == null ? "" : h).trim();
    });
  }
  var map = {};
  for (var i = 0; i < header.length; i++) {
    if (!header[i]) continue;
    if (map[header[i]] === undefined) map[header[i]] = i;   /* first wins */
  }
  return { map: map, header: header };
}

/* Map + migrate. The ONLY function that adds columns, and it is called from
   the write paths (submit, status change) and from the owner's menu action —
   never from a read. */
function ekHeaderMap_(tab) {
  var header = [];
  var last = tab.getLastColumn();
  if (tab.getLastRow() >= 1 && last >= 1) {
    header = tab.getRange(1, 1, 1, last).getValues()[0].map(function (h) {
      return String(h == null ? "" : h).trim();
    });
  }
  /* A tab created by hand may have no header at all. */
  var hasAny = header.some(function (h) { return h; });
  var map = {};
  var i;
  for (i = 0; i < header.length; i++) {
    if (!header[i]) continue;
    if (map[header[i]] === undefined) map[header[i]] = i;   /* first wins */
  }
  var added = [];
  var next = Math.max(tab.getLastColumn(), 0);
  for (i = 0; i < EKGURU_APPLICATION_HEADER.length; i++) {
    var col = EKGURU_APPLICATION_HEADER[i];
    if (map[col] !== undefined) continue;
    next++;
    tab.getRange(1, next, 1, 1).setValue(col);
    map[col] = next - 1;
    added.push(col);
  }
  if (!hasAny) tab.setFrozenRows(1);
  /* A cell that was never written reads back as undefined in the fake sheet
     and as "" in a real one. Settle any such cell to "" so the tab is
     rectangular and a dashboard formula does not see a hole. */
  if (added.length && tab.getLastRow() >= 2) {
    var firstNew = map[added[0]];
    var width = Math.max(tab.getLastColumn() - firstNew, 1);
    var body = tab.getRange(2, firstNew + 1, tab.getLastRow() - 1, width).getValues();
    var patch = [];
    for (var r = 0; r < body.length; r++) {
      var line = [];
      for (var c2 = 0; c2 < width; c2++) line.push(body[r][c2] === undefined || body[r][c2] === null ? "" : body[r][c2]);
      patch.push(line);
    }
    tab.getRange(2, firstNew + 1, patch.length, width).setValues(patch);
  }
  return { map: map, added: added, columns: next };
}

/* Health answer for the applications tab: how many of the schema's columns
   the live tab actually has, and which are missing. Used by ?action=ekHealth
   and by the test suite so a half-migrated tab is visible, not silent. */
function ekColumnReport_(tab) {
  var map = ekHeaderRead_(tab).map;
  var missing = [];
  for (var i = 0; i < EKGURU_APPLICATION_HEADER.length; i++) {
    if (map[EKGURU_APPLICATION_HEADER[i]] === undefined) missing.push(EKGURU_APPLICATION_HEADER[i]);
  }
  return {
    expected: EKGURU_APPLICATION_HEADER.length,
    present: EKGURU_APPLICATION_HEADER.length - missing.length,
    missing: missing
  };
}

/* Run by hand from the editor after pasting this file (or from the menu).
   Idempotent: a second run adds nothing and touches no data. */
function ekMigrateApplications() {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var tab = ekTab_();
    var before = tab.getLastRow();
    var out = ekHeaderMap_(tab);
    var report = ekColumnReport_(tab);
    Logger.log("applications: %s data rows kept, %s columns added, %s/%s schema columns present",
      Math.max(0, before - 1), out.added.length, report.present, report.expected);
    return { ok: true, rows: Math.max(0, before - 1), added: out.added, columns: report };
  } finally {
    lock.releaseLock();
  }
}

/* Adds an "EkGuru" menu so the owner can migrate without the editor. */
function ekUnifiedPublicMenu_() {
  try {
    SpreadsheetApp.getUi()
      .createMenu("EkGuru")
      .addItem("Migrate applications tab", "ekMigrateApplications")
      .addItem("Application schema health", "ekSchemaHealthDialog")
      .addToUi();
  } catch (err) { /* not every execution context has a UI */ }
}

function ekSchemaHealthDialog() {
  try {
    var r = ekColumnReport_(ekTab_());
    SpreadsheetApp.getUi().alert("This project runs ApplicationSchema " + EKGURU_SCHEMA_VERSION +
      ".\n\nYour applications tab has " + r.present + " of " + r.expected + " columns." +
      (r.missing.length ? "\n\nMissing (run Migrate to add):\n" + r.missing.join(", ") : "\n\nNothing to add."));
  } catch (err) { /* swallow: a dialog must never break a write path */ }
}

/* ---------------------------------------------------------------------------
   VALIDATION — schema driven
   ---------------------------------------------------------------------------
   Every rule comes from EKGURU_APPLICATION_FIELDS, so the browser copy of the
   schema and the server cannot disagree about a limit. The server is the
   authority: the browser checks the same things only to save a round trip.
   -------------------------------------------------------------------------- */

function ekCleanText_(s) {
  /* Strip angle brackets (no markup reaches the sheet), collapse control
     characters, and neutralise formula injection: a cell starting with
     = + - @ is a formula in Google Sheets. */
  var v = String(s == null ? "" : s).replace(/[<>]/g, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, " ");
  v = v.replace(/\r\n/g, "\n").trim();
  if (/^[=+\-@]/.test(v)) v = "'" + v;
  return v;
}

function ekIsEmail_(s) {
  return /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(String(s || ""));
}

function ekIsUrl_(s) {
  return /^https:\/\/[^\s<>"']+$/.test(String(s || ""));
}

/* Availability. Accepts an array of {day, from, to}. Everything else about
   it is checked: known day, 24-hour HH:MM, end after start, no duplicate
   day, at most 7 entries. Returns the cleaned array or an error. */
function ekValidateAvailability_(raw) {
  if (raw == null) return { slots: [] };
  if (Object.prototype.toString.call(raw) !== "[object Array]") {
    return { error: "availability must be a list of days" };
  }
  if (raw.length > 7) return { error: "availability can have at most 7 days" };
  var seen = {};
  var out = [];
  for (var i = 0; i < raw.length; i++) {
    var d = raw[i] || {};
    var day = String(d.day || "").trim();
    var from = String(d.from || "").trim();
    var to = String(d.to || "").trim();
    if (EKGURU_DAYS.indexOf(day) === -1) return { error: "availability day is not valid: " + day };
    if (seen[day]) return { error: "availability has " + day + " twice" };
    seen[day] = 1;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(from) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(to)) {
      return { error: "availability times must be HH:MM (24 hour) on " + day };
    }
    if (to <= from) return { error: "the " + day + " finish time must be after the start time" };
    out.push({ day: day, from: from, to: to });
  }
  /* Monday-first, whatever order the browser sent them in. */
  out.sort(function (a, b) { return EKGURU_DAYS.indexOf(a.day) - EKGURU_DAYS.indexOf(b.day); });
  return { slots: out };
}

/* The human line the old site and the owner's eye both want:
   "Mon 19:00-21:00; Tue 09:00-11:00" — this feeds the pre-existing
   `availability` column so nothing that already reads it has to change. */
/* The slots, whether they arrived as a live array (fresh validation) or as
   the stored JSON string (a row read back from the sheet). */
function ekSlotsOf_(v) {
  if (Object.prototype.toString.call(v) === "[object Array]") return v;
  if (typeof v === "string" && v) {
    try { var parsed = JSON.parse(v); return Object.prototype.toString.call(parsed) === "[object Array]" ? parsed : []; }
    catch (e) { return []; }
  }
  return [];
}

function ekAvailabilityText_(slots) {
  /* FIXED 13 Dec 2026. This used to be `(slots || []).map(...)`, which only
     survives null, undefined and a real array. ekValidateApplication_ stores
     values.availability_slots as a JSON STRING (its own comment says "Stored
     as ONE json string, not a live JS array"), so ekSelfTest crashed with
     "TypeError: (slots || []).map is not a function" at this line.

     The live submission path was never broken: ekBuildRow_ calls ekSlotsOf_()
     on the value before handing it over. Only the self test bypassed that.
     Normalising here makes the function total — array, JSON string, null and
     junk all behave — so no caller has to remember to unwrap. */
  var list = ekSlotsOf_(slots);
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var s = list[i];
    if (!s) continue;
    out.push(String(s.day == null ? "" : s.day) + " " + String(s.from == null ? "" : s.from) + "-" + String(s.to == null ? "" : s.to));
  }
  return out.join("; ");
}

/* The three legacy columns that a six-step client derives from chips and
   selects rather than typing: subject, languages, experience. Deriving them
   HERE as well as in the browser means an old client, a hand-made curl, or
   a page whose schema file failed to load still produces a complete row —
   and the "subject is needed" refusal only fires when the tutor really did
   not say what they teach. */
function ekDeriveLegacy_(fields) {
  var out = {};
  for (var k in fields) if (Object.prototype.hasOwnProperty.call(fields, k)) out[k] = fields[k];

  var subjects = Object.prototype.toString.call(out.subjects) === "[object Array]" ? out.subjects : [];
  if (!out.subject && subjects.length) {
    out.subject = subjects.join(", ").slice(0, 60);
  }
  var teach = Object.prototype.toString.call(out.teach_langs) === "[object Array]" ? out.teach_langs : [];
  if (!out.languages && (teach.length || out.hindi_level || out.english_level || out.other_langs)) {
    var bits = [];
    if (teach.length) bits.push(teach.join(", "));
    if (out.hindi_level) bits.push("Hindi: " + out.hindi_level);
    if (out.english_level) bits.push("English: " + out.english_level);
    if (out.other_langs) bits.push(out.other_langs);
    out.languages = bits.join(", ").slice(0, 120);
  }
  if (!out.experience && (out.years || Object.prototype.toString.call(out.levels) === "[object Array]")) {
    var exp = [];
    if (out.years) exp.push(out.years);
    var levels = Object.prototype.toString.call(out.levels) === "[object Array]" ? out.levels : [];
    if (levels.length) exp.push("Teaches: " + levels.join(", "));
    out.experience = exp.join(" \u00b7 ").slice(0, 300);
  }
  return out;
}

function ekValidateApplication_(fields, meta) {
  fields = ekDeriveLegacy_(fields || {});
  meta = meta || {};
  var errors = {};
  var values = {};
  var details = {};
  var known = {};
  /* Which client fields were ACTUALLY present in this payload. A resubmit
     that leaves an optional answer out must not blank the stored one, so the
     merge step needs to tell "the tutor cleared this" (present but empty)
     apart from "this request did not mention it" (absent). */
  var supplied = {};
  var suppliedAny = 0;
  /* A server-owned column name that a client sent is not "unknown" — it is
     RESERVED. Without this, the overflow rule below files the applicant's
     text in details_json under a reviewer-shaped key ("status", "approved",
     "review_notes"), which never moves the real cell but reads as if it did.
     Recorded (truncated, inert) under a `sent_` prefix instead, so nothing
     is silently binned and nothing can be mistaken for a verdict. */
  var reserved = {};
  var reservedNames = {};
  for (var rs = 0; rs < EKGURU_SERVER_ONLY.length; rs++) reservedNames[EKGURU_SERVER_ONLY[rs]] = 1;
  /* submission_id has no column of its own: it is bookkeeping that lives in
     details_json and is written by the server at the end of the write, on both
     the insert and the update path. If it were treated as a free-text answer,
     an applicant could choose the value the retry lookup matches on, and a
     later unrelated submission carrying the same value would be answered
     "already received" without being stored or acknowledged. Reserved here so
     the server's value always wins; the client's attempt is kept inertly under
     sent_submission_id. */
  reservedNames.submission_id = 1;

  for (var i = 0; i < EKGURU_APPLICATION_FIELDS.length; i++) {
    var f = EKGURU_APPLICATION_FIELDS[i];
    if (!f.src) continue;
    known[f.src] = 1;
    if (EKGURU_SERVER_ONLY.indexOf(f.col) !== -1) continue;   /* ignored, not trusted */

    var raw = fields[f.src];
    if (raw !== undefined) { supplied[f.src] = 1; suppliedAny++; }
    var isList = f.type === "list";
    var isJson = f.type === "json";

    if (isList) {
      if (raw == null || raw === "") { values[f.src] = []; continue; }
      if (Object.prototype.toString.call(raw) !== "[object Array]") {
        errors[f.src] = "must be a list";
        continue;
      }
      if (f.maxItems && raw.length > f.maxItems) { errors[f.src] = "has too many items"; continue; }
      var list = [];
      var tooLong = false;
      for (var j = 0; j < raw.length; j++) {
        var item = ekCleanText_(raw[j]);
        if (!item) continue;
        if (f.itemMax && item.length > f.itemMax) { tooLong = true; break; }
        if (list.indexOf(item) === -1) list.push(item);
      }
      if (tooLong) { errors[f.src] = "has an item that is too long"; continue; }
      values[f.src] = list;
      continue;
    }

    if (isJson) {
      if (raw == null || raw === "") { values[f.src] = ""; continue; }
      /* Accept both shapes: an already-serialised string (what a client
         sends), and a live object/array (what availability_slots is after
         validation). Everything is stored as a compact JSON string, because
         a Sheet cell in a dropdown column would otherwise keep
         "[object Object]". */
      var packed = "";
      if (typeof raw === "string") {
        try { packed = JSON.stringify(JSON.parse(raw)); }
        catch (e) { errors[f.src] = "is not valid JSON"; continue; }
      } else {
        try { packed = JSON.stringify(raw); } catch (e2) { packed = ""; }
      }
      if (!packed || packed === "null") { errors[f.src] = "is not valid JSON"; continue; }
      if (f.max && packed.length > f.max) { errors[f.src] = "is too large"; continue; }
      values[f.src] = packed;
      continue;
    }

    var s = ekCleanText_(raw);
    if (!s) {
      if (f.required) { errors[f.src] = "is needed"; continue; }
      values[f.src] = "";
      continue;
    }
    if (f.max && s.length > f.max) { errors[f.src] = "is too long (max " + f.max + " characters)"; continue; }

    if (f.type === "email") {
      if (!ekIsEmail_(s)) { errors[f.src] = "does not look like an email address"; continue; }
      s = s.toLowerCase();
    } else if (f.type === "url") {
      if (!ekIsUrl_(s)) { errors[f.src] = "must start with https://"; continue; }
    } else if (f.type === "int") {
      var n = Number(s);
      if (!isFinite(n) || Math.round(n) !== n) { errors[f.src] = "must be a whole number"; continue; }
      if (f.min != null && n < f.min) { errors[f.src] = "must be at least " + f.min; continue; }
      if (f.max != null && n > f.max) { errors[f.src] = "must be at most " + f.max; continue; }
      s = String(n);
    } else if (f.type === "phone") {
      /* Accept the shapes people actually type: +91 98765 43210, 09876543210,
         (91) 98765-43210, +44 7700 900123. A leading "+" means the country
         code is explicit and is KEPT. Without a "+" the digits are kept as
         typed (an Indian 10-digit number stays 10 digits); we never invent a
         country code, because guessing one is how a number silently becomes
         wrong. */
      /* ekCleanText_ prefixes "= + - @" with an apostrophe to defuse formula
         injection. For a number that would corrupt a legitimate leading "+"
         into "'+91…", so undo exactly that one case here — the value that
         follows is digits only, which cannot be a formula. */
      var raw = String(fields[f.src] == null ? "" : fields[f.src]).trim();
      var plus = /^\+/.test(raw) || /^'\+/.test(s);
      var digits = s.replace(/[^0-9]/g, "");
      if (digits.length < 7 || digits.length > 15) {
        errors[f.src] = "should be 7 to 15 digits, including the country code";
        continue;
      }
      s = (plus ? "+" : "") + digits;
    } else if (f.type === "enum") {
      var want = ekNormDash(s).toLowerCase();
      var hit = "";
      for (var k = 0; k < (f.values || []).length; k++) {
        if (ekNormDash(f.values[k]).toLowerCase() === want) { hit = f.values[k]; break; }
      }
      if (!hit) { errors[f.src] = "is not one of the allowed options"; continue; }
      s = hit;
    }
    values[f.src] = s;
  }

  /* ---- availability (has its own column and a legacy text twin) ---- */
  var av = ekValidateAvailability_(fields.availability_slots);
  if (av.error) errors["availability_slots"] = av.error;
  /* Stored as ONE json string, not a live JS array: availability_json is a
     dropdown-typed column in the sheet, and a live array would be saved as
     "[object Object]" — which is unreadable for the owner and unparseable
     for the site. The array itself is still returned to the caller in
     values.availability_slots, which is what the row builder and the
     legacy `availability` text are built from. */
  values.availability_slots = JSON.stringify(av.slots || []);

  /* ---- server-only keys a client might try to send ----
     A name in EKGURU_SERVER_ONLY is never a free-text answer, whether or not
     the schema also gives it a client `src` (status/reference have none, so
     `known` alone would miss them). Diverted here, recorded under sent_. */
  var ignored = [];
  for (var key in fields) {
    if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
    if (known[key]) { if (reservedNames[key]) reserved[key] = 1; continue; }
    if (reservedNames[key]) { reserved[key] = 1; continue; }   /* a column we own, not a free-text answer */
    ignored.push(key);
  }

  /* ---- unknown keys land in details_json, never in the bin ---- */
  var detailSource = fields.details;
  if (detailSource && typeof detailSource === "object") {
    for (var dk in detailSource) {
      if (!Object.prototype.hasOwnProperty.call(detailSource, dk)) continue;
      if (known[dk]) { if (reservedNames[dk]) reserved[dk] = 1; continue; }
      if (reservedNames[dk]) { reserved[dk] = 1; continue; }
      ignored.push(dk);
    }
  }
  var used = 0;
  for (var u = 0; u < ignored.length; u++) {
    var name = String(ignored[u]);
    if (name === "details") continue;
    var val = fields[name];
    if (detailSource && typeof detailSource === "object" && detailSource[name] !== undefined) {
      val = detailSource[name];
    }
    var dv = typeof val === "string" ? ekCleanText_(val) : String(val == null ? "" : val);
    if (!dv) continue;
    if (used >= EKGURU_DETAILS_MAX_KEYS) break;
    details[name.slice(0, 40)] = dv.slice(0, EKGURU_DETAILS_MAX_VALUE);
    used++;
  }
  /* Reserved names are recorded, never honoured: "sent_review_notes" cannot
     be mistaken for the reviewer's own note. */
  for (var rk in reserved) {
    if (!Object.prototype.hasOwnProperty.call(reserved, rk)) continue;
    var rv = ekCleanText_(String(fields[rk] == null ? "" : fields[rk]));
    if (!rv) continue;
    if (used >= EKGURU_DETAILS_MAX_KEYS) break;
    details[("sent_" + rk).slice(0, 40)] = rv.slice(0, EKGURU_DETAILS_MAX_VALUE);
    used++;
  }
  values.details = Object.keys(details).length ? details : null;

  /* ---- consent: the server's own copy of the truth ---- */
  if (meta.consent !== true) errors.consent = "is needed so we can reply to you";
  if (meta.consent_privacy !== true) errors.consent_privacy = "is needed before we store your details";

  var keys = Object.keys(errors);
  if (keys.length) {
    var first = keys[0];
    return {
      error: first.replace(/_json$/, "").replace(/_/g, " ") + " " + errors[first],
      fields: errors
    };
  }
  values.__supplied = supplied;
  values.__suppliedAny = suppliedAny;
  return { values: values };
}

/* ---------------------------------------------------------------------------
   ROW BUILDING
   ---------------------------------------------------------------------------
   The row is built from the SCHEMA, position by position, using the header
   map of the live tab. A schema column that the payload has no value for is
   written as "" — the sheet stays rectangular and an admin reading row 400
   sees the same columns as row 2.
   -------------------------------------------------------------------------- */

function ekBool_(v) { return v === true || String(v).toLowerCase() === "true" || String(v) === "1" ? "yes" : "no"; }

function ekBuildRow_(map, values, meta) {
  var now = ekNow_();
  var row = [];
  var width = 0;
  for (var c in map) { if (map[c] + 1 > width) width = map[c] + 1; }

  for (var i = 0; i < width; i++) row.push("");

  function put(col, v) {
    var at = map[col];
    if (at === undefined) return;
    row[at] = v;
  }

  /* --- what the client sent, by column --- */
  for (var k = 0; k < EKGURU_APPLICATION_FIELDS.length; k++) {
    var f = EKGURU_APPLICATION_FIELDS[k];
    if (!f.src) continue;
    if (EKGURU_SERVER_ONLY.indexOf(f.col) !== -1) continue;
    var v = values[f.src];
    if (v === undefined) continue;
    if (f.type === "list") {
      put(f.col, v.length ? JSON.stringify(v) : "");
    } else if (f.type === "json") {
      put(f.col, v || "");
    } else if (f.type === "int") {
      put(f.col, v === "" ? "" : Number(v));
    } else {
      put(f.col, v == null ? "" : v);
    }
  }

  /* --- derived: the legacy human-readable twins --- */
  var slots = ekSlotsOf_(values.availability_slots);
  var avText = ekAvailabilityText_(slots);
  if (!values.availability && avText) {
    var tz = values.timezone || "";
    put("availability", (avText + (tz ? " | " + tz : "")).slice(0, 400));
  }
  /* "absent OR empty", not `== null`: validation sets "" for a payload that
     did not mention availability_meta, so an `== null` test could never fire
     and a non-browser client got a filled availability_json next to an empty
     availability_meta. A client-supplied value is still respected. */
  if (values.availability_meta == null || values.availability_meta === "") {
    put("availability_meta", slots.length ? JSON.stringify({
      days: slots.length,
      slots: slots.length,
      timezone: values.timezone || "",
      format: "weekly-hours"
    }) : "");
  }
  if (!values.currency) put("currency", "USD");
  if (!values.duration) put("duration", "50 min");
  if (!values.source) put("source", "join.html");

  /* --- system + consent --- */
  put("timestamp", now);
  put("created_at", now);
  put("updated_at", now);
  put("schema_version", EKGURU_SCHEMA_VERSION);
  put("status", ekInitialStatus());
  put("approved", "");
  put("consent_privacy", meta.consent_privacy === true ? "yes" : "no");
  put("consent_terms", meta.consent === true ? "yes" : "no");
  put("declaration", "true and mine");
  put("consent_at", now);
  put("email_status", "");
  put("details_json", values.details ? JSON.stringify(values.details) : "");

  return row;
}

/* A reference that is not already in the tab. 6 characters from a 31-letter
   alphabet (no 0/O/1/I/L) so a person can read it down the phone. */
function ekNewRef_(tab, map) {
  var chars = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  var at = map.reference;
  var existing = null;
  if (at !== undefined && tab.getLastRow() > 1) {
    existing = {};
    var col = tab.getRange(2, at + 1, tab.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < col.length; i++) {
      var r = String(col[i][0] || "").trim().toUpperCase();
      if (r) existing[r] = 1;
    }
  }
  for (var attempt = 0; attempt < 12; attempt++) {
    var s = "";
    for (var c = 0; c < 6; c++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    var ref = "EG-" + s;
    if (!existing || !existing[ref]) return ref;
  }
  /* Astronomically unlikely; still never silently reuse one. */
  return "EG-" + String(new Date().getTime()).slice(-6);
}

function ekRowToObject_(map, row) {
  var out = {};
  for (var col in map) {
    out[col] = row[map[col]] === undefined ? "" : row[map[col]];
  }
  return out;
}

/* Find a row by reference. Returns {index, row, obj} (index is 1-based sheet
   row) or null. One column read to find it, one short read for the row. */
function ekFindByRef_(tab, map, reference) {
  var at = map.reference;
  if (at === undefined) return null;
  var want = String(reference || "").trim().toUpperCase();
  if (!want) return null;
  var last = tab.getLastRow();
  if (last < 2) return null;
  var col = tab.getRange(2, at + 1, last - 1, 1).getValues();
  for (var i = 0; i < col.length; i++) {
    if (String(col[i][0] || "").trim().toUpperCase() === want) {
      var rowIndex = i + 2;
      var width = tab.getLastColumn();
      var row = tab.getRange(rowIndex, 1, 1, width).getValues()[0];
      return { index: rowIndex, row: row, obj: ekRowToObject_(map, row) };
    }
  }
  return null;
}

/* ---------------------------------------------------------------------------
   SUBMIT
   ---------------------------------------------------------------------------
   One application, one row. Three cases:
     1. the same submission_id arrives twice (a retry after a timeout, a
        double tap) → the existing row is returned, nothing written;
     2. the same email arrives again within EK_DEDUPE_HOURS → the row is
        UPDATED in place: the applicant keeps their reference, and the
        owner's decisions (status, approved, review columns) are preserved;
     3. anything else → a new row.
   The whole thing runs under the script lock, because two applicants
   submitting in the same second must not both pass the duplicate scan.
   -------------------------------------------------------------------------- */
function ekSubmitApplication_(body) {
  var fields = body.fields || {};
  var meta = {
    consent: body.consent === true,
    consent_privacy: body.consent_privacy === true || body.consent === true
  };
  var check = ekValidateApplication_(fields, meta);
  if (check.error) {
    return ekJson_({ ok: false, error: check.error, fields: check.fields || {} });
  }
  var values = check.values;
  var submissionId = String(body.submission_id || "").slice(0, 60).replace(/[^A-Za-z0-9._-]/g, "");

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) {
    return ekJson_({ ok: false, error: "the form is very busy, please try again in a moment" });
  }
  try {
    var tab = ekTab_();
    var map = ekHeaderMap_(tab).map;

    /* --- 1. who is calling, decided on the server --- */
    /* Identity comes from the submitted answers, not from anything the client
       chose to call itself. The email is the applicant's own verified-format
       answer and is what every other path in this file already keys on, so it
       is the natural scope for a retry. `submission_id` is only an ATTEMPT
       token: it may say "this is the same attempt as before", it may never say
       "this is the same person as someone else". */
    var email = String(values.email || "").toLowerCase();
    var own = ekFindRecentByEmail_(tab, map, email);
    var scope = { row: own ? own.index : 0 };

    /* --- 2. the same submission, retried --- */
    if (submissionId) {
      var dup = ekFindSubmission_(tab, map, submissionId, scope);
      if (dup) {
        return ekJson_({ ok: true, reference: dup, duplicate: true, mail: "skipped" });
      }
    }

    /* --- 3. the same person, correcting their application --- */
    var prior = own;
    if (prior) {
      var kept = ekUpdateExisting_(tab, map, prior, values, submissionId);
      return ekJson_({ ok: true, reference: kept.reference, duplicate: true, updated: true, mail: "skipped" });
    }

    /* --- 4. a new application --- */
    var ref = ekNewRef_(tab, map);
    var row = ekBuildRow_(map, values, meta);
    if (map.reference !== undefined) row[map.reference] = ref;
    if (map.submission_id !== undefined && submissionId) row[map.submission_id] = submissionId;
    /* The retry key is server bookkeeping, not an answer. ekBuildRow_ has
       already serialised the free-text details cell, so fold the server's own
       value in here: without this the first submission stored no retry key at
       all, and a client-supplied value could stand in for it and decide what a
       later submission is matched against. Written last, so the server wins on
       both the insert path and the update path (ekUpdateExisting_). */
    if (map.details_json !== undefined) {
      var dj = {};
      var rawDj = row[map.details_json];
      if (rawDj) {
        try {
          var parsedDj = JSON.parse(String(rawDj));
          if (parsedDj && typeof parsedDj === "object") dj = parsedDj;
        } catch (e) { dj = {}; }
      }
      if (submissionId) dj.submission_id = submissionId;
      row[map.details_json] = Object.keys(dj).length ? JSON.stringify(dj) : "";
    }
    tab.appendRow(row);

    var mail = ekSendApplicationMail_(ref, "received", values);
    var answer = { ok: true, reference: ref, duplicate: false, mail: mail };
    if (mail !== "sent") answer.mail_note = "your application is saved; our acknowledgement email may be delayed";
    return ekJson_(answer);
  } finally {
    lock.releaseLock();
  }
}

/* Retry lookup — see ekSubmitApplication_ for how identity is scoped.
   ---------------------------------------------------------------------------
   The client's submission_id lives in details_json (no column of its own, so
   no schema churn for a value only used for retry detection).

   `scope` (v2.0.2) is the applicant's own row, resolved on the SERVER from the
   submitted email. Without it this scan searched every row in the tab, which
   let one applicant's id decide what another applicant's submission would be
   matched against: a value planted in row A made a later submission carrying
   the same value look like a retry of row A, so it was acknowledged as
   "already received" without being stored or emailed. Scoped to the caller's
   own row the same value can only ever match that caller's own submission,
   which is the only thing a retry key is entitled to mean.

   `scope.row` null  -> the email has no row of its own; nothing to match.
   `scope.row` set   -> search that one row.
   Used only for the row pick; the returned reference still names the row. */
function ekFindSubmission_(tab, map, submissionId, scope) {
  var last = tab.getLastRow();
  if (last < 2) return "";
  var dj = map.details_json, rf = map.reference;
  if (dj === undefined || rf === undefined) return "";
  /* Fail closed: without a caller-supplied scope the old tab-wide scan would
     come back, so refuse to match anything rather than match too much. */
  if (!scope || !scope.row) return "";
  var rows = tab.getRange(2, 1, last - 1, tab.getLastColumn()).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (i + 2 !== scope.row) continue;                 /* only the caller's own row */
    var raw = String(rows[i][dj] || "");
    if (raw.indexOf(submissionId) === -1) continue;
    var parsed = null;
    try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
    if (parsed && String(parsed.submission_id || "") === submissionId) {
      return String(rows[i][rf] || "");
    }
  }
  return "";
}

function ekFindRecentByEmail_(tab, map, email) {
  var last = tab.getLastRow();
  if (last < 2 || !email) return null;
  var em = map.email, ts = map.timestamp, rf = map.reference;
  if (em === undefined || ts === undefined) return null;
  var rows = tab.getRange(2, 1, last - 1, tab.getLastColumn()).getValues();
  var cutoff = new Date().getTime() - EK_DEDUPE_HOURS * 3600 * 1000;
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][em] || "").trim().toLowerCase() !== email) continue;
    var when = new Date(rows[i][ts]).getTime();
    /* An unreadable timestamp must not turn into "infinitely recent". */
    if (!isFinite(when) || when < cutoff) continue;
    var status = String(rows[i][map.status] || "").toLowerCase();
    if (status === "superseded") continue;
    return { index: i + 2, row: rows[i], obj: ekRowToObject_(map, rows[i]), reference: String(rows[i][rf] || "") };
  }
  return null;
}

/* Write the new answers over the old ones, keeping every decision a human
   has made. Returns {reference}. */
function ekUpdateExisting_(tab, map, prior, values, submissionId) {
  var meta = { consent: true, consent_privacy: true };
  var fresh = ekBuildRow_(map, values, meta);
  var keep = ["reference", "status", "approved", "review_notes", "rejection_reason",
              "reviewed_by", "reviewed_at", "previous_status", "email_status",
              "email_sent_at", "created_at", "timestamp"];
  var index = prior.index;
  var width = tab.getLastColumn();
  for (var i = 0; i < keep.length; i++) {
    var at = map[keep[i]];
    if (at === undefined) continue;
    fresh[at] = prior.row[at];
  }

  /* ---- MERGE, do not overwrite -------------------------------------------
     ekBuildRow_ writes "" for every schema column the payload did not carry.
     Written over an existing row that silently ERASES answers the applicant
     gave last time but left out this time (headline, certs, photo_link,
     linkedin…). So for every client field the request did not mention, the
     stored value is kept.

     "Mentioned but empty" is treated as a deliberate clear and DOES blank the
     cell, because that is what a tutor emptying a box means. Absent means
     "not asked again", which is not the same thing.

     Server-computed columns (the derived legacy twins, availability text,
     schema_version, defaults) are left as ekBuildRow_ produced them: they are
     recomputed from the merged answers and are never a source of truth on
     their own.
     -------------------------------------------------------------------- */
  var supplied = values.__supplied || {};
  for (var fi = 0; fi < EKGURU_APPLICATION_FIELDS.length; fi++) {
    var fdef = EKGURU_APPLICATION_FIELDS[fi];
    if (!fdef.src) continue;
    if (EKGURU_SERVER_ONLY.indexOf(fdef.col) !== -1) continue;
    if (supplied[fdef.src]) continue;                 /* the tutor answered it now */
    var colAt = map[fdef.col];
    if (colAt === undefined) continue;
    var was = prior.row[colAt];
    if (was === undefined || was === null || was === "") continue;
    fresh[colAt] = was;
  }
  /* details_json merges the same way: old keys survive unless overwritten. */
  var mergedDetails = {};
  if (map.details_json !== undefined) {
    try {
      var oldRaw = prior.row[map.details_json];
      var oldObj = oldRaw ? JSON.parse(String(oldRaw)) : null;
      if (oldObj && typeof oldObj === "object") {
        for (var ok in oldObj) if (Object.prototype.hasOwnProperty.call(oldObj, ok)) mergedDetails[ok] = oldObj[ok];
      }
    } catch (e) { /* an unparseable cell must never block a resubmit */ }
  }

  var now = ekNow_();
  if (map.updated_at !== undefined) fresh[map.updated_at] = now;
  if (map.details_json !== undefined) {
    var details = values.details || {};
    for (var dk in mergedDetails) if (Object.prototype.hasOwnProperty.call(mergedDetails, dk)) {
      if (details[dk] === undefined) details[dk] = mergedDetails[dk];
    }
    if (submissionId) details.submission_id = submissionId;
    fresh[map.details_json] = Object.keys(details).length ? JSON.stringify(details) : "";
  }
  /* A tutor who corrects their application after being asked for changes is
     ready to be looked at again. Their status only moves forward from
     needs_information — it never resets an approval. */
  var status = String(prior.row[map.status] || "").toLowerCase();
  if (status === "needs_information" && map.status !== undefined) {
    fresh[map.status] = "under_review";
    if (map.previous_status !== undefined) fresh[map.previous_status] = status;
  }
  tab.getRange(index, 1, 1, width).setValues([fresh]);
  return { reference: prior.reference };
}

/* ---------------------------------------------------------------------------
   EMAIL
   ---------------------------------------------------------------------------
   Four transitions, four templates. Rules that are enforced here, not by
   convention:
     · a submission only ever triggers "received" — never "approved";
     · "rejected" is only ever sent from ekSetStatus_ AFTER a human supplied
       a reason, and the reason is the one on the row;
     · each transition is sent at most once per reference: the row records
       email_status as "<transition>:sent <stamp>" / "<transition>:failed <why>"
       and a repeat of the same transition is a no-op;
     · a quota or transport failure is recorded on the row and NEVER fails
       the submission — the application is already saved.
   -------------------------------------------------------------------------- */

function ekMailSent_(to, subject, html, text, replyTo) {
  var name = ekFromName_();
  /* FIXED 13 Dec 2026. GmailApp was called with NO try/catch, so any throw
     skipped the MailApp fallback entirely and surfaced as "failed".
     Unified.gs gmailSend_ has always wrapped both legs; this is now the same
     shape, so an unavailable transport degrades instead of aborting.

     This alone does NOT fix the live booking failures: the bookings tab
     records "no permission to call MailApp.sendEmail", i.e. neither mail
     scope was authorised. The manifest + a fresh re-authorisation is what
     repairs those. This just stops one leg masking the other. */
  if (typeof GmailApp !== "undefined" && GmailApp.sendEmail) {
    try {
      var opts = { htmlBody: html, name: name };
      if (replyTo) opts.replyTo = replyTo;
      GmailApp.sendEmail(to, subject, text, opts);
      return;
    } catch (e1) { /* fall through to MailApp */ }
  }
  if (typeof MailApp !== "undefined" && MailApp.sendEmail) {
    MailApp.sendEmail({ to: to, subject: subject, body: text, htmlBody: html, name: name });
    return;
  }
  /* Both transports are gone. Record it in the sheet before throwing, so the
     failure is visible in error_log and not only in an execution log. */
  try { ekLogMailFailure_("", to, new Error("neither GmailApp nor MailApp is available")); } catch (e) {}
  throw new Error("no mail service");
}

/* ---------------------------------------------------------------------------
   MAIL SELF TEST — added 13 Dec 2026.
   ---------------------------------------------------------------------------
   ekSelfTest() proves the sheet and the schema, but it never touches mail,
   so it passed happily while "Required permissions: .../script.send_mail"
   was still being written into the bookings tab. This function does ONE
   thing: it sends a real mail to the owner inbox through ekMailSent_ and
   reports which transport answered.

   Run it from the editor after any manifest or re-authorisation change.

     returns { ok:true,  transport:"gmail"|"mailapp" }   -> mail works
     throws                                              -> mail is still
                                                            blocked, and the
                                                            error names the
                                                            missing scope

   It writes nothing to any sheet and touches no visitor data. The recipient
   is ekOwnerInbox_(), i.e. your own address, so it cannot reach a student. */
function ekMailSelfTest() {
  var to = ekOwnerInbox_();
  var when = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss");
  var subject = "EkGuru mail self test — " + when + " IST";
  var html = "<p>If you are reading this, application and booking mail can " +
    "send as <b>" + ekEscape_(ekFromName_()) + "</b>.</p>" +
    "<p>Time: " + ekEscape_(when) + " IST</p>";
  var text = "If you are reading this, application and booking mail can send.\n" + when + " IST";

  var transport = "unknown";
  var originalGmail = (typeof GmailApp !== "undefined" && GmailApp.sendEmail) ? GmailApp.sendEmail : null;
  var originalMail = (typeof MailApp !== "undefined" && MailApp.sendEmail) ? MailApp.sendEmail : null;
  /* Wrap both transports so ekMailSent_ can tell us WHICH one answered.
     Restored in the finally block, whatever happens. */
  try {
    if (originalGmail) {
      GmailApp.sendEmail = function () {
        try { originalGmail.apply(GmailApp, arguments); transport = "gmail"; }
        catch (e) { throw e; }
      };
    }
    if (originalMail) {
      MailApp.sendEmail = function () {
        originalMail.apply(MailApp, arguments);
        if (transport === "unknown") transport = "mailapp";
      };
    }
    ekMailSent_(to, subject, html, text, to);
  } finally {
    if (originalGmail) GmailApp.sendEmail = originalGmail;
    if (originalMail) MailApp.sendEmail = originalMail;
  }

  var result = { ok: true, transport: transport, to: to, when: when + " IST" };
  Logger.log("MAIL SELF TEST OK — sent to %s via %s at %s IST", to, transport, when);
  Logger.log("Check the inbox for: %s", subject);
  return result;
}

function ekEscape_(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/* One responsive template shell, so all four mails look like EkGuru and a
   plain-text version always exists. Inline CSS only: Gmail strips <style>. */
function ekEmailShell_(heading, bodyHtml, footNote) {
  return '<div style="margin:0;padding:0;background:#f6f6fb">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f6fb;padding:24px 12px">' +
    '<tr><td align="center">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ' +
    'style="max-width:560px;background:#ffffff;border:1px solid #e8e9f3;border-radius:14px;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif">' +
    '<tr><td style="padding:22px 24px 6px;font-size:15px;font-weight:700;color:#5b3df5">EkGuru</td></tr>' +
    '<tr><td style="padding:0 24px 8px;font-size:20px;font-weight:700;color:#111827;line-height:1.3">' + ekEscape_(heading) + '</td></tr>' +
    '<tr><td style="padding:0 24px 22px;font-size:15px;line-height:1.65;color:#374151">' + bodyHtml + '</td></tr>' +
    '<tr><td style="padding:14px 24px 22px;border-top:1px solid #eef0f6;font-size:12px;line-height:1.6;color:#6b7280">' +
    footNote + '<br>EkGuru · One Student. One Goal. One Guru.<br>' +
    '<a href="' + ekEscape_(ekSiteUrl_()) + '" style="color:#5b3df5">' + ekEscape_(ekSiteUrl_()) + '</a>' +
    '</td></tr></table></td></tr></table></div>';
}

function ekPara_(t) { return '<p style="margin:0 0 12px">' + t + '</p>'; }

function ekTemplate_(kind, ref, f) {
  var name = ekEscape_(f.name || "there");
  var site = ekEscape_(ekSiteUrl_());
  var refLine = '<p style="margin:0 0 12px;font-size:13px;color:#6b7280">Reference ' +
    '<b style="color:#111827;letter-spacing:.5px">' + ekEscape_(ref) + '</b></p>';

  if (kind === "received") {
    var html =
      ekPara_("Hello " + name + ",") +
      ekPara_("Thank you — your tutor application has reached us and is saved.") +
      refLine +
      ekPara_("<b>A person reads every application.</b> Nothing you sent is public yet, and it will not be " +
        "published until we have reviewed it and agreed your profile with you.") +
      ekPara_("What happens next: we usually reply within 3–5 working days. If we need a photo, a video or a " +
        "correction we will say so in that email and tell you exactly what to send.") +
      ekPara_("You can reply to this email at any time — please keep your reference in the subject line.") +
      ekPara_('<a href="' + site + '" style="color:#5b3df5">Visit EkGuru</a>');
    var text =
      "Hello " + (f.name || "there") + ",\n\n" +
      "Thank you — your tutor application has reached us and is saved.\n\n" +
      "Reference: " + ref + "\n\n" +
      "A person reads every application. Nothing you sent is public yet, and it will not be published " +
      "until we have reviewed it and agreed your profile with you.\n\n" +
      "What happens next: we usually reply within 3–5 working days. If we need a photo, a video or a " +
      "correction we will say so in that email and tell you exactly what to send.\n\n" +
      "You can reply to this email at any time — please keep your reference in the subject line.\n\n" +
      "EkGuru · " + ekSiteUrl_() + "\n";
    return { subject: "Your EkGuru tutor application is with us (" + ref + ")", html: html, text: text };
  }

  if (kind === "approved") {
    var htmlA =
      ekPara_("Hello " + name + ",") +
      ekPara_("<b>Good news — your EkGuru tutor application has been approved.</b>") +
      refLine +
      ekPara_("What happens next:") +
      '<ol style="margin:0 0 12px 20px;padding:0">' +
      "<li style=\"margin-bottom:6px\">We prepare your public profile from the details you sent.</li>" +
      "<li style=\"margin-bottom:6px\">We email you the finished profile to check <b>before</b> it goes live.</li>" +
      "<li>Once you confirm it, your profile appears on Find Tutors and you can receive lesson requests.</li>" +
      "</ol>" +
      ekPara_("Nothing is published until you have seen the profile and said yes to it.") +
      ekPara_("If any of your details have changed since you applied — price, availability, city — reply to this " +
        "email and we will update them before publishing.");
    var textA =
      "Hello " + (f.name || "there") + ",\n\n" +
      "Good news — your EkGuru tutor application has been approved.\n\n" +
      "Reference: " + ref + "\n\n" +
      "What happens next:\n" +
      "1. We prepare your public profile from the details you sent.\n" +
      "2. We email you the finished profile to check BEFORE it goes live.\n" +
      "3. Once you confirm it, your profile appears on Find Tutors and you can receive lesson requests.\n\n" +
      "Nothing is published until you have seen the profile and said yes to it.\n\n" +
      "If any of your details have changed since you applied — price, availability, city — reply to this " +
      "email and we will update them before publishing.\n\n" +
      "EkGuru · " + ekSiteUrl_() + "\n";
    return { subject: "Your EkGuru tutor application is approved (" + ref + ")", html: htmlA, text: textA };
  }

  if (kind === "rejected") {
    var reason = String(f.rejection_reason || "").trim();
    var reasonHtml = reason
      ? '<div style="margin:0 0 14px;padding:12px 14px;background:#faf7ff;border-left:3px solid #5b3df5;' +
        'font-size:14px;color:#374151">' + ekEscape_(reason).replace(/\n/g, "<br>") + "</div>"
      : "";
    var htmlR =
      ekPara_("Hello " + name + ",") +
      ekPara_("Thank you for applying to teach Hindi with EkGuru, and for the time you put into the form.") +
      refLine +
      ekPara_("After reading your application we are not able to take it forward at the moment.") +
      (reasonHtml ? ekPara_("<b>This is why:</b>") + reasonHtml
                  : ekPara_("<b>This is why:</b> we could not confirm enough of the details we need to " +
                            "publish a tutor profile responsibly.")) +
      ekPara_("If that is something you can change, you are very welcome to apply again once you have it — " +
        "you can use the same form, and you do not need to mention this email.") +
      ekPara_("If you think we have got something wrong, reply to this email and tell us — a person will read it.");
    var textR =
      "Hello " + (f.name || "there") + ",\n\n" +
      "Thank you for applying to teach Hindi with EkGuru, and for the time you put into the form.\n\n" +
      "Reference: " + ref + "\n\n" +
      "After reading your application we are not able to take it forward at the moment.\n\n" +
      "This is why:\n" + (reason || "we could not confirm enough of the details we need to publish a tutor " +
        "profile responsibly.") + "\n\n" +
      "If that is something you can change, you are very welcome to apply again once you have it — you can " +
      "use the same form, and you do not need to mention this email.\n\n" +
      "If you think we have got something wrong, reply to this email and tell us — a person will read it.\n\n" +
      "EkGuru · " + ekSiteUrl_() + "\n";
    return { subject: "About your EkGuru tutor application (" + ref + ")", html: htmlR, text: textR };
  }

  if (kind === "needs_information") {
    var ask = String(f.review_notes || "").trim();
    var askHtml = ask
      ? '<div style="margin:0 0 14px;padding:12px 14px;background:#fffdf3;border-left:3px solid #b45309;' +
        'font-size:14px;color:#374151">' + ekEscape_(ask).replace(/\n/g, "<br>") + "</div>"
      : "";
    var htmlN =
      ekPara_("Hello " + name + ",") +
      ekPara_("We have started reading your application and we need a little more information " +
        "before we can finish it.") +
      refLine +
      (askHtml ? ekPara_("<b>What we need:</b>") + askHtml
               : ekPara_("<b>What we need:</b> a little more detail about your teaching experience " +
                         "and your weekly availability.")) +
      ekPara_("You do not need to fill the whole form in again. Reply to this email with the missing " +
        "details, or open the form and send it once more with the corrections — we will match it to your " +
        "reference.") +
      ekPara_("Your application stays saved and nothing is published while we wait.");
    var textN =
      "Hello " + (f.name || "there") + ",\n\n" +
      "We have started reading your application and we need a little more information before we can " +
      "finish it.\n\n" +
      "Reference: " + ref + "\n\n" +
      "What we need:\n" + (ask || "a little more detail about your teaching experience and your weekly " +
        "availability.") + "\n\n" +
      "You do not need to fill the whole form in again. Reply to this email with the missing details, or " +
      "open the form and send it once more with the corrections — we will match it to your reference.\n\n" +
      "Your application stays saved and nothing is published while we wait.\n\n" +
      "EkGuru · " + ekSiteUrl_() + "\n";
    return { subject: "We need a little more information (" + ref + ")", html: htmlN, text: textN };
  }

  return null;
}

/* Send one notification for one application. `extra` carries the review
   reason/notes for the transitions that use them. Best effort: the return
   value is "sent", "skipped", "failed" or "off" and never throws. */
function ekSendApplicationMail_(ref, kind, f, extra) {
  if (!ekMailEnabled_()) return "off";
  var to = String((f && f.email) || "").trim();
  if (!ekIsEmail_(to)) return "skipped";
  var merged = {};
  for (var k in f) if (Object.prototype.hasOwnProperty.call(f, k)) merged[k] = f[k];
  extra = extra || {};
  for (var e in extra) if (Object.prototype.hasOwnProperty.call(extra, e)) merged[e] = extra[e];

  var tpl = ekTemplate_(kind, ref, merged);
  if (!tpl) return "skipped";
  try {
    ekMailSent_(to, tpl.subject, tpl.html, tpl.text, ekOwnerInbox_());
    ekNoteEmail_(ref, kind, "sent", "");
    return "sent";
  } catch (err) {
    /* Quota exceeded is the usual cause. Log the fact, not the address. */
    ekNoteEmail_(ref, kind, "failed", String(err && err.message ? err.message : "error").slice(0, 80));
    return "failed";
  }
}

/* Write the delivery outcome onto the row, and use it as the duplicate guard:
   if the row already says "<kind>:sent", the caller must not send it again. */
function ekNoteEmail_(ref, kind, outcome, why) {
  try {
    var tab = ekTab_();
    var map = ekHeaderMap_(tab).map;
    var found = ekFindByRef_(tab, map, ref);
    if (!found) return;
    var stamp = ekStamp_(ekNow_());
    var line = kind + ":" + outcome + " " + stamp + (why ? " (" + why + ")" : "");
    if (map.email_status !== undefined) {
      tab.getRange(found.index, map.email_status + 1, 1, 1).setValue(line.slice(0, 300));
    }
    if (outcome === "sent" && map.email_sent_at !== undefined) {
      tab.getRange(found.index, map.email_sent_at + 1, 1, 1).setValue(ekNow_());
    }
  } catch (err) { /* a note must never break a send */ }
}

function ekAlreadyMailed_(rowObj, kind) {
  return String(rowObj.email_status || "").indexOf(kind + ":sent") === 0;
}

/* ---------------------------------------------------------------------------
   ADMIN — status changes
   ---------------------------------------------------------------------------
   Called only from an owner-held token. Every change records who, when, from
   what, to what, and why; then triggers that transition's email exactly once.
   -------------------------------------------------------------------------- */

function ekSetStatus_(reference, toStatus, opts) {
  opts = opts || {};
  var admin = String(opts.admin || "").slice(0, 120) || "owner";
  var reason = String(opts.reason || "").slice(0, 1000);
  var note = String(opts.note || "").slice(0, 2000);
  var to = String(toStatus || "").toLowerCase().trim();

  if (EKGURU_STATUSES.indexOf(to) === -1) {
    return { ok: false, error: "unknown status" };
  }
  /* A rejection without a reason would produce the exact email the brief
     forbids: a rejection that does not say why. Refuse it here, where the
     admin sees the message, rather than send something hollow. */
  if (to === "rejected" && !reason) {
    return { ok: false, error: "a rejection needs a reason — it is the reason the applicant is emailed" };
  }
  if (to === "needs_information" && !note) {
    return { ok: false, error: "say what is missing, so the email can ask for it" };
  }

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: "busy, try again" };
  try {
    var tab = ekTab_();
    var map = ekHeaderMap_(tab).map;
    var found = ekFindByRef_(tab, map, reference);
    if (!found) return { ok: false, error: "no application with that reference" };

    var from = String(found.obj.status || "pending").toLowerCase();
    if (from === to) {
      /* --- retry of a transition email that failed -------------------------
         A status change is emailed exactly once. If that send failed (quota,
         transport), the row says "<transition>:failed …" and the owner is
         left with an approved applicant who was never told. `retry_mail`
         re-attempts ONLY that missing email: the status does not move, and a
         transition that already shows ":sent" is never emailed again.

         Deliberately opt-in (retry_mail: true) rather than automatic on every
         repeat call, so a stray double-click cannot send anything. */
      var retryKind = ekMailFor(to);
      var answer = { ok: true, unchanged: true, status: to, mail: "skipped" };
      if (opts.retry_mail === true && retryKind) {
        if (ekAlreadyMailed_(found.obj, retryKind)) {
          answer.mail = "already sent";
          answer.already_sent = true;
          return answer;
        }
        var who = {
          name: found.obj.name, email: found.obj.email,
          rejection_reason: found.obj.rejection_reason, review_notes: found.obj.review_notes
        };
        answer.mail = ekSendApplicationMail_(reference, retryKind, who, {});
        answer.retried = true;
        return answer;
      }
      return answer;
    }
    if (!ekCanMove(from, to)) {
      return { ok: false, error: "cannot move an application from " + from + " to " + to };
    }

    var now = ekNow_();
    function put(col, v) {
      if (map[col] !== undefined) tab.getRange(found.index, map[col] + 1, 1, 1).setValue(v);
    }
    put("status", to);
    put("previous_status", from);
    put("reviewed_by", admin);
    put("reviewed_at", now);
    put("updated_at", now);
    put("approved", to === "approved" ? "yes" : "");
    if (to === "rejected") put("rejection_reason", reason);
    if (note) put("review_notes", note);

    /* Re-read so the email carries the stored reason, not a local variable. */
    var after = ekFindByRef_(tab, map, reference);
    var obj = after ? after.obj : found.obj;
    var kind = ekMailFor(to);
    var mail = "skipped";
    if (kind && !ekAlreadyMailed_(obj, kind)) {
      var who = {
        name: obj.name, email: obj.email,
        rejection_reason: obj.rejection_reason, review_notes: obj.review_notes
      };
      mail = ekSendApplicationMail_(reference, kind, who, {});
    }
    return { ok: true, reference: String(obj.reference || reference), from: from, to: to,
             mail: mail, reviewed_by: admin, at: ekIso_(now) };
  } finally {
    lock.releaseLock();
  }
}

function ekAdminUpdate_(body) {
  var token = String(body.token || "");
  var want = ekAdminToken_();
  if (!want) {
    return ekJson_({ ok: false, error: "admin actions are switched off: set the EK_ADMIN_TOKEN script property" });
  }
  if (!token || token !== want) {
    return ekJson_({ ok: false, error: "not authorised" });
  }
  var out = ekSetStatus_(String(body.reference || ""), String(body.status || ""), {
    admin: ekProp_("EK_ADMIN_NAME", "owner"),
    reason: body.reason,
    note: body.note,
    retry_mail: body.retry_mail === true
  });
  return ekJson_(out);
}

/* ---------------------------------------------------------------------------
   APPLICANT STATUS LOOKUP
   ---------------------------------------------------------------------------
   Reference + the email that applied. Both must match (case-insensitive on
   the address). The answer carries the status and when it was last touched —
   never the row, never the reviewer's private notes, never the rejection
   text (that is in the email, which is the place for it).
   -------------------------------------------------------------------------- */
function ekStatusLookup_(body) {
  var ref = String(body.reference || "").trim();
  var email = String(body.email || "").trim().toLowerCase();
  if (!ref || !ekIsEmail_(email)) return ekJson_({ ok: false, error: "reference and email are both needed" });

  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return ekJson_({ ok: false, error: "busy, try again" });
  try {
    var tab = ekTab_();
    var map = ekHeaderRead_(tab).map;
    var found = ekFindByRef_(tab, map, ref);
    /* Same answer for "no such reference" and "wrong email", so the endpoint
       cannot be used to test whether a reference exists. */
    if (!found || String(found.obj.email || "").trim().toLowerCase() !== email) {
      return ekJson_({ ok: false, error: "no application matches that reference and email" });
    }
    var status = String(found.obj.status || "").toLowerCase();
    return ekJson_({
      ok: true,
      reference: String(found.obj.reference || ref),
      status: status,
      updated_at: String(found.obj.updated_at || found.obj.timestamp || ""),
      next: status === "approved" ? "we will email your profile before it goes live"
          : status === "rejected" ? "see the email we sent about this application"
          : status === "needs_information" ? "check your inbox — we asked for a detail"
          : "a person is reading it"
    });
  } finally {
    lock.releaseLock();
  }
}

/* ---------------------------------------------------------------------------
   ROUTER SEAMS
   ---------------------------------------------------------------------------
   These two functions are what Unified.gs / Intake.gs call. Returning null
   means "not mine, carry on with the old behaviour".
   -------------------------------------------------------------------------- */

function ekApplicationAction_(body) {
  if (!body) return null;
  var action = String(body.action || "");
  if (action === "ekAdminUpdate") return ekAdminUpdate_(body);
  if (action === "ekStatus") return ekStatusLookup_(body);
  if (action === "ekHealth") return ekJson_(ekHealth_());
  if (body.kind === "application") {
    /* The honeypot has already been checked by whichever router called this
       seam (Unified.gs, or Intake.gs for standalone deployments), and both do
       it BEFORE the seam, so anything reaching here is treated as a person.

       The hourly/daily cap used to live only in the router's shared
       intakeQuota_(), which this seam returns BEFORE. A test posting 40
       applications was accepted 40 times with INTAKE_HOURLY_CAP = 30. The
       counter is incremented here, before any row is written and before any
       email leaves, so a flood cannot fill the tab or the mailbox.

       A resubmit by the same person is not counted: it updates their existing
       row instead of creating a new one. */
    var cap = ekApplicationQuota_();
    if (!cap.ok) return ekJson_({ ok: false, error: cap.error });
    return ekSubmitApplication_(body);
  }
  return null;
}

/* ---------------------------------------------------------------------------
   RATE LIMIT — per hour and per day, site-wide, for the whole application kind
   --------------------------------------------------------------------------
   Deliberately simple and shared-state based (the script cache), the same
   mechanism intakeQuota_() uses, so there is one place to reason about. The
   caps are the ones already documented for this project; they are NOT new
   limits invented for this change.
   -------------------------------------------------------------------------- */
function ekApplicationQuota_() {
  var hourly = 30;
  var daily = 200;
  var cache = null;
  try { cache = CacheService.getScriptCache(); } catch (err) { cache = null; }
  if (!cache) return { ok: true };              /* never fail closed on a cache miss */
  var now = ekNow_();
  var day = Utilities.formatDate(now, "GMT+05:30", "yyyyMMdd");
  var hour = Utilities.formatDate(now, "GMT+05:30", "yyyyMMddHH");
  var hKey = "ek-app-h-" + hour;
  var dKey = "ek-app-d-" + day;
  var h = 0, d = 0;
  try { h = Number(cache.get(hKey) || 0); d = Number(cache.get(dKey) || 0); } catch (err) { h = 0; d = 0; }
  if (h >= hourly) return { ok: false, error: "too many applications in the last hour, please try again a little later" };
  if (d >= daily) return { ok: false, error: "too many applications today, please email us instead" };
  try {
    cache.put(hKey, String(h + 1), 3700);
    cache.put(dKey, String(d + 1), 90000);
  } catch (err) { /* a cache write failure must not block a real application */ }
  return { ok: true };
}

function ekApplicationGet_(e) {
  var p = (e && e.parameter) || {};
  if (String(p.action || "").toLowerCase() !== "ekhealth") return null;
  return ekJson_(ekHealth_());
}

function ekHealth_() {
  var out = {
    ok: true,
    version: EK_APP_VERSION,
    schema: EKGURU_SCHEMA_VERSION,
    mail: ekMailEnabled_() ? "on" : "off",
    admin: ekAdminToken_() ? "configured" : "not configured",
    columns: null,
    rows: 0
  };
  try {
    /* create=false: this is a READ. A monitoring GET must never create the
       tab it is reporting on. */
    var tab = ekTab_(false);
    if (!tab) {
      out.ok = false;
      out.columns = { expected: EKGURU_APPLICATION_HEADER.length, present: 0,
                      missing: EKGURU_APPLICATION_HEADER.slice() };
      out.rows = 0;
      out.error = "there is no applications tab yet; the first application creates it";
      return out;
    }
    out.rows = Math.max(0, tab.getLastRow() - 1);
    out.columns = ekColumnReport_(tab);
    /* Health must report a half-migrated tab as NOT ok, or the owner will
       deploy a backend that silently writes into the wrong shape. */
    out.ok = out.columns.missing.length === 0;
    if (!out.ok) out.error = "applications tab is missing " + out.columns.missing.length + " column(s); run ekMigrateApplications";
  } catch (err) {
    out.ok = false;
    out.error = "could not read the applications tab";
  }
  return out;
}

function ekJson_(obj) {
  if (typeof intakeJson_ === "function") return intakeJson_(obj);
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* ===========================================================================
   ERROR LOG — added 13 Dec 2026
   ===========================================================================
   The owner asked for one thing plainly: "jo bhi problem ho, wo sheet me aa
   jaye". Before this, a failure could vanish in three different places:

     - an Apps Script execution log he never opens
     - a browser console on the visitor's machine
     - a Resend/Cloudflare dashboard he does not watch

   Now every catchable failure writes a row to the `error_log` tab with enough
   detail to act on: what broke, where, what the visitor was doing, and the
   exact error text. Nothing is swallowed silently any more.

   DESIGN RULES (deliberate, not accidental):
     1. Logging must NEVER throw. A logger that breaks the thing it watches is
        worse than no logger, so every call is wrapped and the last resort is
        to give up quietly.
     2. Never log a secret. Tokens, keys and full URLs with query strings are
        redacted, because this tab may be shared with a helper.
     3. Rows are append-only and capped at 2000. An error storm cannot fill
        the sheet or slow down writes: the oldest rows are trimmed.
     4. The tab is created on first use, so he does not have to run anything. */

var EK_ERROR_TAB = "error_log";
var EK_ERROR_HEADER = ["logged_at", "level", "area", "what_failed",
  "reference", "visitor_page", "error_text", "detail"];
var EK_ERROR_MAX_ROWS = 2000;

/* Strip anything that looks like a credential before it reaches a cell. */
/* A cell whose text starts with = + - @ is executed by Sheets as a FORMULA.
   This tab is fed by an UNAUTHENTICATED endpoint, so without this guard a
   stranger could POST {detail: "=IMPORTXML(...)"} and make the owner's sheet
   call out to an attacker-controlled URL on next recalculation. Prefix with a
   single quote, which Sheets treats as "this is text, not a formula". */
function ekFormulaSafe_(value) {
  var s = String(value == null ? "" : value);
  if (!s) return s;
  /* Strip leading whitespace/control chars first: " =cmd" is still a formula. */
  var lead = s.replace(/^[\s\u0000-\u001f]+/, "");
  if (/^[=+\-@]/.test(lead)) return "'" + s;
  return s;
}

function ekRedact_(text) {
  var s = String(text == null ? "" : text);
  s = s.replace(/([?&](?:token|key|api_key|secret|signature|access_token)=)[^&\s]+/gi, "$1[redacted]");
  s = s.replace(/\b(sk|pk|rzp|re)_[A-Za-z0-9]{8,}\b/g, "[redacted]");
  s = s.replace(/\b[A-Fa-f0-9]{32,}\b/g, "[redacted]");
  s = s.replace(/Bearer\s+[A-Za-z0-9._\-]+/gi, "Bearer [redacted]");
  return s;
}

function ekErrorTab_() {
  var ss = intakeSpreadsheet_();
  var tab = ss.getSheetByName(EK_ERROR_TAB);
  if (!tab) {
    tab = ss.insertSheet(EK_ERROR_TAB);
    tab.appendRow(EK_ERROR_HEADER);
    try { tab.setFrozenRows(1); } catch (e) {}
  } else if (tab.getLastRow() === 0) {
    tab.appendRow(EK_ERROR_HEADER);
  }
  return tab;
}

/* The one function everything else calls.
     level   "error" | "warning" | "info"
     area    "booking" | "application" | "mail" | "payment" | "feed" | ...
     what    short human phrase: "tutor mail failed"
     ref     a booking/application reference, or ""
     detail  object or string with the specifics                       */
function ekLogProblem_(level, area, what, ref, detail) {
  try {
    var tab = ekErrorTab_();
    var now = Utilities.formatDate(new Date(),
      Session.getScriptTimeZone() || "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss");
    var detailText = "";
    if (detail != null) {
      try {
        detailText = typeof detail === "string" ? detail : JSON.stringify(detail);
      } catch (e) { detailText = String(detail); }
    }
    tab.appendRow([
      ekFormulaSafe_(now + " IST"),
      ekFormulaSafe_(String(level || "error").slice(0, 12)),
      ekFormulaSafe_(String(area || "general").slice(0, 30)),
      ekFormulaSafe_(ekRedact_(what).slice(0, 160)),
      ekFormulaSafe_(ekRedact_(ref).slice(0, 40)),
      ekFormulaSafe_(""),
      ekFormulaSafe_(ekRedact_(detailText).slice(0, 900)),
      ekFormulaSafe_("")
    ]);
    /* Cap the tab so an error storm cannot grow it without bound. */
    var rows = tab.getLastRow();
    if (rows > EK_ERROR_MAX_ROWS + 1) {
      tab.deleteRows(2, rows - (EK_ERROR_MAX_ROWS + 1));
    }
  } catch (e) {
    /* Rule 1: the logger must never become the problem. */
  }
}

/* Convenience wrappers so call sites read like sentences. */
function ekLogMailFailure_(ref, to, err) {
  ekLogProblem_("error", "mail", "mail did not send", ref, {
    to: to, error: String(err && err.message ? err.message : err)
  });
}

function ekLogCrash_(area, what, err, ref) {
  ekLogProblem_("error", area, what, ref, {
    error: String(err && err.message ? err.message : err),
    stack: String(err && err.stack ? err.stack : "").slice(0, 500)
  });
}

/* ===========================================================================
   PAYMENT-MAIL WATCH  — added 13 Dec 2026
   ===========================================================================
   The owner singled this out: "jo email ka payment ke baad ka hai uska
   highlight hokr aana chiye". He is right to — it is the only failure in the
   whole system that takes money and gives nothing back.

   THE CHAIN, and where it can break:

     Visitor pays on checkout.ekguru.shop  (Cloudflare Worker)
        -> Worker writes the order to the D1 database ekguru-pdf-orders
        -> Worker calls Resend with the PDF/Drive download link
        -> Worker answers the page with emailStatus: "sent" | "unavailable"

   Three separate places fail, and NONE of them used to reach the sheet:

     1. Razorpay took the money but the Worker never recorded the order.
     2. The order was recorded but Resend refused the mail.
     3. The page never received emailStatus at all — the buyer sees
        "We'll email you" and no mail ever arrives.

   RESEND lives in the Worker, which this project cannot call (no key, and it
   must not hold one). D1 lives in Cloudflare too. So the WORKER reports, and
   this file receives, classifies and HIGHLIGHTS. That is the only honest
   division of labour: the side that knows, tells.

   Every paid-order failure is written with level "PAYMENT" and area
   "payment-mail", and ekHighlightPayments() paints those rows red with bold
   white text so they cannot be mistaken for ordinary noise.
   =========================================================================== */

var EK_PAY_LEVEL = "PAYMENT";
var EK_PAY_AREA = "payment-mail";

/* ---------------------------------------------------------------------------
   AUTHENTICITY — added 13 Dec 2026 after review
   ---------------------------------------------------------------------------
   The endpoint is public by necessity (a stranger must be able to report "the
   buy button did nothing"), but an unauthenticated endpoint that writes a row
   saying "PAID, mail failed" can be used to bury a real failure in noise or to
   make the owner chase a customer who does not exist.

   So payment reports carry a shared secret. It lives in two places only: the
   Worker secret and this project's Script Properties. It is NOT in Git.

   If EK_REPORT_SECRET is unset, payment reports are ACCEPTED but marked
   UNVERIFIED in the row, so the owner can still see a real failure during
   setup instead of being locked out. The moment it is set, only signed
   reports count. Visitor "problem" reports stay open — they are the signal we
   want, and they are capped and redacted. */

function ekReportSecret_() {
  try { return String(PropertiesService.getScriptProperties().getProperty("EK_REPORT_SECRET") || ""); }
  catch (e) { return ""; }
}

/* Constant-time-ish compare: avoids leaking length/prefix via timing. In Apps
   Script this is belt-and-braces rather than a hard guarantee, but it costs
   nothing and removes the obvious shortcut. */
function ekSecretMatches_(given) {
  var want = ekReportSecret_();
  if (!want) return "unset";
  given = String(given == null ? "" : given);
  if (given.length !== want.length) return "rejected";
  var diff = 0;
  for (var i = 0; i < want.length; i++) {
    diff |= (want.charCodeAt(i) ^ given.charCodeAt(i));
  }
  return diff === 0 ? "ok" : "rejected";
}

/* Called by the Worker (or by the site, or by hand) when a paid order's email
   did not go out. Kept deliberately dumb: it accepts a small, named payload,
   redacts it, and writes one highlighted row. */
function ekReportPaymentMail_(body) {
  var f = (body && body.fields) || body || {};
  var orderId = ekRedact_(f.order_id || f.orderId || "").slice(0, 60);
  var email = ekRedact_(f.email || f.buyer_email || "").slice(0, 120);
  var status = String(f.email_status || f.emailStatus || "unknown").slice(0, 40);
  /* The ONLY trustworthy amount is what the gateway actually charged, which
     the Worker knows and the page does not. `charged_amount` /
     `charged_currency` are preferred; `amount`/`currency` are accepted as a
     fallback so an older Worker still reports something. Minor units
     throughout: Rs 49 is 4900. Saying "INR 4900" in the sheet would be a
     100x lie, so the unit is named in the row. */
  var amountRaw = f.charged_amount != null ? f.charged_amount : (f.amount == null ? "" : f.amount);
  var currency = ekRedact_(f.charged_currency || f.currency || "").slice(0, 8).toUpperCase();
  var amount = ekRedact_(amountRaw).slice(0, 20);
  var amountText = "";
  if (amount !== "") {
    var n = Number(String(amountRaw).replace(/[^0-9.\-]/g, ""));
    if (isFinite(n)) {
      /* Minor units -> the number a human expects, with the exact charge too. */
      amountText = currency + " " + (n / 100).toFixed(2) + " (minor " + n + ")";
    } else {
      amountText = (currency ? currency + " " : "") + amount;
    }
  }
  var product = ekRedact_(f.product || f.product_title || "").slice(0, 120);
  var why = ekRedact_(f.detail || f.error || f.reason || "").slice(0, 500);

  /* Authenticity gate. "unset" means the owner has not configured the secret
     yet: accept, but stamp the row so an unverified claim is never mistaken
     for a confirmed one. */
  var auth = ekSecretMatches_(body && body.secret);
  if (auth === "rejected") {
    /* Do not tell the caller which check failed. Log the attempt instead, so
       an owner who sees a flood of rejected reports knows someone is probing. */
    ekLogProblem_("warning", "security", "payment report rejected (bad secret)", orderId, {
      detail: "a payment-mail report arrived with a wrong or missing secret; it was not recorded as a payment failure"
    });
    return { ok: false, error: "unauthorized" };
  }
  if (auth === "unset") {
    why = (why ? why + " | " : "") + "UNVERIFIED: EK_REPORT_SECRET is not set";
  }

  /* One wording per failure mode, because the OWNER's next action differs:
     a pending retry needs nothing, an exhausted retry needs him to send the
     book by hand, a missing row needs checking whether the buyer was charged. */
  var what;
  var needsAction = true;
  if (status === "sent") {
    what = "paid order — mail reported sent (verify it arrived)";
    needsAction = false;
  } else if (status === "pending") {
    /* Retry is still in flight. NOT a failure: recording it as one would train
       the owner to ignore red rows, which defeats the whole point. */
    what = "paid order — mail retry in flight (not a failure yet)";
    needsAction = false;
  } else if (status === "retries-exhausted") {
    what = "PAID — automatic mail retries gave up; send the book by hand";
  } else if (status === "unavailable") {
    what = "PAID — download mail could not be sent";
  } else if (!status || status === "unknown") {
    what = "PAID — page got no emailStatus from checkout";
  } else if (status === "no-record") {
    what = "PAID — order row was not updated after payment";
  } else if (status === "webhook-orphan") {
    what = "PAID — webhook arrived for an order that does not exist";
  } else if (status === "config") {
    what = "PAID — mail configuration is broken (key or domain)";
  } else if (status === "worker-crash") {
    what = "PAID — Worker crashed while handling a paid order";
  } else {
    what = "PAID — download mail failed (" + status + ")";
  }

  ekLogProblem_(needsAction ? EK_PAY_LEVEL : "payment-info", EK_PAY_AREA, what, orderId, {
    order_id: orderId,
    buyer_email: email,
    email_status: status,
    amount: amountText,
    product: product,
    why: why
  });

  return { ok: true, highlighted: status !== "sent" };
}

/* Convenience: the site calls this when `result.emailStatus` is missing or not
   "sent" after a confirmed payment. Same destination, narrower payload. */
function ekReportPaidNoMail_(result, page) {
  result = result || {};
  return ekReportPaymentMail_({
    fields: {
      order_id: result.orderNo || result.id || result.order_id || "",
      email: result.email || "",
      email_status: result.emailStatus || result.emailSent ? "sent" : "missing",
      amount: result.amount || "",
      currency: result.currency || "",
      product: result.productTitle || "",
      detail: "reported from " + String(page || "the receipt page")
    }
  });
}

/* ---------------------------------------------------------------------------
   ekRecordPaidOrder_ — the safety net when D1 fails (added 13 Dec 2026)
   ---------------------------------------------------------------------------
   THE PROBLEM THIS SOLVES

   The Worker's only record of a sale is a D1 row. If D1 is full, down, or
   slow, the INSERT fails and the buyer's money is gone with no name, no
   email address and no product attached to it. The buyer writes to support
   with an order id that EXISTS NOWHERE. That is the single worst outcome
   this project can produce, and it was the one outcome with no net under it.

   So the Worker now reports the sale HERE FIRST, before it touches D1.
   A Sheet cannot fill up: the free tier is ten million cells and this tab
   will never approach it. If D1 then fails, the row below is the record.
   A person opens the sheet, sees "PAID — send this book by hand", has the
   email address, and sends the file.

   WHY A SEPARATE KIND FROM payment-mail
   `payment-mail` is a FAILURE channel: it is painted red and it means "a
   paid order did not finish". If a sale that is working perfectly arrived
   through it, red rows would stop meaning anything and the owner would learn
   to ignore them — which destroys the value of the channel. This kind is a
   CONFIRMATION channel: it is deliberately calm (level "payment-info") and
   it is written for every paid order the Worker accepts.

   SO THE OWNER SEES, IN THE SAME TAB:
     · a calm row for every sale that went through  (this function)
     · a red row for any sale that broke somewhere   (payment-mail)
   Which is the whole point: absence of a red row now means something,
   because the calm rows prove the channel was alive.

   NEVER THROWS. The Worker calls this with ctx.waitUntil and ignores the
   answer; a throw here would be logged by doPost's catch and reported as a
   router crash, which would be misleading. Every failure is swallowed and
   written to error_log instead.
   -------------------------------------------------------------------------- */
function ekRecordPaidOrder_(body) {
  var f = (body && body.fields) || body || {};

  var auth = ekSecretMatches_(body && body.secret);
  if (auth === "rejected") {
    ekLogProblem_("warning", "security", "paid-order report rejected (bad secret)",
      ekRedact_(f.order_id || "").slice(0, 60), {
        detail: "a paid-order report arrived with a wrong or missing secret; no row was written"
      });
    return { ok: false, error: "unauthorized" };
  }

  var orderId = ekRedact_(f.order_id || f.orderId || "").slice(0, 60);
  var email = ekRedact_(f.email || f.buyer_email || "").slice(0, 120);
  var product = ekRedact_(f.product || f.product_title || "").slice(0, 120);
  var gateway = ekRedact_(f.gateway || "").slice(0, 20);
  var provider = ekRedact_(f.provider || f.providerId || "").slice(0, 80);
  var why = ekRedact_(f.detail || "").slice(0, 400);

  /* Same minor-unit discipline as the failure channel: Rs 49 is 4900, and a
     row that says "INR 4900" would be a 100x lie. Say both. */
  var amountRaw = f.charged_amount != null ? f.charged_amount : (f.amount == null ? "" : f.amount);
  var currency = ekRedact_(f.charged_currency || f.currency || "").slice(0, 8).toUpperCase();
  var amountText = "";
  if (amountRaw !== "" && amountRaw != null) {
    var n = Number(String(amountRaw).replace(/[^0-9.\-]/g, ""));
    if (isFinite(n)) {
      amountText = currency + " " + (n / 100).toFixed(2) + " (minor " + n + ")";
    } else {
      amountText = (currency ? currency + " " : "") + ekRedact_(amountRaw).slice(0, 20);
    }
  }

  var what = "PAID — sale recorded before the database write" +
    (gateway ? " (" + gateway + ")" : "");
  if (auth === "unset") why = (why ? why + " | " : "") + "UNVERIFIED: EK_REPORT_SECRET is not set";

  /* 2.4.1 — a tab a human can read. The calm error_log row above stays
     (absence of a red row is a signal, and that signal must not change),
     but the error_log is a diagnostic channel, not a ledger: it has no
     product column, its columns are for debugging, and a reviewer cannot
     look anything up in it. `paid_orders` is the ledger the review gate
     reads, and the owner can also open it and see the day's sales. */
  try {
    ekAppendPaidOrder_(orderId, email, product, amountText, gateway, provider);
  } catch (e) {
    try { Logger.log("ekAppendPaidOrder_ could not write: " + (e && e.message)); } catch (ignore) {}
  }

  try {
    ekLogProblem_("payment-info", "paid-order", what, orderId, {
      order_id: orderId,
      buyer_email: email,
      email_status: "paid",
      amount: amountText,
      product: product,
      why: [gateway ? "gateway " + gateway : "", provider ? "provider id " + provider : "", why]
        .filter(function (x) { return x; }).join(" | ")
    });
    return { ok: true };
  } catch (e) {
    /* If the sheet itself refuses the row, this is exactly the failure the
       owner must be told about — but there is nowhere left to write it, so
       at least keep the script's own log honest. */
    try {
      Logger.log("ekRecordPaidOrder_ could not write: " + (e && e.message));
    } catch (ignore) {}
    return { ok: false, error: "log unavailable" };
  }
}

/* ===========================================================================
   paid_orders — the ledger the book-review gate reads  (2.4.1)
   ===========================================================================
   ekRecordPaidOrder_ already writes a calm row to error_log. That is the
   signal that the channel is alive, and it is deliberately not a ledger:
   a reviewer cannot search it, it has no product column, and its shape is
   for debugging.

   This is the ledger. One row per paid order, created on first use,
   readable by a human and by intakeBookReviewGate_ below. Rows are
   append-only; nothing here ever edits or deletes.

   Duplicate protection: the Worker retries a paid-order report, so the
   same order_id can arrive twice. A second row for the same order would
   be harmless for the gate but would double-count sales, so the column
   A lookup below skips an order that is already there.
   ========================================================================== */
var EK_PAID_TAB = "paid_orders";
var EK_PAID_HEADER = ["order_id", "paid_at", "buyer_email", "product",
                      "amount", "gateway", "provider_id"];

function ekPaidOrdersTab_() {
  var ss = intakeSpreadsheet_();
  var tab = ss.getSheetByName(EK_PAID_TAB);
  if (!tab) {
    tab = ss.insertSheet(EK_PAID_TAB);
    tab.appendRow(EK_PAID_HEADER);
    try { tab.setFrozenRows(1); } catch (e) {}
    try { tab.setColumnWidth(1, 250); tab.setColumnWidth(3, 210); tab.setColumnWidth(4, 200); } catch (e) {}
  } else if (tab.getLastRow() === 0) {
    tab.appendRow(EK_PAID_HEADER);
  }
  return tab;
}

/* NEVER THROWS. Called from ekRecordPaidOrder_, which must not fail. */
function ekAppendPaidOrder_(orderId, email, product, amountText, gateway, provider) {
  if (!orderId) return false;
  var tab = ekPaidOrdersTab_();

  /* An order id is a v4 UUID; compare lowercased so a Worker that upper-
     cased it on one retry and not the other does not create two rows. */
  var key = String(orderId).trim().toLowerCase();
  var last = tab.getLastRow();
  if (last >= 2) {
    var seen = tab.getRange(2, 1, last - 1, 1).getValues();
    for (var i = 0; i < seen.length; i++) {
      if (String(seen[i][0]).trim().toLowerCase() === key) return false;   /* already logged */
    }
  }

  var now = Utilities.formatDate(new Date(),
    Session.getScriptTimeZone() || "Asia/Kolkata", "yyyy-MM-dd HH:mm:ss");
  tab.appendRow([
    ekFormulaSafe_(String(orderId).slice(0, 60)),
    ekFormulaSafe_(now + " IST"),
    ekFormulaSafe_(String(email || "").slice(0, 120)),
    ekFormulaSafe_(String(product || "").slice(0, 120)),
    ekFormulaSafe_(String(amountText || "").slice(0, 40)),
    ekFormulaSafe_(String(gateway || "").slice(0, 20)),
    ekFormulaSafe_(String(provider || "").slice(0, 80))
  ]);
  return true;
}

/* ----------------------------------------------------------------------------
   Genuine-review gate for BOOKS (2.4.1)
   The order id must exist in paid_orders. Read-only: never writes.
   Mirrors intakeReviewGate_ line for line, so there is one shape to learn.
   -------------------------------------------------------------------------- */
function intakeBookReviewGate_(orderId, productId) {
  var id = String(orderId == null ? "" : orderId).trim().toLowerCase();
  if (!id) return { ok: false, error: "the order number from your receipt is needed to verify this review" };
  /* A v4 UUID, which is what the Worker mints. Refusing the shape here means
     a typo is answered clearly instead of "not found". */
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id)) {
    return { ok: false, error: "that does not look like an order number — it is on your receipt and in your email, in the form 3f2a1b4c-…" };
  }
  try {
    var tab = intakeSpreadsheet_().getSheetByName(EK_PAID_TAB);
    if (!tab) return { ok: false, error: "we could not find that order, so the review was not saved" };
    var last = tab.getLastRow();
    if (last < 2) return { ok: false, error: "we could not find that order, so the review was not saved" };

    /* One paired read, not a per-row getValue. */
    var rows = tab.getRange(2, 1, last - 1, 4).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (String(rows[i][0]).trim().toLowerCase() !== id) continue;
      var bought = String(rows[i][3] || "").trim();   /* column D = product */
      if (!bought) return { ok: true };               /* order known, product not recorded */
      /* The buyer may review the book they bought. Match on the product
         title OR its id, because the Worker records whichever the checkout
         sent: "Hindi Vyanjan and First Decoding" or "08". Matching loosely
         on a lowercase substring would let "10" match "110", so this
         compares whole tokens. */
      var want = String(productId || "").trim().toLowerCase();
      var got = bought.toLowerCase();
      if (got === want || got.split(/[^a-z0-9]+/).indexOf(want) !== -1) return { ok: true };
      return { ok: false, error: "that order is for a different book, so this review was not saved" };
    }
    return { ok: false, error: "we could not find that order, so the review was not saved" };
  } catch (err) {
    /* Fail closed: no write when the gate cannot answer. */
    return { ok: false, error: "we could not verify that order just now, so the review was not saved" };
  }
}

/* ===========================================================================
   ekSetupBookReviews — run this ONCE from the editor  (2.4.1)
   ===========================================================================
   Two tabs have to exist before a single book review can be saved or
   published, and both are created lazily on first use — which means the
   first reviewer discovers whether the plumbing works. This creates them
   now and prints what to do next.

   Safe to run any number of times: an existing tab with data is left alone.
   ========================================================================== */
function ekSetupBookReviews() {
  var ss = intakeSpreadsheet_();
  var notes = [];

  var pending = ss.getSheetByName("book_reviews_pending");
  if (!pending) {
    pending = ss.insertSheet("book_reviews_pending");
    pending.appendRow(INTAKE_KINDS.book_review.header);
    try { pending.setFrozenRows(1); } catch (e) {}
    notes.push("created book_reviews_pending");
  } else {
    notes.push("book_reviews_pending already exists — left alone");
  }

  /* The reviews tab must now carry a `product` column. Adding it here means
     the owner does not have to remember the exact spelling or position. */
  var reviews = ss.getSheetByName("reviews_pending");
  if (!reviews) {
    notes.push("reviews_pending does not exist — publish one approved book review first, then run this again");
  } else {
    var lastCol = Math.max(1, reviews.getLastColumn());
    var head = reviews.getRange(1, 1, 1, lastCol).getDisplayValues()[0]
      .map(function (h) { return String(h).trim().toLowerCase(); });
    if (head.indexOf("product") === -1) {
      reviews.getRange(1, lastCol + 1).setValue("product");
      reviews.getRange(1, 1, 1, lastCol + 1).setFontWeight("bold");
      notes.push("added the product column to reviews_pending (column " + (lastCol + 1) + ")");
    } else {
      notes.push("reviews_pending already has a product column");
    }
  }

  var ledger = ekPaidOrdersTab_();
  notes.push("paid_orders ready (" + Math.max(0, ledger.getLastRow() - 1) + " paid order(s) on file)");

  notes.push("");
  notes.push("NEXT: approve a book review by setting its status to `live` in");
  notes.push("book_reviews_pending, and copy that row to reviews_pending with");
  notes.push("the same product id. The page reads reviews_pending only.");
  try { Logger.log(notes.join("\n")); } catch (e) {}
  return notes.join("\n");
}

/* ===========================================================================
   ekSetupErrorLog — run this ONCE from the editor
   ===========================================================================
   The owner opened the sheet, looked for an `error_log` tab, and did not find
   one. That was expected — the tab is created lazily on the first failure —
   but "expected" is not the same as "useful". Waiting for a disaster to find
   out whether the disaster recorder works is a bad way to find out.

   This creates the tab now, writes the header, freezes the top row, sets
   readable widths, and prints a checklist. It is safe to run any number of
   times: an existing tab with data is left alone.

   HOW TO RUN
     Apps Script editor -> function dropdown -> ekSetupErrorLog -> Run
     then look at the sheet. No deployment needed, no permissions beyond the
     ones already granted. */
function ekSetupErrorLog() {
  var ss;
  try {
    ss = intakeSpreadsheet_();
  } catch (e) {
    Logger.log("Could not open the workbook: %s", e.message);
    Logger.log("Open the Apps Script project FROM the EkGuru DB sheet, or set EKGURU_DB_SPREADSHEET_ID.");
    return { ok: false, error: String(e.message) };
  }

  var tab = ss.getSheetByName(EK_ERROR_TAB);
  var created = false;

  if (!tab) {
    tab = ss.insertSheet(EK_ERROR_TAB);
    created = true;
  }

  /* Header only when the tab is empty, so existing rows are never disturbed. */
  if (tab.getLastRow() === 0) {
    tab.appendRow(EK_ERROR_HEADER);
    try { tab.setFrozenRows(1); } catch (e) {}
    try {
      tab.getRange(1, 1, 1, EK_ERROR_HEADER.length)
        .setBackground("#14162b").setFontColor("#ffffff").setFontWeight("bold");
    } catch (e) {}
  }

  /* Widths and header help. Best-effort: a failure here must not fail setup. */
  var widths = [150, 90, 110, 300, 120, 220, 420, 300];
  for (var i = 0; i < widths.length && i < EK_ERROR_HEADER.length; i++) {
    try { tab.setColumnWidth(i + 1, widths[i]); } catch (e) {}
  }

  Logger.log("=== error_log is ready ===");
  Logger.log("Sheet:    %s", ss.getName());
  Logger.log("Tab:      %s (%s)", EK_ERROR_TAB, created ? "created just now" : "already existed");
  Logger.log("Rows:     %s", Math.max(0, tab.getLastRow() - 1));
  Logger.log("");
  Logger.log("Next: run ekTestErrorLog() to write one red test row.");

  return { ok: true, created: created, sheet: ss.getName(), rows: Math.max(0, tab.getLastRow() - 1) };
}

/* Writes one red PAYMENT row and one plain row, so you can SEE the difference
   before trusting the colours. Nothing else is touched. */
function ekTestErrorLog() {
  ekSetupErrorLog();

  ekReportPaymentMail_({
    fields: {
      order_id: "EK-PDF-TEST-1",
      email: "test@example.com",
      email_status: "unavailable",
      amount: 49,
      currency: "INR",
      product: "Test row — safe to delete",
      detail: "written by ekTestErrorLog() to prove the channel works"
    }
  });

  ekLogProblem_("error", "test", "plain row for contrast — not a real problem", "TEST", {
    note: "this row should stay white; the PAYMENT row above should be red"
  });

  var painted = ekHighlightPayments();
  Logger.log("");
  Logger.log("Wrote 2 test rows. %s row(s) painted red.", painted);
  Logger.log("Open the sheet: error_log should now be visible, with a red row");
  Logger.log("(the paid-order one) and a plain row (the test one).");
  return { ok: true, redRows: painted };
}


/* ---------------------------------------------------------------------------
   HIGHLIGHT — red background, white bold text, on every paid-mail row.
   Re-runnable and idempotent: run it as often as you like.
   --------------------------------------------------------------------------- */
function ekHighlightPayments() {
  var tab;
  try { tab = ekErrorTab_(); } catch (e) {
    Logger.log("error_log is not reachable."); return 0;
  }
  var rows = tab.getLastRow();
  if (rows < 2) { Logger.log("error_log has no rows yet."); return 0; }

  var last = EK_ERROR_HEADER.length;
  var levels = tab.getRange(2, 2, rows - 1, 1).getValues();   // column B = level
  var highlighted = 0;

  for (var i = 0; i < levels.length; i++) {
    /* payment-info is a paid order that is FINE (sent, or retry in flight).
       It must not be red, or red stops meaning "a customer got nothing". */
    if (String(levels[i][0]) !== EK_PAY_LEVEL) continue;
    var r = i + 2;                                          // sheet row
    var range = tab.getRange(r, 1, 1, last);
    range.setBackground("#c62828");                          // deep red
    range.setFontColor("#ffffff");
    range.setFontWeight("bold");
    highlighted++;
  }

  /* Anything logged as a normal error keeps a calmer colour, so the red rows
     are the only red rows on the sheet. */
  for (var j = 0; j < levels.length; j++) {
    if (String(levels[j][0]) === EK_PAY_LEVEL) continue;
    var rr = j + 2;
    tab.getRange(rr, 1, 1, last).setBackground("#ffffff").setFontColor("#000000").setFontWeight("normal");
  }

  Logger.log("Highlighted %s paid-order mail row(s) in red.", highlighted);
  return highlighted;
}

/* ---------------------------------------------------------------------------
   THE BOTTOM LINE, on demand
   --------------------------------------------------------------------------- */
function ekPaymentMailSummary() {
  var tab;
  try { tab = ekErrorTab_(); } catch (e) { return { ok: false, error: "no error_log tab" }; }
  var rows = tab.getLastRow();
  if (rows < 2) { Logger.log("No paid-order mail problems recorded. That is the good answer."); return { ok: true, problems: 0 }; }

  var values = tab.getRange(2, 1, rows - 1, EK_ERROR_HEADER.length).getValues();
  var paid = values.filter(function (r) { return String(r[1]) === EK_PAY_LEVEL; });
  var lost = paid.filter(function (r) { return String(r[3]).indexOf("reported sent") === -1; });

  Logger.log("=== PAID-ORDER MAIL ===");
  Logger.log("  rows recorded:     %s", paid.length);
  Logger.log("  buyers affected:   %s", lost.length);
  if (lost.length) {
    Logger.log("");
    Logger.log("  ACTION REQUIRED — these people paid and may have no book:");
    lost.slice(-25).forEach(function (r) {
      Logger.log("   " + r[0] + "  " + (r[4] || "(no order id)") + "  " + String(r[6]).slice(0, 100));
    });
  } else if (paid.length) {
    Logger.log("  Every recorded paid order reported its mail as sent.");
  }
  return { ok: true, problems: lost.length, rows: paid };
}


/* ---------------------------------------------------------------------------
   VISITOR-SIDE REPORTS
   ---------------------------------------------------------------------------
   A browser-only failure (the Cloudflare Worker returning no emailStatus, a
   payment script that will not load) never reaches Apps Script on its own.
   The site can POST it here with kind:"problem" and it lands in the same tab,
   so the owner has ONE place to look instead of three.

   Deliberately no auth: a visitor reporting "the buy button did nothing" is
   the exact signal we want, and the payload is rate-limited and redacted. It
   writes only to error_log and cannot touch any other tab. */

function ekAcceptProblemReport_(body) {
  var f = (body && body.fields) || body || {};
  var page = String(f.page || "").slice(0, 200);
  var what = String(f.what || "visitor reported a problem").slice(0, 160);
  var detail = String(f.detail || "").slice(0, 800);
  ekLogProblem_("warning", "visitor", what, "", { page: page, detail: detail });
  return { ok: true };
}

/* Was the last N seconds full of the same report? Used to stop a broken page
   from writing a row per refresh. */
function ekProblemRecentlyLogged_(what) {
  try {
    var tab = ekErrorTab_();
    var rows = tab.getLastRow();
    if (rows < 2) return false;
    var start = Math.max(2, rows - 30);
    var values = tab.getRange(start, 4, rows - start + 1, 1).getValues();
    for (var i = 0; i < values.length; i++) {
      if (String(values[i][0]) === String(what)) return true;
    }
  } catch (e) {}
  return false;
}

/* ---------------------------------------------------------------------------
   OWNER VIEW — run this from the editor to get a summary
   --------------------------------------------------------------------------- */
function ekShowProblems() {
  var tab;
  try { tab = ekErrorTab_(); } catch (e) {
    Logger.log("No error_log tab yet — nothing has gone wrong, or the workbook is not reachable.");
    return [];
  }
  var rows = tab.getLastRow();
  if (rows < 2) { Logger.log("error_log is empty. Nothing has been recorded."); return []; }
  var values = tab.getRange(2, 1, rows - 1, EK_ERROR_HEADER.length).getValues();
  var byArea = {};
  values.forEach(function (r) {
    var area = String(r[2] || "general");
    byArea[area] = (byArea[area] || 0) + 1;
  });
  Logger.log("=== %s logged problems ===", values.length);
  Object.keys(byArea).sort(function (a, b) { return byArea[b] - byArea[a]; })
    .forEach(function (a) { Logger.log("  %s: %s", a, byArea[a]); });
  Logger.log("--- last 10 ---");
  values.slice(-10).forEach(function (r) {
    Logger.log("%s  [%s] %s — %s", r[0], r[1], r[4] || "-", r[6]);
  });
  return values;
}


/* Editor-only smoke test: validates a payload the way the wizard would send
   it, without writing a row and without sending an email. Run it before
   deploying changes. */
function ekSelfTest() {
  var sample = {
    kind: "application", consent: true, consent_privacy: true, website: "",
    fields: {
      name: "Test Tutor", email: "test@example.com", city: "Jaipur", country: "India",
      subject: "Conversational Hindi", bio: "A sample bio used by the self test only.",
      rate_usd: 9, timezone: "Asia/Kolkata",
      availability_slots: [{ day: "Mon", from: "19:00", to: "21:00" }],
      subjects: ["Conversational Hindi"], levels: ["Children"]
    }
  };
  var check = ekValidateApplication_(sample.fields, { consent: true, consent_privacy: true });
  if (check.error) {
    Logger.log("SELF TEST FAILED at validation: %s", check.error);
    return { ok: false, error: check.error };
  }
  var tab = ekTab_();
  var map = ekHeaderMap_(tab).map;
  var row = ekBuildRow_(map, check.values, { consent: true, consent_privacy: true });
  var empty = [];
  for (var i = 0; i < row.length; i++) if (row[i] === "" || row[i] === null) empty.push(i);
  /* FIXED 13 Dec 2026: this used to pass check.values.availability_slots
     straight in as the JSON string validation produces, which threw
     "TypeError: (slots || []).map is not a function". Unwrapping first lets
     the test report a broken round-trip instead of crashing the whole run. */
  var avRoundTrip = ekAvailabilityText_(ekSlotsOf_(check.values.availability_slots));
  Logger.log("SELF TEST OK — %s columns filled, %s empty, availability text %s",
    row.length - empty.length, empty.length, avRoundTrip);
  if (!avRoundTrip) {
    Logger.log("SELF TEST WARNING — availability_slots round-tripped to nothing: %s",
      String(check.values.availability_slots).slice(0, 120));
    return { ok: false, error: "availability did not round-trip", values: check.values };
  }
  Logger.log("SELF TEST schema %s, applications tab %s/%s columns", EKGURU_SCHEMA_VERSION,
    ekColumnReport_(tab).present, EKGURU_APPLICATION_HEADER.length);
  return { ok: true, columns: row.length, values: check.values };
}


/* ==========================================================================
   PART 3 of 3 — UNIFIED ROUTER  (source: Unified.gs)
   -----------------------------------------------------------------------
   The ONE doGet() and doPost(): feed tabs, intake (bookings / contacts /
   reviews / sign-ups), the application seam, owner actions, quota, and the
   EkGuru sheet menu. Contains the consolidated backend's self-test
   (selfTest_) and the onOpen/onEdit entry points.
   ========================================================================== */

/**
 * ============================================================================
 * EkGuru: UNIFIED BACKEND  (live feed + intake, one file, one deployment)
 * ============================================================================
 * WHAT THIS IS
 *   The read side (LIVE FEED: serves the public tabs as CSV) and the write
 *   side (INTAKE: receives applications, reviews, sign-ups, bookings and
 *   contact messages as pending rows) in a SINGLE Apps Script file with a
 *   SINGLE deployment and a SINGLE /exec URL.
 *
 *   Before this file the two halves lived in two projects with two URLs.
 *   Pasting them into one file by hand breaks in two ways that are both
 *   invisible until deploy time: the file ends up with TWO doGet functions
 *   (Apps Script keeps only the last one, so one half silently dies) and
 *   the torn comment between the two halves is a syntax error
 *   ("Unexpected token '*'"). This file is that merge done properly: one
 *   doGet that routes, one doPost, every helper prefixed so nothing
 *   collides. The feed half is byte-identical in behaviour to
 *   apps-script/LiveFeed.gs v1.0.0 and the intake half to
 *   apps-script/Intake.gs v1.2.0 — tools/test-live-feed.js proves it.
 *
 * SETUP (once, about ten minutes)
 *   1. Open the EkGuru DB sheet itself, Extensions, Apps Script. The
 *      project MUST open from that sheet (a bound project). A standalone
 *      project works only if you ALSO do step 6.
 *   2. Delete whatever is in Code.gs and paste THIS whole file.
 *      ⚠️ Do NOT paste this into the payments project (the one whose
 *      Code.gs talks about Razorpay) — two backends in one project break
 *      both. This file belongs to the EkGuru DB workbook, nothing else.
 *   3. Save. The editor must show NO red error. If it does, you pasted
 *      only half the file — select all, paste again.
 *   4. Run selfTest_ once (select it in the toolbar, Run). The log shows
 *      every tab found with its row count, plus intake health. Fix what
 *      it names BEFORE deploying.
 *   5. Deploy, New deployment, Web app. Execute as: Me. Who has access:
 *      Anyone. Copy the /exec URL.
 *   6. (Standalone projects only) Project Settings, Script Properties,
 *      add EKGURU_DB_SPREADSHEET_ID = the id in the EkGuru DB sheet URL.
 *      Bound projects skip this — getActive() already finds the workbook.
 *   7. Paste the SAME /exec URL into js/site-config.js twice: feed.url
 *      AND intake.url. Commit, let Pages deploy. Then open:
 *        <url>?tab=health      feed health (counts only, never contents)
 *        <url>?action=health   intake health (pending-row counts)
 *      Both must say "ok":true. A bare <url> with no parameters answers
 *      a COMBINED health object (feed + intake in one page).
 *   8. Run installTriggers() once, so pasted or imported sheet edits also
 *      clear the 30 second feed cache.
 *   9. UPDATING LATER: paste the new file over the old one, then Manage
 *      deployments, Edit, Version: New version, Deploy. Editing the
 *      EXISTING deployment keeps the URL unchanged — never create a new
 *      deployment for an update, or the site's pasted URL goes stale.
 *
 * THE CONTRACT WITH THE SITE
 *   GET  ?tab=tutors|reviews|settings|support   CSV of that tab (private
 *                                               columns and #help rows removed;
 *                                               reviews = approved rows of
 *                                               reviews_pending, public shape)
 *   GET  ?tab=tutors&format=json                the same tab as JSON
 *                                               {header, rows} (Section 3)
 *   GET  ?tab=health  (or ?tab=, legacy)        feed health, counts only
 *   GET  ?action=health                         intake health, pending counts
 *   GET  ?action=ping&token=…                   pong, ONLY with the right
 *                                               EK_ADMIN_TOKEN (Section 3)
 *   GET  (bare, no parameters)                  combined feed+intake health
 *   POST Content-Type text/plain, JSON body     one intake submission
 *        {kind, consent:true, website:"", fields} → {ok, reference}
 *        kinds: application | review | signup | booking | contact
 *
 * WHAT IS NEVER DONE (these are load-bearing, not decorative)
 *   · the feed never sends a private column (email, notification_email,
 *     formKey, whatsapp, phone-like names) or a #help row — enforced in
 *     readTab_, so a sheet mistake cannot publish an address
 *   · intake never writes to the public tabs (tutors, settings, support) —
 *     every submission lands pending/requested for the owner; reviews are
 *     published from reviews_pending only once the owner marks them approved
 *   · v2.1.0: a saved booking emails the BOOKED TUTOR (private address from
 *     the tutors tab) and the student, with the owner inbox as the fallback
 *     when the tutor has no address — see bookingMail_ in Section 5
 *   · intake never echoes a field back — only a short random reference
 *   · intake never stores an IP address, user agent or cookie
 *   · no workbook id and no Razorpay key is hard-coded anywhere here;
 *     the only id the file knows comes from a Script Property you set
 *
 * FUTURE OPTIONS (Section 1: the EK_ block). Every option below is a flag,
 * not new code: flip it, save, redeploy the SAME deployment. Nothing here
 * needs a second file, ever.
 *   maintenance      whole backend answers "in maintenance" (feeds fall
 *                    back to published output; forms show their offline path)
 *   jsonFormat       ?format=json on any feed tab (default ON — additive)
 *   adminPing        token-gated pong for dashboards and uptime monitors
 *   auditLog         every accepted submission also appends one audit row
 *   digest           dailyDigest_() writes one pending-counts row a day
 *                    (needs a daily time trigger installing on that function)
 *   combinedHealth   bare /exec answers feed+intake health together
 *
 * SECTIONS (search for "SECTION n —" to jump)
 *   0  this header                3  future modules (all flag-gated)
 *   1  EK_ config: every knob     4  live feed (from LiveFeed.gs v1.0.0)
 *   2  the router: doGet/doPost   5  intake (from Intake.gs v1.2.0)
 *                                    6  triggers: onEdit, installTriggers
 * ============================================================================
 */

/* "use strict"; — hoisted to the top of this file (one directive for the whole script) */

/* ============================================================================
   SECTION 1 — EK_ CONFIG: EVERY KNOB IN ONE PLACE
   ----------------------------------------------------------------------------
   Flip a flag, save, redeploy the SAME deployment (Manage deployments →
   Edit → New version → Deploy). No other edit is ever needed: each flag
   below is read live on every request.
   ========================================================================== */
/* 2.3.0 (13 Dec 2026) — version bumped ON PURPOSE.
   The previous bump to 2.2.0 was made in the repository but never deployed,
   so /exec kept answering "unified": "2.2.0" from code that predated the
   payment-mail handler. A version string that stays the same across a real
   change is worse than no version at all: it makes a stale deployment look
   current. Any future change to the router MUST bump this. */
var EK_UNIFIED_VERSION = "2.4.1";
/* Changes whenever anything in this file changes, without needing a human to
   remember. Read it on /exec to tell "old code" from "new code" at a glance. */
var EK_BUILD_STAMP = "2026-12-13T20:30+05:30";

var EK_ = {
  /* Whole-backend maintenance switch. While true, EVERY GET and POST
     answers {ok:false, error:maintenanceMessage}. The site survives this:
     the loaders fall back to the published tabs and the forms show their
     offline path. Default OFF. */
  maintenance: false,
  maintenanceMessage: "EkGuru backend is in maintenance, please try again in a few minutes.",

  /* ?tab=tutors&format=json answers {ok, tab, header, rows} instead of CSV.
     Same cells, same privacy stripping, read-only. Default ON: it is purely
     additive — no CSV client changes behaviour because of it. */
  jsonFormat: true,

  /* ?action=ping&token=… answers {ok:true, pong:true, unified, at} for
     dashboards and uptime monitors. The token MUST equal the EK_ADMIN_TOKEN
     script property; with no property set (the default) every ping is
     refused as "unknown action", so scanners learn nothing. */
  adminPing: true,

  /* Every ACCEPTED submission also appends one row {at, kind, reference,
     tutor} to the audit tab: a small who-submitted-what journal for the
     owner. It never changes the visitor's response, and a failure writing
     it is swallowed. Default OFF — turn on when you want the journal. */
  auditLog: false,
  auditTab: "audit_log",

  /* dailyDigest_() appends one row of pending-row counts a day to the
     digest tab: "12 applications still waiting" without opening the sheet.
     TWO steps to arm: set this true AND install a daily time trigger on
     dailyDigest_ (Triggers → Add trigger → dailyDigest_ → Time-driven →
     Day timer). Default OFF. It sends no email, ever. */
  digest: false,
  digestTab: "digest_log",

  /* A bare /exec (no tab=, no action=) answers combined feed+intake health
     in one object. Legacy clients always send tab= or action=, so this
     changes nothing for the site. Default ON. */
  combinedHealth: true,

  /* v2.1.0 — BOOKING MAIL FROM THE SERVER.
     The browser cannot know a tutor's private address (the feed strips
     email / notification_email on purpose), so a booking mail sent from the
     page could only ever reach the relay owner's inbox — which is exactly the
     bug reported: "mail EkGuruLearning ke paas hi aata hai, tutor ke paas
     nahi". This script HAS the tutors tab, so it sends the notification
     itself, as the deploying Gmail account, the moment a booking row is saved:
       1. tutor notification   → tutors.notification_email, else tutors.email,
                                 else tutors.formkey (when it is an address)
       2. student receipt      → the student's own address
       3. FALLBACK             → when the tutor has no usable address, or
                                 Gmail refuses, the owner inbox gets the same
                                 notification with a [FORWARD TO <tutor>] subject
                                 so a booking is never silent.
     Every outcome is written back into the booking row (tutor_email,
     email_delivery) and returned to the page as {mail:{tutor,student}} so the
     site can skip its own duplicate send. Script Properties override these:
       BOOKING_MAIL_ENABLED = false   switch it off
       BOOKING_OWNER_INBOX  = …       where the fallback goes */
  bookingMail: true,
  bookingOwnerInbox: "EkGuruLearning@gmail.com",
  bookingSenderName: "EkGuru",
  bookingSiteUrl: "https://ekguru.shop/"
};

/* ============================================================================
   SECTION 2 — THE ROUTER: ONE doGet, ONE doPost
   ----------------------------------------------------------------------------
   WHY. Apps Script allows only one doGet and one doPost per project. The old
   setup kept them in two projects; this file keeps them in two FUNCTIONS
   (feedGet_ in Section 4, intakeGet_/intakePost_ in Section 5) and routes:

     a tab= parameter      → the feed (CSV, or JSON with &format=json)
     ?action=health        → intake health (pending-row counts)
     ?action=ping&token=…  → pong iff the token matches EK_ADMIN_TOKEN
     any other action=     → {ok:false, error:"unknown action"}
     neither               → combined health (or legacy feed health)

   If BOTH tab= and action= arrive, tab= wins — no legacy client sends both.
   ========================================================================== */
function doGet(e) {
  if (EK_.maintenance) return intakeJson_({ ok: false, error: EK_.maintenanceMessage });
  var p = (e && e.parameter) || {};
  var tab = String(p.tab || "").toLowerCase();
  var action = String(p.action || "").toLowerCase();

  /* Feed routes — behaviour identical to standalone LiveFeed.gs. */
  if (tab) {
    if (EK_.jsonFormat && String(p.format || "").toLowerCase() === "json" &&
        tab !== "" && tab !== "health") {
      return feedJson_(tab);
    }
    return feedGet_(e);
  }

  /* Application backend v2 (ApplicationIntake.gs). Answers only its own
     action and returns null for anything else, so every route below is
     unchanged when that file is not pasted yet. */
  if (typeof ekApplicationGet_ === "function") {
    var ekGet = ekApplicationGet_(e);
    if (ekGet) return ekGet;
  }

  /* Intake routes — behaviour identical to standalone Intake.gs. */
  if (action === "health") return intakeGet_(e);
  if (action === "ping") return adminPing_(String(p.token || ""));
  if (action) return intakeJson_({ ok: false, error: "unknown action" });

  /* Bare /exec: combined health. Handy in a browser tab after deploying. */
  if (EK_.combinedHealth) {
    return intakeJson_({
      ok: true,
      unified: EK_UNIFIED_VERSION,
      /* "build" answers the question that cost a whole debugging round:
         is the code answering me the code I pasted? If a deployment says
         2.2.0 when the source says 2.3.0, the deployment is stale — the
         fix is Deploy > Manage deployments > new version, not more code.
         The other two flags prove the report receiver is wired. */
      build: EK_BUILD_STAMP,
      accepts_payment_mail: true,
      accepts_problem: true,
      at: new Date().toISOString(),
      feed: buildHealth_(),
      intake: intakeHealth_()
    });
  }
  return feedGet_(e);
}

function doPost(e) {
  if (EK_.maintenance) return intakeJson_({ ok: false, error: EK_.maintenanceMessage });
  /* THE SAFETY NET (13 Dec 2026). Before this, anything that threw inside
     intakePost_ reached Google as a 500 and the visitor saw a dead page while
     the owner saw nothing at all. Now the failure is captured, written to
     error_log, and the visitor still gets a usable JSON answer. */
  var res;
  try {
    res = intakePost_(e);
  } catch (err) {
    try {
      var body = JSON.parse(String((e && e.postData && e.postData.contents) || "{}"));
      ekLogCrash_("router", "doPost threw before answering (" + (body && body.kind ? body.kind : "no kind") + ")", err, body && body.reference);
    } catch (ignore) {
      ekLogCrash_("router", "doPost threw before answering (body unreadable)", err, "");
    }
    return intakeJson_({ ok: false, error: "Something went wrong on our side. Please try again, or email us." });
  }

  /* Optional audit row (EK_.auditLog). intakePost_ has already answered;
     this never changes the visitor's response. */
  if (EK_.auditLog) {
    try {
      var body = JSON.parse(String((e && e.postData && e.postData.contents) || "{}"));
      var out = JSON.parse(res.getContent());
      if (out && out.ok && body && body.kind && INTAKE_KINDS[body.kind]) {
        audit_(body, out.reference);
      }
    } catch (err) { /* an audit failure must never fail a submission */ }
  }
  return res;
}

/* ============================================================================
   SECTION 3 — FUTURE MODULES. Every one is flag-gated in EK_ above.
   Nothing here runs unless its flag says so.
   ========================================================================== */

/* ?tab=X&format=json — the same cells the CSV carries (same privacy
   stripping, same #help removal), as {ok, tab, header, rows}. For future
   dashboards and scripts; the site's loaders keep using CSV. */
function feedJson_(tab) {
  if (!FEED_TABS[tab]) {
    return intakeJson_({ ok: false, error: "unknown tab", tabs: Object.keys(FEED_TABS) });
  }
  var t = readTab_(tab);
  return intakeJson_({
    ok: true,
    tab: tab,
    header: t.header,
    rows: t.rows,
    privateColumnsRemoved: t.dropped
  });
}

/* ?action=ping&token=… — pong for dashboards and uptime monitors. Refusals
   deliberately mimic "unknown action" so a scanner cannot tell the ping
   exists. Set the token in Project Settings → Script Properties:
   EK_ADMIN_TOKEN = a long random string only you know. */
function adminPing_(token) {
  var want = "";
  try {
    want = String(PropertiesService.getScriptProperties().getProperty("EK_ADMIN_TOKEN") || "");
  } catch (err) {}
  if (!EK_.adminPing || !want || String(token || "") !== want) {
    return intakeJson_({ ok: false, error: "unknown action" });
  }
  return intakeJson_({ ok: true, pong: true, unified: EK_UNIFIED_VERSION, at: new Date().toISOString() });
}

/* One audit row per accepted submission. Called by the doPost router only
   while EK_.auditLog is true. Columns: at | kind | reference | tutor. */
function audit_(body, reference) {
  var ss = intakeSpreadsheet_();
  var tab = ss.getSheetByName(EK_.auditTab);
  if (!tab) tab = ss.insertSheet(EK_.auditTab);
  if (tab.getLastRow() === 0) {
    tab.appendRow(["at", "kind", "reference", "tutor"]);
    tab.setFrozenRows(1);
  }
  var f = (body && body.fields) || {};
  tab.appendRow([new Date(), String((body && body.kind) || ""),
    String(reference || ""), String(f.tutor_id || f.tutor || "")]);
}

/* One digest row a day: pending counts across the five intake tabs, so the
   owner sees "12 applications still waiting" without opening the sheet.
   Arming takes TWO steps (see EK_.digest): the flag AND a daily time
   trigger on this function. Sends no email, ever. */
function dailyDigest_() {
  if (!EK_.digest) return "digest is off (EK_.digest is false)";
  var ss = intakeSpreadsheet_();
  var tab = ss.getSheetByName(EK_.digestTab);
  if (!tab) tab = ss.insertSheet(EK_.digestTab);
  if (tab.getLastRow() === 0) {
    tab.appendRow(["at", "applications", "reviews_pending", "contacts", "signups", "bookings"]);
    tab.setFrozenRows(1);
  }
  var h = intakeHealth_();
  var p = (h && h.pendingRows) || {};
  tab.appendRow([new Date(), p.applications || 0, p.reviews_pending || 0,
    p.contacts || 0, p.signups || 0, p.bookings || 0]);
  return "digest written";
}

/* Run this from the editor BEFORE deploying (toolbar → selfTest_ → Run).
   It reads every feed tab and the intake health and logs one JSON summary.
   It writes NOTHING (no rows, no tabs) — the only way it can fail is if a
   tab the file needs is missing or the project is not bound to the EkGuru
   DB sheet (see setup step 6 in the header). */
function selfTest_() {
  var out = { unified: EK_UNIFIED_VERSION, tabs: {}, intake: null };
  Object.keys(FEED_TABS).forEach(function (t) {
    try {
      var r = readTab_(t);
      out.tabs[t] = { found: !r.missing, rows: r.rows.length, columns: r.header.length };
    } catch (err) {
      out.tabs[t] = { error: String(err).slice(0, 120) };
    }
  });
  try {
    out.intake = intakeHealth_();
  } catch (err) {
    out.intake = { error: String(err).slice(0, 160) };
  }
  var text = JSON.stringify(out);
  try { Logger.log(text); } catch (err) {}
  return text;
}

/* ==========================================================================
   SECTION 4 - LIVE FEED (behaviour-identical to LiveFeed.gs v1.0.0)
   --------------------------------------------------------------------------
   Only two things changed from the standalone file: the old doGet is now
   feedGet_ (the router in Section 2 calls it), and the cache-clearing
   triggers moved to Section 6. Everything else is verbatim.
   ========================================================================== */
var FEED_VERSION = "1.0.1";
var FEED_CACHE_SECONDS = 30;
var FEED_CACHE_PREFIX = "ekguru-feed-v1:";

/* Tab name (case-insensitive) first, then the permanent gid from the old
   published links. A gid never changes, a name can be edited by accident. */
var FEED_TABS = {
  tutors:   { names: ["tutors"],                          gid: 1631273256 },
  /* v2.1.0 — ONE review tab. The old separate "reviews" tab is retired:
     every review a student submits lands in reviews_pending, the owner
     approves it THERE (status = approved, or approved = yes), and the feed
     publishes only those rows — mapped to the public column names the site
     has always read (tutor, name, date, stars, text, source, status). The
     old "reviews" tab is no longer read at all; delete it from the workbook
     when convenient. See reviewsFeed_() below. */
  reviews:  { names: ["reviews_pending"],                 gid: -1, pending: true },
  settings: { names: ["settings"],                        gid: 1658518385 },
  support:  { names: ["support", "payments", "support-payments"], gid: 1041390059 }
};

/* Values in reviews_pending.status (or an optional approved column) that
   publish a review. Anything else — pending, blank, rejected, hidden,
   spam — stays private. Case-insensitive. */
var REVIEW_APPROVED_VALUES = ["approved", "approve", "live", "published", "publish", "yes", "y", "true", "1", "ok"];

/* Columns removed by exact name (case-insensitive). */
var FEED_PRIVATE_EXACT = [
  "email", "notification_email", "notificationemail", "formkey",
  "whatsapp", "phone", "mobile", "contact"
];

/* Columns removed because the name looks sensitive. "key" is NOT in this
   list on purpose: the settings tab has a column called key. */
var FEED_PRIVATE_PATTERN = /phone|mobile|password|passcode|secret|token|aadhaar|aadhar|bank|upi|ifsc|account.?no|card/i;

/* ----------------------------------------------------------------------------
   Feed entry — called by the router doGet() above. Behaviour is identical
   to the standalone LiveFeed.gs: ?tab=tutors|reviews|settings|support serves
   CSV, ?tab=health (or an empty tab) serves feed health JSON.
   -------------------------------------------------------------------------- */
function feedGet_(e) {
  var tab = String((e && e.parameter && e.parameter.tab) || "").toLowerCase();

  if (tab === "" || tab === "health") {
    return jsonOut_(buildHealth_());
  }
  if (!FEED_TABS[tab]) {
    return jsonOut_({ ok: false, error: "unknown tab", tabs: Object.keys(FEED_TABS) });
  }

  var csv = readCached_(tab);
  return ContentService.createTextOutput(csv).setMimeType(ContentService.MimeType.CSV);
}

/* ----------------------------------------------------------------------------
   Cache. 30 seconds, cleared on every edit. A value over 100 KB cannot be
   cached by Apps Script, so it is simply rebuilt each time.
   -------------------------------------------------------------------------- */
function readCached_(tab) {
  var cache = CacheService.getScriptCache();
  var key = FEED_CACHE_PREFIX + tab;
  var hit = cache.get(key);
  if (hit !== null && hit !== undefined) return hit;

  var csv = buildCsv_(tab);
  try { cache.put(key, csv, FEED_CACHE_SECONDS); } catch (err) { /* too large: skip */ }
  return csv;
}

/* ----------------------------------------------------------------------------
   Building the CSV
   -------------------------------------------------------------------------- */
function findSheet_(tab) {
  var spec = FEED_TABS[tab];
  var ss = SpreadsheetApp.getActive();
  var sheets = ss.getSheets();
  var i, n;

  for (i = 0; i < sheets.length; i++) {
    n = String(sheets[i].getName()).trim().toLowerCase();
    if (spec.names.indexOf(n) !== -1) return sheets[i];
  }
  for (i = 0; i < sheets.length; i++) {
    if (sheets[i].getSheetId() === spec.gid) return sheets[i];
  }
  return null;
}

function isPrivateColumn_(header) {
  var h = String(header || "").trim().toLowerCase();
  if (!h) return false;
  if (FEED_PRIVATE_EXACT.indexOf(h) !== -1) return true;
  return FEED_PRIVATE_PATTERN.test(h);
}

/* Returns { header: [...], rows: [[...]], dropped: [...] } with private
   columns and help rows already removed. */
function readTab_(tab) {
  if (FEED_TABS[tab] && FEED_TABS[tab].pending) return reviewsFeed_(tab);
  var sheet = findSheet_(tab);
  if (!sheet) return { header: [], rows: [], dropped: [], missing: true };

  var values = sheet.getDataRange().getDisplayValues();
  if (!values.length) return { header: [], rows: [], dropped: [] };

  var header = values[0].map(function (h) { return String(h).trim(); });
  var keep = [];
  var dropped = [];
  header.forEach(function (h, idx) {
    if (isPrivateColumn_(h)) { if (h) dropped.push(h); }
    else keep.push(idx);
  });

  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var first = String(row[0] == null ? "" : row[0]).trim();
    var blank = row.every(function (c) { return String(c).trim() === ""; });
    if (blank) continue;
    if (first.charAt(0) === "#") continue;      /* the help row */
    rows.push(keep.map(function (idx) { return row[idx] === undefined ? "" : row[idx]; }));
  }

  return {
    header: keep.map(function (idx) { return header[idx]; }),
    rows: rows,
    dropped: dropped
  };
}

/* ----------------------------------------------------------------------------
   v2.1.0 — PUBLISHED REVIEWS COME FROM reviews_pending, APPROVED ROWS ONLY
   ----------------------------------------------------------------------------
   reviews_pending columns (written by intake):
     timestamp | reference | status | tutor_id | reviewer_name | stars | text |
     lesson_date | contact_email | booking_id | notes
   Public shape the site reads (js/reviews.js, unchanged):
     tutor | name | date | stars | text | source | status
   A row is published when status (or an optional "approved" column) is one of
   REVIEW_APPROVED_VALUES. contact_email, booking_id, reference, timestamp and
   notes are never sent — the public shape simply has no column for them.
   -------------------------------------------------------------------------- */
function reviewsFeed_(tab) {
  var sheet = findSheet_(tab);
  /* 2.4.1 — a `product` column joins the feed. One reviews tab now serves
     two surfaces: a row with tutor_id belongs to a tutor profile, a row
     with product belongs to a book page. js/reviews.js splits them; the
     column is added at the END so every existing consumer that reads by
     position (none should, but) still finds its columns where they were.
     A book row with no tutor escapes as an empty string, which the site
     already treats as "not a tutor row". */
  var out = { header: ["tutor", "name", "date", "stars", "text", "source", "status", "product"],
              rows: [], dropped: ["contact_email", "booking_id", "reference", "timestamp", "notes"] };
  if (!sheet) { out.missing = true; return out; }
  var range = sheet.getDataRange();
  var values = range.getDisplayValues();
  /* raw cells too: a date the owner typed, or the form's timestamp, is a real
     Date object here, and formatting THAT is the only locale-proof way to get
     YYYY-MM-DD (the display text is 16/11/2026 in this en_GB workbook). */
  var raw = range.getValues();
  if (values.length < 2) return out;
  var header = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  function col(name) { return header.indexOf(name); }
  var cProduct = col("product");
  var cStatus = col("status"), cApproved = col("approved"), cTutor = col("tutor_id"),
      cName = col("reviewer_name"), cStars = col("stars"), cText = col("text"),
      cDate = col("lesson_date"), cTs = col("timestamp");
  if (cTutor === -1) cTutor = col("tutor");
  if (cName === -1) cName = col("name");
  if (cDate === -1) cDate = col("date");
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var first = String(row[0] == null ? "" : row[0]).trim();
    if (first.charAt(0) === "#") continue;
    if (row.every(function (c) { return String(c).trim() === ""; })) continue;
    var flag = "";
    if (cApproved !== -1) flag = String(row[cApproved] || "").trim().toLowerCase();
    if (!flag && cStatus !== -1) flag = String(row[cStatus] || "").trim().toLowerCase();
    if (REVIEW_APPROVED_VALUES.indexOf(flag) === -1) continue;   /* pending / rejected: private */
    /* lesson_date is optional on the form; fall back to the day the review
       arrived. v2.1.1 (17 Nov 2026): BUG — the fallback read the DISPLAY text
       "16/11/2026 11:24:13" as month/day and emitted "2026-16-11", which the
       site's validator rejected, so every approved review without a lesson
       date was silently dropped. Dates now come from the raw Date cell when
       there is one, else are parsed day-first (the workbook locale). */
    var date = isoDate_(cDate !== -1 ? raw[r][cDate] : null, cDate !== -1 ? row[cDate] : "");
    if (!date && cTs !== -1) date = isoDate_(raw[r][cTs], row[cTs]);
    out.rows.push([
      cTutor !== -1 ? String(row[cTutor] || "").trim().toLowerCase() : "",
      cName !== -1 ? String(row[cName] || "").trim() : "",
      date,
      cStars !== -1 ? String(row[cStars] || "").trim() : "",
      cText !== -1 ? String(row[cText] || "").trim() : "",
      "ekguru",
      "live",
      cProduct !== -1 ? String(row[cProduct] || "").trim().toLowerCase() : ""
    ]);
  }
  return out;
}

/* YYYY-MM-DD from a sheet cell: a Date object (formatted in the script's
   timezone), an ISO string, or a day-first d/m/yyyy display string. Month-first
   is only assumed when the first number cannot be a day (e.g. 11/16/2026). */
function isoDate_(rawCell, display) {
  if (rawCell instanceof Date && !isNaN(rawCell.getTime())) {
    return Utilities.formatDate(rawCell, Session.getScriptTimeZone() || "Asia/Kolkata", "yyyy-MM-dd");
  }
  var v = String(display == null ? (rawCell == null ? "" : rawCell) : display).trim();
  var m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (m) {
    var mo = Number(m[2]), d = Number(m[3]);
    if (mo > 12 && d <= 12) { var t = mo; mo = d; d = t; }
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return "";
    return m[1] + "-" + ("0" + mo).slice(-2) + "-" + ("0" + d).slice(-2);
  }
  m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})/.exec(v);
  if (m) {
    var a = Number(m[1]), b = Number(m[2]), day = a, mon = b;
    if (a <= 12 && b > 12) { day = b; mon = a; }
    if (mon < 1 || mon > 12 || day < 1 || day > 31) return "";
    return m[3] + "-" + ("0" + mon).slice(-2) + "-" + ("0" + day).slice(-2);
  }
  return "";
}

function csvCell_(v) {
  var s = String(v == null ? "" : v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

function buildCsv_(tab) {
  var t = readTab_(tab);
  var lines = [t.header.map(csvCell_).join(",")];
  t.rows.forEach(function (row) { lines.push(row.map(csvCell_).join(",")); });
  return lines.join("\r\n") + "\r\n";
}

/* ----------------------------------------------------------------------------
   Health: counts only. Never any cell contents.
   -------------------------------------------------------------------------- */
function buildHealth_() {
  var out = { ok: true, version: FEED_VERSION, at: new Date().toISOString(), cacheSeconds: FEED_CACHE_SECONDS, tabs: {} };
  Object.keys(FEED_TABS).forEach(function (tab) {
    var t = readTab_(tab);
    var info = { found: !t.missing, rows: t.rows.length, columns: t.header.length, privateColumnsRemoved: t.dropped.length };
    if (tab === "reviews") info.source = "reviews_pending (approved rows only)";
    if (tab === "tutors" && !t.missing) {
      var a = t.header.map(function (h) { return h.toLowerCase(); }).indexOf("approved");
      info.hasApprovedColumn = a !== -1;
      if (a !== -1) {
        info.approved = t.rows.filter(function (r) { return /^(yes|true|1|y|approved)$/i.test(String(r[a]).trim()); }).length;
      }
    }
    out.tabs[tab] = info;
  });
  return out;
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
/* ==========================================================================
   SECTION 5 - INTAKE (behaviour-identical to Intake.gs v1.2.0)
   --------------------------------------------------------------------------
   Only the entry names changed from the standalone file: doGet is now
   intakeGet_ and doPost is now intakePost_ (the router in Section 2 calls
   them). Everything else is verbatim.
   ========================================================================== */
var INTAKE_VERSION = "1.4.0";
var INTAKE_MAX_BYTES = 12000;
var INTAKE_HOURLY_CAP = 30;   /* per kind, whole site */
var INTAKE_DAILY_CAP = 150;   /* per kind, whole site */

/* Every field the site may send, with its rule. Anything not listed is dropped. */
var INTAKE_KINDS = {
  application: {
    tab: "applications",
    header: ["timestamp", "reference", "status", "approved", "name", "email", "city", "country",
             "subject", "experience", "rate_usd", "availability", "bio", "photo_link",
             "video_link", "languages", "notes"],
    fields: {
      name:         { type: "text",  max: 80,   required: true },
      email:        { type: "email", max: 120,  required: true },
      city:         { type: "text",  max: 80 },
      country:      { type: "text",  max: 60 },
      subject:      { type: "text",  max: 60,   required: true },
      experience:   { type: "text",  max: 300 },
      rate_usd:     { type: "int",   min: 1, max: 200 },
      availability: { type: "text",  max: 300 },
      bio:          { type: "text",  max: 1500, required: true },
      photo_link:   { type: "url",   max: 300 },
      video_link:   { type: "url",   max: 300 },
      languages:    { type: "text",  max: 120 },
      notes:        { type: "text",  max: 500 }
    }
  },
  review: {
    tab: "reviews_pending",
    header: ["timestamp", "reference", "status", "tutor_id", "reviewer_name", "stars",
             "text", "lesson_date", "contact_email", "booking_id", "notes"],
    fields: {
      tutor_id:      { type: "slug",  max: 60,  required: true },
      reviewer_name: { type: "text",  max: 60,  required: true },
      stars:         { type: "int",   min: 1, max: 5, required: true },
      text:          { type: "text",  max: 800, required: true },
      lesson_date:   { type: "date" },
      contact_email: { type: "email", max: 120 },
      /* GENUINE-REVIEW GATE (v1.2.0). The reviewer must enter the booking
         reference they were given when they booked the lesson. The server
         then checks that a booking row exists in the bookings tab with that
         booking_ref AND that row's tutor_id matches the tutor under review.
         A review without a matching booking is refused: it keeps the review
         list a record of real students, not of strangers. */
      booking_id:    { type: "text",  max: 20,  required: true }
    }
  },
  /* BOOK reviews (2.4.1). A book has no booking row, so the genuine-review
     gate uses the thing a book buyer actually has: the PAID ORDER id that
     was mailed to them and shown on their receipt. The order id is checked
     against the paid-order rows the Worker writes before it touches D1.
     No matching paid order -> no review. That is the whole gate, and it is
     the same principle as the tutor one: a review is a record of a real
     buyer, not of a stranger with an opinion.

     ⚠️  Requires EK_REPORT_SECRET? No — this is a public form, like every
     other intake kind. What protects it is that an order id cannot be
     guessed (it is a v4 UUID minted by the Worker at checkout) and that a
     row must exist for it in `paid_orders`. */
  book_review: {
    tab: "book_reviews_pending",
    header: ["timestamp", "reference", "status", "product", "reviewer_name", "stars",
             "text", "contact_email", "order_id", "notes"],
    fields: {
      product:       { type: "slug",  max: 20,  required: true },
      reviewer_name: { type: "text",  max: 60,  required: true },
      stars:         { type: "int",   min: 1, max: 5, required: true },
      text:          { type: "text",  max: 800, required: true },
      contact_email: { type: "email", max: 120 },
      order_id:      { type: "text",  max: 60,  required: true }
    }
  },
  /* Contact-form messages (v1.2.0). Same contract as the other kinds:
     pending row for the owner, nothing echoed back except a reference. */
  contact: {
    tab: "contacts",
    header: ["timestamp", "reference", "status", "name", "email", "subject",
             "topic", "message", "page", "ref", "replied_at", "reply_note"],
    fields: {
      name:    { type: "text",  max: 80,  required: true },
      email:   { type: "email", max: 120, required: true },
      subject: { type: "text",  max: 120 },
      topic:   { type: "text",  max: 60 },
      message: { type: "text",  max: 4000, required: true },
      page:    { type: "url",   max: 300 },
      ref:     { type: "text",  max: 20 }
    }
  },
  signup: {
    tab: "signups",
    header: ["timestamp", "reference", "status", "name", "email", "goal", "level", "source", "notes"],
    fields: {
      name:   { type: "text",  max: 60 },
      email:  { type: "email", max: 120, required: true },
      goal:   { type: "enum",  values: ["Speak with family", "Travel", "Work", "Study", "Culture", "Just curious"], required: true },
      level:  { type: "enum",  values: ["Never studied", "A1 to A2", "B1 and above", "Not sure"] },
      source: { type: "text",  max: 60 }
    }
  },
  /* A lesson booking request. Columns match the "bookings" tab, which
     keeps every detail the booking email carries, so nothing is lost if
     an email is deleted or a mail provider fails. */
  booking: {
    tab: "bookings",
    header: ["booking_ref", "requested_at", "tutor_id", "student_name", "student_email",
             "student_whatsapp", "preferred_times_ist", "status", "confirmed_time_ist",
             "tutor_reply_at", "notes", "lesson", "price_usd", "student_level", "student_goal",
             "student_timezone", "source_page", "tutor_email", "sent_via", "email_delivery"],
    fields: {
      booking_ref:        { type: "text",  max: 20,  required: true },
      tutor_id:           { type: "slug",  max: 60,  required: true },
      student_name:       { type: "text",  max: 60,  required: true },
      student_email:      { type: "email", max: 120, required: true },
      student_whatsapp:   { type: "text",  max: 30 },
      preferred_times_ist:{ type: "text",  max: 120, required: true },
      lesson:             { type: "text",  max: 60 },
      price_usd:          { type: "text",  max: 12 },
      student_level:      { type: "text",  max: 60 },
      student_goal:       { type: "text",  max: 200 },
      student_timezone:   { type: "text",  max: 60 },
      source_page:        { type: "url",   max: 300 },
      tutor_email:        { type: "email", max: 120 },
      sent_via:           { type: "text",  max: 60 },
      email_delivery:     { type: "text",  max: 120 }
    }
  }
};

/* ----------------------------------------------------------------------------
   Intake entries — called by the router doGet()/doPost() above.
   intakeGet_ answers ?action=health; intakePost_ accepts the five
   submission kinds. Behaviour is identical to Intake.gs v1.2.0.
   -------------------------------------------------------------------------- */
function intakeGet_(e) {
  var action = String((e && e.parameter && e.parameter.action) || "health");
  if (action !== "health") return intakeJson_({ ok: false, error: "unknown action" });
  return intakeJson_(intakeHealth_());
}

function intakePost_(e) {
  try {
    var raw = String((e && e.postData && e.postData.contents) || "");
    if (!raw) return intakeJson_({ ok: false, error: "empty request" });
    if (raw.length > INTAKE_MAX_BYTES) return intakeJson_({ ok: false, error: "too large" });

    var body;
    try { body = JSON.parse(raw); } catch (err) { return intakeJson_({ ok: false, error: "not JSON" }); }

    /* Application backend v2 (ApplicationIntake.gs). Handles kind
       "application" and the three ek* actions; returns null for
       everything else, so reviews, bookings, contacts and sign-ups keep
       going through the code below exactly as before. */
    /* Honeypot: a real person never sees this box. Pretend success, store
       nothing. This MUST run before any handler that writes a row — the
       application seam below used to run first, so a filled honeypot still
       produced a stored application and an email to the owner. Owner actions
       carry no `website` field, so they are unaffected. */
    if (String(body.website || "").trim() !== "") {
      return intakeJson_({ ok: true, reference: "EG-" + intakeRef_() });
    }

    /* Diagnostic reporting (13 Dec 2026). These two kinds exist so a failure
       that happens OUTSIDE Apps Script — in the Cloudflare Worker, in Resend,
       or in the browser — can still land in the sheet. They are checked
       before the normal intake path because they carry no consent field and
       must never create a visitor row. Both only ever write to error_log. */
    if (String(body.kind || "") === "problem") {
      return intakeJson_(ekAcceptProblemReport_(body));
    }
    if (String(body.kind || "") === "payment-mail") {
      return intakeJson_(ekReportPaymentMail_(body));
    }
    /* The confirmation channel. Written for every paid order the Worker
       accepts, BEFORE it writes to D1, so a sale survives the database
       disappearing. Calm on purpose — see ekRecordPaidOrder_ above. */
    if (String(body.kind || "") === "paid-order") {
      return intakeJson_(ekRecordPaidOrder_(body));
    }

    if (typeof ekApplicationAction_ === "function") {
      var ekHandled = ekApplicationAction_(body);
      if (ekHandled) return ekHandled;
    }

    /* Owner action, not a visitor submission: the admin dashboard
       calls this AFTER a reply email has been sent, so the contacts
       tab shows status = "replied". No consent, no quota, no new row. */
    if (String(body.action || "") === "markReplied") {
      return intakeJson_(markContactReplied_(
        String(body.ref || ""), String(body.email || ""), String(body.note || "")));
    }

    var kind = String(body.kind || "");
    var spec = INTAKE_KINDS[kind];
    if (!spec) return intakeJson_({ ok: false, error: "unknown kind" });
    if (body.consent !== true) return intakeJson_({ ok: false, error: "consent is needed so we can reply to you" });

    var clean = intakeValidate_(spec, body.fields || {});
    if (clean.error) return intakeJson_({ ok: false, error: clean.error });

    /* GENUINE-REVIEW GATE — verify the booking reference against the
       bookings tab BEFORE anything is written. If the booking does not
       exist (or belongs to another tutor), the review is refused and
       nothing lands in reviews_pending. */
    if (kind === "review") {
      var gate = intakeReviewGate_(clean.values.booking_id, clean.values.tutor_id);
      if (!gate.ok) return intakeJson_({ ok: false, error: gate.error });
      /* Store the reference the way the bookings tab spells it, so the
         owner can match the two rows by eye. */
      clean.values.booking_id = intakeNormRef_(clean.values.booking_id);
    }

    /* Same idea for books: the gate is the order id on the buyer's receipt,
       checked against the paid_orders ledger. */
    if (kind === "book_review") {
      var bgate = intakeBookReviewGate_(clean.values.order_id, clean.values.product);
      if (!bgate.ok) return intakeJson_({ ok: false, error: bgate.error });
    }

    var quota = intakeQuota_(kind);
    if (!quota.ok) return intakeJson_({ ok: false, error: quota.error });

    var ref = intakeRef_();
    var saved = intakeAppend_(kind, spec, ref, clean.values);
    /* A booking is confirmed by its own booking_ref (the same code the
       student sees and the email carries), not by a second server code. */
    var answer = { ok: true, reference: saved.reference, duplicate: saved.duplicate === true };
    /* v2.1.0 — notify the booked tutor from here (see bookingMail_). A
       duplicate submit never re-sends; a mail failure never fails the
       booking — the row is already saved and the outcome is written on it. */
    if (kind === "booking" && saved.duplicate !== true) {
      try { answer.mail = bookingMail_(saved.reference, clean.values); }
      catch (mailErr) { answer.mail = { tutor: "failed", student: "failed", note: "mail error" }; }
    }
    return intakeJson_(answer);
  } catch (err) {
    /* never leak a stack trace or a field value to the visitor */
    return intakeJson_({ ok: false, error: "could not save, please email us instead" });
  }
}

/* ----------------------------------------------------------------------------
   Validation
   -------------------------------------------------------------------------- */
function intakeValidate_(spec, fields) {
  var out = {};
  var names = Object.keys(spec.fields);
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    var rule = spec.fields[name];
    var raw = fields[name];
    var s = raw === undefined || raw === null ? "" : String(raw).trim();

    if (!s) {
      if (rule.required) return { error: name.replace(/_/g, " ") + " is needed" };
      out[name] = "";
      continue;
    }
    if (s.length > (rule.max || 500)) return { error: name.replace(/_/g, " ") + " is too long" };

    if (rule.type === "email") {
      if (!/^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/.test(s)) return { error: "that email does not look right" };
    } else if (rule.type === "url") {
      if (!/^https:\/\/[^\s<>"']+$/.test(s)) return { error: name.replace(/_/g, " ") + " must start with https://" };
    } else if (rule.type === "int") {
      var n = Math.round(Number(s));
      if (!isFinite(n) || n < rule.min || n > rule.max) return { error: name.replace(/_/g, " ") + " must be a whole number from " + rule.min + " to " + rule.max };
      s = String(n);
    } else if (rule.type === "slug") {
      if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(s)) return { error: "tutor id is not valid" };
    } else if (rule.type === "date") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { error: "date must be YYYY-MM-DD" };
    } else if (rule.type === "enum") {
      if (rule.values.indexOf(s) === -1) return { error: name.replace(/_/g, " ") + " is not one of the options" };
    } else {
      /* plain text: no markup, no formula injection */
      s = s.replace(/[<>]/g, "");
      if (/^[=+\-@]/.test(s)) s = "'" + s;
    }
    out[name] = s;
  }
  return { values: out };
}

/* ----------------------------------------------------------------------------
   Genuine-review gate (v1.2.0)
   The review's booking_id must match a row in the bookings tab whose
   tutor_id is the tutor being reviewed. Read-only: never writes.
   ---------------------------------------------------------------------------- */
/* How a human types a booking reference (16 Nov 2026, real-life test):
   "ek-ab2cd3", " EK-AB2CD3 ", "EK AB2CD3", "EKAB2CD3", "EK–AB2CD3" (a
   phone's long dash). All of them mean EK-AB2CD3, and all of them used
   to be refused as "not found" because the gate compared raw strings.
   Both sides of the comparison now pass through this. */
function intakeNormRef_(v) {
  var s = String(v == null ? "" : v).toUpperCase();
  s = s.replace(/[\u2010-\u2015\u2212]/g, "-");   /* unicode dashes -> "-" */
  s = s.replace(/[\s_]+/g, "");                    /* no spaces anywhere */
  s = s.replace(/^EK-*/, "EK-");                   /* EKAB2CD3 / EK--AB2CD3 -> EK-AB2CD3 */
  return s;
}

function intakeReviewGate_(bookingId, tutorId) {
  var id = intakeNormRef_(bookingId);
  if (!id) return { ok: false, error: "booking reference is needed to verify this review" };
  try {
    var ss = intakeSpreadsheet_();
    var tab = ss.getSheetByName(INTAKE_KINDS.booking.tab);
    if (!tab) return { ok: false, error: "that booking reference was not found" };
    var last = tab.getLastRow();
    if (last < 2) return { ok: false, error: "that booking reference was not found" };
    /* Column A is booking_ref, column C is tutor_id. Read the column pair
       at once — one getRange pair, not a per-row read. */
    var refs = tab.getRange(2, 1, last - 1, 1).getValues();
    var tutors = tab.getRange(2, 3, last - 1, 1).getValues();
    for (var i = 0; i < refs.length; i++) {
      if (intakeNormRef_(refs[i][0]) === id) {
        var tid = String((tutors[i] && tutors[i][0]) || "").trim();
        if (tid === String(tutorId || "").trim()) return { ok: true };
        /* The booking exists but for a different tutor: the reviewer may
           have mistyped the reference, or is reviewing the wrong tutor. */
        return { ok: false, error: "that booking reference belongs to a different tutor" };
      }
    }
    return { ok: false, error: "that booking reference was not found" };
  } catch (err) {
    /* A gate failure must not take the whole intake down; fail closed
       (refuse the review) rather than write an unverified one. */
    return { ok: false, error: "we could not verify that booking reference, so the review was not saved" };
  }
}

/* ----------------------------------------------------------------------------
   Quota. Stored in CacheService (cleared after its window), no identity.
   -------------------------------------------------------------------------- */
function intakeQuota_(kind) {
  var cache = CacheService.getScriptCache();
  var day = Utilities.formatDate(new Date(), "GMT+05:30", "yyyyMMdd");
  var hour = Utilities.formatDate(new Date(), "GMT+05:30", "yyyyMMddHH");
  var hKey = "intake-h-" + kind + "-" + hour;
  var dKey = "intake-d-" + kind + "-" + day;
  var h = Number(cache.get(hKey) || 0);
  var d = Number(cache.get(dKey) || 0);
  if (h >= INTAKE_HOURLY_CAP) return { ok: false, error: "too many in the last hour, please try again later" };
  if (d >= INTAKE_DAILY_CAP) return { ok: false, error: "too many today, please email us instead" };
  cache.put(hKey, String(h + 1), 3700);
  cache.put(dKey, String(d + 1), 90000);
  return { ok: true };
}

/* ----------------------------------------------------------------------------
   Storage
   -------------------------------------------------------------------------- */
/* WHICH WORKBOOK. getActive() only works when this project is BOUND to a
   sheet (EkGuru DB -> Extensions -> Apps Script). A standalone project
   created at script.google.com returns null there, and v1.0.0 then failed
   EVERY submission with "could not save" — a booking could look sent and
   still never reach the sheet. v1.1.0 therefore also accepts the workbook
   id from a Script Property (Project Settings -> Script Properties):
       EKGURU_DB_SPREADSHEET_ID = <the id in the EkGuru DB sheet URL>
   No workbook id is hard-coded in this file. */
function intakeSpreadsheet_() {
  var ss = null;
  try { ss = SpreadsheetApp.getActiveSpreadsheet(); } catch (err) {}
  if (ss) return ss;
  var props = PropertiesService.getScriptProperties();
  var id = String(props.getProperty("EKGURU_DB_SPREADSHEET_ID") ||
                  props.getProperty("INTAKE_SPREADSHEET_ID") || "").trim();
  if (id) return SpreadsheetApp.openById(id);
  throw new Error("Intake is not connected to a spreadsheet: bind this " +
    "project to the EkGuru DB sheet, or set the EKGURU_DB_SPREADSHEET_ID script property.");
}

function intakeAppend_(kind, spec, ref, values) {
  var ss;
  try {
    ss = intakeSpreadsheet_();
  } catch (e) {
    /* The workbook itself is unreachable. The visitor's row cannot be saved,
       so this is the most serious failure in the whole app: record it. */
    ekLogCrash_("intake", "could not open the workbook for a " + kind + " write", e, ref);
    throw e;
  }
  /* One writer at a time: two students booking in the same second must
     not race appendRow / the duplicate scan below. */
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    return intakeAppendLocked_(kind, spec, ref, values, ss);
  } catch (e) {
    /* A row that could not be written is a lost student. Never swallow it. */
    ekLogCrash_("intake", "failed to write a " + kind + " row", e, ref);
    throw e;
  } finally {
    lock.releaseLock();
  }
}

function intakeAppendLocked_(kind, spec, ref, values, ss) {
  var tab = ss.getSheetByName(spec.tab);
  if (!tab) tab = ss.insertSheet(spec.tab);
  /* A tab that exists but is still empty (created by hand, or by an
     earlier half-finished setup) gets its header first — otherwise the
     first booking becomes the "header" row and is invisible to filters,
     tables and the dashboard counts that assume row 1 is the header. */
  if (tab.getLastRow() === 0) {
    tab.appendRow(spec.header);
    tab.setFrozenRows(1);
  }
  var isBooking = (spec === INTAKE_KINDS.booking);
  var ownRef = isBooking ? (values.booking_ref || ("EK-" + ref)) : ("EG-" + ref);
  /* Idempotency for bookings: a double-click, a browser retry after a
     timeout, or a re-opened modal re-sends the SAME booking_ref. Scan
     column A and answer success without writing a second row, so one
     booking is always exactly one sheet row. */
  if (isBooking && tab.getLastRow() > 1) {
    var refs = tab.getRange(2, 1, tab.getLastRow() - 1, 1).getValues();
    for (var i = 0; i < refs.length; i++) {
      if (String(refs[i][0] || "").trim() === ownRef) {
        return { reference: ownRef, duplicate: true };
      }
    }
  }
  var when = new Date();
  var row = spec.header.map(function (h) {
    if (h === "timestamp") return when;
    if (h === "requested_at") {
      return Utilities.formatDate(when, "Asia/Kolkata", "yyyy-MM-dd HH:mm") + " IST";
    }
    if (h === "reference") return "EG-" + ref;
    if (h === "booking_ref") return values.booking_ref || ("EK-" + ref);
    if (h === "status") return spec === INTAKE_KINDS.booking ? "requested" : "pending";
    if (h === "approved") return "";
    if (h === "notes") return values.notes || "";
    return values[h] !== undefined ? values[h] : "";
  });
  tab.appendRow(row);
  return { reference: ownRef, duplicate: false };
}

/* ============================================================================
   v2.1.0 — BOOKING MAIL (tutor notification + student receipt + owner fallback)
   ========================================================================== */
function bookingMailEnabled_() {
  var p = String(PropertiesService.getScriptProperties().getProperty("BOOKING_MAIL_ENABLED") || "").trim().toLowerCase();
  if (p === "false" || p === "0" || p === "no" || p === "off") return false;
  if (p === "true" || p === "1" || p === "yes" || p === "on") return true;
  return EK_.bookingMail !== false;
}
function bookingOwnerInbox_() {
  var p = String(PropertiesService.getScriptProperties().getProperty("BOOKING_OWNER_INBOX") || "").trim();
  return isEmailAddr_(p) ? p : EK_.bookingOwnerInbox;
}
function isEmailAddr_(s) {
  s = String(s == null ? "" : s).trim();
  return /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(s);
}
function firstEmailIn_(s) {
  var m = /[^\s@<>"',;]+@[^\s@<>"',;]+\.[A-Za-z]{2,}/.exec(String(s || ""));
  return m ? m[0] : "";
}

/* Look the tutor up in the tutors tab by id. Returns
   { found, name, email, source } — email is the first usable private
   address in precedence order notification_email → email → formkey. */
function tutorContact_(tutorId) {
  var out = { found: false, name: "", email: "", source: "" };
  var id = String(tutorId || "").trim().toLowerCase();
  if (!id) return out;
  var sheet = findSheet_("tutors");
  if (!sheet) return out;
  var range = sheet.getDataRange();
  var values = range.getDisplayValues();
  /* raw cells too: a date the owner typed, or the form's timestamp, is a real
     Date object here, and formatting THAT is the only locale-proof way to get
     YYYY-MM-DD (the display text is 16/11/2026 in this en_GB workbook). */
  var raw = range.getValues();
  if (values.length < 2) return out;
  var header = values[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var cId = header.indexOf("id"), cName = header.indexOf("name");
  if (cId === -1) return out;
  var candidates = ["notification_email", "notificationemail", "email", "formkey"];
  for (var r = 1; r < values.length; r++) {
    if (String(values[r][cId] || "").trim().toLowerCase() !== id) continue;
    out.found = true;
    out.name = cName !== -1 ? String(values[r][cName] || "").trim() : "";
    for (var c = 0; c < candidates.length; c++) {
      var idx = header.indexOf(candidates[c]);
      if (idx === -1) continue;
      var v = firstEmailIn_(values[r][idx]);
      if (v) { out.email = v; out.source = candidates[c]; break; }
    }
    return out;
  }
  return out;
}

function esc_(s) {
  return String(s == null ? "" : s).replace(/[&<>"]/g, function (c) {
    return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
  });
}

/* The two bodies. Plain text first (every client reads it), HTML second. */
function bookingTutorMessage_(ref, f, tutorName, forwardNote) {
  var rows = [
    ["Reference", ref],
    ["Student", f.student_name],
    ["Student email", f.student_email],
    ["WhatsApp", f.student_whatsapp || "—"],
    ["Preferred time (IST)", f.preferred_times_ist || "Not chosen"],
    ["Student timezone", f.student_timezone || "—"],
    ["Level", f.student_level || "—"],
    ["Goal", f.student_goal || "—"],
    ["Lesson", (f.lesson || "Trial lesson") + (f.price_usd ? " · $" + f.price_usd : "")],
    ["Booked from", f.source_page || EK_.bookingSiteUrl]
  ];
  var subject = "New lesson request " + ref + " — " + f.student_name + " wants a trial with " + (tutorName || "you");
  var text = (forwardNote ? forwardNote + "\n\n" : "") +
    "Namaste " + (tutorName || "Guru") + ",\n\n" +
    "A student has requested a trial lesson with you on EkGuru.\n\n" +
    rows.map(function (r) { return r[0] + ": " + r[1]; }).join("\n") +
    "\n\nWHAT TO DO NOW\n" +
    "1. Reply to this email (it goes straight to the student) or message them on WhatsApp within 24 hours.\n" +
    "2. Confirm the time in IST and in the student's timezone.\n" +
    "3. Tell EkGuru (" + bookingOwnerInbox_() + ") if you cannot take this lesson, so we can help the student.\n\n" +
    "— EkGuru · " + EK_.bookingSiteUrl;
  var html = '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:auto;color:#10131f">' +
    (forwardNote ? '<p style="background:#fff3cd;border:1px solid #f0c36d;padding:10px 14px;border-radius:8px"><b>' + esc_(forwardNote) + "</b></p>" : "") +
    '<h2 style="margin:0 0 6px">New lesson request <span style="color:#4f32d9">' + esc_(ref) + "</span></h2>" +
    "<p>Namaste " + esc_(tutorName || "Guru") + ", a student has requested a trial lesson with you on EkGuru.</p>" +
    '<table cellpadding="8" style="border-collapse:collapse;width:100%;font-size:15px">' +
    rows.map(function (r) {
      return '<tr><td style="border:1px solid #e4e4ef;background:#f8f7fd;width:38%"><b>' + esc_(r[0]) + "</b></td>" +
             '<td style="border:1px solid #e4e4ef">' + esc_(r[1]) + "</td></tr>";
    }).join("") + "</table>" +
    '<h3 style="margin:18px 0 6px">What to do now</h3><ol>' +
    "<li><b>Reply to this email</b> (it goes straight to the student) or WhatsApp them within 24 hours.</li>" +
    "<li>Confirm the time in IST <i>and</i> in the student's timezone.</li>" +
    "<li>Cannot take it? Tell EkGuru at " + esc_(bookingOwnerInbox_()) + " so we can help the student.</li></ol>" +
    '<p style="color:#5f6577;font-size:13px">EkGuru · <a href="' + esc_(EK_.bookingSiteUrl) + '">' + esc_(EK_.bookingSiteUrl) + "</a></p></div>";
  return { subject: subject, text: text, html: html };
}

function bookingStudentMessage_(ref, f, tutorName, tutorReached) {
  var next = tutorReached
    ? tutorName + " has been emailed and will reply to confirm the time."
    : "EkGuru will confirm " + tutorName + "'s availability with you shortly.";
  var subject = "Your EkGuru lesson request " + ref + " — " + tutorName;
  var text = "Namaste " + f.student_name + ",\n\n" +
    "Your trial lesson request with " + tutorName + " has been received.\n\n" +
    "Reference: " + ref + "\n" +
    "Preferred time (IST): " + (f.preferred_times_ist || "Not chosen") + "\n" +
    "Lesson: " + (f.lesson || "Trial lesson") + (f.price_usd ? " · $" + f.price_usd : "") + "\n\n" +
    next + " Keep this reference — quote it in any reply.\n\n" +
    "Questions? Reply to this email.\n— EkGuru · " + EK_.bookingSiteUrl;
  var html = '<div style="font-family:Inter,Arial,sans-serif;max-width:600px;margin:auto;color:#10131f">' +
    '<h2 style="margin:0 0 6px">Request received <span style="color:#4f32d9">' + esc_(ref) + "</span></h2>" +
    "<p>Namaste " + esc_(f.student_name) + ", your trial lesson request with <b>" + esc_(tutorName) + "</b> has been received.</p>" +
    '<table cellpadding="8" style="border-collapse:collapse;width:100%;font-size:15px">' +
    '<tr><td style="border:1px solid #e4e4ef;background:#f8f7fd;width:38%"><b>Reference</b></td><td style="border:1px solid #e4e4ef">' + esc_(ref) + "</td></tr>" +
    '<tr><td style="border:1px solid #e4e4ef;background:#f8f7fd"><b>Preferred time (IST)</b></td><td style="border:1px solid #e4e4ef">' + esc_(f.preferred_times_ist || "Not chosen") + "</td></tr>" +
    '<tr><td style="border:1px solid #e4e4ef;background:#f8f7fd"><b>Lesson</b></td><td style="border:1px solid #e4e4ef">' + esc_((f.lesson || "Trial lesson") + (f.price_usd ? " · $" + f.price_usd : "")) + "</td></tr>" +
    "</table><p>" + esc_(next) + " Keep this reference — quote it in any reply.</p>" +
    '<p style="color:#5f6577;font-size:13px">Questions? Reply to this email. · EkGuru · <a href="' + esc_(EK_.bookingSiteUrl) + '">' + esc_(EK_.bookingSiteUrl) + "</a></p></div>";
  return { subject: subject, text: text, html: html };
}

function gmailSend_(to, msg, replyTo, name) {
  var opts = { htmlBody: msg.html, name: name || EK_.bookingSenderName };
  if (replyTo && isEmailAddr_(replyTo)) opts.replyTo = replyTo;
  /* GmailApp first (sends as the deploying account, lands in Sent); MailApp
     is the fallback when the Gmail scope was not granted at deploy time. */
  var firstErr = null;
  try { GmailApp.sendEmail(to, msg.subject, msg.text, opts); return "gmail"; }
  catch (e1) {
    firstErr = e1;
    try { MailApp.sendEmail({ to: to, subject: msg.subject, body: msg.text, htmlBody: msg.html, replyTo: opts.replyTo || "", name: opts.name }); return "mailapp"; }
    catch (e2) {
      /* Both legs failed. This is a real, visitor-visible failure: the booking
         row will say "failed" and nobody will know why unless we record it.
         Log BOTH errors — the GmailApp one names the missing scope, which is
         usually the whole answer. */
      try {
        ekLogProblem_("error", "mail", "booking mail failed on both transports", "", {
          to: to,
          gmail_error: String(firstErr && firstErr.message ? firstErr.message : firstErr),
          mailapp_error: String(e2 && e2.message ? e2.message : e2)
        });
      } catch (ignore) {}
      throw e2;
    }
  }
}

/* Writes tutor_email + email_delivery back onto the booking row. */
function bookingRowNote_(ref, tutorEmail, delivery) {
  try {
    var tab = intakeSpreadsheet_().getSheetByName(INTAKE_KINDS.booking.tab);
    if (!tab || tab.getLastRow() < 2) return;
    var header = tab.getRange(1, 1, 1, tab.getLastColumn()).getValues()[0].map(function (h) { return String(h).trim(); });
    var cRef = header.indexOf("booking_ref"), cTe = header.indexOf("tutor_email"), cDel = header.indexOf("email_delivery");
    if (cRef === -1) return;
    var refs = tab.getRange(2, cRef + 1, tab.getLastRow() - 1, 1).getValues();
    for (var i = refs.length - 1; i >= 0; i--) {
      if (String(refs[i][0] || "").trim() === ref) {
        if (cTe !== -1 && tutorEmail) tab.getRange(i + 2, cTe + 1).setValue(tutorEmail);
        if (cDel !== -1) tab.getRange(i + 2, cDel + 1).setValue(delivery);
        return;
      }
    }
  } catch (e) { /* the row note is best-effort; the mail already went */ }
}

/* The orchestrator. Never throws to the caller; returns
   { tutor: sent|owner_fallback|failed|disabled, student: sent|failed|disabled,
     tutorEmailSource, note } */
function bookingMail_(ref, f) {
  var result = { tutor: "disabled", student: "disabled", tutorEmailSource: "", note: "" };
  if (!bookingMailEnabled_()) { result.note = "BOOKING_MAIL_ENABLED=false"; return result; }
  var owner = bookingOwnerInbox_();
  var contact = tutorContact_(f.tutor_id);
  var tutorName = contact.name || String(f.tutor_id || "").replace(/-/g, " ").replace(/\b\w/g, function (c) { return c.toUpperCase(); });
  var studentEmail = isEmailAddr_(f.student_email) ? String(f.student_email).trim() : "";
  var tutorEmail = contact.email;
  var remaining = 0;
  try { remaining = MailApp.getRemainingDailyQuota(); } catch (e) { remaining = 100; }
  if (remaining < 2) {
    result.tutor = "failed"; result.student = "failed"; result.note = "daily Gmail quota exhausted";
    bookingRowNote_(ref, tutorEmail, "QUOTA_EXHAUSTED — forward by hand");
    return result;
  }

  /* 1. tutor */
  var tutorMsg = bookingTutorMessage_(ref, f, tutorName, "");
  var tutorReached = false;
  if (tutorEmail && tutorEmail.toLowerCase() !== owner.toLowerCase()) {
    try {
      gmailSend_(tutorEmail, tutorMsg, studentEmail, EK_.bookingSenderName);
      result.tutor = "sent"; result.tutorEmailSource = contact.source; tutorReached = true;
    } catch (e) {
      result.note = "tutor send failed: " + String(e && e.message || e).slice(0, 120);
    }
  } else {
    result.note = contact.found ? "tutor has no notification_email / email in the tutors tab" : "tutor id not in tutors tab";
  }
  /* 2. owner fallback — only when the tutor could not be reached */
  if (!tutorReached) {
    try {
      var fwd = "FORWARD TO " + tutorName + (tutorEmail ? " <" + tutorEmail + ">" : " (no address on file)") + " — " + result.note;
      var ownerMsg = bookingTutorMessage_(ref, f, tutorName, fwd);
      ownerMsg.subject = "[FORWARD TO " + tutorName + "] " + ownerMsg.subject;
      gmailSend_(owner, ownerMsg, studentEmail, EK_.bookingSenderName);
      result.tutor = "owner_fallback";
    } catch (e2) {
      result.tutor = "failed";
      result.note += " | owner fallback failed: " + String(e2 && e2.message || e2).slice(0, 120);
    }
  }
  /* 3. student receipt — replies go to EkGuru, never to the tutor's private address */
  if (studentEmail) {
    try {
      gmailSend_(studentEmail, bookingStudentMessage_(ref, f, tutorName, tutorReached), owner, EK_.bookingSenderName);
      result.student = "sent";
    } catch (e3) {
      result.student = "failed";
      result.note += " | student receipt failed: " + String(e3 && e3.message || e3).slice(0, 120);
    }
  } else {
    result.student = "failed"; result.note += " | no student email";
  }
  bookingRowNote_(ref, tutorEmail,
    "tutor:" + result.tutor + (result.tutorEmailSource ? "(" + result.tutorEmailSource + ")" : "") +
    " student:" + result.student + " via Apps Script " + Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd HH:mm") +
    (result.note ? " — " + result.note : ""));
  return result;
}

/* Run this ONCE from the editor after pasting v2.1.0: it grants the Gmail
   scope and sends a single test notification to the owner inbox. */
function bookingMailSelfTest_() {
  var r = bookingMail_("EK-TEST", {
    tutor_id: "self-test", student_name: "Test Student", student_email: bookingOwnerInbox_(),
    student_whatsapp: "", preferred_times_ist: "Sat 10:00 IST", lesson: "Trial lesson, 50 min",
    price_usd: "5", student_level: "Beginner", student_goal: "Self test of booking mail",
    student_timezone: "Asia/Kolkata", source_page: EK_.bookingSiteUrl
  });
  Logger.log(JSON.stringify(r));
  return r;
}

/* Mark one contacts row as replied. Matches by the visitor-facing
   reference (column "ref", e.g. C-PA0KN4) first, then by email
   (newest row wins). Header-driven, so it works on a tab that still
   has the old 10 columns: the two reply columns are appended to the
   header first. Never creates a row — a reply with no matching
   contact row is reported, not invented. */
function markContactReplied_(ref, email, note) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = intakeSpreadsheet_();
    var tab = ss.getSheetByName(INTAKE_KINDS.contact.tab);
    if (!tab || tab.getLastRow() < 2) {
      return { ok: false, error: "no matching contact row" };
    }
    var spec = INTAKE_KINDS.contact;
    var header = tab.getRange(1, 1, 1, tab.getLastColumn()).getValues()[0];
    var at = function (name) { return header.indexOf(name); };
    /* Old tabs may not have the reply columns yet. */
    if (at("replied_at") < 0 || at("reply_note") < 0) {
      var next = tab.getLastColumn() + 1;
      if (at("replied_at") < 0) { tab.getRange(1, next, 1, 1).setValue("replied_at"); next++; }
      if (at("reply_note") < 0) { tab.getRange(1, next, 1, 1).setValue("reply_note"); next++; }
      header = tab.getRange(1, 1, 1, tab.getLastColumn()).getValues()[0];
    }
    var refAt = at("ref"), emailAt = at("email"), statusAt = at("status"),
        refRowAt = at("reference"), repliedAt = at("replied_at"), noteAt = at("reply_note");
    var wantRef = String(ref || "").trim().toUpperCase();
    var wantEmail = String(email || "").trim().toLowerCase();
    if (!wantRef && !wantEmail) return { ok: false, error: "ref or email needed" };
    var rows = tab.getRange(2, 1, tab.getLastRow() - 1, tab.getLastColumn()).getValues();
    var hit = -1;
    for (var r = rows.length - 1; r >= 0; r--) {
      if (wantRef && refAt >= 0 &&
          String(rows[r][refAt] || "").trim().toUpperCase() === wantRef) { hit = r; break; }
    }
    if (hit < 0 && wantEmail && emailAt >= 0) {
      for (var e = rows.length - 1; e >= 0; e--) {
        if (String(rows[e][emailAt] || "").trim().toLowerCase() === wantEmail) { hit = e; break; }
      }
    }
    if (hit < 0) return { ok: false, error: "no matching contact row" };
    var rowNumber = hit + 2;
    tab.getRange(rowNumber, statusAt + 1, 1, 1).setValue("replied");
    tab.getRange(rowNumber, repliedAt + 1, 1, 1).setValue(
      Utilities.formatDate(new Date(), "Asia/Kolkata", "yyyy-MM-dd HH:mm") + " IST");
    tab.getRange(rowNumber, noteAt + 1, 1, 1).setValue(String(note || "").slice(0, 500));
    return { ok: true, reference: refRowAt >= 0 ? String(rows[hit][refRowAt] || "") : "" };
  } catch (err) {
    return { ok: false, error: "could not mark replied" };
  } finally {
    lock.releaseLock();
  }
}

function intakeHealth_() {
  var ss;
  try {
    ss = intakeSpreadsheet_();
  } catch (err) {
    /* Health must be able to SAY "not connected" — throwing here would
       only show the owner a generic Apps Script error page. */
    return { ok: false, version: INTAKE_VERSION, spreadsheetBound: false,
             error: "not connected to a spreadsheet (bind the project to the " +
                    "EkGuru DB sheet or set EKGURU_DB_SPREADSHEET_ID)" };
  }
  var tabs = {};
  Object.keys(INTAKE_KINDS).forEach(function (k) {
    var name = INTAKE_KINDS[k].tab;
    var t = ss.getSheetByName(name);
    tabs[name] = t ? Math.max(0, t.getLastRow() - 1) : 0;
  });
  var out = { ok: true, version: INTAKE_VERSION, spreadsheetBound: true,
              at: new Date().toISOString(), pendingRows: tabs };
  /* Is the six-step wizard backend (ApplicationIntake.gs) in this project? */
  if (typeof ekHealth_ === "function") {
    var ek = ekHealth_();
    out.application = { version: ek.version, schema: ek.schema, ok: ek.ok,
                        columns: ek.columns ? { expected: ek.columns.expected, present: ek.columns.present } : null };
    if (!ek.ok) out.application.error = ek.error;
  } else {
    out.application = { version: "absent", ok: false,
                        error: "ApplicationIntake.gs is not pasted into this project" };
  }
  return out;
}

function intakeRef_() {
  var chars = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  var s = "";
  for (var i = 0; i < 6; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
  return s;
}

function intakeJson_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
/* ==========================================================================
   SECTION 6 - TRIGGERS (from LiveFeed.gs, verbatim)
   --------------------------------------------------------------------------
   onEdit clears the feed cache on every manual edit; installTriggers (run
   once) adds the installable onChange trigger so pasted/imported edits and
   inserted rows clear it too.
   ========================================================================== */
function clearFeedCache() {
  var keys = Object.keys(FEED_TABS).map(function (t) { return FEED_CACHE_PREFIX + t; });
  CacheService.getScriptCache().removeAll(keys);
}

/* Simple trigger: fires on a manual edit in the sheet. */
function onEdit(e) {
  try { clearFeedCache(); } catch (err) { /* a simple trigger must never throw */ }
}

/* Installable trigger: fires on pasted imports, inserted rows and other
   structural changes that onEdit does not see. Run this function once. */
function installTriggers() {
  var ss = SpreadsheetApp.getActive();
  var have = ScriptApp.getProjectTriggers().some(function (t) {
    return t.getHandlerFunction() === "clearFeedCache";
  });
  if (!have) {
    ScriptApp.newTrigger("clearFeedCache").forSpreadsheet(ss).onChange().create();
  }
  return have ? "already installed" : "installed";
}


// --- Account-only private management module ---
/**
 * EkGuru Admin Sheets bridge. Read-only reporting from the authenticated Worker API.
 * D1 is authoritative. This project contains no credentials and is not a public web app.
 */
const EKGURU_SHEETS_ = Object.freeze({
  BATCH_SIZE: 500,
  PAGE_SIZE: 500,
  MAX_PAGES: 1000,
  MAX_ROWS_PER_RESOURCE: 200000,
  PROP_URL: 'EKGURU_WORKER_URL',
  PROP_TOKEN: 'EKGURU_SYNC_TOKEN',
  PROP_INTERVAL: 'EKGURU_SYNC_INTERVAL_HOURS',
  DEFAULT_INTERVAL_HOURS: 6,
  RESOURCES: Object.freeze({
    Users: {endpoint:'users', headers:['User ID','Display name','Role','Email verified','Created at'], key:[0]},
    Courses: {endpoint:'courses', headers:['Course ID','Title (HI)','Title (EN)','Access','Published','Created at'], key:[0]},
    Enrollments: {endpoint:'enrollments', headers:['Enrollment ID','User ID','Course ID','Status','Created at'], key:[0]},
    Entitlements: {endpoint:'entitlements', headers:['Entitlement ID','User ID','Course ID','Source','Status','Starts at','Expires at'], key:[0]},
    Orders: {endpoint:'orders', headers:['Order ID','User ID','Course ID','Amount (minor)','Currency','Status','Provider','Mode','Created at','Updated at'], key:[0]},
    Transactions: {endpoint:'transactions', headers:['Transaction ID','Order ID','Payment ID','Kind','Status','Amount (minor)','Currency','Created at'], key:[0]},
    Revenue: {endpoint:'revenue', headers:['Order ID','Currency','Order amount (minor)','Paid (minor)','Refunded (minor)','Charges (minor)','Disputed (minor)','Net (minor)'], key:[0]},
    Reconciliation: {endpoint:'reconciliation', headers:['Order ID','Currency','Order amount (minor)','Paid (minor)','Refunded (minor)','Charges (minor)','Disputed (minor)','Net (minor)','Reconciliation status'], key:[0]},
    Settlements: {endpoint:'settlements', headers:['Settlement ID','Status','Amount (minor)','Currency','Updated at'], key:[0]},
    Disputes: {endpoint:'disputes', headers:['Dispute ID','Payment ID','Amount (minor)','Currency','Status','Updated at'], key:[0]},
    Premium_Payments: {endpoint:'payments', headers:['Payment ID','Order ID','Provider','Status','Amount (minor)','Created at'], key:[0]},
    Refunds: {endpoint:'refunds', headers:['Refund ID','Payment ID','Amount (minor)','Status','Created at'], key:[0]},
    Progress: {endpoint:'progress', headers:['User ID','Course ID','Lesson ID','Segment ID','Completed','Updated at'], key:[0,1,2,3]},
    QuizResults: {endpoint:'quizResults', headers:['Attempt ID','User ID','Quiz ID','Score','Submitted at'], key:[0]},
    Coupons: {endpoint:null, headers:['Coupon ID','Code','Discount','Status','Created at'], key:[0]},
    AuditLogs: {endpoint:'auditLogs', headers:['Audit ID','Actor user ID','Action','Target type','Target ID','Created at'], key:[0]}
  }),
  FIXED_SHEETS: ['Premium_Dashboard','Premium_Settings','SyncLogs']
});
const EKGURU_FIXED_HEADERS_ = Object.freeze({
  Premium_Settings:['Setting','Value','Notes'],
  SyncLogs:['Timestamp','Status','Resource','Rows received','Message']
});

// Additive, explicit opt-in derived from the five implemented reporting API projections.
// Legacy RESOURCES is unchanged, preserving the original 19-tab registry and keys.
const EKGURU_TUTOR_REPORTS_ = Object.freeze({
  TutorApplications:{endpoint:'tutorApplications',headers:['Application ID','User ID','Status','Revision','Created at','Updated at'],key:[0]},
  TutorProfiles:{endpoint:'tutorProfiles',headers:['Tutor ID','Approved revision','Published','Updated at'],key:[0]},
  TutorPricing:{endpoint:'tutorPricing',headers:['User ID','Amount (minor)','Currency','Duration (minutes)','Version','Updated at'],key:[0]},
  TutorAvailability:{endpoint:'tutorAvailability',headers:['Slot ID','Tutor user ID','Starts at','Ends at','Status','Version'],key:[0]},
  TutorBookings:{endpoint:'tutorBookings',headers:['Booking ID','Student user ID','Tutor user ID','Slot ID','Amount (minor)','Currency','Duration (minutes)','Status','Created at'],key:[0]}
});
function managedResources_() {
  // Account-only phase: do not enable course, payment, booking or financial report imports.
  return {Users:EKGURU_SHEETS_.RESOURCES.Users,TutorApplications:EKGURU_TUTOR_REPORTS_.TutorApplications,TutorProfiles:EKGURU_TUTOR_REPORTS_.TutorProfiles,TutorPricing:EKGURU_TUTOR_REPORTS_.TutorPricing,TutorAvailability:EKGURU_TUTOR_REPORTS_.TutorAvailability};
}
function previewEkGuruIntegration() {
  ekUnifiedRequireOwner_();
  var resources=managedResources_(),tabs=Object.keys(resources).concat(EKGURU_SHEETS_.FIXED_SHEETS);
  return {sourceOfTruth:'D1',tabCount:tabs.length,tabs:tabs,resources:Object.keys(resources).filter(function(n){return Boolean(resources[n].endpoint);}).map(function(n){return resources[n].endpoint;}),writeBack:false,original70ArchiveRecovered:false};
}
// Preflight EVERY existing managed header before the first setup/sync data write.
function preflightManagedSheets_(ss,resources) {
  var defs=Object.assign({},resources,{Premium_Dashboard:{headers:['EkGuru Premium Admin']},Premium_Settings:{headers:EKGURU_FIXED_HEADERS_.Premium_Settings},SyncLogs:{headers:EKGURU_FIXED_HEADERS_.SyncLogs}});
  Object.keys(defs).forEach(function(name){
    var sheet=ss.getSheetByName(name);if(!sheet)return;
    if(name==='Premium_Dashboard')return; // Legacy dashboards are audited, never overwritten by setup.
    try{sheetLayout_(sheet,defs[name]);}catch(_){throw new Error('Managed header conflict: '+name+'. Run Preview schema migration; no report data was changed.');}
  });
}

function ekUnifiedAdminMenu_() {
  SpreadsheetApp.getUi().createMenu('EkGuru Admin')
    .addItem('Preview schema migration','previewEkGuruSchemaMigration')
    .addItem('Apply approved migration','applyEkGuruSchemaMigration')
    .addItem('Administrator health diagnostic','refreshEkGuruHealth')
    .addItem('Initialize missing compatible tabs','setupEkGuruAdmin')
    .addItem('Validate configuration','validateEkGuruConfiguration')
    .addItem('Refresh dashboard','refreshEkGuruDashboard')
    .addItem('Sync reports from D1','syncReportsFromD1')
    .addItem('Check synchronization status','checkEkGuruSyncStatus')
    .addToUi();
}

/** Idempotent initializer. Creates missing tabs and headers without clearing existing rows. */
function setupEkGuruAdmin() {
  ekUnifiedRequireOwner_();
  var ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss) throw new Error('Open this bound script from the restricted EkGuru admin spreadsheet.');
  preflightManagedSheets_(ss,managedResources_());
  ensureSheet_(ss,'Premium_Dashboard',['EkGuru Premium Admin']);
  Object.keys(managedResources_()).forEach(function(name){
    ensureSheet_(ss,name,managedResources_()[name].headers);
  });
  EKGURU_SHEETS_.FIXED_SHEETS.forEach(function(name){
    if(name!=='Premium_Dashboard') ensureSheet_(ss,name,EKGURU_FIXED_HEADERS_[name]);
  });
  // Preserve existing formatting/typed columns; migration never clears rules or protections.
  ensureSettingsDefaults_(ss.getSheetByName('Premium_Settings'));
  repairEkGuruDashboard_(ss);
  protectManagedRanges_(ss);
  appendSyncLog_('INFO','setup',0,'Sheets initialized; no D1 changes were made.');
  // Scheduled synchronization is intentionally not installed in this account-only candidate.
  SpreadsheetApp.getUi().alert('EkGuru Admin is initialized. D1 remains the source of truth; no records or credentials were changed.');
  return {ok:true,sheets:ss.getSheets().length};
}

function ensureSheet_(ss,name,headers) {
  var sheet=ss.getSheetByName(name)||ss.insertSheet(name);
  if(!headers||!headers.length) return sheet;
  if(name==='Premium_Dashboard')return sheet;
  var width=sheetWidth_(sheet,headers.length),current=sheet.getRange(1,1,1,width).getDisplayValues()[0];
  if(current.every(function(v){return String(v||'').trim()==='';})&&sheet.getLastRow()<=1)sheet.getRange(1,1,1,headers.length).setValues([headers]);
  else sheetLayout_(sheet,{headers:headers});
  return sheet;
}

function ensureSettingsDefaults_(sheet) {
  var defaults=[
    ['Data authority','Cloudflare D1','Read-only report mirror; edits in Sheets do not change D1.'],
    ['Sync interval (hours)',String(syncIntervalHours_()),'Scheduled sync requires explicit EKGURU_SCHEDULED_SYNC_ENABLED=true.'],
    ['Rows per API page',String(EKGURU_SHEETS_.PAGE_SIZE),'Bounded pagination; maximum API page size is 500.'],
    ['Coupons reporting','Unavailable','Current D1 schema has no coupons table or endpoint.'],
    ['Last successful sync','','Updated by the authenticated report importer.']
  ];
  defaults.forEach(function(row){
    var layout=sheetLayout_(sheet,{headers:EKGURU_FIXED_HEADERS_.Premium_Settings}),last=sheet.getLastRow();
    var rows=last>1?sheet.getRange(2,1,last-1,layout.width).getValues():[];
    if(!rows.some(function(r){return String(r[layout.columns[0]])===row[0];}))writeMappedRows_(sheet,layout,Math.max(2,last+1),[row]);
  });
}

function applySheetPresentation_(ss) {
  var names=['Premium_Dashboard'].concat(Object.keys(managedResources_()),['Premium_Settings','SyncLogs']);
  names.forEach(function(name){
    var sheet=ss.getSheetByName(name);if(!sheet)return;
    sheet.setHiddenGridlines(true);
    if(name==='Premium_Dashboard') { sheet.setFrozenRows(2);sheet.setTabColor('#087b66');return; }
    sheet.setFrozenRows(1);
    sheet.setTabColor(name==='SyncLogs'?'#8a9aa4':'#1b8471');
    var cols=(EKGURU_SHEETS_.RESOURCES[name]?.headers||EKGURU_FIXED_HEADERS_[name]||[]).length;
    if(!cols)return;
    sheet.getRange(1,1,1,cols).setBackground('#123b46').setFontColor('#ffffff').setFontWeight('bold').setWrap(true).setVerticalAlignment('middle');
    sheet.setRowHeight(1,38);
    sheet.autoResizeColumns(1,cols);
    for(var c=1;c<=cols;c++){
      var width=sheet.getColumnWidth(c);
      if(width>340)sheet.setColumnWidth(c,340);
      if(width<100)sheet.setColumnWidth(c,100);
    }
    if(name!=='Premium_Settings'&&name!=='SyncLogs'&&!sheet.getFilter()){
      sheet.getRange(1,1,Math.max(2,sheet.getLastRow()),cols).createFilter();
    }
  });
  addDropdown_(ss.getSheetByName('Courses'),4,['free','preview','premium']);
  addDropdown_(ss.getSheetByName('Users'),3,['student','admin']);
  addDropdown_(ss.getSheetByName('Enrollments'),4,['active','completed','cancelled']);
  addDropdown_(ss.getSheetByName('Entitlements'),5,['active','revoked']);
  addDropdown_(ss.getSheetByName('Premium_Payments'),4,['created','paid','cancelled','refunded','failed','SUCCESS','FAILED','USER_DROPPED','PENDING']);
  addDropdown_(ss.getSheetByName('Refunds'),4,['created','pending','processed','failed']);
  addDropdown_(ss.getSheetByName('Coupons'),4,['active','disabled','expired']);
  addStatusRules_(ss.getSheetByName('Premium_Payments'),4,['paid','refunded','failed','SUCCESS','FAILED','USER_DROPPED']);
  addStatusRules_(ss.getSheetByName('Entitlements'),5,['active','revoked']);
  addStatusRules_(ss.getSheetByName('Enrollments'),4,['completed','cancelled']);
  addStatusRules_(ss.getSheetByName('Refunds'),4,['processed','failed']);
}

function addDropdown_(sheet,column,values) {
  if(!sheet)return;
  var rule=SpreadsheetApp.newDataValidation().requireValueInList(values,true).setAllowInvalid(true).build();
  sheet.getRange(2,column,Math.max(1,sheet.getMaxRows()-1),1).setDataValidation(rule);
}
function addStatusRules_(sheet,column,values) {
  if(!sheet)return;
  var rules=sheet.getConditionalFormatRules(), range=sheet.getRange(2,column,Math.max(1,sheet.getMaxRows()-1),1);
  var palette={paid:'#d9ead3',active:'#d9ead3',processed:'#d9ead3',completed:'#d9ead3',refunded:'#fff2cc',revoked:'#fce8e6',failed:'#fce8e6',cancelled:'#fce8e6'};
  values.forEach(function(value){
    var exists=rules.some(function(rule){
      var condition=rule.getBooleanCondition&&rule.getBooleanCondition();
      return condition&&condition.getCriteriaType()===SpreadsheetApp.BooleanConditionCriteria.TEXT_EQ&&String(condition.getCriteriaValues()[0])===value&&rule.getRanges().some(function(r){return r.getSheet().getName()===sheet.getName()&&r.getColumn()===column;});
    });
    if(!exists)rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(value).setBackground(palette[value]||'#e8f0fe').setRanges([range]).build());
  });
  sheet.setConditionalFormatRules(rules);
}

function configureDashboard_(sheet,forceFormulas) {
  sheet.getRange('A1').setValue('EkGuru Premium · Administration');
  sheet.getRange('A1:E1').merge().setBackground('#123b46').setFontColor('#ffffff').setFontSize(18).setFontWeight('bold');
  sheet.getRange('A2').setValue('D1 authoritative · read-only reporting mirror · refreshed by authorized Worker API');
  sheet.getRange('A2:E2').merge().setFontColor('#587078').setFontStyle('italic');
  sheet.getRange('A4:B4').setValues([['Metric','Value']]).setBackground('#d8eee7').setFontWeight('bold');
  sheet.getRange('A5:A12').setValues([['Users'],['Published courses'],['Lessons started'],['Enrollments'],['Active entitlements'],['Paid payments'],['Refund amount (minor units)'],['Quiz attempts']]);
  var summaryFormulas=[
    ['=COUNTA(Users!A2:A)'],['=COUNTIF(Courses!E2:E,TRUE)'],['=IFERROR(COUNTA(UNIQUE(FILTER(Progress!C2:C,Progress!C2:C<>""))),0)'],['=COUNTA(Enrollments!A2:A)'],
    ['=COUNTIF(Entitlements!E2:E,"active")'],['=COUNTIF(Premium_Payments!D2:D,"paid")+COUNTIF(Premium_Payments!D2:D,"SUCCESS")'],['=SUMIF(Refunds!D2:D,"SUCCESS",Refunds!C2:C)'],['=COUNTA(QuizResults!A2:A)']
  ];
  if(forceFormulas||sheet.getRange('B5:B12').getFormulas().flat().every(function(f){return !f;}))sheet.getRange('B5:B12').setFormulas(summaryFormulas);
  sheet.getRange('D4:E4').setValues([['Payment status','Rows']]).setBackground('#d8eee7').setFontWeight('bold');
  sheet.getRange('D5:D9').setValues([['created'],['paid'],['cancelled'],['refunded'],['failed']]);
  if(forceFormulas||sheet.getRange('E5:E9').getFormulas().flat().every(function(f){return !f;}))sheet.getRange('E5:E9').setFormulas([5,6,7,8,9].map(function(row){return ['=COUNTIF(Premium_Payments!D2:D,D'+row+')'];}));
  sheet.getRange('A14:E14').merge().setValue('No spreadsheet edit grants access, creates entitlements, or marks a payment as paid.');
  sheet.getRange('A14:E14').setBackground('#fff2cc').setFontColor('#755719').setWrap(true);
  sheet.setColumnWidth(1,240);sheet.setColumnWidth(2,160);sheet.setColumnWidth(3,36);sheet.setColumnWidth(4,180);sheet.setColumnWidth(5,120);
  if(sheet.getCharts().length===0){
    var chart1=sheet.newChart().asBarChart().addRange(sheet.getRange('A4:B12')).setPosition(4,7,0,0).setOption('title','Platform totals').setOption('legend',{position:'none'}).build();
    var chart2=sheet.newChart().asColumnChart().addRange(sheet.getRange('D4:E9')).setPosition(20,1,0,0).setOption('title','Payment rows by status').setOption('legend',{position:'none'}).build();
    sheet.insertChart(chart1);sheet.insertChart(chart2);
  }
}

function lockToCurrentOperator_(protection) {
  protection.setWarningOnly(false);
  var effective=Session.getEffectiveUser(),email=effective&&effective.getEmail?effective.getEmail():'';
  if(!email)throw new Error('Google could not identify the executing operator; report-sheet protections were not weakened.');
  var editors=protection.getEditors().filter(function(user){return user.getEmail()!==email;});
  if(editors.length)protection.removeEditors(editors);
  if(protection.canDomainEdit())protection.setDomainEdit(false);
  protection.addEditor(effective);
}
function protectManagedRanges_(ss) {
  var managedNames=Object.keys(managedResources_()).concat(EKGURU_SHEETS_.FIXED_SHEETS);
  ss.getSheets().filter(function(sheet){return managedNames.indexOf(sheet.getName())>=0;}).forEach(function(sheet){
    var protections=sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET),p=protections.length?protections[0]:sheet.protect();
    p.setDescription('EkGuru D1 report mirror; edits never write back to D1.');lockToCurrentOperator_(p);
  });
  var dashboard=ss.getSheetByName('Premium_Dashboard');
  if(dashboard){
    [['A4:B12','Formula summary; do not overwrite.'],['D4:E9','Formula chart data; do not overwrite.']].forEach(function(entry){
      var range=dashboard.getRange(entry[0]),protections=dashboard.getProtections(SpreadsheetApp.ProtectionType.RANGE),p=protections.filter(function(x){return x.getRange().getA1Notation()===entry[0];})[0]||range.protect();
      p.setDescription(entry[1]);lockToCurrentOperator_(p);
    });
  }
}

function refreshEkGuruDashboard() {
  ekUnifiedRequireOwner_();
  repairEkGuruDashboard_(SpreadsheetApp.getActiveSpreadsheet());
  return {ok:true,dashboard:'EkGuruDashboard_v2',legacyDashboardPreserved:true};
}

function configuration_() {
  var props=PropertiesService.getScriptProperties(),url=String(props.getProperty(EKGURU_SHEETS_.PROP_URL)||'').trim().replace(/\/+$/,''),token=String(props.getProperty(EKGURU_SHEETS_.PROP_TOKEN)||'');
  // Apps Script V8 does not provide the browser URL class. Accept an HTTPS DNS origin only.
  var match=url.match(/^https:\/\/([a-z0-9](?:[a-z0-9.-]*[a-z0-9])?)(?::([0-9]{1,5}))?$/i);
  var validUrl=Boolean(match&&match[1].indexOf('.')>0&&match[1].indexOf('..')<0&&(!match[2]||Number(match[2])>=1&&Number(match[2])<=65535));
  return {ok:validUrl&&url==='https://api.ekguru.shop'&&token.length>=32,url:url,hasToken:token.length>=32};
}
function validateEkGuruConfiguration() {
  ekUnifiedRequireOwner_();
  var c=configuration_();
  var result={ok:c.ok,workerUrlConfigured:Boolean(c.url),syncTokenConfigured:c.hasToken,publicWebApp:false,details:c.ok?'Worker URL and script property are present; token value was not displayed.':'Set EKGURU_WORKER_URL and a 32+ character EKGURU_SYNC_TOKEN in Script Properties.'};
  appendSyncLog_(c.ok?'INFO':'WARN','configuration',0,result.details);
  SpreadsheetApp.getUi().alert(result.details+'\nNo secrets are written to spreadsheet cells.');
  return result;
}
function syncIntervalHours_() {
  var n=Number(PropertiesService.getScriptProperties().getProperty(EKGURU_SHEETS_.PROP_INTERVAL)||EKGURU_SHEETS_.DEFAULT_INTERVAL_HOURS);
  return [1,2,4,6,8,12].indexOf(n)>=0?n:EKGURU_SHEETS_.DEFAULT_INTERVAL_HOURS;
}
function ensureScheduledSyncTrigger_() {
  throw new Error('Scheduled account synchronization not approved');
  var interval=syncIntervalHours_(),props=PropertiesService.getScriptProperties(),key='EKGURU_INSTALLED_SYNC_INTERVAL_HOURS';
  var triggers=ScriptApp.getProjectTriggers().filter(function(t){return t.getHandlerFunction()==='syncReportsFromD1';});
  if(triggers.length&&props.getProperty(key)===String(interval))return;
  triggers.forEach(function(t){ScriptApp.deleteTrigger(t);});
  ScriptApp.newTrigger('syncReportsFromD1').timeBased().everyHours(interval).create();
  props.setProperty(key,String(interval));
}

/** Pulls only read-only, minimized reports. Uses a lock, bounded pagination and retry-safe upserts. */
function syncReportsFromD1() {
  ekUnifiedRequireOwner_();
  if(PropertiesService.getScriptProperties().getProperty('EKGURU_UNIFIED_MANUAL_SYNC_ENABLED')!=='true')throw new Error('Manual account report sync is disabled');
  var lock=LockService.getScriptLock();
  if(!lock.tryLock(10000)){appendSyncLog_('WARN','sync',0,'Another synchronization is running; this run was skipped.');return {ok:false,skipped:true};}
  var started=new Date(),total=0,failures=[];
  try{
    var config=configuration_();if(!config.ok)throw new Error('Configuration is incomplete; set the Worker URL and sync token in Script Properties.');
    var ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)throw new Error('No bound admin spreadsheet is open.');
    preflightManagedSheets_(ss,managedResources_());
    Object.keys(managedResources_()).forEach(function(name){
      var def=managedResources_()[name];
      if(!def.endpoint){appendSyncLog_('SKIPPED',name,0,'No coupons table exists in the current D1 schema; no coupon data was read.');return;}
      try{var n=syncResource_(ss,config,name,def);total+=n;appendSyncLog_('OK',name,n,'Read-only D1 report upsert completed.');}
      catch(e){failures.push(name);recordReportStatus_(name,{endpointStatus:safeError_(e),status:'failed',receivedRows:null,synchronizedRows:null});appendSyncLog_('ERROR',name,0,safeError_(e));}
    });
    if(failures.length)throw new Error('Reporting failed for '+failures.join(', ')+'. Inspect administrator health diagnostic.');
    setSettingValue_(ss.getSheetByName('Premium_Settings'),'Last successful sync',started.toISOString());
    appendSyncLog_('OK','sync',total,'All supported D1 reports synchronized; coupons skipped because no source table exists.');
    return {ok:true,rows:total,startedAt:started.toISOString()};
  }catch(e){
    if(!failures.length)appendSyncLog_('ERROR','sync',total,safeError_(e));
    throw e;
  }finally{lock.releaseLock();}
}

function syncResource_(ss,config,name,def) {
  if(!Object.hasOwn(managedResources_(),name)||config.url!=='https://api.ekguru.shop'||def.endpoint!==managedResources_()[name].endpoint)throw new Error('Account-only report scope');
  var sheet=ss.getSheetByName(name);if(!sheet)throw new Error('Missing report tab "'+name+'"; run Initialize system.');
  var index=buildRowIndex_(sheet,def),cursor='0',received=0,allRows=[],seen=Object.create(null),started=Date.now();
  for(var pageNo=0;pageNo<EKGURU_SHEETS_.MAX_PAGES;pageNo++){
    if(Date.now()-started>240000)throw new Error('Resource time safety cap; no partial resource was committed.');
    var response=fetchReportPage_(config,def.endpoint,cursor),items=response.items;
    if(!Array.isArray(items))throw new Error('Worker report response did not include an items array.');
    if(received+items.length>EKGURU_SHEETS_.MAX_ROWS_PER_RESOURCE)throw new Error('Resource row safety cap reached.');
    if(typeof response.done!=='boolean'||typeof response.nextCursor!=='string'||!/^\d{1,6}$/.test(response.nextCursor)||items.length>EKGURU_SHEETS_.PAGE_SIZE)throw new Error('Worker report pagination metadata is invalid.');
    var next=response.nextCursor;
    if(Number(next)!==Number(cursor)+items.length||!response.done&&(Number(next)<=Number(cursor)||Number(next)>200000||items.length===0))throw new Error('Worker pagination cursor did not advance consistently.');
    var rows=items.map(function(item){var row=reportRow_(name,item);if(row.length!==def.headers.length||row.some(function(v){return v===undefined;})||!completeKey_(row,def))throw new Error('Worker report projection or stable key is invalid.');var key=keyFor_(row,def.key);if(seen[key])throw new Error('Duplicate Worker report key across pages.');seen[key]=true;return row;});
    allRows=allRows.concat(rows);received+=rows.length;
    if(response.done===true){
      upsertBatch_(sheet,def,allRows,index);
      var after=buildRowIndex_(sheet,def),matches=0;
      allRows.forEach(function(row){var pos=after.rows[keyFor_(row,def.key)];if(!pos)throw new Error('Synchronization verification failed.');var stored=after.values[pos-2];if(row.some(function(v,k){return String(safeCell_(v))!==String(stored[after.columns[k]]);}))throw new Error('Synchronization verification failed.');matches++;});
      recordReportStatus_(name,{endpointStatus:'HTTP 200; complete pagination',status:'verified',receivedRows:received,synchronizedRows:matches,localKeyRows:Object.keys(after.rows).length,retainedRows:Math.max(0,Object.keys(after.rows).length-received),legacyKeylessRows:after.keyless,lastSuccessfulSync:new Date().toISOString()});
      return received;
    }
    cursor=next;
  }
  throw new Error('Page safety cap reached before the report completed.');
}

function fetchReportPage_(config,resource,cursor) {
  if(config.url!=='https://api.ekguru.shop'||!Object.values(managedResources_()).some(function(d){return d.endpoint===resource;}))throw new Error('Account-only report scope');
  var url=config.url+'/v1/admin/reports/'+encodeURIComponent(resource)+'?limit='+EKGURU_SHEETS_.PAGE_SIZE+'&cursor='+encodeURIComponent(cursor),lastCode=0;
  for(var attempt=0;attempt<4;attempt++){
    var response=UrlFetchApp.fetch(url,{method:'get',headers:{Authorization:'Bearer '+PropertiesService.getScriptProperties().getProperty(EKGURU_SHEETS_.PROP_TOKEN),Accept:'application/json'},muteHttpExceptions:true,followRedirects:false});
    lastCode=response.getResponseCode();
    if(lastCode>=200&&lastCode<300){
      try{return JSON.parse(response.getContentText());}catch(_){throw new Error('Worker returned invalid JSON.');}
    }
    if([429,500,502,503,504].indexOf(lastCode)>=0&&attempt<3){Utilities.sleep(500*Math.pow(2,attempt));continue;}
    var errorCode='';try{var payload=JSON.parse(response.getContentText());if(['maintenance_mode','restricted_pilot','temporarily_unavailable','service_unavailable','quota_exhausted','rate_limited'].indexOf(payload.error)>=0)errorCode=' '+payload.error;}catch(_){}
    throw new Error('Worker report request failed with HTTP '+lastCode+errorCode+'.');
  }
  throw new Error('Worker report request failed after retries (HTTP '+lastCode+').');
}

function financialCell_(value) {
  if(value===null||value===undefined||value==='')return '';
  if(typeof value!=='number'||!Number.isSafeInteger(value))throw new Error('Financial report value is not a valid integer minor-unit amount.');
  return value;
}

function reportRow_(name,r) {
  switch(name){
    case 'TutorApplications':return [r.id,r.user_id,r.status,r.revision,r.created_at,r.updated_at];
    case 'TutorProfiles':return [r.id,r.approved_revision,Boolean(r.published),r.updated_at];
    case 'TutorPricing':return [r.user_id,financialCell_(r.amount_minor),r.currency,r.duration_minutes,r.version,r.updated_at];
    case 'TutorAvailability':return [r.id,r.tutor_user_id,r.starts_at,r.ends_at,r.status,r.version];
    case 'TutorBookings':return [r.id,r.student_user_id,r.tutor_user_id,r.slot_id,financialCell_(r.amount_minor),r.currency,r.duration_minutes,r.status,r.created_at];
    case 'Users':return [r.id,r.display_name,r.role,Boolean(r.email_verified),r.created_at];
    case 'Courses':return [r.id,r.title_hi,r.title_en,r.access_level,Number(r.published)===1||r.published===true,r.created_at];
    case 'Enrollments':return [r.id,r.user_id,r.course_id,r.status,r.created_at];
    case 'Entitlements':return [r.id,r.user_id,r.course_id,r.source,r.status,r.starts_at,r.expires_at];
    case 'Orders':return [r.id,r.user_id,r.course_id,financialCell_(r.amount_minor),r.currency,r.status,r.provider,r.provider_mode,r.created_at,r.updated_at];
    case 'Transactions':return [r.id,r.order_id,r.payment_id,r.kind,r.status,financialCell_(r.amount_minor),r.currency,r.created_at];
    case 'Revenue':return [r.order_id,r.currency,financialCell_(r.amount_minor),financialCell_(r.paid_minor),financialCell_(r.refunded_minor),financialCell_(r.charges_minor),financialCell_(r.disputed_minor),financialCell_(r.net_minor)];
    case 'Reconciliation':return [r.order_id,r.currency,financialCell_(r.amount_minor),financialCell_(r.paid_minor),financialCell_(r.refunded_minor),financialCell_(r.charges_minor),financialCell_(r.disputed_minor),financialCell_(r.net_minor),r.reconciliation_status];
    case 'Settlements':return [r.id,r.status,financialCell_(r.amount_minor),r.currency,r.updated_at];
    case 'Disputes':return [r.id,r.payment_id,financialCell_(r.amount_minor),r.currency,r.status,r.updated_at];
    case 'Premium_Payments':return [r.id,r.order_id,r.provider,r.status,financialCell_(r.amount_minor),r.created_at];
    case 'Refunds':return [r.id,r.payment_id,financialCell_(r.amount_minor),r.status,r.created_at];
    case 'Progress':return [r.user_id,r.course_id,r.lesson_id,r.segment_id,Number(r.completed)===1||r.completed===true,r.updated_at];
    case 'QuizResults':return [r.id,r.user_id,r.quiz_id,r.score,r.submitted_at];
    case 'AuditLogs':return [r.id,r.actor_user_id,r.action,r.target_type,r.target_id,r.created_at];
    default:throw new Error('Unsupported report resource.');
  }
}

function buildRowIndex_(sheet,def) {
  var layout=sheetLayout_(sheet,def),index=Object.create(null),last=sheet.getLastRow(),keyless=0;
  var existing=last>1?sheet.getRange(2,1,last-1,layout.width).getValues():[];
  existing.forEach(function(raw,i){var row=layout.columns.map(function(c){return raw[c];});if(!completeKey_(row,def)){if(raw.some(function(v){return String(v)!=='';}))keyless++;return;}var key=keyFor_(row,def.key);if(Object.prototype.hasOwnProperty.call(index,key))throw new Error('Duplicate existing report key; reconcile without deleting data.');index[key]=i+2;});
  return {rows:index,nextRow:Math.max(2,last+1),width:layout.width,columns:layout.columns,keyless:keyless,values:existing};
}
function completeKey_(row,def){return def.key.every(function(k){return def.headers[k]==='Segment ID'||row[k]!==null&&row[k]!==undefined&&String(row[k]).trim()!=='';});}
function keyFor_(row,columns) {return JSON.stringify(columns.map(function(i){return String(safeCell_(row[i]));}));}
function upsertBatch_(sheet,def,rows,index) {
  var appends=[],updates=[];
  rows.forEach(function(raw){var row=raw.map(safeCell_),key=keyFor_(row,def.key),target=index.rows[key];if(!target){target=index.nextRow++;index.rows[key]=target;appends.push({row:target,values:row});}else updates.push({row:target,values:row});});
  updates.sort(function(a,b){return a.row-b.row;});
  for(var u=0;u<updates.length;){var first=updates[u].row,group=[updates[u++].values];while(u<updates.length&&updates[u].row===first+group.length&&group.length<EKGURU_SHEETS_.BATCH_SIZE)group.push(updates[u++].values);writeMappedRows_(sheet,index,first,group);}
  for(var a=0;a<appends.length;a+=EKGURU_SHEETS_.BATCH_SIZE){var batch=appends.slice(a,a+EKGURU_SHEETS_.BATCH_SIZE);writeMappedRows_(sheet,index,batch[0].row,batch.map(function(x){return x.values;}));}
}

function safeCell_(value) {
  if(value===null||value===undefined)return '';
  if(typeof value==='string'&&/^[\u0000-\u0020]*[=+\-@]/.test(value))return "'"+value;
  if(typeof value==='object'&&!(value instanceof Date))return JSON.stringify(value);
  return value;
}
function safeError_(e) {
  var text=String(e&&e.message||e||'Unknown error');var token=PropertiesService.getScriptProperties().getProperty(EKGURU_SHEETS_.PROP_TOKEN);if(token)text=text.split(token).join('[redacted]');text=text.replace(/Bearer\s+\S+/gi,'Bearer [redacted]').replace(/[\r\n\t]/g,' ').slice(0,220);
  return text;
}
function appendSyncLog_(status,resource,count,message) {
  var ss=SpreadsheetApp.getActiveSpreadsheet();if(!ss)return;
  var sheet=ss.getSheetByName('SyncLogs')||ensureSheet_(ss,'SyncLogs',EKGURU_FIXED_HEADERS_.SyncLogs);
  var safe=safeCell_(safeError_(message)),layout=sheetLayout_(sheet,{headers:EKGURU_FIXED_HEADERS_.SyncLogs});
  writeMappedRows_(sheet,layout,Math.max(2,sheet.getLastRow()+1),[[new Date(),status,resource,Number(count)||0,safe]]);
  // Never delete historical SyncLogs automatically. Owner retention is separately reviewed.
}
function setSettingValue_(sheet,key,value) {
  if(!sheet)return;
  var layout=sheetLayout_(sheet,{headers:EKGURU_FIXED_HEADERS_.Premium_Settings}),last=sheet.getLastRow();
  var rows=last>1?sheet.getRange(2,1,last-1,layout.width).getValues():[];
  for(var i=0;i<rows.length;i++)if(String(rows[i][layout.columns[0]])===key){sheet.getRange(i+2,layout.columns[1]+1,1,1).setValues([[safeCell_(value)]]);return;}
  writeMappedRows_(sheet,layout,Math.max(2,last+1),[[key,safeCell_(value),'Updated by script; no secret values.']]);
}
function checkEkGuruSyncStatus() {
  ekUnifiedRequireOwner_();
  return diagnoseEkGuruAdmin();
}

// Schema v2: additive migration and column-addressed writes; never reorder/delete legacy cells.
const EKGURU_SCHEMA_VERSION_ = 2;
function sheetWidth_(sheet,fallback){return typeof sheet.getLastColumn==='function'?Math.max(1,sheet.getLastColumn()):fallback;}
function normalizeHeader_(text){return String(text||'').trim().toLowerCase().replace(/[\s_]+/g,' ');}
function headerMappings_(){
  var raw=PropertiesService.getScriptProperties().getProperty('EKGURU_HEADER_MAPPINGS')||'{}',map;
  try{map=JSON.parse(raw);}catch(_){throw new Error('EKGURU_HEADER_MAPPINGS must be reviewed JSON.');}
  if(!map||typeof map!=='object'||Array.isArray(map))throw new Error('Invalid header mapping object.');return map;
}
function analyzeLayout_(sheet,def){
  var width=sheetWidth_(sheet,def.headers.length),headers=sheet.getRange(1,1,1,width).getDisplayValues()[0],mapping=headerMappings_()[sheet.getName()]||{},used={},missing=[],conflicts=[];
  var columns=def.headers.map(function(h){
    var target=Object.prototype.hasOwnProperty.call(mapping,h)?mapping[h]:h;
    if(typeof target!=='string'||!target.trim())throw new Error('Invalid explicit header mapping.');
    var hits=[];headers.forEach(function(v,i){if(normalizeHeader_(v)===normalizeHeader_(target))hits.push(i);});
    if(hits.length>1){conflicts.push('Ambiguous header: '+h);return -1;}
    if(!hits.length){
      // An explicit alias must exist; appending the canonical name would not satisfy the alias.
      if(Object.prototype.hasOwnProperty.call(mapping,h)){conflicts.push('Explicit mapped header not found: '+h);return -1;}
      missing.push(h);return -1;
    }
    if(used[hits[0]])conflicts.push('Two managed fields map to the same column.');used[hits[0]]=true;return hits[0];
  });
  return {width:width,headers:headers,columns:columns,missing:missing,conflicts:conflicts};
}
function sheetLayout_(sheet,def){var result=analyzeLayout_(sheet,def);if(result.missing.length||result.conflicts.length)throw new Error('Managed header conflict: '+sheet.getName()+'. Preview schema migration.');return result;}
function writeMappedRows_(sheet,layout,start,rows){
  // Write only managed columns; custom formulas, notes and unknown fields are untouched.
  if(!rows.length)return;
  var end=start+rows.length-1;if(typeof sheet.getMaxRows==='function'&&end>sheet.getMaxRows())sheet.insertRowsAfter(sheet.getMaxRows(),end-sheet.getMaxRows());
  var ordered=layout.columns.map(function(col,k){return {col:col,k:k};}).sort(function(a,b){return a.col-b.col;});
  for(var i=0;i<ordered.length;){var group=[ordered[i++]],first=group[0].col;while(i<ordered.length&&ordered[i].col===first+group.length)group.push(ordered[i++]);sheet.getRange(start,first+1,rows.length,group.length).setValues(rows.map(function(row){return group.map(function(entry){return safeCell_(row[entry.k]);});}));}
}
function migrationDefinitions_(){return Object.assign({},managedResources_(),{Premium_Settings:{headers:EKGURU_FIXED_HEADERS_.Premium_Settings,key:[0]},SyncLogs:{headers:EKGURU_FIXED_HEADERS_.SyncLogs,key:[]}});}
function schemaPlan_(ss){
  var defs=migrationDefinitions_(),tabs=[],conflicts=[];
  ss.getSheets().forEach(function(sheet){
    var name=sheet.getName(),def=defs[name],entry={name:name,sheetId:sheet.getSheetId(),rows:sheet.getLastRow(),columns:sheetWidth_(sheet,1),classification:def?(def.endpoint?'D1 report':name==='Coupons'?'unavailable: no verified D1 source':'administration'):name==='Premium_Dashboard'?'legacy dashboard preserved':'unavailable: source not established; untouched'};
    if(def){var layout=analyzeLayout_(sheet,def);entry.headers=layout.headers;entry.appendHeaders=layout.missing;entry.mapping=layout.columns;entry.conflicts=layout.conflicts.slice();
      if(entry.rows>1&&def.key.some(function(k){return layout.columns[k]<0;}))entry.conflicts.push('Populated legacy tab has no mapped stable key; supply explicit reviewed header mapping.');
      if(!entry.conflicts.length&&def.key.length&&def.key.every(function(k){return layout.columns[k]>=0;})){var audit=mappedKeyAudit_(sheet,def,layout);entry.legacyKeylessRows=audit.keyless;if(audit.duplicates)entry.conflicts.push('Duplicate existing stable keys; owner reconciliation required.');}
      entry.conflicts.forEach(function(c){conflicts.push(name+': '+c);});
    }
    tabs.push(entry);
  });
  Object.keys(defs).forEach(function(name){if(!ss.getSheetByName(name))tabs.push({name:name,classification:defs[name].endpoint?'D1 report':'administration',create:true,appendHeaders:defs[name].headers});});
  if(!ss.getSheetByName('Premium_Dashboard'))tabs.push({name:'Premium_Dashboard',create:true,classification:'legacy dashboard placeholder'});
  return {schemaVersion:EKGURU_SCHEMA_VERSION_,spreadsheetId:ss.getId(),tutorReportsEnabled:PropertiesService.getScriptProperties().getProperty('EKGURU_TUTOR_REPORTS_ENABLED')==='true',headerMappings:headerMappings_(),actualExistingTabs:ss.getSheets().length,tabs:tabs,conflicts:conflicts,original70AuditComplete:false};
}
function schemaDigest_(value){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,JSON.stringify(value)).map(function(b){return ('0'+((b+256)%256).toString(16)).slice(-2);}).join('');}
function previewEkGuruSchemaMigration(){
  ekUnifiedRequireOwner_();
  var ss=SpreadsheetApp.getActiveSpreadsheet(),plan=schemaPlan_(ss),props=PropertiesService.getScriptProperties();
  props.setProperty('EKGURU_MIGRATION_PREVIEW',JSON.stringify({digest:schemaDigest_(plan),spreadsheetId:ss.getId(),at:Date.now()}));
  Logger.log(JSON.stringify(plan));
  SpreadsheetApp.getUi().alert('Schema v2 preview: '+plan.actualExistingTabs+' existing tabs; '+plan.conflicts.length+' conflicts. Inspect the execution log for headers, mappings and unavailable sources. No cells changed.');return plan;
}
function backupComparable_(sheet){
  var range=sheet.getDataRange(),values=range.getValues(),formulas=range.getFormulas();
  return values.map(function(row,i){return row.map(function(value,j){return formulas[i][j]?{formula:formulas[i][j]}:{value:value};});});
}
function verifyWorkbookBackup_(ss,backup){
  if(ss.getSheets().length!==backup.getSheets().length)throw new Error('Workbook backup verification failed.');
  ss.getSheets().forEach(function(sheet){var copy=backup.getSheetByName(sheet.getName());if(!copy||schemaDigest_(backupComparable_(sheet))!==schemaDigest_(backupComparable_(copy)))throw new Error('Workbook backup content verification failed; migration stopped.');});
}
function applyEkGuruSchemaMigration(){
  ekUnifiedRequireOwner_();
  // Prompt before acquiring a lock: Apps Script UI suspension does not retain locks.
  var ss=SpreadsheetApp.getActiveSpreadsheet(),ui=SpreadsheetApp.getUi(),props=PropertiesService.getScriptProperties();
  if(ui.alert('Apply schema v2?','A full spreadsheet copy will be created and checked first. Existing rows, columns, formulas and unknown tabs will not be deleted or reordered. Review header mappings before confirming.',ui.ButtonSet.YES_NO)!==ui.Button.YES)return {ok:false,cancelled:true};
  var lock=LockService.getScriptLock();if(!lock.tryLock(10000))throw new Error('Another operation is running.');
  try{
    var plan=schemaPlan_(ss),preview=JSON.parse(props.getProperty('EKGURU_MIGRATION_PREVIEW')||'{}');
    if(preview.spreadsheetId!==ss.getId()||Date.now()-preview.at>1800000||preview.digest!==schemaDigest_(plan))throw new Error('Preview expired or workbook schema changed; preview again.');
    if(plan.conflicts.length)throw new Error('Unresolved schema conflicts; no migration applied.');
    var backup=ss.copy('EkGuru pre-schema-v2 '+new Date().toISOString());
    props.setProperty('EKGURU_LAST_SCHEMA_BACKUP_ID',backup.getId());
    verifyWorkbookBackup_(ss,backup);
    if(schemaDigest_(schemaPlan_(ss))!==preview.digest)throw new Error('Workbook changed during backup; preview again.');
    props.setProperty('EKGURU_SCHEMA_MIGRATION_STATE','v2 applying; verified backup '+backup.getId());
    var defs=migrationDefinitions_();
    plan.tabs.forEach(function(entry){
      var sheet=ss.getSheetByName(entry.name);
      if(!sheet){sheet=ss.insertSheet(entry.name);if(defs[entry.name])sheet.getRange(1,1,1,defs[entry.name].headers.length).setValues([defs[entry.name].headers]);return;}
      if(!defs[entry.name]||!entry.appendHeaders.length)return;
      var start=sheet.getLastRow()<=1&&entry.headers.every(function(v){return !String(v).trim();})?1:sheetWidth_(sheet,1)+1;
      var required=start+entry.appendHeaders.length-1;
      if(required>sheet.getMaxColumns())sheet.insertColumnsAfter(sheet.getMaxColumns(),required-sheet.getMaxColumns());
      sheet.getRange(1,start,1,entry.appendHeaders.length).setValues([entry.appendHeaders]);
    });
    preflightManagedSheets_(ss,managedResources_());
    repairEkGuruDashboard_(ss);
    props.setProperty('EKGURU_SCHEMA_MIGRATION_STATE','v2 complete '+new Date().toISOString());
    props.setProperty('EKGURU_SCHEMA_VERSION',String(EKGURU_SCHEMA_VERSION_));props.deleteProperty('EKGURU_MIGRATION_PREVIEW');
    appendSyncLog_('INFO','schema-v2',0,'Additive schema migration completed; verified full workbook backup ID is in Script Properties.');
    return {ok:true,schemaVersion:EKGURU_SCHEMA_VERSION_,backupId:backup.getId(),existingTabsAudited:plan.actualExistingTabs};
  }finally{lock.releaseLock();}
}
function repairEkGuruDashboard_(ss){
  // New versioned view only: legacy Premium_Dashboard formulas/charts stay byte-for-byte intact.
  var name='EkGuruDashboard_v2',sheet=ss.getSheetByName(name);
  if(sheet)return; // Existing custom versioned view must also be reviewed, never overwritten.
  sheet=ss.insertSheet(name);
  sheet.getRange(1,1,3,2).setValues([['EkGuru administrator health','Schema v2'],['Authority','D1; report mirror only'],['Financial totals','Unavailable here; use verified report records. Empty is not verified zero.']]);
  var resources=managedResources_(),rows=[];
  Object.keys(resources).forEach(function(n){var d=resources[n],tab=ss.getSheetByName(n);if(!d.endpoint||!tab)return;var layout=sheetLayout_(tab,d),col=columnLabel_(layout.columns[d.key[0]]+1);rows.push([n+' local keyed rows',"=COUNTA('"+n+"'!"+col+'2:'+col+')']);});
  if(rows.length)sheet.getRange(5,1,rows.length,2).setValues(rows);
}
function columnLabel_(n){var text='';while(n>0){n--;text=String.fromCharCode(65+n%26)+text;n=Math.floor(n/26);}return text;}
function recordReportStatus_(name,update){
  var props=PropertiesService.getScriptProperties(),key='EKGURU_REPORT_STATUS_'+name,previous={};try{previous=JSON.parse(props.getProperty(key)||'{}');}catch(_){}
  props.setProperty(key,JSON.stringify(Object.assign(previous,update,{lastAttempt:new Date().toISOString()})));
}
function diagnoseEkGuruAdmin(){
  ekUnifiedRequireOwner_();
  var ss=SpreadsheetApp.getActiveSpreadsheet(),defs=migrationDefinitions_(),props=PropertiesService.getScriptProperties(),tabs=[];
  ss.getSheets().forEach(function(sheet){
    var name=sheet.getName(),def=defs[name],state={};try{state=JSON.parse(props.getProperty('EKGURU_REPORT_STATUS_'+name)||'{}');}catch(_){}
    var row={sheet:name,classification:def?(def.endpoint?'D1 report':name==='Coupons'?'unavailable: no verified D1 source':'administration'):'unavailable: source not established; preserved',schema:'unmanaged/preserved',endpoint:def&&def.endpoint?'/v1/admin/reports/'+def.endpoint:null,endpointStatus:state.endpointStatus||'not tested',receivedRows:state.receivedRows===undefined?null:state.receivedRows,synchronizedRows:state.synchronizedRows===undefined?null:state.synchronizedRows,lastSuccessfulSync:state.lastSuccessfulSync||null,lastAttempt:state.lastAttempt||null,status:state.status||'not tested',sheetDataRows:Math.max(0,sheet.getLastRow()-1)};
    row.headers=sheet.getRange(1,1,1,sheetWidth_(sheet,1)).getDisplayValues()[0];
    if(def){try{var layout=sheetLayout_(sheet,def);row.schema='compatible mapped v2';row.mapping=layout.columns.map(function(c){return c+1;});if(def.endpoint){var index=buildRowIndex_(sheet,def);row.localUniqueKeys=Object.keys(index.rows).length;row.legacyKeylessRows=index.keyless;row.retainedRows=state.retainedRows===undefined?null:state.retainedRows;}}catch(e){row.schema=safeError_(e);row.status='schema conflict';}}
    tabs.push(row);
  });
  Object.keys(defs).forEach(function(n){if(!ss.getSheetByName(n))tabs.push({sheet:n,schema:'missing',status:'not initialized',endpoint:defs[n].endpoint||null,endpointStatus:'not tested',receivedRows:null,synchronizedRows:null,lastSuccessfulSync:null});});
  var result={schemaVersion:EKGURU_SCHEMA_VERSION_,actualTabs:ss.getSheets().length,original70AuditComplete:false,sourceOfTruth:'D1',tabs:tabs};Logger.log(JSON.stringify(result));return result;
}
function refreshEkGuruHealth(){
  ekUnifiedRequireOwner_();
  var result=diagnoseEkGuruAdmin(),ss=SpreadsheetApp.getActiveSpreadsheet(),props=PropertiesService.getScriptProperties(),name='EkGuruHealth_v2',sheet=ss.getSheetByName(name);
  if(sheet&&props.getProperty('EKGURU_HEALTH_SHEET_ID')!==String(sheet.getSheetId()))throw new Error('Health view name already exists without ownership marker; original view preserved. Use diagnoseEkGuruAdmin for a read-only result.');
  if(!sheet){sheet=ss.insertSheet(name);props.setProperty('EKGURU_HEALTH_SHEET_ID',String(sheet.getSheetId()));}
  var headers=['Sheet','Schema','Classification','Endpoint','Endpoint status','Status','Received rows (last attempt)','Verified rows (last attempt)','Local unique keys','Retained rows (last success)','Keyless legacy rows','Last successful sync','Last attempt'];
  sheet.getRange(1,1,1,headers.length).setValues([headers]);
  var def={headers:headers,key:[0]},index=buildRowIndex_(sheet,def);
  var rows=result.tabs.map(function(t){return [t.sheet,t.schema,t.classification||'',t.endpoint||'',t.endpointStatus,t.status,t.receivedRows,t.synchronizedRows,t.localUniqueKeys,t.retainedRows,t.legacyKeylessRows,t.lastSuccessfulSync,t.lastAttempt];});
  upsertBatch_(sheet,def,rows,index);
  SpreadsheetApp.getUi().alert('Health view updated: '+result.actualTabs+' existing tabs audited. No financial values or credentials are published. Unknown sources remain explicitly unavailable.');return result;
}

function mappedKeyAudit_(sheet,def,layout){
  var last=sheet.getLastRow(),rows=last>1?sheet.getRange(2,1,last-1,layout.width).getValues():[],seen=Object.create(null),duplicates=0,keyless=0;
  rows.forEach(function(raw){var row=layout.columns.map(function(c){return c>=0?raw[c]:'';});if(!completeKey_(row,def)){if(raw.some(function(v){return String(v)!=='';}))keyless++;return;}var key=keyFor_(row,def.key);if(seen[key])duplicates++;seen[key]=true;});return {duplicates:duplicates,keyless:keyless};
}


// --- Disabled optional marketplace importer ---
/** Optional OFFLINE snapshot importer. No network client, bearer token or write-back API. Existing 24 definitions untouched. */
var EKGURU_MARKETPLACE_V1 = Object.freeze({
 tutorStatistics:{sheet:'MarketplaceTutorStats_v1',fields:['id','bookings','completed','cancelled','studentNoShow','tutorNoShow','approvedReviewCount','ratingSum']},
 classLifecycle:{sheet:'MarketplaceClasses_v1',fields:['id','version','state','startsAt','endsAt']},
 approvedReviewStatistics:{sheet:'MarketplaceReviews_v1',fields:['id','revision','rating','tutorId']},
 courseCatalogue:{sheet:'MarketplaceCourses_v1',fields:['id','revision','slug','language']}
});
function previewEkGuruMarketplaceV1(){return {version:'marketplace-projections-v1',enabled:PropertiesService.getScriptProperties().getProperty('EKGURU_MARKETPLACE_REPORTS_V1_ENABLED')==='true',transport:'staff-downloaded-offline-snapshot',machineTokenExpanded:false,writeBack:false,sheets:Object.keys(EKGURU_MARKETPLACE_V1).map(function(k){return EKGURU_MARKETPLACE_V1[k].sheet;})};}
function validateEkGuruMarketplaceSnapshotV1(input){
 var snapshot=typeof input==='string'?JSON.parse(input):input;
 if(!snapshot||snapshot.schemaVersion!=='marketplace-snapshot-v1'||!Array.isArray(snapshot.pages)||snapshot.pages.length<1||snapshot.pages.length>800)throw Error('Invalid bounded snapshot');
 var groups={},epoch=null;
 snapshot.pages.forEach(function(p){
  var def=EKGURU_MARKETPLACE_V1[p.resource];if(!def||p.schemaVersion!=='marketplace-projections-v1'||p.sourceOfTruth!=='D1'||p.readOnly!==true||!Number.isSafeInteger(p.projectionVersion)||!Array.isArray(p.items)||p.items.length>50||typeof p.after!=='string'||typeof p.nextCursor!=='string'||typeof p.done!=='boolean')throw Error('Invalid projection page');
  if(epoch===null)epoch=p.projectionVersion;if(epoch!==p.projectionVersion)throw Error('Snapshot generation conflict');
  var g=groups[p.resource]||(groups[p.resource]={definition:def,rows:[],seen:{},cursor:'',done:false});if(g.done||g.cursor!==p.after)throw Error('Snapshot pagination conflict');
  p.items.forEach(function(row){if(!row||Object.keys(row).sort().join('|')!==def.fields.slice().sort().join('|')||typeof row.id!=='string'||!/^[-A-Za-z0-9_]{1,128}$/.test(row.id)||g.seen[row.id])throw Error('Invalid or duplicate stable key');
   def.fields.forEach(function(f){if(!['string','number'].includes(typeof row[f])||typeof row[f]==='string'&&row[f].length>256||typeof row[f]==='number'&&(!Number.isSafeInteger(row[f])||row[f]<0))throw Error('Unsupported report value');});g.seen[row.id]=true;g.rows.push(def.fields.map(function(f){return row[f];}));if(g.rows.length>10000)throw Error('Snapshot row cap');});
  if(p.items.length&&p.nextCursor!==p.items[p.items.length-1].id||!p.done&&p.nextCursor===p.after)throw Error('Nonadvancing projection');g.cursor=p.nextCursor;g.done=p.done;
 });
 Object.keys(groups).forEach(function(k){if(!groups[k].done)throw Error('Incomplete projection snapshot');});return groups;
}
function marketplaceCellV1_(value){return typeof value==='string'&&/^[\s]*[=+\-@]|^[\t\r\n]/.test(value)?"'"+value:value;}
function syncEkGuruMarketplaceSnapshotV1(input){
 throw Error('Marketplace snapshot writes are disabled during account-only release');
 if(!previewEkGuruMarketplaceV1().enabled)throw Error('Marketplace snapshot mapping disabled');
 var groups=validateEkGuruMarketplaceSnapshotV1(input),ss=SpreadsheetApp.getActiveSpreadsheet(),lock=LockService.getDocumentLock();if(!ss||!lock.tryLock(5000))throw Error('Snapshot sync lock unavailable');
 try{
  var plans=[];Object.keys(groups).forEach(function(k){var g=groups[k],sheet=ss.getSheetByName(g.definition.sheet),existing=sheet?sheet.getDataRange().getDisplayValues():[],headers=g.definition.fields;
   if(existing.length&&existing[0].some(function(x){return x!=='';})&&existing[0].join('|')!==headers.join('|'))throw Error('Marketplace header conflict');
   var keys={};existing.slice(1).forEach(function(row,i){if(!row.some(function(x){return x!=='';}))return;var id=String(row[0]).replace(/^'(?=[=+\-@])/,'');if(!id||keys[id])throw Error('Existing duplicate stable key');keys[id]=i+2;});plans.push({group:g,sheet:sheet,keys:keys,blank:!existing.length||!existing[0].some(function(x){return x!=='';})});
  });
  var written=0;plans.forEach(function(plan){var g=plan.group,sheet=plan.sheet||ss.insertSheet(g.definition.sheet);if(plan.blank)sheet.getRange(1,1,1,g.definition.fields.length).setValues([g.definition.fields]);g.rows.forEach(function(row){var position=plan.keys[row[0]]||sheet.getLastRow()+1;sheet.getRange(position,1,1,row.length).setValues([row.map(marketplaceCellV1_)]);plan.keys[row[0]]=position;written++;});});return {version:'marketplace-projections-v1',rowsUpserted:written,writeBack:false,deletionsApplied:false};
 }finally{lock.releaseLock();}
}


// --- Owner-only activation registry export ---
// Add this as a separate file in the EXISTING bound EkGuru DB Apps Script.
// No doGet/doPost, trigger, network request, credential or account mutation.
function ekAccountRegistryExport() {
  ekUnifiedRequireOwner_();
  var ss=SpreadsheetApp.getActiveSpreadsheet();
  if(!ss||ss.getName()!=="EkGuru DB")throw new Error("wrong_workbook");
  var sh=ss.getSheetByName("account_activation_registry"),t=ss.getSheetByName("tutors"),a=ss.getSheetByName("applications");
  if(!sh||!t||!a)throw new Error("registry_missing");
  var header=["legacy_tutor_id","source_active","source_approved","contact_match_status","account_activation_status","d1_sync_status","source_snapshot_utc","review_required"];
  var norm=function(v){return String(v==null?"":v).trim().toLowerCase();};
  var email=function(v){var s=norm(v);return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)?s:"";};
  var bounded=function(tab,width){var n=tab.getLastRow();if(n<1||n>10001||tab.getLastColumn()<width)throw new Error("invalid_source_range");return tab.getRange(1,1,n,width).getValues();};
  var tr=bounded(t,50),ar=bounded(a,6),rr=bounded(sh,8);
  if(JSON.stringify(rr.shift())!==JSON.stringify(header)||tr[0][0]!=="id"||tr[0][1]!=="active"||tr[0][24]!=="email"||tr[0][25]!=="notification_email"||tr[0][48]!=="approved"||ar[0][1]!=="reference"||ar[0][2]!=="status"||ar[0][3]!=="approved"||ar[0][5]!=="email")throw new Error("schema_mismatch");
  var tutors=new Map(),contacts=new Map(),apps=new Map();
  tr.slice(1).forEach(function(r){
    var id=String(r[0]||"").trim(),active=norm(r[1]),approved=norm(r[48])||"unknown";
    if(!id||["yes","no"].indexOf(active)<0)return;
    if(!/^[A-Za-z0-9_-]{1,128}$/.test(id)||tutors.has(id))throw new Error("duplicate_or_invalid_tutor_id");
    var c=Array.from(new Set([email(r[24]),email(r[25])].filter(Boolean)));
    c.forEach(function(x){contacts.set(x,(contacts.get(x)||0)+1);});
    tutors.set(id,{active:active,approved:approved,contacts:c});
  });
  ar.slice(1).forEach(function(r){var e=email(r[5]);if(e&&norm(r[2])==="approved"&&norm(r[3])==="yes")apps.set(e,(apps.get(e)||0)+1);});
  var seen=new Set(),rows=[];
  rr.forEach(function(r){
    if(r.every(function(v){return v===""||v===null;}))return;
    var id=String(r[0]),x=tutors.get(id);
    if(!x||seen.has(id)||r[1]!==x.active||r[2]!==x.approved||r[7]!==true)throw new Error("registry_stale_or_invalid");
    var status="not_eligible";
    if(x.active==="yes"&&x.approved==="yes"){
      if(!x.contacts.length)status="missing_contact";
      else if(x.contacts.length!==1||contacts.get(x.contacts[0])!==1)status="contact_conflict";
      else {var n=apps.get(x.contacts[0])||0;status=n===1?"approved_application_match":n>1?"application_conflict":"application_match_pending";}
    }
    if(r[3]!==status||r[4]!==(status==="not_eligible"?"not_eligible":"pending_identity_review")||r[5]!=="not_synced")throw new Error("registry_stale_or_invalid");
    seen.add(id);
    rows.push({legacy_tutor_id:id,source_active:x.active,source_approved:x.approved,contact_match_status:status});
  });
  if(!rows.length||seen.size!==tutors.size)throw new Error("registry_incomplete");
  var payload={schema:"ekguru-legacy-tutor-registry-v1",snapshot_date:Utilities.formatDate(new Date(),"UTC","yyyy-MM-dd"),rows:rows};
  var encoded=JSON.stringify(payload,null,2).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput('<p>Copy the minimal registry JSON into a private local file. No identities, email addresses or credentials are included. This does not activate or synchronize accounts.</p><textarea readonly style="width:96%;height:360px">'+encoded+'</textarea>').setWidth(720).setHeight(460),"Account registry export");
  return {rowCount:rows.length,accountActivation:false,d1Write:false};
}


// Unified workbook guard. This is not a security boundary against a Drive editor
// who can change bound code. Do not configure credentials until all editors are trusted.
function ekUnifiedRequireOwner_(){
  var props=PropertiesService.getScriptProperties();
  var expectedId=String(props.getProperty('EKGURU_UNIFIED_WORKBOOK_ID')||'');
  var expectedEmail=String(props.getProperty('EKGURU_UNIFIED_OWNER_EMAIL')||'').trim().toLowerCase();
  var ss=SpreadsheetApp.getActiveSpreadsheet();
  var active=Session.getActiveUser().getEmail().trim().toLowerCase();
  var effective=Session.getEffectiveUser().getEmail().trim().toLowerCase();
  if(!ss||!expectedId||ss.getId()!==expectedId||!expectedEmail||active!==expectedEmail||effective!==expectedEmail)throw Error('Unified administration requires the configured owner in the bound workbook');
}
function onOpen(){
  ekUnifiedPublicMenu_();
  try{
    ekUnifiedRequireOwner_();
    ekUnifiedAdminMenu_();
    SpreadsheetApp.getUi().createMenu('EkGuru Accounts').addItem('Export activation registry','ekAccountRegistryExport').addToUi();
  }catch(_){/* simple triggers may not identify the active user; no privileged work */}
}
// Run manually by the owner when the simple onOpen trigger cannot identify the user.
function ekUnifiedOpenAdminMenus(){
  ekUnifiedRequireOwner_();
  ekUnifiedAdminMenu_();
  SpreadsheetApp.getUi().createMenu('EkGuru Accounts').addItem('Export activation registry','ekAccountRegistryExport').addToUi();
}      





function ekPreviewSummary() {
  ekUnifiedRequireOwner_();

  var plan = schemaPlan_(
    SpreadsheetApp.getActiveSpreadsheet()
  );

  Logger.log(JSON.stringify({
    totalTabs: plan.actualExistingTabs,
    conflicts: plan.conflicts,
    changes: plan.tabs.filter(function(t) {
      return t.create ||
        (t.appendHeaders && t.appendHeaders.length);
    }),
    managedTabs: plan.tabs.filter(function(t) {
      return t.classification === "D1 report" ||
             t.classification === "administration";
    }).map(function(t) {
      return {
        name: t.name,
        mapping: t.mapping,
        conflicts: t.conflicts
      };
    })
  }, null, 2));
}
