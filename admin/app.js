/* =========================================================
   EkGuru — STAFF ADMIN APP  (admin/app.js)
   ---------------------------------------------------------
   A professional, responsive staff dashboard: course management,
   tutor management, student management, content review, bookings,
   analytics and system health.

   THE RULE THIS APP OBEYS: NEVER FABRICATE.

   · Every section starts in a genuine "loading" state, then renders
     whatever the server actually returned.
   · Empty data renders an honest "nothing here yet" state.
   · A failed or unavailable request renders an honest error or
     maintenance state — never a zero, a fake row, or a fake success.
   · Authorization is enforced by the server. This app only displays
     the server-verified role and the server's data. It never grants
     itself access, and it never shows a record the server did not
     return.

   Role-based navigation is a UX convenience only; the server denies
   any action the role is not allowed to perform.
   ========================================================= */

import * as auth from "./auth.js";
import { adminApi, AdminUnauthorized, AdminForbidden, AdminApiUnavailable } from "./api.js";
import { syncSheet, summarize } from "./sheets.js";

/* ---- DOM ---- */
const $ = (s, c = document) => c.querySelector(s);
const signinEl = $("#signin");
const appEl = $("#app");
const signinState = $("#signin-state");
const googleBtn = $("#googleSignIn");
const appContent = $("#content");
const viewTitle = $("#view-title");
const topbarMeta = $("#topbar-meta");
const navEl = $("#nav");
const userChip = $("#user-chip");
const toastEl = $("#toast");

/* ---- state ---- */
let session = null;       // server-verified { user: { id, email, displayName, role } }
let currentView = null;

/* =========================================================
   Small, honest renderers
   ========================================================= */
function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;")
    .replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const STATE_ICO = { loading: "⏳", empty: "📭", error: "⚠️", maintenance: "🛠️", success: "✅" };
const STATE_TITLE = {
  loading: "Loading…", empty: "Nothing here yet",
  error: "Something went wrong", maintenance: "Temporarily unavailable"
};
const STATE_MSG = {
  loading: "Fetching the latest information from the admin service.",
  empty: "There is nothing to show here right now.",
  error: "We could not load this. Please try again.",
  maintenance: "This part of EkGuru is being prepared and is not available yet."
};

function setState(host, kind, opts = {}) {
  if (!host) return;
  host.innerHTML =
    '<div class="state" data-state="' + kind + '" role="' + (kind === "error" ? "alert" : "status") + '" aria-live="polite">' +
      '<span class="ico" aria-hidden="true">' + (STATE_ICO[kind] || "") + "</span>" +
      "<h2>" + esc(opts.title || STATE_TITLE[kind] || "Status") + "</h2>" +
      "<p>" + esc(opts.message || STATE_MSG[kind] || "") + "</p>" +
      (opts.retry ? '<div class="state-actions"><button type="button" class="btn btn-ghost" data-retry="1">Try again</button></div>' : "") +
    "</div>";
  if (opts.retry) {
    const b = host.querySelector("[data-retry]");
    if (b) b.addEventListener("click", opts.retry);
  }
}

function skeleton(rows = 5) {
  let out = '<div class="skeleton" aria-hidden="true">';
  for (let i = 0; i < rows; i++) {
    out += '<div class="sk ' + (i % 3 === 0 ? "w40" : i % 3 === 1 ? "w70" : "w90") + '"></div>';
  }
  return out + "</div>";
}

function renderStats(host, stats) {
  const items = Array.isArray(stats) ? stats : [];
  if (!items.length) { setState(host, "empty"); return; }
  host.innerHTML = '<div class="grid grid-stats">' + items.map((s) =>
    '<div class="stat"><div class="stat-label">' + esc(s.label) + "</div>" +
    '<div class="stat-value">' + (s.available === false ? "—" : esc(s.value)) + "</div>" +
    (s.note ? '<div class="stat-note">' + esc(s.note) + "</div>" : "") + "</div>"
  ).join("") + "</div>";
}

function renderTable(host, { columns, rows, empty = "Nothing here yet." }) {
  if (!rows || !rows.length) { setState(host, "empty", { message: empty }); return; }
  const head = columns.map((c) => "<th>" + esc(c.label) + "</th>").join("");
  const body = rows.map((r) =>
    "<tr>" + columns.map((c) => {
      const v = c.render ? c.render(r) : esc(r[c.key]);
      return "<td" + (c.mono ? ' class="mono"' : "") + ">" + v + "</td>";
    }).join("") + "</tr>"
  ).join("");
  host.innerHTML = '<div class="table-wrap"><table><thead><tr>' + head +
    "</tr></thead><tbody>" + body + "</tbody></table></div>";
}

