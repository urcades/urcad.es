#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const pagesDir = path.join(repoRoot, "src", "pages");
const distDir = path.join(repoRoot, "dist");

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

function extractRssItems(xml) {
  const items = [];
  for (const match of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const block = match[1];
    const link = block.match(/<link>([^<]+)<\/link>/)?.[1] ?? "";
    const pubDateRaw = block.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1] ?? "";
    items.push({ link, pubDate: Date.parse(pubDateRaw) });
  }
  return items;
}

const errors = [];

for (const file of walk(pagesDir)) {
  if (file.endsWith(".js")) {
    const rel = path.relative(repoRoot, file);
    errors.push(
      `Untyped page endpoint ${rel}: convert to .ts so "astro check" type-checks collection fields.`
    );
  }
}

const rssPath = path.join(distDir, "rss.xml");
const feedPath = path.join(distDir, "feed.json");

if (!fs.existsSync(rssPath) || !fs.existsSync(feedPath)) {
  errors.push('Missing built feeds in dist/ (run "npm run build" first).');
} else {
  const rssItems = extractRssItems(fs.readFileSync(rssPath, "utf8"));
  const jsonFeed = JSON.parse(fs.readFileSync(feedPath, "utf8"));
  const jsonLinks = (jsonFeed.items ?? []).map((item) => item.url);
  const rssLinks = rssItems.map((item) => item.link);

  if (rssItems.length === 0) {
    errors.push("dist/rss.xml contains 0 items.");
  }

  for (let i = 1; i < rssItems.length; i++) {
    if (rssItems[i].pubDate > rssItems[i - 1].pubDate) {
      errors.push(
        `dist/rss.xml is not sorted newest-first (item ${i + 1} ${rssItems[i].link} is newer than ${rssItems[i - 1].link}): use getFilteredWriting() from src/lib/writing-api.ts.`
      );
      break;
    }
  }

  if (
    rssLinks.length !== jsonLinks.length ||
    rssLinks.some((link, index) => link !== jsonLinks[index])
  ) {
    errors.push(
      `dist/rss.xml (${rssLinks.length} items, first: ${rssLinks[0] ?? "none"}) does not match dist/feed.json (${jsonLinks.length} items, first: ${jsonLinks[0] ?? "none"}): share getFilteredWriting() from src/lib/writing-api.ts.`
    );
  }
}

if (errors.length > 0) {
  console.error("Feed check failed:");
  for (const error of errors) {
    console.error(`  - ${error}`);
  }
  process.exit(1);
}

console.log("Feed check passed");
