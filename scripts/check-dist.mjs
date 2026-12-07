#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const distDir = path.join(repoRoot, "dist");
const WORKER_ROUTES = new Set(["/api/location", "/api/location/current"]);

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function resolveDistPath(urlPath) {
  const clean = urlPath.split("#")[0].split("?")[0];
  if (!clean || clean === "/") {
    return fs.existsSync(path.join(distDir, "index.html"));
  }
  if (WORKER_ROUTES.has(clean)) {
    return true;
  }

  const rel = clean.replace(/^\/+/, "");
  return (
    fs.existsSync(path.join(distDir, rel)) ||
    fs.existsSync(path.join(distDir, rel, "index.html"))
  );
}

function formatBrokenHint(target) {
  if (target === "/sitemap.xml" && fs.existsSync(path.join(distDir, "sitemap-index.xml"))) {
    return ' (@astrojs/sitemap emits "/sitemap-index.xml")';
  }
  return "";
}

if (!fs.existsSync(distDir)) {
  console.error('dist/ does not exist — run "npm run build" first.');
  process.exit(1);
}

const errors = [];
const allFiles = walk(distDir);
const htmlFiles = allFiles.filter((file) => file.endsWith(".html"));

for (const name of ["robots.txt", "llms.txt"]) {
  const filePath = path.join(distDir, name);
  if (!fs.existsSync(filePath)) continue;

  const content = fs.readFileSync(filePath, "utf8");
  const matches = [
    ...content.matchAll(/https:\/\/(?:www\.)?urcad\.es(\/[^\s)]+)/g),
    ...content.matchAll(/(?:^|\s)(\/[a-zA-Z0-9._/-]+)/gm),
  ];
  const seen = new Set();

  for (const match of matches) {
    const target = match[1];
    if (seen.has(target)) continue;
    seen.add(target);
    if (!resolveDistPath(target)) {
      errors.push(
        `Broken internal path in public/${name}: "${target}" does not exist in dist/${formatBrokenHint(target)}`
      );
    }
  }
}

for (const file of htmlFiles) {
  const rel = path.relative(repoRoot, file);
  const html = fs.readFileSync(file, "utf8");

  for (const match of html.matchAll(/(?:href|src)="(\/[^"]*)"/g)) {
    const target = match[1];
    if (target.startsWith("//")) continue;
    if (!resolveDistPath(target)) {
      errors.push(`Broken internal reference in ${rel}: "${target}"${formatBrokenHint(target)}`);
    }
  }

  const descriptions = html.match(/<meta\s[^>]*\bname="description"[^>]*>/gi) ?? [];
  if (descriptions.length > 1) {
    errors.push(
      `Duplicate <meta name="description"> (${descriptions.length} tags) in ${rel}: render a single description tag in src/layouts/Base.astro.`
    );
  }
}

if (errors.length > 0) {
  console.error(`Built site check failed (${errors.length} issue${errors.length === 1 ? "" : "s"}):`);
  for (const error of errors.slice(0, 20)) {
    console.error(`  - ${error}`);
  }
  if (errors.length > 20) {
    console.error(`  ... and ${errors.length - 20} more`);
  }
  process.exit(1);
}

console.log(`Built site check passed (${htmlFiles.length} HTML pages verified)`);
