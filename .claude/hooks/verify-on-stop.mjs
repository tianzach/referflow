#!/usr/bin/env node
// Stop hook: before Claude ends its turn, run the gates CLAUDE.md requires before "done"
// (typecheck + tests; lint already ran per file in format-and-lint.mjs). A failure blocks the
// stop (exit 2) and hands the output back to Claude.
//
// It lets Claude stop without running anything when:
//   - stop_hook_active is set: Claude is already continuing because of this hook (no loops);
//   - neither the working tree nor the branch (vs origin/main) touches code;
//   - the tree is clean and HEAD is a `test(<scope>): red — …` commit: strict TDD wants that
//     failing state committed and reviewed before the green step;
//   - REFERFLOW_SKIP_STOP_CHECKS=1 is set in the environment (escape hatch, say why in the log).
import { projectDir, readHookInput, run, tail } from "./lib.mjs";

const CODE =
  /^(src|tests|prisma)\/|^(package\.json|tsconfig\.json|next\.config\.ts|vitest\.config\.ts|playwright\.config\.ts|eslint\.config\.mjs|prisma\.config\.ts)$/;
const RED_COMMIT = /^test\([^)]+\): red\b/;

const input = await readHookInput();
if (input.stop_hook_active || process.env.REFERFLOW_SKIP_STOP_CHECKS === "1") process.exit(0);

const root = projectDir(input);
const git = (...args) => run("git", args, root);

const dirty = git("status", "--porcelain")
  .output.split("\n")
  .map((line) => line.slice(3).replace(/^.* -> /, ""))
  .filter((file) => CODE.test(file));
const branch = git("diff", "--name-only", "origin/main...HEAD");
const committed = branch.status === 0 ? branch.output.split("\n").filter((f) => CODE.test(f)) : [];

if (dirty.length === 0 && committed.length === 0) process.exit(0);

if (dirty.length === 0 && RED_COMMIT.test(git("log", "-1", "--format=%s").output)) {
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
process.exit(0);
