"""Render a Claude Code session transcript (JSONL) as a readable markdown log.

    python3 -I render_log.py SESSION.jsonl [notes.json] > out.md

- Shows the prompt, the expanded skill (collapsed), every tool call with its input and a trimmed
  result, and the assistant's text, in order.
- notes.json (optional) maps a tool-call number ("3") to a markdown note printed before that call.
  Its "omit_results" list names calls whose results are replaced by a placeholder.
- MCP results print without their "body" fields (PR descriptions, review texts).
- Scrubs home directories, email addresses and GitHub tokens. Skim the output before committing.

Find a transcript from a `claude -p --output-format json` run: its `session_id` names
~/.claude/projects/<project>/<session_id>.jsonl.
"""
import json
import re
import sys

SCRUB = [
    (re.compile(r"gh[opsu]_[A-Za-z0-9]{20,}"), "[token]"),
    (re.compile(r"github_pat_[A-Za-z0-9_]{20,}"), "[token]"),
    (re.compile(r"/Users/[^/\s\"']+/"), "~/"),
    (re.compile(r"/private/tmp/claude-\d+/[^\s\"']*"), "$TMP"),
    (re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[A-Za-z]{2,}"), "<email>"),
    (re.compile(r"<system-reminder>.*?</system-reminder>", re.S), ""),
]
KEEP_EMAILS = ("noreply@anthropic.com", "noreply@github.com")
BODY_RE = re.compile(r'"body":"(?:[^"\\]|\\.)*"')


def scrub(text: str) -> str:
    for pattern, repl in SCRUB:
        if repl == "<email>":
            text = pattern.sub(lambda m: m.group(0) if m.group(0) in KEEP_EMAILS else repl, text)
        else:
            text = pattern.sub(repl, text)
    return text.strip()


def fence(body: str, lang: str = "") -> str:
    """A fence longer than any backtick run inside the body, so nested fences can't close it."""
    longest = max([len(m) for m in re.findall(r"`{3,}", body)] + [2])
    ticks = "`" * (longest + 1)
    return f"{ticks}{lang}\n{body}\n{ticks}"


def trim(text: str, lines: int = 25, chars: int = 2500) -> str:
    rows = text.splitlines()
    out = "\n".join(rows[:lines])
    if len(rows) > lines:
        out += f"\n… ({len(rows) - lines} more lines)"
    if len(out) > chars:
        out = out[:chars] + " …"
    return out


def describe(name: str, inp: dict) -> tuple[str, str]:
    """(title, body) for a tool call."""
    if name == "Bash":
        return inp.get("description", ""), inp.get("command", "")
    if name in ("Read", "Write", "Edit"):
        return inp.get("file_path", ""), inp.get("content") or inp.get("new_string") or ""
    if name == "ToolSearch":
        return inp.get("query", ""), ""
    if name.startswith("mcp__"):
        args = {k: v for k, v in inp.items() if k not in ("owner", "repo")}
        return ", ".join(f"{k}={json.dumps(v)}" for k, v in args.items())[:160], ""
    return "", json.dumps(inp)[:500]


def result_text(block: dict) -> str:
    content = block.get("content")
    if isinstance(content, list):
        content = "\n".join(c.get("text", "") for c in content if isinstance(c, dict))
    return str(content or "")


def main() -> None:
    path = sys.argv[1]
    notes = json.load(open(sys.argv[2])) if len(sys.argv) > 2 else {}
    out, n, pending = [], 0, {}
    seen = set()  # transcripts repeat entries; render each block once
    omit = set(notes.pop("omit_results", []))  # call numbers whose results aren't reprinted
    call_no = {}
    for line in open(path):
        entry = json.loads(line)
        if entry.get("isSidechain"):
            continue
        msg = entry.get("message")
        if entry.get("type") not in ("user", "assistant") or not isinstance(msg, dict):
            continue
        blocks = msg.get("content")
        if isinstance(blocks, str):
            blocks = [{"type": "text", "text": blocks}]
        for b in blocks or []:
            kind = b.get("type")
            key = (kind, b.get("id") or b.get("tool_use_id") or (msg.get("id"), b.get("text")))
            if kind != "text" or entry["type"] == "assistant":
                if key in seen:
                    continue
                seen.add(key)
            if entry["type"] == "user" and kind == "text":
                text = scrub(b["text"])
                if not text:
                    continue
                if text.startswith("Base directory for this skill"):
                    out.append("<details><summary>Skill instructions loaded (SKILL.md)</summary>\n\n"
                               + fence(trim(text, 400, 20000), "text") + "\n\n</details>\n")
                elif "<command-name>" in text:
                    cmd = re.search(r"<command-name>(.*?)</command-name>", text)
                    args = re.search(r"<command-args>(.*?)</command-args>", text, re.S)
                    out.append(f"## Prompt\n\n> `{cmd.group(1) if cmd else ''} "
                               f"{args.group(1).strip() if args else ''}`\n")
                else:
                    out.append("## Prompt\n\n" + "\n".join("> " + r for r in text.splitlines()) + "\n")
            elif kind == "text" and entry["type"] == "assistant":
                text = scrub(b.get("text", ""))
                if text:
                    out.append(f"**Claude:**\n\n{text}\n")
            elif kind == "tool_use":
                n += 1
                if str(n) in notes:
                    out.append(f"> 📝 **Note:** {notes[str(n)]}\n")
                title, body = describe(b["name"], b.get("input", {}))
                head = f"**#{n} `{b['name']}`**" + (f" — {scrub(title)}" if title else "")
                out.append(head + ("\n\n" + fence(scrub(body)) if body else "") + "\n")
                pending[b["id"]] = len(out) - 1
                call_no[b["id"]] = n
            elif kind == "tool_result":
                text = scrub(result_text(b))
                # PR descriptions and review bodies are other people's words (or judgements of
                # their work). The standup never uses them, so the log doesn't reprint them.
                text = BODY_RE.sub('"body":"[omitted from this log]"', text)
                label = "❌ error" if b.get("is_error") else "result"
                piece = (f"<details><summary>{label}</summary>\n\n" + fence(trim(text))
                         + "\n\n</details>\n") if text else f"_({label}: empty)_\n"
                if call_no.get(b.get("tool_use_id")) in omit:
                    piece = "_(result omitted from this log: it lists other people's activity)_\n"
                idx = pending.pop(b.get("tool_use_id"), None)
                if idx is None:
                    out.append(piece)
                else:
                    out[idx] += "\n" + piece
    print("\n".join(out))


if __name__ == "__main__":
    main()
