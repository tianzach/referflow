# HW5 Retrospective: a custom skill and an MCP server for ReferFlow

_Zichen Tian. Skill: `/tdd-issue` (#8, PR #14), tested on #9 (PR #12) and #10 (PR #13). MCP
server: Playwright (#11, PR #15). Evidence index: [`README.md`](./README.md)._

## 1. How did the custom skill change my workflow? What became easier?

In HW4, every TDD feature started with a long prompt. My partner and I wrote out the issue,
reminded Claude of the commit format, switched to Plan mode, and then watched the commit order
ourselves. The _rules_ were in `CLAUDE.md`, but the _procedure_ lived in our heads and in old session
logs, so it drifted. HW4's own evidence table shows it: one red commit failed only because the
module didn't exist yet.

`/tdd-issue` turns that procedure into one line. `/tdd-issue 9` took a GitHub issue with seven
acceptance criteria and, 7.5 minutes later, I had a branch with a written plan, six red → green
cycles, two refactors, an outcome note, 100% coverage, and a PR body with the AI-disclosure block.
Three things became easier:

- **Starting work.** I no longer write a prompt. I write the issue, and its acceptance criteria are
  the spec. That pushed me to write sharper issues, because the skill does exactly what they say.
- **Reviewing.** The plan file lists every ambiguity and how it was resolved, and every red or green
  commit records its test counts in the body. I review the evidence instead of re-running each
  commit.
- **Consistency.** The git history is the graded artifact for TDD, and it now has the same shape on
  every issue, whoever runs the skill.

The most useful lesson was about **testing the skill itself**. I ran each version in a fresh
headless session (`claude -p "/tdd-issue <n>"`) that knew nothing about how I'd written it, then
read its transcript and its list of permission denials. It worked like a usability test. v1's
_code_ was good. Its _process_ had problems I wouldn't have found by reading the skill:

- **7 permission denials**, 5 of them compound shell commands.
- **A bug in our own allowlist.** `Bash(npm run test:*)` doesn't match `npm run test:coverage`. It
  had been there since HW4 without anyone noticing.
- **A gap in my own issue #9.** The run found it while planning but had no way to raise it, so it
  built the rule as written.
- **Six reds that only proved a function was missing**, not that the tests would catch wrong
  behaviour.

v2 added a command table, a **checkpoint** after the plan, and a **mutation check** before every
green commit. The checkpoint changed who decides what. On #10 the run stopped before writing any
test and asked four product questions, each with options and a recommendation, such as how strictly
to accept fenced JSON and which control characters to strip. I chose, and it carried on. The
mutation check found a real hole: with the closing-fence check deleted, all 34 tests still passed.
The run added a guard test and committed it separately.

There are costs and limits. v2 costs about three times as much per issue (≈ $8.20 vs ≈ $2.60 at API
list price), mostly in the extra test runs for mutation checks. And a skill is still a prompt.
Nothing enforces its rules. Run 2 skipped the Grep the clash check asks for and read the four
modules instead, which was fine this time but wouldn't scale.

## 2. What did MCP integration enable that wasn't possible before?

Before Playwright MCP, Claude's only feedback on UI work was the type checker, the linter and unit
tests. It could read JSX but never see the result. Our own `CLAUDE.md` rules even deny `curl`.
Playwright MCP gave it **eyes on the running app** through structured tools:

- the page's **accessibility tree** (landmarks, heading levels, link names), which is cheaper to
  read than a screenshot and is what a screen reader gets
- **console messages**
- **`browser_evaluate`** for measuring things, like `scrollWidth` at a 375 px viewport or the
  computed font of an element
- **screenshots** saved straight into `docs/`

On issue #11 the session first audited the create-next-app page and listed every
acceptance-criterion violation before touching code. After the rewrite the accessibility snapshot
looked right, but `getComputedStyle` showed that the body still rendered in **Arial**, although the
JSX said `font-sans`. The template's plain `body { font-family: Arial }` rule beats Tailwind's
utilities, and the dev server was also serving a stale stylesheet. With `curl` denied, the session
inspected the loaded stylesheets from inside the page. Three more findings came only from the
running page:

- the network list showed Geist Mono **downloaded on every load though nothing used it**
- clicking each call to action and measuring showed the **sticky header covered the target heading**
  on mobile
- the console showed that the dev server's warning appears only once per process, so **a clean dev
  console proves nothing**, and the E2E suite now runs against a production build

All of these came from 51 MCP calls, and every one is a case where the code _looked_ right.

MCP is for **exploring**. The committed Playwright spec is the **regression test**. The workflow that
worked was to explore through MCP, encode what was checked in `tests/e2e/home.spec.ts`, and let CI
run it on every PR. MCP also carries risk, because the server exposes tools like
`browser_run_code_unsafe`. So I pinned the version, started the browser `--isolated` (no
cookies carry over between sessions), restricted it with `--allowed-origins` to `localhost:3000`,
and approved the tool allowlist explicitly instead of passing `--dangerously-skip-permissions`.

## 3. What would I build next?

- **Hooks, so rules are enforced and not just requested.** First, a `PreToolUse` hook on
  `git commit` that rejects a `test(…): red` commit if any staged file isn't a test. That is the
  skill's most important rule, and today it's only text. Second, a `PostToolUse` hook that runs
  Prettier on edited files: both runs spent many turns on `npx prettier --write`. Third, a `Stop`
  hook that runs `npm test` before a session may finish. Project 3 needs at least two hooks.
- **A reviewer sub-agent** in `.claude/agents/`. A `tdd-reviewer` would check a branch's red/green
  history and draft the C.L.E.A.R. review, giving Project 3 the writer/reviewer pattern with
  `/tdd-issue` as the writer.
- **More skills.** `/ui-check <route>` would package the Playwright MCP audit from #11 (snapshot,
  console, 375 px, screenshots, then a spec). `/tdd-issue` v3 would make the clash check a required
  command and cut cost by running mutation checks only on the AC's own tests (`-t "ACn"`).
- **A second MCP server.** A read-only Postgres server, once Server Actions write rows, to check that
  every status change has its `StatusChange` audit row.
