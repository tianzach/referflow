import { expect, test, type Page } from "@playwright/test";

/**
 * Referrer pipeline actions, issue #35. Needs a migrated, seeded database (`npm run db:seed`).
 * Every test signs up its own referrer and candidate, so it never touches the shared demo
 * referrer's quota or requests.
 */

const PASSWORD = "correct horse battery";
const JOB_DESCRIPTION =
  "Build and operate the payment APIs that millions of businesses rely on. You will work with " +
  "product teams on reliability, latency and developer experience.";

const unique = (label: string) =>
  `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

type Account = { name: string; email: string };

async function signUp(page: Page, role: "candidate" | "referrer", name: string): Promise<Account> {
  const email = `${unique(`e2e-${role}`)}@example.com`;
  await page.goto("/sign-up");
  const roleLabel = role === "referrer" ? /I give referrals/ : /looking for referrals/;
  await page.getByRole("radio", { name: roleLabel }).check();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(role === "referrer" ? "/referrer" : "/candidate");
  return { name, email };
}

async function signIn(page: Page, account: Account, home: "/referrer" | "/candidate") {
  await page.goto("/sign-in");
  await page.getByLabel("Email", { exact: true }).fill(account.email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(home);
}

async function signOut(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
}

/** A new referrer with one company and the given quota. */
async function newReferrer(page: Page, monthlyQuota = 3) {
  const account = await signUp(page, "referrer", unique("Rowan Referrer"));
  const company = unique("Acme");
  await page.goto("/referrer/profile");
  await page.getByLabel("Companies").fill(company);
  await page.getByLabel("Monthly quota").fill(String(monthlyQuota));
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved.");
  await signOut(page);
  return { ...account, company };
}

/** As a new candidate, send `referrer` a request. Returns the candidate and the request id. */
async function newRequest(page: Page, referrer: Account & { company: string }) {
  const candidate = await signUp(page, "candidate", unique("Cam Candidate"));
  await page.goto("/candidate/requests/new");
  const picker = page.getByLabel("Referrer", { exact: true });
  const value = await picker.locator("option", { hasText: referrer.name }).getAttribute("value");
  await picker.selectOption(value ?? "");
  await page.getByLabel("Company", { exact: true }).selectOption(referrer.company);
  await page.getByLabel("Role title").fill(unique("Backend Engineer"));
  await page.getByLabel("Job description").fill(JOB_DESCRIPTION);
  await page.getByLabel("Job posting link").fill("https://example.com/jobs/1");
  await page.getByLabel("Resume link").fill("https://example.com/resume.pdf");
  await page.getByRole("button", { name: "Send request" }).click();
  await expect(page).toHaveURL(/\/candidate\/requests\/(?!new)[\w-]+$/);
  const id = new URL(page.url()).pathname.split("/").pop() ?? "";
  await signOut(page);
  return { candidate, id };
}

function moveSection(page: Page) {
  return page.getByRole("region", { name: "Move the request" });
}

test.describe("AC6: a referrer moves a request through the pipeline", () => {
  test("from pending to offer, with only the allowed buttons, and the candidate sees each step", async ({
    page,
  }) => {
    const referrer = await newReferrer(page);
    const { candidate, id } = await newRequest(page, referrer);
    await signIn(page, referrer, "/referrer");
    await page.goto(`/referrer/requests/${id}`);
    const moves = moveSection(page);

    await expect(moves.getByRole("button")).toHaveText(["Approve", "Decline"]);
    await moves.getByRole("button", { name: "Approve" }).click();
    await expect(moves.getByRole("button")).toHaveText(["Mark as referred", "Close"]);
    await moves.getByRole("button", { name: "Mark as referred" }).click();
    await expect(moves.getByRole("button")).toHaveText(["Mark as interviewing", "Close"]);
    await moves.getByRole("button", { name: "Mark as interviewing" }).click();
    await expect(moves.getByRole("button")).toHaveText(["Mark as offer", "Close"]);
    await moves.getByRole("button", { name: "Mark as offer" }).click();
    await expect(moves.getByRole("button")).toHaveCount(0);
    await expect(moves).toContainText("This request is finished");

    await signOut(page);
    await signIn(page, candidate, "/candidate");
    await page.goto(`/candidate/requests/${id}`);
    // AC6: each step shows the referrer as the actor.
    const timeline = page.getByRole("region", { name: "Timeline" });
    for (const step of [
      "Pending → Approved",
      "Approved → Referred",
      "Referred → Interviewing",
      "Interviewing → Offer",
    ]) {
      await expect(timeline).toContainText(`${step}, by ${referrer.name}`);
    }
  });

  test("declining needs a reason, which the candidate then sees", async ({ page }) => {
    const referrer = await newReferrer(page);
    const { candidate, id } = await newRequest(page, referrer);
    await signIn(page, referrer, "/referrer");
    await page.goto(`/referrer/requests/${id}`);
    const moves = moveSection(page);
    await expect(moves).toContainText("The candidate sees this reason");

    await moves.getByRole("button", { name: "Decline" }).click();
    await expect(moves).toContainText("Tell the candidate why you're declining.");
    await expect(moves.getByRole("button")).toHaveText(["Approve", "Decline"]);

    await moves.getByLabel("Reason").fill("We aren't hiring new grads this quarter.");
    await moves.getByRole("button", { name: "Decline" }).click();
    await expect(moves.getByRole("button")).toHaveCount(0);

    await signOut(page);
    await signIn(page, candidate, "/candidate");
    await page.goto(`/candidate/requests/${id}`);
    await expect(page.getByRole("main").locator("p", { hasText: "Declined:" })).toContainText(
      "We aren't hiring new grads this quarter.",
    );
    await expect(page.getByRole("region", { name: "Timeline" })).toContainText(
      `Pending → Declined, by ${referrer.name}`,
    );
  });

  test("approving past the monthly quota is refused with a message", async ({ page }) => {
    const referrer = await newReferrer(page, 1);
    const first = await newRequest(page, referrer);
    const second = await newRequest(page, referrer);
    await signIn(page, referrer, "/referrer");

    await page.goto(`/referrer/requests/${first.id}`);
    await moveSection(page).getByRole("button", { name: "Approve" }).click();
    await expect(moveSection(page).getByRole("button")).toHaveText(["Mark as referred", "Close"]);

    await page.goto(`/referrer/requests/${second.id}`);
    await moveSection(page).getByRole("button", { name: "Approve" }).click();
    await expect(moveSection(page)).toContainText("You've used this month's quota.");
    await expect(moveSection(page).getByRole("button")).toHaveText(["Approve", "Decline"]);
  });
});
