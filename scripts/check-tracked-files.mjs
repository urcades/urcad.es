#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const FORBIDDEN_PATTERNS = [
  {
    name: "macOS Finder metadata",
    test: (file) => path.basename(file) === ".DS_Store",
    fix: 'Run `git rm "<file>"` (already ignored by .gitignore).',
  },
  {
    name: "Windows thumbnail cache",
    test: (file) => path.basename(file) === "Thumbs.db",
    fix: 'Run `git rm "<file>"` and add `Thumbs.db` to .gitignore.',
  },
  {
    name: "local Cursor hook state",
    test: (file) => file.startsWith(".cursor/hooks/state/"),
    fix: 'Run `git rm "<file>"` (local state is ignored by .gitignore).',
  },
  {
    name: "local environment/secret file",
    test: (file) => {
      const base = path.basename(file);
      return base === ".env" || base === ".env.production" || base === ".dev.vars";
    },
    fix: 'Run `git rm --cached "<file>"` and rotate any leaked credentials.',
  },
];

function getTrackedFiles(ref) {
  const args = ref
    ? ["ls-tree", "-r", "--name-only", ref]
    : ["ls-files"];
  const output = execFileSync("git", args, { cwd: repoRoot, encoding: "utf8" });
  return output.split("\n").filter(Boolean);
}

const refIndex = process.argv.indexOf("--ref");
const ref = refIndex !== -1 ? process.argv[refIndex + 1] : null;
const files = getTrackedFiles(ref);
const violations = [];

for (const file of files) {
  for (const rule of FORBIDDEN_PATTERNS) {
    if (rule.test(file)) {
      violations.push({
        file,
        name: rule.name,
        fix: rule.fix.replace("<file>", file),
      });
    }
  }
}

if (violations.length > 0) {
  console.error(`Tracked file hygiene check failed (${violations.length} forbidden file${violations.length === 1 ? "" : "s"}):`);
  for (const v of violations) {
    console.error(`  - ${v.file} (${v.name}) -> ${v.fix}`);
  }
  process.exit(1);
}

console.log(`Tracked file hygiene check passed (${files.length} tracked files verified)`);
