## Summary

<!-- What does this PR do and why? Link the issue: Closes #N -->

## Acceptance criteria

- [ ] AC1 …
- [ ] AC2 …

## How it was tested

- [ ] `npm run lint && npm run typecheck && npm test`
- [ ] TDD: failing tests committed before implementation (red → green → refactor)
- [ ] Integration test for DB-backed code (`tests/integration/`) and E2E for user-facing flows

## Security checklist ([Definition of Done](https://github.com/tianzach/referflow/blob/main/docs/process/definition-of-done.md#security-acceptance-criteria))

- [ ] Every read/write authenticates and goes through a policy function in `src/lib/auth/`
- [ ] No candidate-facing path can reach `PrivateNote`
- [ ] All input and AI output parsed with Zod; URLs http(s) only; no server fetch of user URLs
- [ ] Quota / duplicate / status rules enforced server-side in the write transaction
- [ ] No raw unsafe SQL, no `dangerouslySetInnerHTML`, no secrets in code, logs or `NEXT_PUBLIC_`
- [ ] Gitleaks, `npm audit` and CodeQL green; `/review-pr` security findings resolved

## AI disclosure

- **AI-generated:** ~__% of the diff
- **Tool:** Claude Code (model: …)
- **Human review applied:** yes / no — what was checked:

## Review (C.L.E.A.R.)

<!-- Reviewer fills in -->

- **C**ontext — does the change fit the issue and architecture?
- **L**ogic — correctness, edge cases, error paths
- **E**vidence — tests prove the ACs; CI green
- **A**rchitecture — layering, naming, no duplicated rules
- **R**isk — security (OWASP), data exposure, migrations
