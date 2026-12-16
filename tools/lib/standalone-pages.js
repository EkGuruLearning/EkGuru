"use strict";

// A practice lesson is copied by build-public-dist.py from src/ to a
// different depth. Use the actual route for links and authorship records.
function previewUrl(file, html) {
  if (!file.startsWith("src/course-practice-previews/")) return null;
  const match = html.match(/<link rel="canonical" href="https:\/\/ekguru\.shop\/(languages\/[a-z]{2}\/level\/a1\/)([a-z0-9-]+\/)">/);
  if (!match || !html.includes('href="https://ekguru.shop/' + match[1] + '"') ||
      !html.includes('<meta name="robots" content="noindex, follow">')) {
    throw new Error(file + ": incomplete lesson navigation or publication metadata");
  }
  return match[1] + match[2];
}

// The teaching/print template owns its navigation, including print CSS.
// The native lesson controls and the redirect must also stay self-contained.
function standaloneLayout(file, html) {
  if (file === "book/index.html") {
    if (!html.includes("location.replace('/books/'+location.search+location.hash)") ||
        !html.includes('href="/books/"') || !html.includes('content="0;url=/books/"')) {
      throw new Error(file + ": missing bookstore fallback");
    }
    return "redirect";
  }
  if (previewUrl(file, html)) return "lesson";
  if (file === "learn/hindi/practice/worksheets/print/index.html" ||
      file === "materials/hindi-teaching-resources/index.html") {
    if (!html.includes('<header class="eg-resource-header">') ||
        !html.includes('<footer class="eg-resource-footer">') ||
        !html.includes('href="/css/hindi-resources.css"') ||
        !html.includes('href="/books/"') || !html.includes('href="#main"')) {
      throw new Error(file + ": rebuild with tools/build-hindi-resources.py");
    }
    return "resource";
  }
  return null;
}

function verifyLayout(file, html) {
  const mode = standaloneLayout(file, html);
  if (!mode) return false;
  if (html.includes("ekguru:shell-header:") || html.includes("ekguru:shell-footer:") ||
      (html.match(/<main\b/gi) || []).length !== 1 || !/<main\b[^>]*\bid="(?:main|lesson)"/.test(html) ||
      (html.match(/<header\b/gi) || []).length > 1 || (html.match(/<footer\b/gi) || []).length > 1) {
    throw new Error(file + ": expected a single standalone layout with a labelled main landmark");
  }
  if (mode === "lesson" && !html.includes('href="#main"') && !html.includes('href="#lesson"')) {
    throw new Error(file + ": lesson needs a skip link");
  }
  return true;
}
module.exports = { verifyLayout, previewUrl };
