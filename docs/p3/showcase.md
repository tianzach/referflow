# Showcase submission (Google Form answers)

Copy these into the form.

| Field        | Answer                                                                                                                                                                               |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project name | ReferFlow                                                                                                                                                                            |
| Team         | Zichen Tian, Zheqi Lv                                                                                                                                                                |
| Tagline      | A referral and interview tracker for candidates and referrers, built with Claude Code                                                                                                |
| Live app     | https://referflow-mu.vercel.app (use "Try as a candidate" or "Try as a referrer")                                                                                                    |
| Repository   | https://github.com/tianzach/referflow                                                                                                                                                |
| Demo video   | https://drive.google.com/file/d/1jdE66Xi9AV0ww9eLhwWWUvx88TurVMQs/view                                                                                                               |
| Blog post    | https://dev.to/zheqi_lv_b61e376e2dab34d7/what-we-learned-building-a-full-stack-app-as-a-pair-with-claude-code-586h                                                                   |
| Thumbnail    | https://raw.githubusercontent.com/tianzach/referflow/main/docs/p3/thumbnail-480.png (480×270, the form wants under 500 px); full size: [`thumbnail.png`](./thumbnail.png) (1280×720) |

## Short description (about 50 words)

ReferFlow replaces referral DMs and spreadsheets. Candidates send structured requests and watch them
move from Pending to Offer. Referrers set companies and a monthly quota, work a review queue, and
leave private notes plus feedback the candidate can read. A Claude Agent SDK assistant scores a
candidate's fit and drafts the referral blurb.

## Longer description (if the form asks for one)

Built as a pair over three sprints with Claude Code. The rules that matter are enforced by hooks,
not just written in `CLAUDE.md`. Features go through a `/tdd-issue` skill that commits failing tests
before code. Every PR gets a review from a fresh, read-only reviewer session plus an AI review in
CI. The pipeline runs lint, typecheck, unit and integration tests (70% coverage gate), Playwright
E2E, npm audit, Gitleaks and CodeQL before Vercel deploys. Stryker mutation testing runs at a 95%
gate and scores 100%.

Stack: Next.js 16, React 19, TypeScript, Tailwind CSS 4, PostgreSQL 17 with Prisma 7, Auth.js,
Zod 4, Vitest, Playwright, Stryker, the Claude Agent SDK, Vercel and GitHub Actions.

## Notes for graders

- The demo buttons sign in as seeded accounts. They only ever see each other: test accounts and
  real accounts can't reach each other (#48).
- The AI assistant runs on the public deployment with Google's Gemini API (#68). The Claude Agent
  SDK version needs an Anthropic key or a local Claude sign-in (see the README). Each candidate gets
  five runs an hour, and everyone who presses "Try as a candidate" shares the demo candidate's
  five; if they're used up, sign up as a candidate with an `@example.com` email. Please don't paste
  personal information: Google may use what is sent with an unpaid Gemini key.