function toast(message, tone = "") {
  toastEl.textContent = message;
  toastEl.className = "toast " + tone;
  toastEl.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { toastEl.hidden = true; }, 4200);
}

/* =========================================================
   Section definitions
   ========================================================= */
/* Role gating is display-only. The server is the real boundary. */
const ROLE_NAV = {
  owner: ["overview", "courses", "tutors", "students", "content", "bookings", "analytics", "health"],
  admin: ["overview", "courses", "tutors", "students", "content", "bookings", "analytics", "health"],
  editor: ["overview", "courses", "content"],
  reviewer: ["overview", "content", "bookings"],
  analyst: ["overview", "analytics", "health"],
  viewer: ["overview", "health"]
};

const NAV = [
  { group: "Operate", items: [
    { id: "overview", label: "Overview", ico: "◎" },
    { id: "courses", label: "Courses", ico: "📚" },
    { id: "tutors", label: "Tutors", ico: "🧑‍🏫" },
    { id: "students", label: "Students", ico: "🎓" },
    { id: "content", label: "Content review", ico: "📝" },
    { id: "bookings", label: "Bookings", ico: "🗓️" }
  ]},
  { group: "Insight", items: [
    { id: "analytics", label: "Analytics", ico: "📈" },
    { id: "health", label: "System health", ico: "🩺" }
  ]}
];

function token() { return auth.getUser() ? auth.getToken() : Promise.resolve(null); }

async function loadOverview() {
  appContent.innerHTML = '<div class="card"><h2>Overview</h2><p class="card-sub">A read-only summary of the staff estate.</p><div id="ovBody">' + skeleton(4) + "</div></div>";
  const body = $("#ovBody");
  try {
    const d = await adminApi.dashboard(await token());
    let html = "";
    for (const mod of d.modules || []) {
      html += '<div class="card"><h2>' + esc(mod.title) + "</h2>";
      if (mod.available === false) {
        html += '<p class="card-sub">' + esc(mod.requires || "Requires a backend integration that is not connected yet.") + "</p>";
      } else if (Array.isArray(mod.stats)) {
        html += '<div id="mod-' + esc(mod.id) + '"></div>';
      } else if (Array.isArray(mod.rows)) {
        html += '<div id="mod-' + esc(mod.id) + '"></div>';
      } else {
        html += '<p class="card-sub">' + esc(mod.note || "") + "</p>";
      }
      html += "</div>";
    }
    body.innerHTML = html || '<div class="state" data-state="empty"><h2>Nothing here yet</h2></div>';
    for (const mod of d.modules || []) {
      if (Array.isArray(mod.stats) && $("#mod-" + mod.id)) renderStats($("#mod-" + mod.id), mod.stats);
      if (Array.isArray(mod.rows) && $("#mod-" + mod.id)) {
        renderTable($("#mod-" + mod.id), { columns: mod.columns || [], rows: mod.rows, empty: "No records." });
      }
    }
  } catch (e) { renderError(body, e); }
}

async function loadList(resource, title, sub, columns, emptyText) {
  appContent.innerHTML = '<div class="card"><h2>' + esc(title) + "</h2><p class=\"card-sub\">" + esc(sub) + "</p><div id=\"listBody\">" + skeleton(5) + "</div></div>";
  const body = $("#listBody");
  try {
    const res = await adminApi.list(await token(), resource);
    renderTable(body, { columns, rows: res.items || [], empty: emptyText });
  } catch (e) { renderError(body, e); }
}

function renderError(host, e) {
  if (e instanceof AdminUnauthorized) { showSignin("Your session has ended. Please sign in again."); return; }
  if (e instanceof AdminForbidden) {
    setState(host, "error", { title: "Not permitted", message: "Your role does not include access to this section.", retry: null });
    return;
  }
  setState(host, e instanceof AdminApiUnavailable ? "maintenance" : "error", {
    message: e && e.message ? e.message : STATE_MSG.error, retry: () => currentView && currentView.load()
  });
}

async function loadCourses() {
  await loadList("courses", "Course management", "Published and draft courses across languages and levels.", [
    { label: "Course", key: "title" },
    { label: "Language", key: "language" },
    { label: "Levels", key: "levels", render: (r) => (r.levels ? r.levels.length : 0) },
    { label: "Status", key: "status", render: (r) => '<span class="pill ' + (r.status === "published" ? "ok" : r.status === "draft" ? "warn" : "muted") + '">' + esc(r.status) + "</span>" }
  ], "No courses are registered yet.");
}

async function loadTutors() {
  await loadList("tutors", "Tutor management", "Tutor profiles and their publication state.", [
    { label: "Name", key: "name" },
    { label: "Subject", key: "subject" },
    { label: "Location", key: "location" },
    { label: "Active", key: "active", render: (r) => '<span class="pill ' + (r.active ? "ok" : "muted") + '">' + (r.active ? "active" : "inactive") + "</span>" }
  ], "No tutors are registered yet.");
}

