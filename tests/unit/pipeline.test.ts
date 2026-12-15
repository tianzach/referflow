import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";

/**
 * Issue #20: the pre-commit secrets gate and the shape of the CI pipeline. The workflows can only
 * run on GitHub, so these tests pin down what review found easy to break silently: the
 * "gitleaks missing" path, the production job's `needs`, and where secrets are allowed to appear.
 */

const ROOT = path.resolve(__dirname, "../..");

const tempDirs: string[] = [];
afterEach(() => {
  for (const dir of tempDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

describe("AC1: pre-commit secrets detection", () => {
  const hook = path.join(ROOT, ".githooks/pre-commit");
  /** Run the hook with PATH = a temp bin dir (optionally holding a stub gitleaks) + system dirs. */
  function preCommit(stub?: { exitCode: number }) {
    const bin = mkdtempSync(path.join(tmpdir(), "referflow-precommit-"));
    tempDirs.push(bin);
    if (stub) {
      const script = path.join(bin, "gitleaks");
      writeFileSync(script, `#!/bin/sh\necho "stub gitleaks $*"\nexit ${stub.exitCode}\n`);
      chmodSync(script, 0o755);
    }
    return spawnSync("/bin/sh", [hook], {
      cwd: bin,
      encoding: "utf8",
      env: { NODE_ENV: "test", PATH: `${bin}:/usr/bin:/bin` },
    });
  }

  it("blocks the commit and explains how to install gitleaks when it is missing", () => {
    const result = preCommit();
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("gitleaks (8.19 or later) is not installed");
    expect(result.stderr).toContain("brew install gitleaks");
  });

  it("scans only the staged changes, redacted", () => {
    const result = preCommit({ exitCode: 0 });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("stub gitleaks git --pre-commit --staged --redact");
  });

  it("blocks the commit when gitleaks reports a leak", () => {
    expect(preCommit({ exitCode: 1 }).status).toBe(1);
  });
});

/** Top-level jobs of a workflow file, as raw text blocks keyed by job id. */
function jobs(file: string): Record<string, string> {
  const text = readFileSync(path.join(ROOT, ".github/workflows", file), "utf8");
  const section = text.slice(text.indexOf("\njobs:\n") + "\njobs:\n".length);
  const blocks: Record<string, string> = {};
  for (const block of section.split(/\n(?=  [\w-]+:\n)/)) {
    const id = /^ {2}([\w-]+):\n/.exec(block.startsWith("\n") ? block.slice(1) : block)?.[1];
    if (id) blocks[id] = block;
  }
  return blocks;
}
const needs = (block: string) =>
  (/^ {4}needs: \[(.*)\]$/m.exec(block)?.[1] ?? "").split(",").map((s) => s.trim());

describe("AC2/AC6: pipeline gates", () => {
  const ci = jobs("ci.yml");

  it("has one job per stage", () => {
    expect(Object.keys(ci)).toEqual([
      "quality",
      "test",
      "e2e",
      "audit",
      "secrets",
      "preview",
      "production",
    ]);
  });

  it("deploys to production only from main, after every gate", () => {
    expect(ci.production).toContain(
      "if: github.event_name == 'push' && github.ref == 'refs/heads/main'",
    );
    expect(needs(ci.production).sort()).toEqual(["audit", "e2e", "quality", "secrets", "test"]);
    // The `environment:` key itself must name production (its secrets are main-only), not just
    // any `name: production` line in the job.
    expect(ci.production).toMatch(/^ {4}environment:\n {6}name: production$/m);
    expect(ci.preview).toMatch(/^ {4}environment:\n {6}name: preview$/m);
  });

  it("deploys previews only for PRs, after quality, unit and E2E", () => {
    expect(ci.preview).toContain("if: github.event_name == 'pull_request'");
    expect(needs(ci.preview).sort()).toEqual(["e2e", "quality", "test"]);
  });

  it.each(["preview", "production"])(
    "%s builds, then migrates, then deploys, and the gate covers the database URL",
    (job) => {
      const block = ci[job];
      const build = block.indexOf("vercel build");
      const migrate = block.indexOf("prisma migrate deploy");
      const deploy = block.indexOf("vercel deploy --prebuilt");
      expect(build).toBeGreaterThan(-1);
      expect(migrate).toBeGreaterThan(build);
      expect(deploy).toBeGreaterThan(migrate);
      expect(block).toMatch(
        /for name in VERCEL_TOKEN VERCEL_ORG_ID VERCEL_PROJECT_ID DATABASE_URL/,
      );
    },
  );

  // #50: the assistant's Claude Code binary is about 300 MB, and Vercel refuses any uploaded file
  // over 100 MB. An archive is uploaded in gzipped parts of at most 100 MB.
  it.each(["preview", "production"])("%s uploads the build as an archive", (job) => {
    expect(ci[job]).toMatch(/vercel deploy --prebuilt [^\n]*--archive=tgz/);
  });

  it("scans the full history with a pinned, checksum-verified gitleaks", () => {
    expect(ci.secrets).toContain("fetch-depth: 0");
    expect(ci.secrets).toContain("sha256sum --check --strict");
    expect(ci.secrets).toContain("./gitleaks git --redact");
  });
});

describe("Security: secrets reach only the steps that use them", () => {
  const ci = jobs("ci.yml");

  it.each(["preview", "production"])("%s installs dependencies without any secret", (job) => {
    const steps = ci[job].split(/\n(?= {6}- )/);
    const install = steps.find((step) => step.includes("npm ci"));
    expect(install).toBeDefined();
    expect(install).not.toContain("secrets.");
  });

  it("never sets secrets at job level", () => {
    for (const [id, block] of Object.entries(ci)) {
      const jobEnv = /^ {4}env:\n((?: {6}.+\n)+)/m.exec(block)?.[1] ?? "";
      expect(jobEnv, id).not.toContain("secrets.");
    }
  });

  it("keeps the AI reviewer without GitHub write tools; a workflow step posts its file", () => {
    const review = jobs("ai-review.yml")["ai-review"];
    expect(review).toContain("persist-credentials: false");
    expect(review).toMatch(/anthropics\/claude-code-action@[0-9a-f]{40} # v1/);
    const allowed = /--allowedTools "([^"]+)"/.exec(review)?.[1] ?? "";
    expect(allowed).not.toMatch(/gh pr (comment|review)|gh api|inline_comment|Edit|MultiEdit/);
  });

  // The pinned action starts the CLI in auto mode unless claude_args names a mode, and auto mode
  // can approve calls outside --allowedTools. The project's settings allow `npx vitest` and
  // `npx prettier`, which would let the model run a file it wrote. Both flags are needed for the
  // allow list to be the whole boundary.
  it("makes --allowedTools the AI reviewer's whole boundary: default mode, user settings only", () => {
    const args = /claude_args: \|\n((?: {12}.+\n)+)/.exec(jobs("ai-review.yml")["ai-review"])?.[1];
    expect(args).toMatch(/--permission-mode default(\s|$)/);
    expect(args).toMatch(/--setting-sources user(\s|$)/);
    expect(args).not.toMatch(/--permission-mode (?!default)/);
  });

  it("pins every action in every workflow to a full commit SHA, with its version as a comment", () => {
    for (const file of ["ci.yml", "codeql.yml", "ai-review.yml", "mutation.yml"]) {
      const text = readFileSync(path.join(ROOT, ".github/workflows", file), "utf8");
      const uses = text.match(/^\s+(?:- )?uses: .+$/gm) ?? [];
      expect(uses.length, file).toBeGreaterThan(0);
      for (const line of uses) {
        expect(line, `${file}: ${line.trim()}`).toMatch(/@[0-9a-f]{40} # v\d+(\.\d+)*$/);
      }
    }
  });
});

describe("AC4: one AI review per PR", () => {
  const review = jobs("ai-review.yml")["ai-review"];
  const steps = review.split(/\n(?= {6}- )/);
  const step = (name: string) => steps.find((s) => s.includes(`name: ${name}`)) ?? "";

  it("runs with either a Claude subscription token or an API key", () => {
    const gate = step("Check for a Claude credential");
    expect(gate).toContain("CLAUDE_CODE_OAUTH_TOKEN: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}");
    expect(gate).toContain("ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}");
    expect(gate).toContain('[ -n "$CLAUDE_CODE_OAUTH_TOKEN" ] || [ -n "$ANTHROPIC_API_KEY" ]');
    expect(review).toContain("claude_code_oauth_token: ${{ secrets.CLAUDE_CODE_OAUTH_TOKEN }}");
    expect(review).toContain("anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}");
  });

  it("updates its own marked comment on a rerun instead of adding another", () => {
    const post = step("Post the review");
    expect(post).toContain("<!-- referflow-ai-review -->");
    expect(post).toContain('select(.user.login == "github-actions[bot]"');
    expect(post).toMatch(/gh api -X PATCH "repos\/\$REPO\/issues\/comments\/\$id"/);
    expect(post).toContain('gh pr comment "$PR_NUMBER" --body-file');
  });
});
