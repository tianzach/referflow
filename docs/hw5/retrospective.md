# HW5 Retrospective: a custom skill and an MCP server for ReferFlow

_Zichen Tian. Skill: `/tdd-issue` (#8, PR #14), tested on #9 (PR #12) and #10 (PR #13). MCP
server: Playwright (#11, PR #15). Evidence index: [`README.md`](./README.md)._

## 1. How did the custom skill change my workflow? What became easier?

In HW4, every TDD feature started with a long prompt: the issue, the commit format, Plan mode, and
then my partner and I checking the commit order ourselves. The _rules_ were in `CLAUDE.md`, but the
_procedure_ lived in our heads, so it drifted. In HW4's own evidence, one red failed only because
the module was missing.

`/tdd-issue` turns that procedure into one line. `/tdd-issue 9` took an issue with seven acceptance
criteria, and 7.5 minutes later there was a branch with a plan, six red → green cycles, two
refactors, an outcome note, 100% coverage and a PR body with the AI disclosure. Three things became
easier:

- **Starting work.** I write the issue instead of a prompt, and the acceptance criteria are the
  spec. That pushed me to write sharper issues.
- **Reviewing.** The plan lists every ambiguity, and each red or green commit records its test
  counts. I review that evidence instead of re-running commits.
- **Consistency.** The graded TDD history has the same shape on every issue, whoever runs it.

The most useful lesson came from **testing the skill itself**. I ran each version in a fresh
headless session (`claude -p "/tdd-issue <n>"`) that knew nothing about how I'd written it, then
read its transcript and its permission denials. It worked like a usability test. v1's _code_ was
good, but its _process_ had problems I wouldn't have spotted by reading the skill:

- **7 permission denials.**
- **A bug in our own allowlist.** `Bash(npm run test:*)` doesn't match `npm run test:coverage`.
- **A gap in my own issue #9.** The run found it while planning but had no way to ask, so it built
  the rule as written.
- **Six reds that only proved a function was missing.**

v2 added a command table, a **checkpoint** after the plan, and a **mutation check** before every
green commit. The checkpoint changed who decides what. On #10 the run stopped before writing any
test and asked four product questions, each with options and a recommendation. I chose, and it
continued. The mutation check found a real hole: with the closing-fence check deleted, all 34 tests
still passed. The run added the missing test.

There are limits. v2 costs about three times as much per issue (≈ $8.20 vs ≈ $2.60 at API list
price), mostly in the mutation checks' extra test runs. And a skill is still a prompt: nothing
_enforces_ it. Run 2 skipped the Grep its clash check asks for and read the four modules instead.

## 2. What did MCP integration enable that wasn't possible before?

Before Playwright MCP, Claude's only feedback on UI work was the type checker, the linter and unit
tests. It could read JSX but never see the result, and our rules even deny `curl`. Playwright MCP
gave it **eyes on the running app**: the accessibility tree (what a screen reader gets),
console and network logs, `browser_evaluate` for measurements, clicks, resizing, and screenshots
saved straight into `docs/`.

On #11 the session first audited the template page and listed every acceptance criterion it broke
before touching code. After the rewrite the snapshot looked right, but `getComputedStyle` showed the
text was still **Arial**, although the JSX said `font-sans`. The template's
`body { font-family: Arial }` beats Tailwind's utilities, and the dev server was serving a stale
stylesheet. Three more findings came only from the running page:

- the network log showed a font **downloaded on every load though nothing used it**
- clicking each call to action and measuring showed the **sticky header covering the target heading**
  on mobile
- the console showed that the dev server's warning appears once per process, so **a clean dev
  console proves nothing**, and E2E now runs against a production build

In all four, the code _looked_ right. MCP is for **exploring**. The committed Playwright spec
(18 tests, run in CI) is the **regression test**, so every finding became an assertion. MCP also
carries risk, because the server exposes tools like `browser_run_code_unsafe`. So I pinned its
version, ran the browser `--isolated`, limited it to `localhost:3000` with `--allowed-origins`, and
allowed its tools explicitly instead of skipping permission checks.

## 3. What would I build next?

- **Hooks, so rules are enforced and not just requested.**
  - A `PreToolUse` hook on `git commit` that rejects a `test(…): red` commit with staged non-test
    files. That's the skill's key rule, and today it's only text.
  - A `PostToolUse` hook that runs Prettier on edited files, since both runs spent many turns on
    `npx prettier --write`.
  - A `Stop` hook that runs `npm test`.
- **A reviewer sub-agent** (`.claude/agents/tdd-reviewer.md`) that checks a branch's red/green
  history and drafts the C.L.E.A.R. review, with `/tdd-issue` as the writer.
- **More skills.**
  - `/ui-check <route>` would package the MCP audit from #11.
  - `/tdd-issue` v3 would make the clash check a required command and run mutation checks only on
    the AC's own tests (`-t "ACn"`) to cut cost.
- **A read-only Postgres MCP server**, once Server Actions write rows, to check that every status
  change has its audit row.
