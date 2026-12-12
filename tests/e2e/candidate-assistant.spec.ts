import { expect, test } from "@playwright/test";

/**
 * AI referral assistant, issue #50. CI and production run without an Anthropic key, so this checks
 * what everyone there sees: the panel says the assistant is off and offers nothing to run. The
 * agent itself is covered by tests/integration/assistant.test.ts with a fake runner.
 */

const unique = (label: string) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

test.describe("AC3: without a key the assistant is off", () => {
  test("a candidate sees that the assistant is off, with nothing to run", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByRole("radio", { name: /looking for referrals/ }).check();
    await page.getByLabel("Name", { exact: true }).fill("Assistant Candidate");
    await page.getByLabel("Email", { exact: true }).fill(`${unique("e2e-assist")}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("correct horse battery");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL("/candidate");

    await page.goto("/candidate/requests/new");

    const main = page.getByRole("main");
    await expect(main.getByRole("heading", { name: "AI referral assistant" })).toBeVisible();
    await expect(main.getByText("The AI assistant isn’t turned on for this site.")).toBeVisible();
    await expect(main.getByRole("button", { name: /analyze/i })).toHaveCount(0);
    await expect(main.getByRole("button", { name: "Send request" })).toBeVisible();
  });
});
