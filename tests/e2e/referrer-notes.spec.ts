import { expect, test, type Page } from "@playwright/test";

/**
 * Private notes and interview feedback, issue #36. Needs a migrated, seeded database
 * (`npm run db:seed`). Every test signs up its own referrer and candidate, so it never touches
 * the shared demo accounts.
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

async function newReferrer(page: Page) {
  const account = await signUp(page, "referrer", unique("Rowan Referrer"));
  const company = unique("Acme");
  await page.goto("/referrer/profile");
  await page.getByLabel("Companies").fill(company);
  await page.getByLabel("Monthly quota").fill("3");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("main").getByRole("status")).toHaveText("Saved.");
  await signOut(page);
  return { ...account, company };
}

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

test.describe("AC5: private notes and interview feedback", () => {
  test("the candidate sees the round-1 feedback and never the private note", async ({ page }) => {
    const referrer = await newReferrer(page);
    const { candidate, id } = await newRequest(page, referrer);
    // A unique string to search the candidate's page for: a test marker, not a credential.
    const marker = unique("Weak on algorithms");
    await signIn(page, referrer, "/referrer");
    await page.goto(`/referrer/requests/${id}`);

    const notes = page.getByRole("region", { name: "Private notes" });
    await expect(notes).toContainText("Only you can see these");
    await notes.getByLabel("Note", { exact: true }).fill(marker);
    await notes.getByRole("button", { name: "Add note" }).click();
    await expect(notes.getByRole("list")).toContainText(marker);
    await expect(notes.getByLabel("Note", { exact: true })).toHaveValue("");

    const feedback = page.getByRole("region", { name: "Interview feedback" });
    await expect(feedback).toContainText("once you've referred the candidate");
    await expect(feedback.getByRole("button", { name: "Add feedback" })).toHaveCount(0);

    const moves = page.getByRole("region", { name: "Move the request" });
    await moves.getByRole("button", { name: "Approve" }).click();
    await expect(moves.getByRole("button")).toHaveText(["Mark as referred", "Close"]);
    await moves.getByRole("button", { name: "Mark as referred" }).click();
    await expect(moves.getByRole("button")).toHaveText(["Mark as interviewing", "Close"]);

    await feedback.getByLabel("Round", { exact: true }).fill("1");
    await feedback.getByLabel("Title", { exact: true }).fill("Phone screen");
    await feedback.getByLabel("Feedback", { exact: true }).fill("Clear answers on system design.");
    await feedback.getByRole("button", { name: "Add feedback" }).click();
    await expect(feedback.getByRole("list")).toContainText("Round 1: Phone screen");

    await signOut(page);
    await signIn(page, candidate, "/candidate");
    await page.goto(`/candidate/requests/${id}`);
    await expect(page.getByRole("region", { name: "Interview feedback" })).toContainText(
      "Round 1: Phone screen",
    );
    await expect(page.getByRole("main")).not.toContainText(marker);
    // The whole document too, inline RSC payload included, not just the rendered text.
    expect(await page.content()).not.toContain(marker);
  });

  test("a blank note is refused with a message", async ({ page }) => {
    const referrer = await newReferrer(page);
    const { id } = await newRequest(page, referrer);
    await signIn(page, referrer, "/referrer");
    await page.goto(`/referrer/requests/${id}`);
    const notes = page.getByRole("region", { name: "Private notes" });

    await notes.getByRole("button", { name: "Add note" }).click();

    await expect(notes).toContainText("Write the note first.");
    await expect(notes.getByRole("list")).toHaveCount(0);
  });
});
