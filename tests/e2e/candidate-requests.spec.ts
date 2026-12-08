import { expect, test, type Page } from "@playwright/test";

/**
 * Candidate requests, issue #28. Needs a migrated, seeded database (`npm run db:seed`): requests
 * go to the demo referrer (Riley Referrer: Datadog, Shopify, Stripe). Every test signs up its
 * own candidate, so lists start empty and tests can run in parallel.
 */

const PASSWORD = "correct horse battery";
const JOB_DESCRIPTION =
  "Build and operate the payment APIs that millions of businesses rely on. You will work with " +
  "product teams on reliability, latency and developer experience.";

const unique = (label: string) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

async function signUpCandidate(page: Page, name: string) {
  await page.goto("/sign-up");
  await page.getByRole("radio", { name: /looking for referrals/ }).check();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(`${unique("e2e-cand")}@example.com`);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL("/candidate");
}

async function signOut(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
}

type RequestFields = {
  company?: string;
  roleTitle: string;
  jobDescription?: string;
  jobUrl?: string;
  resumeUrl?: string;
};

/** Fill the new-request form for the demo referrer. */
async function fillRequest(page: Page, fields: RequestFields) {
  const referrer = page.getByLabel("Referrer", { exact: true });
  const riley = await referrer
    .locator("option", { hasText: "Riley Referrer" })
    .getAttribute("value");
  await referrer.selectOption(riley ?? "");
  await page.getByLabel("Company", { exact: true }).selectOption(fields.company ?? "Stripe");
  await page.getByLabel("Role title").fill(fields.roleTitle);
  await page.getByLabel("Job description").fill(fields.jobDescription ?? JOB_DESCRIPTION);
  await page.getByLabel("Job posting link").fill(fields.jobUrl ?? "https://stripe.com/jobs/123");
  await page.getByLabel("Resume link").fill(fields.resumeUrl ?? "https://example.com/resume.pdf");
}

/** Submit a valid request and wait for its page. Returns the page URL. */
async function createRequest(page: Page, roleTitle: string): Promise<string> {
  await page.goto("/candidate/requests/new");
  await fillRequest(page, { roleTitle });
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/\/candidate\/requests\/(?!new)[\w-]+$/);
  return page.url();
}

/** The form's own alert. Next.js also renders a route announcer with role="alert". */
const formAlert = (page: Page) => page.getByRole("main").getByRole("alert");
const statusBadge = (page: Page, status: string) =>
  page.getByRole("article").getByText(status, { exact: true });

test.describe("AC1: submit a request", () => {
  test("a candidate sends a request and lands on its page, then finds it in their list", async ({
    page,
  }) => {
    await signUpCandidate(page, "Sam Submitter");
    const roleTitle = unique("Software Engineer");

    await page.getByRole("link", { name: "Create your first request" }).click();
    await expect(page).toHaveURL("/candidate/requests/new");
    await fillRequest(page, { roleTitle, company: "Stripe" });
    await page.getByLabel(/Note to the referrer/).fill("We met at the <b>career fair</b>.");
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page).toHaveURL(/\/candidate\/requests\/(?!new)[\w-]+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(roleTitle);
    await expect(page.getByRole("article")).toContainText("Stripe · Referrer: Riley Referrer");
    await expect(statusBadge(page, "Pending")).toBeVisible();
    await expect(page.getByRole("article")).toContainText("You submitted the request");
    // User text is rendered as text, not HTML.
    await expect(page.getByRole("article")).toContainText("We met at the <b>career fair</b>.");

    await page.getByRole("link", { name: "← My requests" }).click();
    const list = page.getByRole("list", { name: "Your requests" });
    await expect(list.getByRole("listitem")).toHaveCount(1);
    await expect(list).toContainText(`${roleTitle} · Stripe`);
    await expect(list).toContainText("Pending");
  });
});

