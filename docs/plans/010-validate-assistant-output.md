# Plan 010 — Validate AI assistant output (issue #10)

Workflow: `/tdd-issue 10` (v2). Pure module `src/lib/assistant/output.ts`, strict TDD, one red →
green cycle per acceptance criterion.

## Acceptance criteria (from the issue)

- AC1: `parseAssistantOutput(raw: string)` returns `{ ok: true, value }` for a valid JSON object of
  the expected shape. Unknown extra keys are dropped from `value`.
- AC2: Output wrapped in a markdown code fence (` ```json … ``` ` or a bare ` ``` … ``` `) is
  accepted.
- AC3: Text that is not JSON returns `{ ok: false, error: "INVALID_JSON" }`; JSON of the wrong shape
  returns `{ ok: false, error: "SCHEMA_MISMATCH", issues }`, where `issues` lists the failing field
  paths (e.g. `"matchScore"`, `"prepChecklist.2"`).
- AC4: `matchScore` must be an integer from 0 to 100.
- AC5: `blurb` 1–600 characters; `strengths` and `gaps` at most 5 items each; `prepChecklist` 3–10
  items; every list item 1–200 characters. Strings are trimmed before the length checks.
- AC6: Control characters other than newline and tab are removed from every string.
- AC7: A failure result never contains the raw model text, so it is safe to log.

Definition of done: failing tests committed before implementation; Zod 4 schema with the output
type inferred from it and exported; 100% line coverage on `output.ts`.

## Explore findings

- `src/lib/assistant/` doesn't exist yet. `src/lib` on `main` holds only `db.ts` and
  `referrals/{quota,request-input,status-machine}.ts`.
- **Clash check:** none of the names this plan exports (`parseAssistantOutput`,
  `assistantOutputSchema`, `AssistantOutput`, `AssistantOutputError`, `ParseAssistantOutputResult`)
  exists anywhere in `src/lib`. No Prisma model or enum is involved (assistant output isn't
  persisted yet), so nothing is reused from `prisma/schema.prisma`.
- Conventions to copy: `request-input.ts` defines a Zod schema plus `z.infer` type in the same
  module; `quota.test.ts` puts fixtures at the top, has one `describe("ACn: …")` per criterion and
  uses `it.each` tables. Results are discriminated unions as in `quota.ts`.
- Zod 4.6.7 behaviour, checked with a throwaway probe outside the repo:
  - `z.string().overwrite(fn).trim().min(1)` runs `fn` first, then trims, then checks, and the
    schema stays a `ZodString`. `"\u0007 "` fails `min(1)`.
  - `z.int().min(0)` on `-0.5` reports a single `invalid_type` issue, so a field doesn't produce
    duplicate paths.
  - A non-object root (`[1]`, `null`) gives one issue with `path: []`.
  - `z.object` strips unknown keys by default; `z.toJSONSchema(schema)` still works with
    `overwrite`, which the future AI route can use in its prompt.
  - **`JSON.parse`'s `SyntaxError` message quotes the input**
    (`"SECRET not json" is not valid JSON`), so AC7 rules out passing the error message through.

## Approach

```ts
// src/lib/assistant/output.ts — imports only zod
export const assistantOutputSchema = z.object({
  matchScore: z.int().min(0).max(100),
  strengths: z.array(item).max(5),
  gaps: z.array(item).max(5),
  blurb: text(600),
  prepChecklist: z.array(item).min(3).max(10),
});
export type AssistantOutput = z.infer<typeof assistantOutputSchema>;

export type AssistantOutputError = "INVALID_JSON" | "SCHEMA_MISMATCH";
export type ParseAssistantOutputResult =
  | { ok: true; value: AssistantOutput }
  | { ok: false; error: "INVALID_JSON" }
  | { ok: false; error: "SCHEMA_MISMATCH"; issues: string[] };

export function parseAssistantOutput(raw: string): ParseAssistantOutputResult;
```

