#!/usr/bin/env node
// PreToolUse hook (Edit|MultiEdit|Write|NotebookEdit): refuse writes to files CLAUDE.md says
// must never be edited by hand. Exit 2 blocks the tool call and shows the reason to Claude.
// It fails closed: unreadable input or a crash also exits 2. Paths are compared in lower case,
// because macOS volumes are case-insensitive (`.ENV` is the same file as `.env`).
import { projectDir, readHookInput, relativeToProject, targetFile } from "./lib.mjs";

/** Each rule: a test on the project-relative path, and the reason Claude is given. */
const RULES = [
  {
    test: (p) => p.startsWith("src/generated/"),
    reason:
      "CLAUDE.md: don't edit src/generated/**, the generated Prisma Client. Change prisma/schema.prisma and run `npm run db:generate` instead.",
  },
  {
    test: (p) => p.startsWith("prisma/migrations/"),
    reason:
      "CLAUDE.md: don't edit applied migrations in prisma/migrations/. Edit prisma/schema.prisma and run `npm run db:migrate` to create a new migration.",
  },
  {
    test: (p) => p === "package-lock.json",
    reason:
      "CLAUDE.md: don't edit package-lock.json by hand. Change package.json and let npm rewrite the lockfile (see the rolldown note under Commands).",
  },
  {
    test: (p) => p === ".git" || p.startsWith(".git/"),
    reason: "Files under .git/ are git's internal state. Use git commands instead.",
  },
  {
    test: (p) => {
      const name = p.split("/").pop() ?? "";
      return name.startsWith(".env") && name !== ".env.example";
    },
    reason:
      "CLAUDE.md: never commit or write .env* files, they hold secrets (OWASP A02/A05). Only .env.example, with placeholder values, may change.",
  },
];

function blockedReason(relPath) {
  if (relPath === null) return null;
  const lower = relPath.toLowerCase();
  return RULES.find((rule) => rule.test(lower))?.reason ?? null;
}

try {
  const input = await readHookInput();
  if (input === null) {
    process.stderr.write("protect-files.mjs could not read its input, so the write is blocked.\n");
    process.exit(2);
  }
  const rel = relativeToProject(projectDir(input), targetFile(input));
  const reason = blockedReason(rel);
  if (reason) {
    process.stderr.write(`Blocked by .claude/hooks/protect-files.mjs: ${rel}\n${reason}\n`);
    process.exit(2);
  }
  process.exit(0);
} catch (error) {
  process.stderr.write(`protect-files.mjs failed (${String(error)}), so the write is blocked.\n`);
  process.exit(2);
}
