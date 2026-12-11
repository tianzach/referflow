# `/standup` changelog

`SKILL.md` is the current version (v2). v1 is kept unchanged in [`SKILL.v1.md`](./SKILL.v1.md),
byte for byte what run 1 loaded. Only a file named `SKILL.md` becomes a skill, so the copy is never
invoked.

## How each version was tested

Each run is a **fresh headless session given only the slash command**, with my read-only GitHub MCP
server ([setup](../../../docs/hw5-zheqi-lv/mcp-github.md)) and the repo's normal permissions:

```bash
export GITHUB_PAT="$(gh auth token)"
claude -p "/standup <args>" --permission-mode acceptEdits --output-format json
```

The session knows only what the skill says, so it shows whether the instructions work on their own.
The JSON result reports permission denials, turns and cost. To score the output, I first built an
answer key from `git log --author="Zheqi Lv"` and `gh` for the same period: **8 pieces of work** on
Nov 23–24 (PST). They were the #5 review and merge, the #3 plan, 10 TDD commits plus the outcome
note, the CLAUDE.md Node 24 note, opening #6, the HW4 session log and reflection, and the renderer
fence fix with the log re-render.

| Run | Skill | Task                                                | Session log                                                         | Output                                                                        |
| --- | ----- | --------------------------------------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| 1   | v1    | Task 1: my standup for Nov 23–24 (HW4 sprint)       | [run 1](../../../docs/hw5-zheqi-lv/session-logs/run1-v1-sprint1.md) | [`run1-v1-output.md`](../../../docs/hw5-zheqi-lv/runs/run1-v1-output.md)      |
| 2   | v2    | Task 1 again, same input, for a like-for-like check | [run 2](../../../docs/hw5-zheqi-lv/session-logs/run2-v2-sprint1.md) | [`runs/run2-v2-output.md`](../../../docs/hw5-zheqi-lv/runs/run2-v2-output.md) |
| 3   | v2    | Task 2: today's standup, `/standup` with no args    | [run 3](../../../docs/hw5-zheqi-lv/session-logs/run3-v2-today.md)   | [`runs/run3-v2-output.md`](../../../docs/hw5-zheqi-lv/runs/run3-v2-output.md) |

### v1 vs v2 at a glance

| Measure                                    | Run 1 (v1)                                     | Run 2 (v2, same input)                     | Run 3 (v2, today)                                     |
| ------------------------------------------ | ---------------------------------------------- | ------------------------------------------ | ----------------------------------------------------- |
| Permission denials                         | **2**                                          | **0**                                      | **0**                                                 |
| Answer-key items found (8)                 | 8 named                                        | 7 named, the 8th inside the linked commits | n/a: 0 on GitHub (correct), 4 local items             |
| Day boundaries                             | UTC days → "nothing on Nov 23" (wrong)         | local days → `08:00Z`…`07:59:59Z`          | local days, start taken from the last standup         |
| File name and header                       | broke its own "today" rule; header dated Dec 7 | `2026-11-24.md`, marked _catch-up_         | `2026-12-07.md`, period 11-25 → 12-07                 |
| Invented plan in Next                      | yes: today's state in a Nov 24 standup         | no: placeholder                            | no: one item marked `(suggested)`, plus a placeholder |
| Done bullets / commit links                | 2 + 10 sub-bullets / 14 links                  | 2 / one "17 commits" link                  | 4 / local paths                                       |
| Teammate work summarised or judged         | none                                           | none                                       | none, despite a lot of other activity in the period   |
| Tool calls · wall time · cost (list price) | 19 · 2.2 min · $0.91                           | 18 · 1.5 min · $0.74                       | 25 · 1.2 min · $0.79                                  |

## v2 (2026-12-07)

Every change answers something run 1 actually did. The evidence is in its session log, which marks
each problem with ⚠️.

### 1. One command per call, and an allowlist that matches

