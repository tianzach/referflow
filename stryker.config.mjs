// Mutation testing for the pure domain and policy code (#30). `npm run test:mutation`.
// Stryker changes one thing at a time in src/lib (a `<` into `<=`, a condition into `true`, a
// string into ""), runs the unit tests that cover that line, and reports every change that no
// test notices ("survived"). Mark a mutant that no test could ever tell apart with
// `// Stryker disable next-line <mutator>: <reason>` and say why.

/** @type {import("@stryker-mutator/api/core").PartialStrykerOptions} */
const config = {
  testRunner: "vitest",
  // `forks`, Vitest's own default: the runner's default `threads` ignores `vi.stubEnv("TZ")`, so
  // quota.test.ts's "is really running in a non-UTC zone" check fails.
  vitest: { configFile: "vitest.config.ts", pool: "forks" },
  mutate: ["src/lib/**/*.ts", "!src/lib/**/*.test.ts", "!src/lib/db.ts"],
  reporters: ["clear-text", "progress", "html", "json"],
  htmlReporter: { fileName: "reports/mutation/index.html" },
  jsonReporter: { fileName: "reports/mutation/mutation.json" },
  // The first run scored 96.4% and src/lib now scores 100%. `break` fails the run below 95%.
  thresholds: { high: 98, low: 95, break: 95 },
};

export default config;
