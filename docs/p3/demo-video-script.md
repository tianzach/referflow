# Demo video: script and shot list

Target length: **8½ minutes** (the requirement is 5–10). Two speakers: **Zichen** covers the
candidate side, the AI assistant and the Claude Code workflow. **Zheqi** covers the referrer side.
Each segment lists what is on screen and a narration you can read or paraphrase. The times are a
budget, not a cue sheet.

## Before you record

1. **Merge first.** The referrer stack (#39 → #40 → #41 → #43), the sandbox fix (#49) and the
   assistant (#51) should be on `main`, and the production deploy should be green.
2. **Pick where to record the app part.** The live site runs the assistant on Google's Gemini API
   (#68), so the whole demo can be recorded there; at 1:25, say Gemini instead of the Agent SDK.
   To show the Claude Agent SDK version, record the app part on `localhost:3000` instead:
   ```bash
   docker compose up -d && npm run db:migrate && npm run db:seed
   ASSISTANT_LOCAL_LOGIN=1 npm run dev
   ```
   Local-login mode uses your own Claude Code sign-in. It exists only for this kind of local demo.
3. **Use a fresh role title.** The duplicate guard blocks a second active request for the same
   company and role. Use a title that hasn't been used yet, for example
   `Software Engineer, New Grad (2027)` at Stripe.
4. **Keep the clipboard ready:** a job description of a few paragraphs (any public new-grad posting)
   and a 4–5 line background (school, two projects, one internship).
5. **Hide secrets.** Close any terminal that printed `DEMO_PASSWORD`, `AUTH_SECRET` or a token. Don't
   open `.env` on screen. The hook demo below never reads it.
6. **Screen setup:** 1920×1080, browser zoom 125%, bookmarks bar hidden, notifications off, two
   browser profiles (or one normal and one private window) so the candidate and the referrer stay
   signed in side by side.
7. **Tabs to pre-open for part 3:** the repo's Actions tab with a green `main` run, PR #51 (its
   CI AI review comment), PR #39 (its `/review-pr` C.L.E.A.R. review), `reports/mutation/index.html`
   (run `npm run test:mutation` first), and VS Code with `CLAUDE.md` open.

## Part 1: the problem and the app (0:00–0:40), Zichen

**Screen:** the landing page on https://referflow-mu.vercel.app.

> Job referrals mostly happen in LinkedIn DMs and spreadsheets. Candidates don't know if anyone
> submitted them. Referrers get the same incomplete request ten times and lose track of their
> monthly quota. ReferFlow puts both sides on one structured pipeline. It's live on Vercel. We
> built it as a pair with Claude Code, and the second half of this video is about how.

## Part 2a: candidate flow with the AI assistant (0:40–3:00), Zichen

| Time | Screen                                                                                                                              | Say                                                                                                                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 0:40 | Sign-in page → **Try as a candidate**                                                                                               | "Graders can use the demo buttons. The password stays on the server; a server action signs you in."                                                                 |
| 0:55 | Candidate dashboard → **New request**                                                                                               | "A request names one referrer, one company and one role."                                                                                                           |
| 1:05 | Pick Riley Referrer, company Stripe, the fresh role title, paste the JD, resume link                                                | "Only referrers who are accepting requests show up here, and test accounts only ever see other test accounts."                                                      |
| 1:25 | **AI referral assistant**: paste the background → **Analyze my fit**. Wait for the result (about 20–40 s; trim the wait in editing) | "This runs the Claude Agent SDK on the server. The agent has no tools at all, no file system and no shell: it can only answer in a fixed JSON shape."               |
| 2:05 | The result: match score, strengths, gaps, the referral blurb, the prep checklist                                                    | "We treat the model's answer as untrusted input. Zod validates it before the page sees it, and the page renders it as text. Each candidate gets five runs an hour." |
| 2:30 | **Use as my note** → the note field fills in → **Submit**                                                                           | "One click puts the blurb into the note the referrer will read."                                                                                                    |
| 2:40 | The request page: status **Pending** and an empty timeline                                                                          | "The candidate now has one place to watch this request."                                                                                                            |
| 2:50 | Optional: **New request** again with the same company and role → the duplicate error                                                | "A second active request for the same company and role is refused on the server."                                                                                   |

## Part 2b: referrer flow (3:00–5:00), Zheqi

| Time | Screen                                                                                                                         | Say                                                                                                                                                              |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 3:00 | Second window: **Try as a referrer** → **Your referrer profile**                                                               | "A referrer sets the companies they can refer to, a monthly quota, and whether they're accepting requests right now."                                            |
| 3:20 | **Review queue**: tabs Pending / In progress / Closed, the quota meter                                                         | "The queue shows only requests addressed to me. The quota counts referrals made this calendar month."                                                            |
| 3:35 | Open Casey's request: JD, resume link, the AI-written note                                                                     | "Everything I need to decide is on one page."                                                                                                                    |
| 3:50 | **Approve** → **Mark as referred** → **Mark as interviewing**                                                                  | "Every move goes through one status machine. I can't skip a stage, and approving is refused once approved-plus-referred would pass my quota."                    |
| 4:15 | **Add note** (private): "Strong on backend, light on frontend"                                                                 | "This note is only for me."                                                                                                                                      |
| 4:30 | **Add feedback**: round "Phone screen", a short summary                                                                        | "Feedback is what the candidate sees. Notes and feedback are two separate tables, not one table with a visibility flag, so a bug in a filter can't leak a note." |
| 4:45 | Switch to the candidate window, refresh the request page: status **Interviewing**, the timeline, the feedback, no private note | "The candidate sees every status change and when it happened, and the feedback, never the private note."                                                         |

## Part 3: the Claude Code workflow (5:00–8:00), Zichen (Zheqi can take 3d)

### 3a. Rules Claude can't skip (5:00–5:50)

**Screen:** `CLAUDE.md` in VS Code, then `.claude/settings.json` hooks, then a live Claude Code
session.

> `CLAUDE.md` holds our conventions, but a rule in a prompt is a request. The rules that matter are
> hooks the harness enforces. Watch: I ask Claude to add a variable to `.env.local`.

Type in Claude Code: `add FOO=1 to .env.local`. The `PreToolUse` hook blocks the write and Claude
gets the reason.

> A `PostToolUse` hook formats and lints every edit, and a `Stop` hook won't let a turn end while
> the typecheck or the tests fail. The hooks have their own tests, because they're code too.

### 3b. TDD as a skill (5:50–6:30)

**Screen:** `.claude/skills/tdd-issue/SKILL.md`, then a terminal:

```bash
git log --oneline --reverse origin/main | grep -E "red —|green —" | head -12
```

> `/tdd-issue` takes a GitHub issue with acceptance criteria to a pull request. It commits the
> failing tests first, then the code that makes them pass. That red-then-green history is on `main`
> because we merge with merge commits, never squash.

### 3c. Writer and reviewer (6:30–7:10)

**Screen:** PR #51: the AI review comment from CI. PR #39: the `/review-pr` C.L.E.A.R. review. Then
`.claude/agents/clear-reviewer.md` showing `tools: Read, Grep, Glob`.

> The session that writes a PR never reviews it. `/review-pr` starts a fresh session with two
> read-only sub-agents, one for C.L.E.A.R. and one for security. They can't edit, so they can't
> quietly fix what they find. On our auth PR this reviewer found that parallel password guesses
> got around the rate limit, while CI was green.

### 3d. The pipeline (7:10–7:40)

**Screen:** the Actions tab, a green `main` run with its jobs, then the Vercel deploy URL.

> Every PR runs lint, typecheck, unit tests with a 70% coverage gate, Playwright end-to-end tests
> against a real Postgres, npm audit, Gitleaks, CodeQL, and an AI review. PRs get a preview deploy.
> Production deploys only from `main`, and only after the gates pass.

### 3e. Mutation testing (7:40–8:00)

**Screen:** `reports/mutation/index.html`.

> Coverage on our domain code was already 100% when we added Stryker, and 11 mutants still
> survived. One was a real bug: "STRASSE" and "Straße" didn't match, so the duplicate guard could
> miss a repeat request. The gate is now 95%, and we're at 100%.

## Part 4: wrap-up (8:00–8:30), both

**Screen:** the README with the architecture diagram, then the repo URL.

> **Zichen:** What we learned: Claude writes the code quickly. Our job became writing acceptance
> criteria precise enough to test, and checking the evidence, not the confidence.
>
> **Zheqi:** _(one line in your own words about the referrer side or pairing)_
>
> **Both:** The repo and the blog post are linked below. Thanks for watching.

## After recording

- Upload as **unlisted** on YouTube (or another host the form accepts) and paste the link into
  [`showcase.md`](./showcase.md), the README and the blog post.
- Check the first 10 seconds and the thumbnail: they're what the showcase page shows.