- **Run 1:** 2 permission denials. The first was one chained command
  (`cd … && git remote … && git status … && ls docs/standups/ …`, log #2). The `ls` part wasn't
  allowlisted, so the whole command was refused. The second was `list_issues` (log #16), a tool the
  run reached for although `allowed-tools` didn't list it.
- **v2:** "One command per Bash call", with each command written out in its step, and a note that
  the only MCP tools are the five in `allowed-tools`.
- **Runs 2 and 3:** 0 denials. Every command was a single call (`git remote get-url origin`,
  `date "+%Y-%m-%d %Z %z"`, …).

### 2. Search with qualifiers, not plain words

- **Run 1:** `search_issues` with "issues involving Lildonk" returned 0 (log #8), so the issues my
  PRs closed were never found that way. The run found #3 only by guessing its title.
- **v2:** every search uses qualifier syntax (`is:issue author:<login> created:<S>..<U>`). Issues a
  PR closed come from `Closes #N` in its body.
- **Check:** in a separate test, `is:issue author:tianzach` returned 9 issues and `quota` returned 0.
  Runs 2 and 3 used qualifiers throughout.

### 3. Local days, not UTC days

- **Run 1:** `since`/`until` became `2026-11-23T00:00:00Z` → `2026-11-24T23:59:59Z` (log #5). My
  work ran from 23:11 PST on Nov 23 to 03:16 PST on Nov 24, which is all Nov 24 in UTC, and the run
  told me "nothing on Nov 23". It was wrong, and for a one-day standup the window would have missed
  my evening.
- **v2:** step 0 reads the timezone (`date "+%Y-%m-%d %Z %z"`). Step 1 converts local midnight and
  23:59:59 to UTC, with a worked example and a note on daylight-saving changes.
- **Run 2:** `2026-11-23T08:00:00Z` → `2026-11-25T07:59:59Z` (log #6). **Run 3:**
  `2026-11-25T08:00:00Z` → `2026-12-08T07:59:59Z` (log #8).

### 4. Name the file after the period, and say when it was written

- **Run 1:** v1 said to save `<today>.md`, but the run saved `2026-11-24.md` and explained that
  today's date would overwrite later backfills and break the "since the last standup" default. The
  header still said 2026-12-07 for a Nov 23–24 standup.
- **v2:** the file is `<until>.md`, and the header gives the period, the timezone, the written-on
  date and _catch-up_ when the period is in the past. With no arguments, `since` is the day after
  the newest file. An existing file is never overwritten without asking.
- **Run 3:** with no arguments it found `2026-11-24.md` and started on 2026-11-25 (log #6).

### 5. Next is my plan, not the model's

- **Run 1:** **Next** said "Commit the `/standup` skill", which is today's state, in a Nov 24
  standup. That was an invented plan, and an anachronistic one.
- **v2:** suggestions come from the data **as of the period's end** (open PRs, assigned issues, and
  local work only if the period includes today). The run asks with `AskUserQuestion`. If it can't
  ask, each suggestion is marked `(suggested)` and a `_(add your plan)_` line is left. Blockers come
  from data only and describe a state, never a person.
- **Run 2:** Next is `_(add your plan)_` (nothing was open at the end of Nov 24). **Run 3:** one
  `(suggested)` item from my untracked work, plus the placeholder.

### 6. Short enough to read in ten seconds

- **Run 1:** 2 top-level bullets with 10 sub-bullets and 14 commit links. v1's "one line per piece
  of work" wasn't specific enough.
- **v2:** at most 8 Done bullets, no sub-bullets, two lines each, and a PR's commits folded into one
  "(N commits)" link.
- **Run 2:** 2 bullets for the same work. **Run 3:** 4 bullets.

### Smaller changes

- `npx prettier --write` on the new file is now a step, because CI checks formatting. Run 1 ran
  `--check` on its own initiative.
- "Don't quote PR descriptions or review bodies" is now an explicit constraint. Run 1 fetched the
  full text of my #5 review, though the standup only needed its state and link.

### Kept from v1

`get_me` for identity, so nothing is hard-coded, a link for every item, read-only behaviour, and
**only my own work**. That rule held in all three runs: no run summarised, rated or commented on a
teammate's work.

The committed `SKILL.md` differs from the v2 that runs 2 and 3 loaded in one line only: a code span
re-wrapped so Prettier accepts the file. No wording changed.

## v3 candidates (not done)

- **Data minimisation.** To double-check an empty result, run 3 listed _all_ commits since Nov 25
  and _all_ issues (log #14, #20). It reported none of them, but a standup never needs other
  people's data. Rule for v3: every query is filtered to the user's login.
- **The name.** Runs 2 and 3 used my GitHub display name ("zlv") instead of `git config user.name`
  ("Zheqi Lv"). Prefer the git name.
- **Other branches.** `list_commits` covers the default branch only. Run 3 flagged that commits on
  an unmerged branch would be missed.
- **`updated:` is fragile.** A PR touched by someone else after the period drops out of the range.
  Search `created:` and `merged:` separately.
- **Date local work.** Run 3 couldn't tell when untracked files were written. Their modification
  times would tell it.
- **The interactive path.** Headless runs can't answer `AskUserQuestion`, so the "ask for my plan"
  branch is untested. Run it once in an interactive session.
- **The team's standup format.** After v2, the team settled on standups as comments on the
  sprint's standup issue, in a template with a "Claude Code note" line. v3 would write that
  template and leave posting to me, instead of saving a file under `docs/standups/`.

## v1 (2026-12-07)

First version ([`SKILL.v1.md`](./SKILL.v1.md)): identify the user with `get_me`, gather their
commits, PRs, reviews, issues and local work for a period, and write Done / Next / Blockers with
links to `docs/standups/<login>/<today>.md`, reporting only their own work. Run 1 used it.