test.describe("AC2: refused submissions", () => {
  test("invalid fields get their own message and the other values are kept", async ({ page }) => {
    await signUpCandidate(page, "Ivy Invalid");
    const roleTitle = unique("Data Engineer");

    await page.goto("/candidate/requests/new");
    await fillRequest(page, {
      roleTitle,
      jobDescription: "Too short.",
      jobUrl: "http://stripe.com/jobs/123",
      resumeUrl: "",
    });
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(page.getByLabel("Job description")).toHaveAccessibleDescription(
      /50 to 20,000 characters/,
    );
    await expect(page.getByLabel("Job posting link")).toHaveAccessibleDescription(/https:\/\//);
    await expect(page.getByLabel("Resume link")).toHaveAccessibleDescription(
      /must start with https/,
    );
    await expect(page.getByLabel("Role title")).toHaveValue(roleTitle);
    await expect(page.getByLabel("Company", { exact: true })).toHaveValue("Stripe");
    await expect(page).toHaveURL("/candidate/requests/new");
  });

  test("a second open request for the same role is refused, whatever the case", async ({
    page,
  }) => {
    await signUpCandidate(page, "Dana Duplicate");
    const roleTitle = unique("Backend Engineer");
    await createRequest(page, roleTitle);

    await page.goto("/candidate/requests/new");
    await fillRequest(page, { roleTitle: `  ${roleTitle.toUpperCase()} ` });
    await page.getByRole("button", { name: "Send request" }).click();

    await expect(formAlert(page)).toContainText("already have an open request");
    await expect(page.getByLabel("Role title")).toHaveValue(`  ${roleTitle.toUpperCase()} `);
    await page.goto("/candidate");
    await expect(
      page.getByRole("list", { name: "Your requests" }).getByRole("listitem"),
    ).toHaveCount(1);
  });

  // What each tab shows when both send the same request. The race itself (the advisory lock)
  // is proven in tests/integration/submit-request.test.ts: two browser clicks never overlap
  // closely enough, and this test still passed with the lock removed.
  test("two tabs sending the same request: one lands on it, the other is told it's a duplicate", async ({
    page,
    context,
  }) => {
    await signUpCandidate(page, "Rae Racer");
    const roleTitle = unique("Platform Engineer");
    const second = await context.newPage();
    for (const tab of [page, second]) {
      await tab.goto("/candidate/requests/new");
      await fillRequest(tab, { roleTitle });
    }

    await Promise.all(
      [page, second].map((tab) => tab.getByRole("button", { name: "Send request" }).click()),
    );

    // One tab lands on the new request, the other is told it's a duplicate.
    const outcomes = await Promise.all(
      [page, second].map((tab) =>
        Promise.race([
          tab.waitForURL(/\/candidate\/requests\/(?!new)[\w-]+$/).then(() => "created"),
          formAlert(tab)
            .filter({ hasText: "already have an open request" })
            .waitFor()
            .then(() => "duplicate"),
        ]),
      ),
    );
    expect(outcomes.sort()).toEqual(["created", "duplicate"]);
    await page.goto("/candidate");
    await expect(
      page.getByRole("list", { name: "Your requests" }).getByRole("listitem"),
    ).toHaveCount(1);
  });

  test("a referrer is sent to their own home instead of the request form", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Try as a referrer" }).click();
    await expect(page).toHaveURL("/referrer");

    await page.goto("/candidate/requests/new");
    await expect(page).toHaveURL("/referrer");
  });
});

test.describe("AC3: my requests", () => {
  test("lists the candidate's requests newest first, with referrer and last update", async ({
    page,
  }) => {
    await signUpCandidate(page, "Nell Newest");
    const older = unique("Older Role");
    const newer = unique("Newer Role");
    await createRequest(page, older);
    await createRequest(page, newer);

    await page.goto("/candidate");
    const rows = page.getByRole("list", { name: "Your requests" }).getByRole("listitem");
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText(`${newer} · Stripe`);
    await expect(rows.nth(1)).toContainText(`${older} · Stripe`);
    await expect(rows.nth(0)).toContainText(
      /Referrer: Riley Referrer · Updated \w{3} \d{1,2}, \d{4}/,
    );
  });
});

test.describe("AC4: other candidates' requests are not found", () => {
  test("another candidate sees neither the request in their list nor its page", async ({
    page,
  }) => {
    await signUpCandidate(page, "Olive Owner");
    const requestUrl = await createRequest(page, unique("Product Engineer"));
    await signOut(page);

    await signUpCandidate(page, "Nico Nosy");
    await expect(page.getByRole("main")).toContainText("You have no requests yet.");

    await page.goto(requestUrl);
    await expect(page.getByRole("heading", { name: "Request not found" })).toBeVisible();
    await expect(page.getByRole("main")).not.toContainText("Product Engineer");

    // An id that doesn't exist looks exactly the same.
    await page.goto("/candidate/requests/does-not-exist");
    await expect(page.getByRole("heading", { name: "Request not found" })).toBeVisible();
  });
});

test.describe("AC5: withdraw", () => {
  test("the owner withdraws a pending request, and can then ask for the same role again", async ({
    page,
  }) => {
    await signUpCandidate(page, "Wren Withdraw");
    const roleTitle = unique("Site Reliability Engineer");
    await createRequest(page, roleTitle);

    await page.getByRole("button", { name: "Withdraw this request" }).click();
    await page.getByRole("button", { name: "Keep it" }).click();
    await expect(statusBadge(page, "Pending")).toBeVisible();

    await page.getByRole("button", { name: "Withdraw this request" }).click();
    await page.getByRole("button", { name: "Yes, withdraw" }).click();

    await expect(statusBadge(page, "Closed")).toBeVisible();
    await expect(page.getByRole("article")).toContainText(
      "You withdrew the request (Pending → Closed)",
    );
    await expect(page.getByRole("article")).toContainText("Withdrawn by the candidate");
    await expect(page.getByRole("button", { name: "Withdraw this request" })).toHaveCount(0);

    // A closed request no longer blocks a new one for the same role.
    await createRequest(page, roleTitle);
    await expect(statusBadge(page, "Pending")).toBeVisible();
  });
});
