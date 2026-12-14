import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

/**
 * The Claude Code hooks in .claude/hooks (issue #19), driven the way Claude Code drives them:
 * one JSON object on stdin, CLAUDE_PROJECT_DIR in the environment, and the exit code + stderr
 * as the answer. Each describe is one acceptance criterion.
 */

const HOOKS = path.resolve(__dirname, "../../.claude/hooks");

function runHook(
  script: string,
  input: object | string,
  projectDir: string,
  env: Record<string, string> = {},
) {
  const result = spawnSync("node", [path.join(HOOKS, script)], {
    input: typeof input === "string" ? input : JSON.stringify(input),
    encoding: "utf8",
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir, REFERFLOW_SKIP_STOP_CHECKS: "", ...env },
  });
  return { status: result.status, stderr: result.stderr };
}

const tempDirs: string[] = [];
function tempProject(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "referflow-hooks-"));
  tempDirs.push(dir);
  return dir;
}
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("AC1: protected files", () => {
  const root = "/repo";
  const edit = (filePath: string, tool = "Edit") => ({
    hook_event_name: "PreToolUse",
    tool_name: tool,
    tool_input: { file_path: filePath },
  });

  it.each([
    ["src/generated/prisma/client.ts", "npm run db:generate"],
    ["prisma/migrations/20261123060058_init/migration.sql", "npm run db:migrate"],
    ["package-lock.json", "let npm rewrite the lockfile"],
    [".git/config", "Use git commands"],
    [".env", "hold secrets"],
    [".env.local", "hold secrets"],
    ["nested/.env.production", "hold secrets"],
  ])("blocks a write to %s and says what to do instead", (file, advice) => {
    const { status, stderr } = runHook("protect-files.mjs", edit(`${root}/${file}`), root);
    expect(status).toBe(2);
    expect(stderr).toContain(file);
    expect(stderr).toContain(advice);
  });

  it.each([".ENV", "Package-Lock.json", "SRC/Generated/prisma/client.ts"])(
    "blocks %s too, because macOS paths are case-insensitive",
    (file) => {
      expect(runHook("protect-files.mjs", edit(`${root}/${file}`), root).status).toBe(2);
    },
  );

  it("blocks Write and NotebookEdit too, using their own path fields", () => {
    expect(runHook("protect-files.mjs", edit(`${root}/.env`, "Write"), root).status).toBe(2);
    const notebook = {
      tool_name: "NotebookEdit",
      tool_input: { notebook_path: `${root}/src/generated/x.ipynb` },
    };
    expect(runHook("protect-files.mjs", notebook, root).status).toBe(2);
  });

  it.each([
    "src/lib/referrals/quota.ts",
    ".env.example",
    "prisma/schema.prisma",
    "docs/generated-notes.md",
    ".github/workflows/ci.yml",
    ".gitignore",
  ])("allows a write to %s", (file) => {
    expect(runHook("protect-files.mjs", edit(`${root}/${file}`), root).status).toBe(0);
  });

  it("resolves relative paths and ignores files outside the project", () => {
    expect(runHook("protect-files.mjs", edit("package-lock.json"), root).status).toBe(2);
    expect(runHook("protect-files.mjs", edit("/elsewhere/.env"), root).status).toBe(0);
  });

  it("allows the call when the input carries no path", () => {
    const noPath = { tool_name: "Edit", tool_input: {} };
    expect(runHook("protect-files.mjs", noPath, root).status).toBe(0);
  });

  it("fails closed when its input is not JSON", () => {
    const { status, stderr } = runHook("protect-files.mjs", "not json", root);
    expect(status).toBe(2);
    expect(stderr).toContain("could not read its input");
  });
});

