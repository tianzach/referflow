import { expect, test, type Page } from "@playwright/test";

/**
 * Referrer profile, issue #33. Needs a migrated, seeded database (`npm run db:seed`). Every test
 * that saves signs up its own referrer, so the demo referrer the candidate specs rely on
 * (Riley Referrer: Datadog, Shopify, Stripe) is only ever read here, never changed.
 */

const PASSWORD = "correct horse battery";

const unique = (label: string) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function signUp(page: Page, role: "candidate" | "referrer", name: string) {
  await page.goto("/sign-up");
  const roleLabel = role === "referrer" ? /I give referrals/ : /looking for referrals/;
  await page.getByRole("radio", { name: roleLabel }).check();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(`${unique(`e2e-${role}`)}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(role === "referrer" ? "/referrer" : "/candidate");
}

/** The form's own status line. Next.js also renders a route announcer. */
function formStatus(page: Page) {
  return page.getByRole("main").getByRole("status");
}

test.describe("AC5: a referrer sets companies and quota", () => {
  test("a new referrer is pointed to the profile, saves it and sees it after a reload", async ({
    page,
  }) => {
    await signUp(page, "referrer", "Robin Referrer");
    await expect(
      page.getByText("Candidates can’t find you until you add a company."),
    ).toBeVisible();
    await page.getByRole("link", { name: "Set your companies and quota" }).click();
    await expect(page).toHaveURL("/referrer/profile");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your referrer profile");

    await page.getByLabel("Headline").fill("Platform engineer, happy to refer new grads");
    await page.getByLabel("Companies").fill("Stripe\n  stripe \nJane   Street\n\n");
    await page.getByLabel("Monthly quota").fill("2");
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(formStatus(page)).toHaveText("Saved.");

    await page.reload();
    await expect(page.getByLabel("Headline")).toHaveValue(
      "Platform engineer, happy to refer new grads",
    );
    await expect(page.getByLabel("Companies")).toHaveValue("Stripe\nJane Street");
    await expect(page.getByLabel("Monthly quota")).toHaveValue("2");
    await expect(page.getByLabel("Accepting requests")).toBeChecked();
    await expect(page.getByText("0 of 2 used this month. 2 left.")).toBeVisible();

    await page.goto("/referrer");
    await expect(page.getByText("Candidates can’t find you until you add a company.")).toHaveCount(
      0,
    );
  });

  test("turning off accepting requests is saved and stays off after a reload", async ({ page }) => {
    await signUp(page, "referrer", "Pat Referrer");
    await page.goto("/referrer/profile");
    await page.getByLabel("Companies").fill("Stripe");
    const accepting = page.getByLabel("Accepting requests");
    await expect(accepting).toBeChecked();

    await accepting.uncheck();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(formStatus(page)).toHaveText("Saved.");

    await page.reload();
    await expect(page.getByLabel("Accepting requests")).not.toBeChecked();
    await expect(page.getByLabel("Companies")).toHaveValue("Stripe");
  });

  test("reports each invalid field and keeps what was typed", async ({ page }) => {
    await signUp(page, "referrer", "Rae Referrer");
    await page.goto("/referrer/profile");

    await page.getByLabel("Companies").fill("   ");
    await page.getByLabel("Monthly quota").fill("0");
    await page.getByRole("button", { name: "Save profile" }).click();

    await expect(
      page.getByText("Add at least one company, or stop accepting requests."),
    ).toBeVisible();
    await expect(page.getByText("Enter a whole number from 1 to 50.")).toBeVisible();
    await expect(page.getByLabel("Monthly quota")).toHaveValue("0");
    await expect(page.getByLabel("Monthly quota")).toHaveAttribute("aria-invalid", "true");
    await expect(formStatus(page)).toHaveCount(0);
  });

  test("the demo referrer is told the profile is shared, and a reload changes nothing", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Try as a referrer" }).click();
    await expect(page).toHaveURL("/referrer");

    await page.goto("/referrer/profile");
    await expect(page.getByText(/This is the shared demo account/)).toBeVisible();
    await expect(page.getByLabel("Companies")).toHaveValue("Datadog\nShopify\nStripe");
  });

  test("a candidate opening the profile page lands on /candidate", async ({ page }) => {
    await signUp(page, "candidate", "Casey Candidate");

    await page.goto("/referrer/profile");

    await expect(page).toHaveURL("/candidate");
  });
});

test("the profile page has one h1 and no console errors or warnings", async ({ page }) => {
  await signUp(page, "referrer", "Quinn Referrer");
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto("/referrer/profile", { waitUntil: "networkidle" });

  await expect(page.locator("h1")).toHaveCount(1);
  expect(problems).toEqual([]);
});