async function loadStudents() {
  await loadList("students", "Student management", "Student accounts and their current status.", [
    { label: "Student", key: "name" },
    { label: "Goal", key: "goal" },
    { label: "Level", key: "level" },
    { label: "Status", key: "status", render: (r) => '<span class="pill info">' + esc(r.status) + "</span>" }
  ], "No students are registered yet.");
}

async function loadContent() {
  appContent.innerHTML = '<div class="card"><h2>Content review</h2><p class="card-sub">Queue of content awaiting review.</p><div id="revBody">' + skeleton(5) + "</div></div>";
  const body = $("#revBody");
  try {
    const res = await adminApi.reviews(await token());
    renderTable(body, {
      columns: [
        { label: "Reference", key: "reference", mono: true },
        { label: "Type", key: "type" },
        { label: "Submitted", key: "submittedAt" },
        { label: "State", key: "state", render: (r) => '<span class="pill ' + (r.state === "approved" ? "ok" : r.state === "pending" ? "warn" : "muted") + '">' + esc(r.state) + "</span>" }
      ],
      rows: res.items || [], empty: "The review queue is empty."
    });
  } catch (e) { renderError(body, e); }
}

async function loadBookings() {
  await loadList("bookings", "Bookings", "Lesson bookings across tutors and students.", [
    { label: "Reference", key: "reference", mono: true },
    { label: "Tutor", key: "tutor" },
    { label: "Student", key: "student" },
    { label: "Status", key: "status", render: (r) => '<span class="pill ' + (r.status === "confirmed" ? "ok" : r.status === "declined" ? "bad" : "warn") + '">' + esc(r.status) + "</span>" }
  ], "There are no bookings yet.");
}

async function loadAnalytics() {
  appContent.innerHTML = '<div class="card"><h2>Analytics</h2><p class="card-sub">Aggregated, read-only metrics reported by the admin service.</p><div id="anBody">' + skeleton(4) + "</div></div>";
  const body = $("#anBody");
  try {
    const d = await adminApi.dashboard(await token());
    const mod = (d.modules || []).find((m) => m.id === "analytics");
    if (!mod || mod.available === false) {
      setState(body, "maintenance", { message: mod && mod.requires ? mod.requires : "Analytics require a connected data source." });
      return;
    }
    renderStats(body, mod.stats || []);
  } catch (e) { renderError(body, e); }
}

async function loadHealth() {
  appContent.innerHTML =
    '<div class="card"><h2>System health</h2><p class="card-sub">Live status of the services this dashboard depends on.</p><div id="hBody">' + skeleton(4) + "</div></div>" +
    '<div class="card"><h2>Google Sheets synchronization</h2>' +
    '<p class="card-sub">Runs server-side with the owner token. The browser never reads the sheet directly.</p>' +
    '<div class="row"><select id="syncKind"><option value="tutors">tutors</option><option value="bookings">bookings</option><option value="reviews">reviews</option><option value="settings">settings</option></select>' +
    '<button id="syncRun" type="button" class="btn btn-primary">Synchronize now</button></div>' +
    '<div id="syncBody" style="margin-top:12px"></div></div>';
  const body = $("#hBody");
  try {
    const res = await adminApi.health(await token());
    if (!res || res.ok !== true) { setState(body, "maintenance", { message: "The admin service reported it is not healthy." }); }
    else {
      const checks = res.checks || [];
      renderTable(body, {
        columns: [
          { label: "Check", key: "name" },
          { label: "Status", key: "status", render: (r) => '<span class="pill ' + (r.status === "ok" ? "ok" : r.status === "degraded" ? "warn" : "bad") + '">' + esc(r.status) + "</span>" },
          { label: "Detail", key: "detail" }
        ],
        rows: checks, empty: "No health checks are reported."
      });
    }
  } catch (e) { renderError(body, e); }

  const run = $("#syncRun");
  if (run) run.addEventListener("click", async () => {
    const kind = $("#syncKind").value;
    run.disabled = true;
    $("#syncBody").innerHTML = '<div class="state" data-state="loading"><span class="ico">⏳</span><h2>Synchronizing…</h2><p>Contacting the admin service for ' + esc(kind) + ".</p></div>";
    const report = await syncSheet(await token(), kind);
    const s = summarize(report);
    $("#syncBody").innerHTML = '<div class="state" data-state="' + (report.ok ? "success" : "error") + '"><span class="ico">' +
      (report.ok ? "✅" : "⚠️") + '</span><h2>' + (report.ok ? "Synchronization complete" : "Synchronization failed") + "</h2><p>" + esc(s.text) + "</p></div>";
    run.disabled = false;
  });
}

