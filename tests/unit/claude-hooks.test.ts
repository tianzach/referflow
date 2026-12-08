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
  input: object,
  projectDir: string,
  env: Record<string, string> = {},
) {
  const result = spawnSync("node", [path.join(HOOKS, script)], {
    input: JSON.stringify(input),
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
    "src/generated/prisma/client.ts",
    "prisma/migrations/20261123060058_init/migration.sql",
    "package-lock.json",
    ".git/config",
    ".env",
    ".env.local",
    "nested/.env.production",
  ])("blocks a write to %s with the reason from CLAUDE.md", (file) => {
    const { status, stderr } = runHook("protect-files.mjs", edit(`${root}/${file}`), root);
    expect(status).toBe(2);
    expect(stderr).toContain(file);
  });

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
  ])("allows a write to %s", (file) => {
    expect(runHook("protect-files.mjs", edit(`${root}/${file}`), root).status).toBe(0);
  });

  it("resolves relative paths and ignores files outside the project", () => {
    expect(runHook("protect-files.mjs", edit("package-lock.json"), root).status).toBe(2);
    expect(runHook("protect-files.mjs", edit("/elsewhere/.env"), root).status).toBe(0);
  });

  it("allows the call when the input carries no path", () => {
    expect(runHook("protect-files.mjs", { tool_name: "Edit", tool_input: {} }, root).status).toBe(
      0,
    );
  });
});

describe("AC2: format and lint on edit", () => {
  // Runs the real Prettier + ESLint config, so the fixture lives inside the project.
  const root = path.resolve(__dirname, "../..");
  const fixture = (name: string, body: string) => {
    const dir = mkdtempSync(path.join(root, "tests/unit/.hook-fixture-"));
    tempDirs.push(dir);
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
  const sh = (cwd: string, ...args: string[]) => {
    const r = spawnSync("git", args, { cwd, encoding: "utf8" });
    if (r.status !== 0) throw new Error(`git ${args.join(" ")} failed: ${r.stderr}`);
  };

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
    sh(dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "add", ".");
    sh(dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", "chore: init");
    sh(dir, "update-ref", "refs/remotes/origin/main", "HEAD");
    return dir;
  }
  const writeSrc = (dir: string) => {
    mkdirSync(path.join(dir, "src"), { recursive: true });
    writeFileSync(path.join(dir, "src", "feature.ts"), "export const x = 1;\n");
  };
  const commit = (dir: string, message: string) => {
    sh(dir, "add", ".");
    sh(dir, "-c", "user.name=t", "-c", "user.email=t@example.com", "commit", "-qm", message);
  };
  const stop = (dir: string, extra: object = {}) =>
    runHook("verify-on-stop.mjs", { hook_event_name: "Stop", ...extra }, dir);

  it("blocks the stop and returns the output when tests fail on changed code", () => {
    const dir = repo({ test: 1 });
    writeSrc(dir);
    const { status, stderr } = stop(dir);
    expect(status).toBe(2);
    expect(stderr).toContain("$ npm test");
    expect(stderr).toContain("tests ran");
    expect(stderr).not.toContain("$ npm run typecheck");
  });

  it("blocks the stop when typecheck fails on code already committed on the branch", () => {
    const dir = repo({ typecheck: 1 });
    writeSrc(dir);
    commit(dir, "feat(x): green — something");
    const { status, stderr } = stop(dir);
    expect(status).toBe(2);
    expect(stderr).toContain("$ npm run typecheck");
  });

  it("lets Claude stop when the gates pass", () => {
    const dir = repo();
    writeSrc(dir);
    expect(stop(dir).status).toBe(0);
  });

  it("does not run anything when no code changed", () => {
    const dir = repo({ typecheck: 1, test: 1 });
    writeFileSync(path.join(dir, "notes.md"), "docs only\n");
    expect(stop(dir).status).toBe(0);
  });

  it("allows a clean tree whose HEAD is a TDD red commit", () => {
    const dir = repo({ test: 1 });
    writeSrc(dir);
    commit(dir, "test(x): red — rejects a skipped stage");
    const { status, stderr } = stop(dir);
    expect(status).toBe(0);
    expect(stderr).toContain("red commit");
  });

  it("still checks uncommitted work on top of a red commit", () => {
    const dir = repo({ test: 1 });
    writeSrc(dir);
    commit(dir, "test(x): red — rejects a skipped stage");
    writeFileSync(path.join(dir, "src", "more.ts"), "export const y = 2;\n");
    expect(stop(dir).status).toBe(2);
  });

  it("never loops: allows the stop when stop_hook_active is set", () => {
    const dir = repo({ test: 1 });
    writeSrc(dir);
    expect(stop(dir, { stop_hook_active: true }).status).toBe(0);
  });

  it("honours the REFERFLOW_SKIP_STOP_CHECKS escape hatch", () => {
    const dir = repo({ test: 1 });
    writeSrc(dir);
    const { status } = runHook("verify-on-stop.mjs", {}, dir, { REFERFLOW_SKIP_STOP_CHECKS: "1" });
    expect(status).toBe(0);
  });
});
