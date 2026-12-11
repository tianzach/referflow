# HW5 retrospective: a `/standup` skill and a read-only GitHub MCP server

_Zheqi Lv. Skill: [`/standup`](../../.claude/skills/standup/SKILL.md), v1 → v2
([changelog](../../.claude/skills/standup/CHANGELOG.md)), tested on two real standups. MCP: GitHub's
official server, read-only, in my local scope ([setup](./mcp-github.md)). Evidence index:
[`README.md`](./README.md)._

## 1. How did the custom skill change my workflow? What became easier?

Project 3 asks each partner for at least three async standups per sprint, which is six or more for
me before Dec 15. Before the skill, a standup meant scrolling through GitHub, remembering which
commits belonged to which PR, and pasting links by hand. That's slow, and memory is a bad source
for exact commits, dates and links.

`/standup` turns that into one command. It reads only my own commits, PRs, reviews and issues, plus
my uncommitted work, and writes Done / Next / Blockers with a link on every line. A run takes 1–2
minutes and costs about $0.75 at list price. Three things became easier:

- **Catch-up standups that are correct.** `/standup 2026-11-23 2026-11-24` rebuilt my Sprint 1 work
  from the record: the #5 review and merge, and #6 with its 17 commits, all linked. It's labelled
  "catch-up, written Dec 7", so it doesn't pretend to be something it isn't.
- **Honest gaps.** Today's standup says plainly that I had nothing on GitHub between Nov 25 and
  Dec 7, and lists only my local HW5 work. Contribution balance counts in Project 3, and a tool that
  can't flatter me is more useful than one that can.
- **The plan stays mine.** The skill suggests next steps from the data, marks them `(suggested)`,
  and asks me. It doesn't write a plan for me.

What I learned most came from **testing the skill like a user**. I ran each version in a fresh
headless session that got nothing but the slash command, scored its output against an answer key I
built from `git log`, and read its transcript. v1 found all 8 pieces of my Sprint 1 work, so its
reading of the data was fine. Its _process_ had four problems I wouldn't have found by reading the
skill:

- **A false statement.** It treated my dates as UTC days and told me I'd done nothing on Nov 23. In
  fact I started at 23:11 PST that day, which is Nov 24 in UTC.
- **2 permission denials:** one chained `cd … && … && ls` command, and a tool that wasn't on its
  allowlist.
- **A search that silently returned nothing.** "issues involving Lildonk" got 0 results, while
  qualifier syntax (`is:issue author:…`) works.
- **An invented, anachronistic plan.** It put today's to-do into a Nov 24 standup.

v2 fixed each one: local day boundaries converted to UTC, one command per call, qualifier syntax,
files named after the period, plans that are only suggested and confirmed, and a hard length limit.
On the same input, run 2 had 0 denials, correct boundaries, and 2 bullets where v1 had 2 plus 10
sub-bullets. It was cheaper too: $0.74 against $0.91. Run 3, the next real standup, started from
the day after the last file, as designed.

There are limits. A skill is still a prompt, and nothing enforces it. In run 3, to double-check an
empty result, the session listed all recent commits and issues, including other people's. It
reported none of them, but it didn't need to read them. And because headless sessions can't answer
questions, the "ask me for my plan" path has never run.

## 2. What did MCP integration enable that wasn't possible before?

Honestly, most of the _reads_ were possible before with `gh`. What the MCP server changed is **how
safely an agent can do them**, and that mattered to me more than raw capability. My hard rule for
this homework was that nothing I build may change or affect anyone else's work.

- **Writes are impossible, not just forbidden.** With `X-MCP-Readonly: true`, the session has no
  write tool at all. Before I set it, the same toolsets exposed 20 tools, including
  `merge_pull_request`, `create_pull_request` and `issue_write`. With it on, there are 25 tools and
  none of them writes. With `gh`, the token that reads can also merge, and only a permission rule
  stands in the way. `/standup` has no `gh` at all, so its only route to GitHub can't write.
- **Identity and filtering on the server.** `get_me` means the skill works for whoever runs it.
  `list_commits` takes `author`, `since` and `until`, and `fields` trims responses to what the
  standup needs.
- **Less untrusted text.** The repo is public. `X-MCP-Lockdown` hides content from accounts without
  push access, which reduces how much planted text reaches the model.
- **No change to anyone else's setup.** The server lives in my local scope. The token comes from
  `${GITHUB_PAT}` at connect time and is never stored. The skill's permissions sit in its own
  `allowed-tools`, so the shared `.mcp.json` and `.claude/settings.json` are untouched.

The gotchas were real. Search tools silently return 0 for plain-language queries. Timestamps are
UTC. In headless runs the tools appear only after `ToolSearch` loads them.

## 3. What would I build next?

- **`/standup` v3** from the run 3 findings:
  - every query filtered to my login (data minimisation, written as a rule)
  - my git name instead of my GitHub display name
  - commits on unmerged branches
  - `created:` and `merged:` instead of `updated:`
  - one interactive run to test the question path
- **Hooks that enforce what the skill only asks for:**
  - A `PreToolUse` hook on `mcp__github__*` that rejects a search or commit query that isn't scoped
    to my login. Run 3 shows the skill alone doesn't guarantee it.
  - A `SessionStart` hook that warns when `GITHUB_PAT` is missing, instead of letting the server
    fail with "Authorization header is badly formatted".
- **A `/sprint-retro` skill** that rolls my standups for a sprint into my half of the sprint
  retrospective, which Project 3 also requires, with the same rule of only my own work and a link
  for every claim.
- **A privacy-check sub-agent** that scans new docs and session logs for emails, tokens and home
  paths before I commit them. I scrubbed these by hand in HW4, and here with a renderer that also
  leaves out PR and review bodies.
