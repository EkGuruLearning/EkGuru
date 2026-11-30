/* =========================================================
   EkGuru — STAFF ADMIN CONFIG  (admin/config.js)
   ---------------------------------------------------------
   PRIVATE. This file lives under admin/, which is EXCLUDED from the
   public deploy set (tools/build-public-dist.py). It is served only
   from a private admin host behind a server-enforced authorization
   boundary. Never commit real credentials here.

   Everything below is a TEMPLATE. Fill it in on the private host.
   Leave a value empty and the admin app fails CLOSED: it will not
   load staff data, it will not sign anyone in, and it will show an
   honest "not configured" state. It never fabricates a session.
   ========================================================= */

export const adminConfig = Object.freeze({
  /* ---- Where the admin API lives ----
     Must be the SAME origin that serves this app (same-origin only).
     The reference server (admin/server/server.js) serves both the app
     and the API, so the default is relative. */
  apiBase: "",

  /* ---- Google / Firebase sign-in ----
     Staff sign in with Google. The Firebase JS SDK is loaded from
     firebaseSdkUrl (bundle it on the private host, or point at the
     project's CDN). The API key here is a PUBLIC project identifier
     (like js/student/config.js), NOT a service-account secret. The
     real trust decision is made server-side: the server verifies the
     Google ID token with the service account / Admin SDK before it
     issues a session. A browser token is never trusted on its own. */
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    storageBucket: "",
    messagingSenderId: "",
    appId: "",
    sdkUrl: ""
  },

  /* ---- Staff roles ----
     The server assigns the role from the verified Google identity
     (a claim or a directory mapping the owner maintains). The client
     only ever DISPLAYS the role; it never grants itself a role. */
  roles: {
    owner: "Full access, including settings and integrations.",
    admin: "Manage courses, tutors, students, content and bookings.",
    editor: "Edit course and content records.",
    reviewer: "Review content, applications and reviews.",
    analyst: "Read-only access to analytics and reports.",
    viewer: "Read-only access to overview and health."
  }
});