Steps: unwrap a code fence (AC2) → `JSON.parse` in a `try`, returning only the error code (AC3,
AC7) → `safeParse` → map each Zod issue path to a dotted string (AC3). Every string goes through
`overwrite(stripControlChars)` → `trim()` → length check (AC5, AC6).

## Ambiguities

1. `[decision]` **AC2: how much fence handling.** The issue says "wrapped in" a fence.
   - (a) The whole output, after trimming whitespace, is one fenced block whose opening line is
     ` ``` ` or ` ```json ` (any case). Prose before or after the fence, or another info string
     (` ```js `), gives `INVALID_JSON`.
   - (b) Like (a), but prose around a single fenced block is allowed and the first block is used.
   - (c) Ignore fences and take everything from the first `{` to the last `}`.

   **Recommendation: (a)**, the literal reading. (b) and (c) accept more model chatter, but each is
   a new behaviour the issue didn't ask for.

   **Decided: (a)** (by Zichen Tian, 2026-12-04).

2. `[decision]` **AC5 × AC6: order of control-character removal and length checks.**
   - (a) Remove control characters → trim → check lengths. A blurb of `"\u0000\u0000"` becomes `""`
     and fails `min(1)`.
   - (b) Trim → check → remove. The same blurb passes and comes back as `""`.

   **Recommendation: (a).** It's the only order where every returned value meets AC5's limits.

   **Decided: (a)** (by Zichen Tian, 2026-12-04).

3. `[decision]` **AC3: valid JSON that isn't an object** (`[]`, `"text"`, `42`, `null`). The issue
   calls it "JSON of the wrong shape", so `SCHEMA_MISMATCH`. Zod reports it at the empty path.
   Which string goes in `issues`?
   - (a) `"(root)"`, which reads clearly in a log line.
   - (b) `""`, the plain dotted join of an empty path.

   **Recommendation: (a)** `"(root)"`.

   **Decided: (a)** `"(root)"` (by Zichen Tian, 2026-12-04).

4. `[decision]` **AC6: which characters count as "control characters".**
   - (a) Unicode category `Cc` minus `\n` and `\t`: U+0000–U+001F, U+007F and U+0080–U+009F. This
     includes `\r`, so `"a\r\nb"` becomes `"a\nb"`.
   - (b) (a) plus the invisible format characters in `Cf` that can spoof rendered text: bidi
     overrides U+202A–U+202E and U+2066–U+2069, zero-width U+200B–U+200F, and U+FEFF.

   **Recommendation: (a)**, the literal reading. If (b) is wanted, it is a small follow-up issue.

   **Decided: (a)** (by Zichen Tian, 2026-12-04).

5. `[detail]` "Characters" means JavaScript string length (UTF-16 code units), the same as Zod's
   `.max()` and the limits in `request-input.ts`. An emoji outside the BMP counts as 2.
6. `[detail]` Control characters are removed from the parsed string values, not from the raw text.
   An unescaped U+0000–U+001F inside a JSON string is invalid JSON anyway, so it gives
   `INVALID_JSON`.
7. `[detail]` `matchScore: "78"` (a string) and `78.5` are rejected. `78.0` in the JSON text parses
   to the number 78 and is accepted, because `JSON.parse` can't tell them apart.
8. `[detail]` `strengths: []` and `gaps: []` are valid, since AC5 only gives a maximum.
9. `[detail]` `issues` keeps Zod's order and isn't deduplicated: per the probe, no field reports
   two issues for one value.
10. `[detail]` The schema is exported as `assistantOutputSchema` alongside the inferred type, so the
    AI route can turn it into JSON Schema for the prompt.
11. `[detail]` Test fixtures build raw text with `JSON.stringify`, which escapes control characters
    the way a model's JSON would.

## Commit plan

The cycles run in the order AC1, AC3 + AC7, AC2, AC4, AC5, AC6, not in issue order. This way the
AC2 red is an assertion failure (fenced input returns `INVALID_JSON`) rather than an uncaught
`SyntaxError`.

| #   | Red (tests only, committed first)                           | Expected red                                                      | Green                                      |
| --- | ----------------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------ |
| C1  | AC1: valid object → `ok`; extra keys dropped                | suite fails: `Cannot find module './output'`                      | base schema (types only) + `JSON.parse`    |
| C2  | AC3 + AC7: `INVALID_JSON`, `SCHEMA_MISMATCH` paths; no leak | C1 green throws `SyntaxError` / `ZodError` instead of returning   | `try`/`safeParse`, path mapping            |
| C3  | AC2: ` ```json ` and bare fences accepted                   | assertion: fenced input gets `{ ok: false, error: INVALID_JSON }` | fence unwrapping                           |
| C4  | AC4: `matchScore` integer 0–100                             | assertion: `78.5`, `-1`, `101` come back `ok: true`               | `z.int().min(0).max(100)`                  |
| C5  | AC5: limits and trimming                                    | assertion: out-of-range values come back `ok: true`, untrimmed    | `.trim().min().max()` on strings/arrays    |
| C6  | AC6: control characters removed                             | assertion: values still contain U+0000, ESC, `\r`, U+0085, …      | `overwrite(stripControlChars)` before trim |
| R   | refactor if C5/C6 leave duplicated string chains            | stays green                                                       |                                            |

**AC3 and AC7 share a cycle.** AC3's green returns only `error` (and `issues`). After that, an AC7
red commit couldn't fail. In the C2 red, the AC7 tests fail like the AC3 ones: C1's thrown
`SyntaxError` message contains the raw text. The mutation check for C2 puts the raw text back into a
failure result.

Some reds are partial by design. They include guard tests that already pass at red: the bounds 0 and
100 in C4, the in-range values in C5, `\n`/`\t` survival in C6, and, under decision 1(a), prose
around a fence in C3. Each red commit says how many tests fail and how many pass.

Commits:

1. `docs(plan): assistant output validation plan for #10` (this file)
2. C1–C6 as `test(assistant): red — …` then `feat(assistant): green — …`, plus
   `refactor(assistant): …` if needed
3. `docs(architecture): list src/lib/assistant in the domain layer (#10)`
4. `docs(plan): record implementation outcome for #10`

## Out of scope

The Agent SDK call, the route handler that streams it, and any UI. They come in a later issue,
which imports `parseAssistantOutput` and `assistantOutputSchema`.

## Outcome (after Implement)

All six cycles landed in the planned order (AC1, AC3 + AC7, AC2, AC4, AC5, AC6), plus one refactor.
Each red result below is `output.test.ts` run at that commit on Node 24. Each green result also
includes the full suite.

| Commit    | Step         | Result                                                                                                |
| --------- | ------------ | ----------------------------------------------------------------------------------------------------- |
| `281c817` | plan         | 4 `[decision]` items settled at the checkpoint (all (a), by Zichen Tian)                              |
| `1634f42` | C1 🔴 AC1    | suite fails: `Cannot find module './output'`                                                          |
| `eb47436` | C1 🟢        | 3/3, suite 124/124                                                                                    |
| `c4744a5` | C2 🔴 AC3+7  | 19 failed (`SyntaxError` / `ZodError` thrown instead of a failure result), 3 passed                   |
| `aa07c80` | C2 🟢        | 22/22, suite 143/143                                                                                  |
| `7f5d305` | C3 🔴 AC2    | 7 failed (`expected { ok: false, error: 'INVALID_JSON' } to deeply equal { ok: true, … }`), 27 passed |
| `20bb581` | C3 🟢        | 34/34, suite 155/155                                                                                  |
| `c18952a` | C3 guard     | 35/35; fails (1) with the `endsWith` check removed (see below)                                        |
| `b579a96` | C4 🔴 AC4    | 6 failed (out-of-range / fractional scores came back `ok: true`), 41 passed                           |
| `085f4b5` | C4 🟢        | 47/47, suite 168/168                                                                                  |
| `8fbbe35` | C5 🔴 AC5    | 21 failed (limits not enforced, values untrimmed), 58 passed                                          |
| `48297a1` | C5 🟢        | 79/79, suite 200/200                                                                                  |
| `b7dd167` | C6 🔴 AC6    | 19 failed (control characters kept; length checked before removal), 81 passed                         |
| `c7bd9f9` | C6 🟢        | 100/100, suite 221/221                                                                                |
| `c48124f` | R            | 100/100: `cleanText(maxLength)` replaces the repeated `overwrite → trim → min → max` chain            |
| `a808c7a` | architecture | `src/lib/assistant/` added to the domain row of the layer table                                       |

### Mutation checks

Each check broke the code that had just turned green, ran the file, then reverted. `git diff` was
checked clean before every green commit.

| Cycle | Mutation                                                             | Failed |
| ----- | -------------------------------------------------------------------- | ------ |
| C1    | `z.object` → `z.looseObject` (keeps unknown keys)                    | 1      |
| C2    | `SyntaxError` text added to the `INVALID_JSON` result (AC7)          | 9      |
| C2    | paths joined with `/` and no `"(root)"` label (AC3)                  | 6      |
| C3    | `json` info string not stripped                                      | 6      |
| C3    | `endsWith(```)` check removed                                        | **0**  |
| C3    | same, after the guard commit `c18952a`                               | 1      |
| C4    | `max(101)`                                                           | 1      |
| C4    | `z.number()` instead of `z.int()`                                    | 1      |
| C5    | list item `.min(1).max(200).trim()` (trim after the checks)          | 6      |
| C5    | `prepChecklist` `min(2)`                                             | 1      |
| C6    | `/\p{Cc}/gu` (no `\n`/`\t` exception)                                | 2      |
| C6    | blurb `overwrite(strip)` moved after `max(600)` (breaks decision 2a) | 3      |

### What differed from the plan

- **The C2 red failed on thrown errors, not assertions.** The plan predicted this. C1's minimum green
  called `JSON.parse` and `schema.parse` without catching anything. The red is still informative:
  the bare-word case threw `"CANARY-7f3a9c" is not valid JSON`, which is the leak AC7 forbids.
- **One mutation survived.** Removing the `endsWith` check in `unfence()` broke nothing: the
  "unclosed fence" guard still failed `JSON.parse` because slicing three characters off its end left
  invalid JSON. A closing fence one backtick short (` ```json … `` `) is different: that slice turns
  it into valid JSON. Commit `c18952a` adds this case as a guard. It passes against the green code
  and fails without the check. It is a separate test-only commit, so the green commit before it
  stays as it was.
- **Fence unwrapping uses string checks, not a regex.** The obvious pattern
  `/^```(?:json)?\s*([\s\S]*?)\s*```$/` can backtrack quadratically on long whitespace runs in
  untrusted input (reasoned from the overlapping `[\s\S]*?` and `\s*`, not benchmarked).
- **Control-character regex:** `/(?![\n\t])\p{Cc}/gu` avoids literal control-character ranges, so it
  also stays clear of ESLint's `no-control-regex`.

### Decisions and open questions

All four `[decision]` items were settled before any test was written: 1a, 2a, 3a and 4a. None is
`UNRESOLVED`. Decision 4a leaves Unicode format characters (bidi overrides, zero-width) in place. A
guard test pins this, and a follow-up issue can change it.

### Final state

Lint, typecheck and `format:check` are clean. Tests: 221/221 (100 in `output.test.ts`). Coverage
from `npx vitest run --coverage`: 100% statements, branches, functions and lines on all of
`src/lib/**`. That includes `output.ts`, so the DoD's 100% line-coverage requirement is met.
