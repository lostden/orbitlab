"use strict";
// Run "node check.cjs" before publishing. Use --model-only while editing the site.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { simulate, atTime } = require("./docs/model.js");

const run = changes => simulate({ altitudeKm: 400, massKg: 100, areaM2: 1, cd: 2.2, densityScale: 1, ...changes });
const result = run();
const near = (actual, expected) =>
  assert(Math.abs(actual - expected) <= 1e-6, "Expected " + expected + ", got " + actual);

// Reference values from the report's baseline and sensitivity experiments.
near(result.lifetimeDays, 187.074915);
near(result.orbits, 2945.666891);
near(result.points[0].lossMDay, 276.773065);
near(atTime(result, result.lifetimeDays / 2).altitudeKm, 365.248022);
assert.equal(result.points.at(-1).altitudeKm, 120);
for (const [height, days] of [[350,119.170782], [300,165.406809], [200,186.094314], [120,187.074915]]) {
  near(result.points.find(p => p.altitudeKm === height)?.days, days);
}
for (const [altitudeKm, days] of [[250,5.605413], [300,21.668106], [600,5716.796058]]) {
  near(run({ altitudeKm }).lifetimeDays, days);
}
for (const scale of [0.5, 2]) {
  near(run({ areaM2: scale }).lifetimeDays, result.lifetimeDays / scale);
  near(run({ densityScale: scale }).lifetimeDays, result.lifetimeDays / scale);
}
console.log("Model passed: 400 km to 120 km in 187.074915 days, milestones and sensitivity confirmed.");
if (process.argv.includes("--model-only")) process.exit(0);

// Check literal dependencies of this static site without fetching any URLs.
const root = path.join(__dirname, "docs");
const seen = new Set();
function visit(file) {
  if (seen.has(file)) return;
  seen.add(file);
  const target = path.join(root, file);
  const stat = fs.statSync(target, { throwIfNoEntry: false });
  assert(stat?.isFile() && stat.size, "Missing or empty asset: " + file);
  if (!/\.(html|svg|css|m?js)$/i.test(file)) return;
  const text = fs.readFileSync(target, "utf8");
  function asset(raw, link = false) {
    const ref = raw.trim();
    if (/^(#|data:|blob:)/i.test(ref)) return;
    if (link && /^(https?:|mailto:)/i.test(ref)) return;
    assert(!/^(?:[\w+.-]+:|\/\/)/i.test(ref), "External dependency in " + file + ": " + ref);
    const pathname = decodeURIComponent(ref.split(/[?#]/)[0]);
    const name = path.posix.join(pathname.startsWith("/") ? "." : path.posix.dirname(file), pathname);
    assert(!name.startsWith("../") && !name.includes("\\"), "Outside site: " + ref);
    visit(name.endsWith("/") ? name + "index.html" : name);
  }
  if (/\.(html|svg)$/i.test(file)) {
    for (const [, tag, attrs] of text.matchAll(/<([\w-]+)\b([^>]*)>/g)) {
      for (const [, key, , quoted, bare] of attrs.matchAll(/\s(src|href|poster|srcset|xlink:href|data)\s*=\s*(?:(["'])(.*?)\2|([^\s"']+))/gi)) {
        const ref = quoted ?? bare;
        if (/^data$/i.test(key) && !/^object$/i.test(tag)) continue;
        if (/^srcset$/i.test(key)) ref.split(",").forEach(item => asset(item.trim().split(/\s/)[0]));
        else asset(ref, /^a$/i.test(tag) && /^href$/i.test(key));
      }
    }
  }
  if (!/\.m?js$/i.test(file)) {
    for (const [, , quoted, bare] of text.matchAll(/(?:url\(\s*|@import\s+(?!url\())(?:(["'])(.*?)\1|([^'")\s]+))/gi)) asset(quoted ?? bare);
  }
  if (/\.(html|m?js)$/i.test(file) && file!=="three.min.js") {
    for (const [, ref] of text.matchAll(/(?:\b(?:fetch|import|Worker|WebSocket|EventSource|importScripts|URL)\s*\(\s*|^\s*import\s+(?:[^\n]*?from\s+)?|\.src\s*=\s*|\.load\(\s*)["']([^"']+)["'](?!\s*\+)/gm)) asset(ref);
  }
}
visit("index.html");
for(const asset of ["maps/day.jpg","maps/clouds.jpg","maps/night.jpg"])visit(asset);
assert(seen.has("model.js"), "The site must load dist/model.js.");
console.log("Site passed: " + seen.size + " local files checked, including the entry page.");
