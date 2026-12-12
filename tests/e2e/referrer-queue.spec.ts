import { expect, test, type Page } from "@playwright/test";

/**
 * Referrer review queue, issue #34. Needs a migrated, seeded database (`npm run db:seed`).
 * Requests go to the demo referrer (Riley Referrer: Datadog, Shopify, Stripe), each from its own
 * new candidate with a unique role, so rows are found by role and tests can run in parallel with
 * the candidate specs. Nothing here changes a request's status.
 */

const PASSWORD = "correct horse battery";
const JOB_DESCRIPTION =
  "Build and operate the payment APIs that millions of businesses rely on. You will work with " +
  "product teams on reliability, latency and developer experience.";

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

async function signOut(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
}

async function signInAsDemoReferrer(page: Page) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: "Try as a referrer" }).click();
  await expect(page).toHaveURL("/referrer");
}

/** As a new candidate, send the demo referrer a request for `roleTitle`. Returns its id. */
async function sendRequestToDemoReferrer(page: Page, candidateName: string, roleTitle: string) {
  await signUp(page, "candidate", candidateName);
  await page.goto("/candidate/requests/new");
  const referrer = page.getByLabel("Referrer", { exact: true });
  const riley = await referrer
    .locator("option", { hasText: "Riley Referrer" })
    .getAttribute("value");
  await referrer.selectOption(riley ?? "");
  await page.getByLabel("Company", { exact: true }).selectOption("Stripe");
  await page.getByLabel("Role title").fill(roleTitle);
  await page.getByLabel("Job description").fill(JOB_DESCRIPTION);
  await page.getByLabel("Job posting link").fill("https://stripe.com/jobs/123");
  await page.getByLabel("Resume link").fill("https://example.com/resume.pdf");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/\/candidate\/requests\/(?!new)[\w-]+$/);
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  await signOut(page);
  return id;
}

function tab(page: Page, name: "Pending" | "In progress" | "Closed") {
  return page.getByRole("navigation", { name: "Queue tabs" }).getByRole("link", { name });
}

test.describe("AC5: the referrer works the queue", () => {
  test("a new request appears in the demo referrer's Pending tab and opens its page", async ({
    page,
  }) => {
    const candidateName = unique("Quinn Candidate");
    const roleTitle = unique("Platform Engineer");
    const id = await sendRequestToDemoReferrer(page, candidateName, roleTitle);

    await signInAsDemoReferrer(page);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Review queue");
    await expect(tab(page, "Pending")).toHaveAttribute("aria-current", "page");
    await expect(page.getByText(/ used this month/)).toBeVisible();

    await page.getByRole("link", { name: roleTitle }).click();

    await expect(page).toHaveURL(`/referrer/requests/${id}`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(roleTitle);
    // Cache Components keeps the queue page mounted but hidden after a client navigation, and
    // getByText would match its row too; getByRole only finds the visible main.
    await expect(page.getByRole("main").getByText(candidateName)).toBeVisible();
    const posting = page.getByRole("link", { name: "https://stripe.com/jobs/123" });
    await expect(posting).toHaveAttribute("target", "_blank");
    await expect(posting).toHaveAttribute("rel", /noopener/);
    await expect(posting).toHaveAttribute("rel", /noreferrer/);
    await expect(page.getByRole("list", { name: "Timeline" })).toContainText(
      "Submitted by the candidate",
    );
  });

  test("?tab= picks the tab, and anything else falls back to Pending", async ({ page }) => {
    await signInAsDemoReferrer(page);

    await tab(page, "Closed").click();
    await expect(page).toHaveURL("/referrer?tab=closed");
    await expect(tab(page, "Closed")).toHaveAttribute("aria-current", "page");

    await page.goto("/referrer?tab=everything");
    await expect(tab(page, "Pending")).toHaveAttribute("aria-current", "page");
  });

  test("another referrer opening the request gets the not-found page", async ({ page }) => {
    const id = await sendRequestToDemoReferrer(page, unique("Quinn"), unique("Data Engineer"));
    await signUp(page, "referrer", "Another Referrer");

    await page.goto(`/referrer/requests/${id}`);

    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Request not found");
  });

  test("a candidate opening the queue lands on /candidate", async ({ page }) => {
    await signUp(page, "candidate", "Casey Candidate");

    await page.goto("/referrer");

    await expect(page).toHaveURL("/candidate");
  });
});

test("the queue has one h1 and no console errors or warnings", async ({ page }) => {
  await signInAsDemoReferrer(page);
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" || message.type() === "warning") {
      problems.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

  await page.goto("/referrer?tab=active", { waitUntil: "networkidle" });

  await expect(page.locator("h1")).toHaveCount(1);
  expect(problems).toEqual([]);
});
