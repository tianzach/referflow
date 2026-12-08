// Shared helpers for the ReferFlow Claude Code hooks (.claude/settings.json → "hooks").
// Hooks get one JSON object on stdin and talk back through the exit code:
//   0 → allow / nothing to report, 2 → block (PreToolUse, Stop) or report to Claude (PostToolUse),
//   stderr carries the message Claude sees. Never print file contents or environment values.
import { spawnSync } from "node:child_process";
import path from "node:path";

export async function readHookInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  try {
    return JSON.parse(raw || "{}");
  } catch {
    return {};
  }
}

export function projectDir(input) {
  return path.resolve(process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd());
}

/** Path of `file` relative to the project, with forward slashes, or null if it lies outside. */
export function relativeToProject(root, file) {
  if (typeof file !== "string" || file === "") return null;
  const rel = path.relative(root, path.resolve(root, file));
  if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) return null;
  return rel.split(path.sep).join("/");
}

/** The file a file-editing tool call targets (Edit, MultiEdit, Write, NotebookEdit). */
export function targetFile(input) {
  const toolInput = input.tool_input ?? {};
  return toolInput.file_path ?? toolInput.notebook_path ?? null;
}

export function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  return {
    status: result.status ?? 1,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}`.trim(),
  };
}

/** Last `lines` lines of `text`, so a long failure stays readable in Claude's context. */
export function tail(text, lines = 60) {
  const all = text.split("\n");
  return all.length <= lines
    ? text
    : [`… (${all.length - lines} lines cut)`, ...all.slice(-lines)].join("\n");
}
