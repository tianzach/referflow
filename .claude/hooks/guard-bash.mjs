#!/usr/bin/env node
// PreToolUse hook (Bash): Claude never approves or requests changes on a pull request. The human
// partner owns that decision. Reviews read untrusted PR text, so a prompt injection could ask
// for `gh pr review --approve`. A permission rule like `Bash(gh pr review:*)` can't tell flags
// apart, so this hook does. Comment-only reviews (`--comment`) still go through.
import { readHookInput } from "./lib.mjs";

const REVIEW = /\bgh\s+pr\s+review\b/;
const VERDICT_FLAG = /(^|\s)(--approve|-a|--request-changes|-r)(?=\s|=|$)/;

try {
  const input = await readHookInput();
  if (input === null) {
    process.stderr.write("guard-bash.mjs could not read its input, so the command is blocked.\n");
    process.exit(2);
  }
  const command = String(input.tool_input?.command ?? "");
  // Look at each simple command on its own, so `gh pr review 1 -c && git log -a` is not blocked.
  const blocked = command
    .split(/&&|\|\||;|\||\n/)
    .some((part) => REVIEW.test(part) && VERDICT_FLAG.test(part.slice(part.search(REVIEW))));
  if (blocked) {
    process.stderr.write(
      "Blocked by .claude/hooks/guard-bash.mjs: Claude never approves or requests changes on a PR.\n" +
        "Write the review as a comment (`gh pr review <n> --comment`) and let the partner decide.\n",
    );
    process.exit(2);
  }
  process.exit(0);
} catch (error) {
  process.stderr.write(`guard-bash.mjs failed (${String(error)}), so the command is blocked.\n`);
  process.exit(2);
}
