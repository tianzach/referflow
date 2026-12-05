# Playwright MCP: setup and what it enables

ReferFlow's Claude Code sessions are connected to the
[Playwright MCP server](https://github.com/microsoft/playwright-mcp) (`@playwright/mcp`). It gives
Claude a real Chrome window that it drives through tools: navigate, click, resize, read the console
and network, evaluate JavaScript, take screenshots, and read the page's **accessibility tree**.
Without it, Claude can only judge UI code by reading it and running unit tests. With it, Claude
checks the running page the way a user (or a screen reader) meets it.

The server is configured once for the whole repo in [`.mcp.json`](../../.mcp.json), so anyone who
clones the repo gets the same tools.

## Why this server

| Candidate      | Verdict for ReferFlow now                                                                                                                                                        |
| -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Playwright** | **Chosen.** Project 3 needs E2E tests and a UI that works on mobile, and nothing in the toolchain could see a rendered page. It needs no tokens or running services, only Chrome |
| GitHub         | Little new capability: the `gh` CLI is already allowlisted in `.claude/settings.json` and covers issues, PRs and checks                                                          |
| Postgres       | Useful once Server Actions write data. Today the database has one migration and no rows, so there's little to query. It's the next server to add (see the retrospective)         |

## Setup (reproduce in about 2 minutes)

Prerequisites: Node 24 (`.nvmrc`), Claude Code 2.x and Google Chrome (or run
`npx playwright install chrome`).

1. **Add the server at project scope.** This writes `.mcp.json`, which is committed (`601c2f4`):

   ```bash
   claude mcp add --scope project playwright -- \
     npx -y @playwright/mcp@0.0.86 \
     --isolated \
     --allowed-origins "http://localhost:3000;http://127.0.0.1:3000" \
     --output-dir .playwright-mcp
   ```

2. **Approve it.** Claude Code won't start a server from a project `.mcp.json` until it's
   approved. Right after `claude mcp add`, `claude mcp get playwright` shows
   `Status: ⏸ Pending approval`. This repo pre-approves the server and allows its tools in
   `.claude/settings.json`:

   ```json
   "enabledMcpjsonServers": ["playwright"],
   "permissions": { "allow": ["mcp__playwright", "Bash(npm run test:e2e)", "Bash(npx playwright test:*)", …] }
   ```

3. **Verify the connection:**

   ```text
   $ claude mcp list
   playwright: npx -y @playwright/mcp@0.0.86 --isolated --allowed-origins http://localhost:3000;http://127.0.0.1:3000 --output-dir .playwright-mcp - ✔ Connected
   ```

   In an interactive session, `/mcp` lists the server and its 25 `browser_*` tools.

4. **Use it.** Start the app with `npm run dev`, then ask Claude to open `http://localhost:3000`.
   MCP servers load when a session starts, so a session that was already open needs a restart
   (`claude --continue` keeps the conversation).

### What each flag does

| Flag                               | Why                                                                                                                                                                                |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@playwright/mcp@0.0.86`           | Pinned. `@latest` could change the tool set between sessions                                                                                                                       |
| `--isolated`                       | The browser profile lives in memory, so every session starts as a new, logged-out visitor. Once Auth.js lands, no session cookie carries over between runs                         |
| `--allowed-origins localhost:3000` | The browser may load only the local app, so it can't wander onto the open web through a link. Playwright says this is not a security boundary, so it's one layer, not the only one |
| `--output-dir .playwright-mcp`     | Automatic screenshots and traces go to a git-ignored folder. Screenshots worth keeping are saved by name into `docs/`                                                              |

## Demonstration: issue #11, landing page and first E2E test

A fresh headless session got the task "build the landing page for #11, using the Playwright MCP
browser as your eyes" ([annotated session log](../session-logs/2026-12-04-hw5-playwright-mcp-issue11.md)).
It made **51 MCP calls** (16× `browser_evaluate`, 7× `browser_console_messages`, 6× each `navigate`
and `click`, 4× `resize`, 3× each `take_screenshot` and `network_requests`, plus `snapshot`,
`wait_for`, `network_request` and `find`) in four phases:

1. **Audit before changing code.** It read the snapshot and console of the create-next-app page,
   measured it at 375 px, saved [`mcp-01-before.png`](./screenshots/mcp-01-before.png), and listed
   which acceptance criteria failed: template copy, four external links, no `header`/`footer`
   landmarks, title "Create Next App", and a console warning.
2. **Build, then check in the browser.** Snapshot (one `h1`, banner/main/contentinfo landmarks, a
   name on every link), console, every call to action clicked, desktop and 375 px widths
   ([`mcp-02-desktop.png`](./screenshots/mcp-02-desktop.png),
   [`mcp-03-mobile.png`](./screenshots/mcp-03-mobile.png)).
3. **Fix what only the browser showed** (see the next section).
4. **Encode it.** Each check became an assertion in
   [`tests/e2e/home.spec.ts`](../../tests/e2e/home.spec.ts): 18 tests, one `describe` per AC,
   desktop and mobile. They run against a production build (`playwright.config.ts`) and in a new
   CI job, `E2E (Playwright)`.

### What the browser showed that reading the code would not have

| Finding                                                                                                                                                                                                                                       | How MCP showed it                                                                                                                                                  | Fix                                                                                    |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------- |
| **The page font was wrong.** `font-sans` was on `<body>`, but the text rendered in Arial: the template's plain `body { font-family: Arial }` rule beats Tailwind's utility. On top of that, the dev server kept serving a stale `globals.css` | `browser_evaluate` → `getComputedStyle(...).fontFamily`, then scanning `document.styleSheets` (the project denies `curl`, so it read the CSS from inside the page) | Rule removed; checked again in the browser                                             |
| **An unused font downloaded on every load.** Geist Mono was preloaded but used by nothing. No warning anywhere                                                                                                                                | `browser_network_requests` and `document.fonts`                                                                                                                    | Removed from `layout.tsx`                                                              |
| **A clean dev console doesn't prove AC5.** Next's dev server logs "rendering with server caches disabled" only once per process                                                                                                               | `browser_console_messages` before and after a reload                                                                                                               | E2E runs against `next build` + `next start`, never `next dev`                         |
| **A 375 px window isn't 375 px wide.** Chrome drew a 15 px scrollbar                                                                                                                                                                          | `innerWidth` vs `clientWidth` via `browser_evaluate`                                                                                                               | The AC4 test checks `scrollWidth` against both values                                  |
| **The sticky header covered anchored headings on mobile.** After a call-to-action click, "For candidates" landed under the 53 px header                                                                                                       | `browser_click`, then the heading's `getBoundingClientRect().top`                                                                                                  | `scroll-mt-20`; the E2E test asserts the heading sits below the header, at both widths |

The agent also checked that the spec can fail. With `scroll-mt-20` removed, two mobile tests failed,
and with it restored, they passed.

## Limits and gotchas

- **MCP is for exploring; the spec is the regression test.** Nothing the agent sees through MCP is
  re-checked later. That's why every finding above was encoded in `home.spec.ts`, which CI runs on
  every PR.
- **Permissions.** `mcp__playwright` allows _all_ the server's tools, including
  `browser_run_code_unsafe`. That's acceptable here only because the browser is isolated and limited
  to localhost.
- **Allowlist rules match exactly.** `Bash(npm run test:e2e)` doesn't cover
  `npm run test:e2e -- -g "mobile"`. The demo session had those variants denied and ran the full
  suite instead.

## Troubleshooting

- **"Browser specified in your config is not installed"**: install Chrome, or add
  `--browser chromium` to the args and run `npx playwright install chromium`.
- **Navigation blocked**: the URL isn't in `--allowed-origins`. Use port 3000, or add the origin.
- **`Pending approval` in `claude mcp list`**: the `enabledMcpjsonServers` entry is missing, or the
  session started before you approved the server.
- **The E2E suite and MCP at once**: the suite uses port 3100 for its production server, so it can
  run while `next dev` on port 3000 is open for MCP.