describe("AC2: format and lint on edit", () => {
  // Runs the real Prettier + ESLint config, so the fixture lives inside the project. Its own
  // `.gitignore` (`*`) keeps a run killed before cleanup out of commits; a root .gitignore entry
  // would not do, because Prettier 3 also skips files the root .gitignore lists.
  const root = path.resolve(__dirname, "../..");
  const fixture = (name: string, body: string) => {
    const dir = mkdtempSync(path.join(root, "tests/unit/.hook-fixture-"));
    tempDirs.push(dir);
    writeFileSync(path.join(dir, ".gitignore"), "*\n");
    const file = path.join(dir, name);
    writeFileSync(file, body);
    return file;
  };
  const edited = (file: string) =>
    runHook("format-and-lint.mjs", { tool_name: "Edit", tool_input: { file_path: file } }, root);

  it("formats the edited file with Prettier", { timeout: 30_000 }, () => {
    const file = fixture("ugly.ts", "export const answer   =   {a:1,b:'two'}\n");
    expect(edited(file).status).toBe(0);
    expect(readFileSync(file, "utf8")).toBe('export const answer = { a: 1, b: "two" };\n');
  });

  it("applies eslint --fix to problems ESLint can repair", { timeout: 30_000 }, () => {
    const file = fixture("fixable.ts", "let a = 1;\nexport { a };\n");
    expect(edited(file).status).toBe(0);
    expect(readFileSync(file, "utf8")).toBe("const a = 1;\nexport { a };\n");
  });

  it("reports ESLint errors that --fix cannot repair back to Claude", { timeout: 30_000 }, () => {
    const file = fixture("bad.ts", "export function f(x: any) {\n  return x;\n}\n");
    const { status, stderr } = edited(file);
    expect(status).toBe(2);
    expect(stderr).toContain("no-explicit-any");
  });

  it("ignores files outside the project and files that no longer exist", () => {
    expect(edited("/elsewhere/file.ts").status).toBe(0);
    expect(edited(path.join(root, "src/does-not-exist.ts")).status).toBe(0);
  });
});