const VIEWS = {
  overview: { title: "Overview", load: loadOverview },
  courses: { title: "Courses", load: loadCourses },
  tutors: { title: "Tutors", load: loadTutors },
  students: { title: "Students", load: loadStudents },
  content: { title: "Content review", load: loadContent },
  bookings: { title: "Bookings", load: loadBookings },
  analytics: { title: "Analytics", load: loadAnalytics },
  health: { title: "System health", load: loadHealth }
};

/* =========================================================
   Navigation + shell
   ========================================================= */
function renderNav() {
  const role = session ? session.user.role : "viewer";
  const allowed = ROLE_NAV[role] || ROLE_NAV.viewer;
  let html = "";
  for (const group of NAV) {
    const items = group.items.filter((i) => allowed.includes(i.id));
    if (!items.length) continue;
    html += '<div class="nav-group">' + esc(group.group) + "</div>";
    for (const it of items) {
      html += '<button type="button" data-view="' + it.id + '"' +
        (it.id === currentView ? ' aria-current="page"' : "") + ">" +
        '<span class="nav-ico" aria-hidden="true">' + it.ico + "</span>" + esc(it.label) + "</button>";
    }
  }
  navEl.innerHTML = html;
  navEl.querySelectorAll("[data-view]").forEach((b) =>
    b.addEventListener("click", () => { navigate(b.dataset.view); closeDrawer(); }));
}

async function navigate(id) {
  const view = VIEWS[id];
  if (!view) return;
  currentView = { id, load: view.load };
  viewTitle.textContent = view.title;
  topbarMeta.innerHTML = "";
  renderNav();
  await view.load();
  appContent.focus();
}

function closeDrawer() {
  const sb = $(".sidebar");
  const bd = $(".backdrop");
  if (sb) sb.classList.remove("open");
  if (bd) bd.remove();
  const tg = $("#navToggle");
  if (tg) tg.setAttribute("aria-expanded", "false");
}

function renderUserChip() {
  const u = session.user;
  userChip.innerHTML = "<b>" + esc(u.displayName || u.email) + "</b>" +
    "<span class=\"role-pill\">" + esc(u.role) + "</span><span>" + esc(u.email) + "</span>";
}

/* =========================================================
   Sign-in / session
   ========================================================= */
function showSignin(message) {
  session = null;
  appEl.hidden = true;
  signinEl.hidden = false;
  if (message) setState(signinState, "error", { title: "Sign-in needed", message });
  else setState(signinState, "loading", { title: "Checking your session…", message: "Contacting the admin service." });
  googleBtn.disabled = false;
}

async function enterApp() {
  session = await adminApi.getSession();
  renderUserChip();
  signinEl.hidden = true;
  appEl.hidden = false;
  renderNav();
  await navigate("overview");
}

async function bootstrap() {
  renderNav();
  try {
    await enterApp();
  } catch (e) {
    if (e instanceof AdminUnauthorized) {
      showSignin("Sign in with your staff Google account to continue.");
    } else {
      // Service not configured / unreachable: honest maintenance, no fake session.
      showSignin();
      setState(signinState, "maintenance", {
        title: "Admin service unavailable",
        message: (e && e.message) || "The admin service is not reachable from this host right now. No staff data is loaded."
      });
      googleBtn.disabled = true;
    }
  }
}

googleBtn.addEventListener("click", async () => {
  googleBtn.disabled = true;
  setState(signinState, "loading", { title: "Signing in…", message: "Opening Google sign-in." });
  try {
    await auth.signIn();
    const tok = await auth.getToken();
    const s = await adminApi.startSession(tok);
    session = s;
    await enterApp();
    toast("Signed in as " + (s.user.displayName || s.user.email), "ok");
  } catch (e) {
    const msg = (e && e.message) ? e.message : "Sign-in failed. Please try again.";
    setState(signinState, "error", { title: "Sign-in failed", message: msg });
    googleBtn.disabled = false;
  }
});

$("#signOut").addEventListener("click", async () => {
  try { await adminApi.logout(); } catch (_) {}
  try { await auth.signOut(); } catch (_) {}
  showSignin("You have been signed out.");
  toast("Signed out", "ok");
});

const navToggle = $("#navToggle");
if (navToggle) navToggle.addEventListener("click", () => {
  const sb = $(".sidebar");
  const open = sb.classList.toggle("open");
  navToggle.setAttribute("aria-expanded", open ? "true" : "false");
  if (open && !$(".backdrop")) {
    const bd = document.createElement("div");
    bd.className = "backdrop";
    bd.addEventListener("click", closeDrawer);
    document.body.appendChild(bd);
  }
});

auth.onAuthChanged((user) => {
  if (!user && session) { showSignin("Your Google session changed. Please sign in again."); }
});

bootstrap();
