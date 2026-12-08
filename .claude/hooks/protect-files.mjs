#!/usr/bin/env node
// PreToolUse hook (Edit|MultiEdit|Write|NotebookEdit): refuse writes to files CLAUDE.md says
// must never be edited by hand. Exit 2 blocks the tool call and shows the reason to Claude.
import { projectDir, readHookInput, relativeToProject, targetFile } from "./lib.mjs";

/** Each rule: a test on the project-relative path, and the reason Claude is given. */
const RULES = [
  {
    test: (p) => p.startsWith("src/generated/"),
    reason:
      "src/generated/** is the generated Prisma Client. Change prisma/schema.prisma and run `npm run db:generate` instead.",
  },
  {
    test: (p) => p.startsWith("prisma/migrations/"),
    reason:
      "Migrations are written by Prisma and applied ones must never change. Edit prisma/schema.prisma and run `npm run db:migrate` to create a new migration.",
  },
  {
    test: (p) => p === "package-lock.json",
    reason:
      "package-lock.json is never edited by hand. Change package.json and let npm rewrite the lockfile (see the rolldown note in CLAUDE.md).",
  },
  {
    test: (p) => p === ".git" || p.startsWith(".git/"),
    reason: "Files under .git/ are git's own state. Use git commands instead.",
  },
  {
    test: (p) => {
      const name = p.split("/").pop() ?? "";
      return name.startsWith(".env") && name !== ".env.example";
    },
    reason:
      "Env files hold secrets and are never written by Claude (OWASP A02/A05). Only .env.example, with placeholder values, may change.",
  },
];

function blockedReason(relPath) {
  if (relPath === null) return null;
  return RULES.find((rule) => rule.test(relPath))?.reason ?? null;
}

const input = await readHookInput();
const rel = relativeToProject(projectDir(input), targetFile(input));
const reason = blockedReason(rel);
if (reason) {
  process.stderr.write(`Blocked by .claude/hooks/protect-files.mjs: ${rel}\n${reason}\n`);
  process.exit(2);
}
process.exit(0);
