#!/usr/bin/env node
// Stop hook: before Claude ends its turn, run the gates CLAUDE.md requires before "done"
// (typecheck + tests; lint already ran per file in format-and-lint.mjs). A failure blocks the
// stop (exit 2) and hands the output back to Claude.
//
// It runs whenever the working tree or the branch (vs origin/main) touches code, so on a feature
// branch every turn end pays for one typecheck + test run (about 10 s here). It lets Claude stop
// without running anything when:
//   - stop_hook_active is set: Claude is already continuing because of this hook (no loops);
//   - neither the working tree nor the branch touches code;
//   - the tree is clean and HEAD is a `test(<scope>): red — …` commit: strict TDD wants that
//     failing state committed and reviewed before the green step;
//   - REFERFLOW_SKIP_STOP_CHECKS=1 is set in the environment (CI review jobs; say why elsewhere).
import { projectDir, readHookInput, run, tail } from "./lib.mjs";

const CODE =
  /^(src|tests|prisma|\.claude\/hooks)\/|^(package\.json|package-lock\.json|tsconfig\.json|next\.config\.ts|vitest\.config\.ts|playwright\.config\.ts|eslint\.config\.mjs|prisma\.config\.ts)$/;
const RED_COMMIT = /^test\([^)]+\): red\b/;

/**
 * Paths from `git status --porcelain -z`. Each entry is `XY <path>`; a rename or copy is followed
 * by a second NUL-terminated entry holding the original path. Never trim: X is often a space.
 */
function changedPaths(porcelainZ) {
  const parts = porcelainZ.split("\0");
  const paths = [];
  for (let i = 0; i < parts.length; i++) {
    const entry = parts[i];
    if (entry.length < 4) continue;
    paths.push(entry.slice(3));
    if (entry[0] === "R" || entry[0] === "C") {
      if (parts[i + 1]) paths.push(parts[i + 1]);
      i++;
    }
  }
  return paths;
}

const input = (await readHookInput()) ?? {};
if (input.stop_hook_active || process.env.REFERFLOW_SKIP_STOP_CHECKS === "1") process.exit(0);

const root = projectDir(input);
const git = (...args) => run("git", args, root);

const dirty = changedPaths(
  git("status", "--porcelain", "-z", "--untracked-files=all").stdout,
).filter((f) => CODE.test(f));
const branch = git("diff", "--name-only", "-z", "origin/main...HEAD");
const committed =
  branch.status === 0 ? branch.stdout.split("\0").filter((f) => f !== "" && CODE.test(f)) : [];

if (dirty.length === 0 && committed.length === 0) process.exit(0);

if (dirty.length === 0 && RED_COMMIT.test(git("log", "-1", "--format=%s").stdout.trim())) {
  process.stderr.write(
    "verify-on-stop: HEAD is a TDD red commit, so failing tests are expected.\n",
  );
  process.exit(0);
}

const failures = [];
for (const [label, args] of [
  ["npm run typecheck", ["run", "typecheck"]],
  ["npm test", ["test"]],
]) {
  const result = run("npm", args, root);
  if (result.status !== 0) failures.push(`$ ${label}\n${tail(result.output)}`);
}

if (failures.length > 0) {
  process.stderr.write(
    "Not done yet: CLAUDE.md requires typecheck and tests to pass before a task is finished.\n" +
      "Fix the failures below (do not weaken or delete tests). If this is an intentional TDD red\n" +
      "state, commit it as `test(<scope>): red — <behaviour>` first.\n\n" +
      failures.join("\n\n") +
      "\n",
  );
  process.exit(2);
}
process.stdout.write("verify-on-stop: typecheck and tests passed.\n");
process.exit(0);
