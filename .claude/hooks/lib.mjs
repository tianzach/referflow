// Shared helpers for the ReferFlow Claude Code hooks (.claude/settings.json → "hooks").
// Hooks get one JSON object on stdin and talk back through the exit code:
//   0 → allow / nothing to report, 2 → block (PreToolUse, Stop) or report to Claude (PostToolUse),
//   stderr carries the message Claude sees. Never print file contents or environment values.
import { spawnSync } from "node:child_process";
import path from "node:path";

/** The hook's JSON input, or null when stdin is not valid JSON (guards then fail closed). */
export async function readHookInput() {
  let raw = "";
  for await (const chunk of process.stdin) raw += chunk;
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

export function projectDir(input) {
  return path.resolve(process.env.CLAUDE_PROJECT_DIR || input?.cwd || process.cwd());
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
  const toolInput = input?.tool_input ?? {};
  return toolInput.file_path ?? toolInput.notebook_path ?? null;
}

/** Run without a shell. `stdout` is untouched (porcelain parsing needs its leading spaces). */
export function run(command, args, cwd) {
  const result = spawnSync(command, args, { cwd, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  return { status: result.status ?? 1, stdout, stderr, output: `${stdout}${stderr}`.trim() };
}

/** Last `lines` lines of `text`, so a long failure stays readable in Claude's context. */
export function tail(text, lines = 60) {
  const all = text.split("\n");
  return all.length <= lines
    ? text
    : [`… (${all.length - lines} lines cut)`, ...all.slice(-lines)].join("\n");
}