describe("AC3: quality gate on stop", () => {
  const AUTHOR = ["-c", "user.name=t", "-c", "user.email=t@example.com"];
  const sh = (cwd: string, ...args: string[]) => {
    const r = spawnSync("git", args, { cwd, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  };
  const commit = (dir: string, message: string) => {
    sh(dir, "add", "-A");
    sh(dir, ...AUTHOR, "commit", "-qm", message);
  };
  /** Pretend everything committed so far is already on origin/main. */
  const publish = (dir: string) => sh(dir, "update-ref", "refs/remotes/origin/main", "HEAD");

  /** A git repo whose `typecheck` / `test` scripts exit with the given codes. */
  function repo({ typecheck = 0, test = 0 } = {}): string {
    const dir = tempProject();
    writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({
        scripts: {
          typecheck: `node -e "console.log('typecheck ran'); process.exit(${typecheck})"`,
          test: `node -e "console.log('tests ran'); process.exit(${test})"`,
        },
      }),
    );
    sh(dir, "init", "-q", "-b", "main");
    commit(dir, "chore: init");
    publish(dir);
    return dir;
  }
  const write = (dir: string, file: string, body = "export const x = 1;\n") => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), body);
  };
  const stop = (dir: string, extra: object = {}) =>
    runHook("verify-on-stop.mjs", { hook_event_name: "Stop", ...extra }, dir);

  it("blocks the stop and returns the output when tests fail on a new code file", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.ts");
    const { status, stderr } = stop(dir);
    expect(status).toBe(2);
    expect(stderr).toContain("$ npm test");
    expect(stderr).toContain("tests ran");
    expect(stderr).not.toContain("$ npm run typecheck");
  });

  it("sees an unstaged edit to a tracked file (porcelain line starting with a space)", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.ts");
    commit(dir, "feat(x): add feature");
    publish(dir);
    write(dir, "src/feature.ts", "export const x = 2;\n");
    expect(stop(dir).status).toBe(2);
  });

  it("sees a code file that was renamed away from a code path", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.ts");
    commit(dir, "feat(x): add feature");
    publish(dir);
    mkdirSync(path.join(dir, "notes"));
    sh(dir, "mv", "src/feature.ts", "notes/feature.ts");
    expect(stop(dir).status).toBe(2);
  });

  it("blocks the stop when typecheck fails on code already committed on the branch", () => {
    const dir = repo({ typecheck: 1 });
    write(dir, "src/feature.ts");
    commit(dir, "feat(x): green — something");
    const { status, stderr } = stop(dir);
    expect(status).toBe(2);
    expect(stderr).toContain("$ npm run typecheck");
  });

  it("treats a change to a hook script as code", () => {
    const dir = repo({ test: 1 });
    write(dir, ".claude/hooks/new-hook.mjs");
    expect(stop(dir).status).toBe(2);
  });

  it("lets Claude stop when the gates pass", () => {
    const dir = repo();
    write(dir, "src/feature.ts");
    expect(stop(dir).status).toBe(0);
  });

  it("does not run anything when only docs changed, in the tree or on the branch", () => {
    const dir = repo({ typecheck: 1, test: 1 });
    write(dir, "docs/notes.md", "committed docs\n");
    commit(dir, "docs: notes");
    write(dir, "notes.md", "uncommitted docs\n");
    expect(stop(dir).status).toBe(0);
  });

  it("allows a clean tree whose HEAD is a TDD red commit", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.test.ts");
    commit(dir, "test(x): red — rejects a skipped stage");
    const { status, stderr } = stop(dir);
    expect(status).toBe(0);
    expect(stderr).toContain("red commit");
  });

  it("still checks a new file on top of a red commit", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.test.ts");
    commit(dir, "test(x): red — rejects a skipped stage");
    write(dir, "src/more.ts");
    expect(stop(dir).status).toBe(2);
  });

  it("still checks an edit to a tracked file on top of a red commit (the green step)", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.ts");
    commit(dir, "feat(x): scaffold");
    publish(dir);
    write(dir, "src/feature.test.ts");
    commit(dir, "test(x): red — rejects a skipped stage");
    write(dir, "src/feature.ts", "export const x = 2;\n");
    expect(stop(dir).status).toBe(2);
  });

  it("never loops: allows the stop when stop_hook_active is set", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.ts");
    expect(stop(dir, { stop_hook_active: true }).status).toBe(0);
  });

  it("honours the REFERFLOW_SKIP_STOP_CHECKS escape hatch", () => {
    const dir = repo({ test: 1 });
    write(dir, "src/feature.ts");
    const { status } = runHook("verify-on-stop.mjs", {}, dir, { REFERFLOW_SKIP_STOP_CHECKS: "1" });
    expect(status).toBe(0);
  });
});

describe("AC4 (security): Claude never approves or requests changes on a PR", () => {
  const bash = (command: string) =>
    runHook("guard-bash.mjs", { tool_name: "Bash", tool_input: { command } }, "/repo");

  it.each([
    "gh pr review 21 --approve",
    "gh pr review 21 -a",
    "gh pr review 21 --request-changes --body-file -",
    "gh pr review 21 -r -b 'no'",
    "git status && gh pr review 21 --approve",
    "gh pr review --approve=true 21",
  ])("blocks `%s`", (command) => {
    const { status, stderr } = bash(command);
    expect(status).toBe(2);
    expect(stderr).toContain("never approves");
  });

  it.each([
    "gh pr review 21 --comment --body-file review.md",
    "gh pr view 21 --json reviews",
    "gh pr review 21 -c && git log -a",
    "git commit -a -m 'review notes'",
  ])("allows `%s`", (command) => {
    expect(bash(command).status).toBe(0);
  });

  it("fails closed when its input is not JSON", () => {
    expect(runHook("guard-bash.mjs", "{", "/repo").status).toBe(2);
  });
});
