#!/usr/bin/env node
// PostToolUse hook (Edit|MultiEdit|Write): format the file Claude just changed with Prettier,
// then `eslint --fix` it if it is code. Lint errors that remain go back to Claude (exit 2) so it
// fixes them in the same turn instead of finding out from CI.
import { existsSync } from "node:fs";
import path from "node:path";
import { projectDir, readHookInput, relativeToProject, run, tail, targetFile } from "./lib.mjs";

const PRETTIER = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".mjs",
  ".cjs",
  ".json",
  ".md",
  ".css",
  ".yml",
  ".yaml",
]);
const ESLINT = new Set([".ts", ".tsx", ".js", ".mjs", ".cjs"]);

const input = await readHookInput();
const root = projectDir(input);
const rel = relativeToProject(root, targetFile(input));
if (rel === null || rel.startsWith("node_modules/") || !existsSync(path.join(root, rel))) {
  process.exit(0);
}

const ext = path.extname(rel);
const bin = (name) => path.join(root, "node_modules", ".bin", name);

if (PRETTIER.has(ext) && existsSync(bin("prettier"))) {
  // --ignore-unknown and .prettierignore keep generated or vendored files untouched.
  const prettier = run(
    bin("prettier"),
    ["--write", "--ignore-unknown", "--log-level", "warn", rel],
    root,
  );
  if (prettier.status !== 0) {
    process.stderr.write(`Prettier could not format ${rel}:\n${tail(prettier.output)}\n`);
    process.exit(2);
  }
}

if (ESLINT.has(ext) && existsSync(bin("eslint"))) {
  const eslint = run(bin("eslint"), ["--fix", "--no-warn-ignored", rel], root);
  if (eslint.status !== 0) {
    process.stderr.write(
      `ESLint still reports problems in ${rel} after --fix. Fix them before moving on:\n${tail(eslint.output)}\n`,
    );
    process.exit(2);
  }
}

process.exit(0);
