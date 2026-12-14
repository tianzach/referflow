# Sprints

ReferFlow is built by a pair: Zichen Tian ([@tianzach](https://github.com/tianzach)) and Zheqi Lv
([@Lildonk](https://github.com/Lildonk)). Work runs in short sprints. Each one has a planning doc,
async standups and a retrospective.

| Sprint | Dates           | Goal                                                                    | Docs                                                                                                                        |
| ------ | --------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| 1      | Nov 22 – Dec 6  | Domain core with strict TDD, Claude Code workflow, `/tdd-issue` and MCP | [planning](sprint-1/planning.md) · [retro](sprint-1/retro.md)                                                               |
| 2      | Dec 7 – Dec 10  | Both roles usable end to end, deployed on Vercel, full CI/CD            | [planning](sprint-2/planning.md) · [standups](https://github.com/tianzach/referflow/issues/24) · [retro](sprint-2/retro.md) |
| 3      | Dec 11 – Dec 14 | AI assistant, E2E and bonus testing, polish, blog, video, reflections   | [planning](sprint-3/planning.md) · [standups](https://github.com/tianzach/referflow/issues/42) · retro (Dec 14)             |

## Rituals

- **Planning** (start of sprint, about 30 minutes, call or async on the planning PR): agree on the goal,
  pick issues, set an owner and acceptance criteria for each, and note the decisions and risks.
  Planning is accepted when both partners have reviewed the planning doc's PR.
- **Async standups** (at least 3 per sprint per partner, aim for daily): one comment per partner on
  the sprint's standup issue, posted from your own account so the author and time are recorded.
  Use the template below.
- **Reviews:** every PR gets an automated C.L.E.A.R. review from a fresh session (`/review-pr`) and
  a human C.L.E.A.R. review from the partner, ideally within 24 hours. The author never merges
  their own PR without the partner's review.
- **Retrospective** (last day of sprint): the facts section is generated from git, and each
  partner writes their own section. Action items carry into the next planning.

## Standup template

```markdown
**Standup: <name>, <date>**

- **Done since last:** <issues/PRs, with links>
- **Next:** <issue you are taking next>
- **Blockers:** <none / what, and who can unblock>
- **Claude Code note:** <a skill, hook, agent or MCP you used and how it went, one line>
```
