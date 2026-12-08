import { expect, test, type Page } from "@playwright/test";

/**
 * Accounts and route protection, issue #26. Needs a migrated, seeded database (`npm run db:seed`)
 * and the server env from .env.example. Every test signs up its own user, so tests can run in
 * parallel and retry without sharing rate-limit state.
 */

const PASSWORD = "correct horse battery";
const DEMO_REFERRER_EMAIL = "referrer.demo@example.com";

function uniqueEmail(label: string): string {
  return `e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`;
}

type NewAccount = { name: string; email: string; role?: "candidate" | "referrer" };

async function signUp(page: Page, { name, email, role = "candidate" }: NewAccount) {
  await page.goto("/sign-up");
  const roleLabel = role === "referrer" ? /I give referrals/ : /looking for referrals/;
  await page.getByRole("radio", { name: roleLabel }).check();
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
}

/** Submit the sign-in form and wait until the server action has answered. */
async function submitSignIn(page: Page, email: string, password: string) {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await Promise.all([
    page.waitForResponse(
      (response) => response.request().method() === "POST" && response.url().includes("/sign-in"),
    ),
    page.getByRole("button", { name: "Sign in", exact: true }).click(),
  ]);
}

/** The form's own alert. Next.js also renders a route announcer with role="alert". */
function formAlert(page: Page) {
  return page.getByRole("main").getByRole("alert");
}

async function signOut(page: Page) {
  await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL("/");
}

test.describe("AC5: sign-up", () => {
  test("a new candidate signs up and lands on /candidate", async ({ page }) => {
    await signUp(page, { name: "Avery Applicant", email: uniqueEmail("signup") });

    await expect(page).toHaveURL("/candidate");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("My referral requests");
    await expect(page.getByRole("main")).toContainText("Welcome, Avery Applicant.");
  });

  test("a new referrer signs up and lands on /referrer", async ({ page }) => {
    await signUp(page, { name: "Remy Referrer", email: uniqueEmail("referrer"), role: "referrer" });

    await expect(page).toHaveURL("/referrer");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Review queue");
  });

  // Review of PR #27: failed sign-ins are logged for unknown emails too, and sign-up used to sign
  // in straight into that limit and crash after creating the account.
  test("an email with 5 failed sign-ins can still sign up", async ({ page }) => {
    const email = uniqueEmail("prelimited");
    await page.goto("/sign-in");
    for (let attempt = 1; attempt <= 5; attempt++) {
      await submitSignIn(page, email, `guess number ${attempt}`);
    }

    await signUp(page, { name: "Lena Late", email });
    await expect(page).toHaveURL("/candidate");
  });

  test("the demo accounts' addresses can't be registered", async ({ page }) => {
    await signUp(page, { name: "Not Riley", email: "Referrer.Demo@example.com" });

    await expect(page.getByLabel("Email", { exact: true })).toHaveAccessibleDescription(
      /demo account/,
    );
    await expect(page).toHaveURL("/sign-up");
  });

  test("reports each invalid field next to it", async ({ page }) => {
    await page.goto("/sign-up");
    await page.getByLabel("Email", { exact: true }).fill("not-an-email");
    await page.getByLabel("Password", { exact: true }).fill("short");
    await page.getByRole("button", { name: "Create account" }).click();

    await expect(page.getByLabel("Name", { exact: true })).toHaveAccessibleDescription(
      "Enter your name.",
    );
    await expect(page.getByLabel("Email", { exact: true })).toHaveAccessibleDescription(
      "Enter a valid email.",
    );
    await expect(page.getByLabel("Password", { exact: true })).toHaveAccessibleDescription(
      /Use at least 8 characters/,
    );
    await expect(page.getByLabel("Email", { exact: true })).toHaveValue("not-an-email");
    await expect(page).toHaveURL("/sign-up");
  });

  test("an email that is already registered gets a form error, not a second account", async ({
    page,
  }) => {
    const email = uniqueEmail("duplicate");
    await signUp(page, { name: "First Person", email });
    await expect(page).toHaveURL("/candidate");
    await signOut(page);

    await signUp(page, { name: "Second Person", email: email.toUpperCase() });
    await expect(page.getByLabel("Email", { exact: true })).toHaveAccessibleDescription(
      /already exists/,
    );
    await expect(page).toHaveURL("/sign-up");
  });
});

test.describe("AC6: session", () => {
  test("the header shows who is signed in, and signing out ends the session", async ({ page }) => {
    await signUp(page, { name: "Sam Session", email: uniqueEmail("session") });
    await expect(page.getByRole("banner")).toContainText("Signed in as Sam Session");

    await signOut(page);
    await page.goto("/candidate");
    await expect(page).toHaveURL("/sign-in?callbackUrl=%2Fcandidate");
  });

  // Regression: the Auth.js proxy wrapper re-issued the session cookie on every request, so a
  // router prefetch sent before sign-out and answered after it signed the user back in.
  test("a prefetch that answers after sign-out doesn't restore the session", async ({ page }) => {
    let prefetchHeld!: () => void;
    const held = new Promise<void>((resolve) => (prefetchHeld = resolve));
    let releasePrefetch!: () => void;
    const released = new Promise<void>((resolve) => (releasePrefetch = resolve));
    const fulfilled: Promise<void>[] = [];

    await signUp(page, { name: "Pat Prefetch", email: uniqueEmail("prefetch") });
    await expect(page).toHaveURL("/candidate");
    await page.route("**/*", async (route) => {
      if (!route.request().headers()["next-router-prefetch"]) return route.continue();
      // Sent now, with the session cookie; delivered to the page only after sign-out.
      const response = await route.fetch();
      prefetchHeld();
      fulfilled.push(released.then(() => route.fulfill({ response })));
    });
    // Navigating within the app makes the router prefetch the header links again.
    await page.goto("/candidate");
    await held;

    const signOutResponse = page.waitForResponse(
      (response) => response.request().method() === "POST",
    );
    await page.getByRole("banner").getByRole("button", { name: "Sign out" }).click();
    await signOutResponse;
    releasePrefetch();
    await Promise.all(fulfilled);
    await page.unrouteAll({ behavior: "wait" });

    await page.goto("/candidate");
    await expect(page).toHaveURL("/sign-in?callbackUrl=%2Fcandidate");
  });
});

test.describe("AC2: one message for every failed sign-in", () => {
  test("an unknown email and a wrong password look the same", async ({ page }) => {
    const email = uniqueEmail("enumeration");
    await signUp(page, { name: "Una Known", email });
    await signOut(page);

    await page.goto("/sign-in");
    await submitSignIn(page, email, "wrong password!");
    const wrongPassword = await formAlert(page).innerText();

    await submitSignIn(page, uniqueEmail("nobody"), "wrong password!");
    await expect(formAlert(page)).toHaveText(wrongPassword);
    expect(wrongPassword).toBe("Email or password is incorrect.");
  });
});

test.describe("AC3: sign-in rate limit", () => {
  test("after 5 failures the right password is refused too", async ({ page }) => {
    const email = uniqueEmail("ratelimit");
    await signUp(page, { name: "Rita Retry", email });
    await signOut(page);

    await page.goto("/sign-in");
    for (let attempt = 1; attempt <= 5; attempt++) {
      await submitSignIn(page, email, `wrong password ${attempt}`);
      await expect(formAlert(page)).toHaveText("Email or password is incorrect.");
    }
    await submitSignIn(page, email, PASSWORD);

    await expect(formAlert(page)).toHaveText(/Too many failed attempts/);
    await expect(page).toHaveURL("/sign-in");
  });
});

test.describe("AC4: route access", () => {
  test("a protected page sends a signed-out visitor to sign in, then back", async ({ page }) => {
    const email = uniqueEmail("callback");
    await signUp(page, { name: "Cal Back", email });
    await signOut(page);

    await page.goto("/candidate?tab=all");
    await expect(page).toHaveURL("/sign-in?callbackUrl=%2Fcandidate%3Ftab%3Dall");
    await submitSignIn(page, email, PASSWORD);

    await expect(page).toHaveURL("/candidate?tab=all");
  });

  test("an off-site callbackUrl is ignored", async ({ page }) => {
    const email = uniqueEmail("redirect");
    await signUp(page, { name: "Otto Redirect", email });
    await signOut(page);

    await page.goto("/sign-in?callbackUrl=%2F%2Fevil.example%2Fphish");
    await submitSignIn(page, email, PASSWORD);

    await expect(page).toHaveURL("/candidate");
  });

  test("a signed-in user is sent home from the auth pages", async ({ page }) => {
    await signUp(page, { name: "Hope Home", email: uniqueEmail("home") });
    await expect(page).toHaveURL("/candidate");

    for (const path of ["/sign-in", "/sign-up"]) {
      await page.goto(path);
      await expect(page).toHaveURL("/candidate");
    }
  });
});

test.describe("AC7: demo accounts", () => {
  test("the demo referrer reaches /referrer but not /candidate", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Try as a referrer" }).click();

    await expect(page).toHaveURL("/referrer");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Review queue");
    await expect(page.getByRole("banner")).toContainText("Riley Referrer");

    await page.goto("/candidate");
    await expect(page).toHaveURL("/referrer");
  });

  test("the demo candidate reaches /candidate", async ({ page }) => {
    await page.goto("/sign-in");
    await page.getByRole("button", { name: "Try as a candidate" }).click();

    await expect(page).toHaveURL("/candidate");
    await expect(page.getByRole("banner")).toContainText("Casey Candidate");
  });

  test("failed password guesses can't lock the demo account", async ({ page }) => {
    await page.goto("/sign-in");
    for (let attempt = 1; attempt <= 6; attempt++) {
      await submitSignIn(page, DEMO_REFERRER_EMAIL, `guess ${attempt}`);
    }
    await expect(formAlert(page)).toHaveText("Email or password is incorrect.");

    await page.getByRole("button", { name: "Try as a referrer" }).click();
    await expect(page).toHaveURL("/referrer");
  });

  test("the demo password never reaches the browser", async ({ page }) => {
    const password = process.env.DEMO_PASSWORD ?? "";
    test.skip(!password, "DEMO_PASSWORD is not set for the test run");

    const bodies: string[] = [];
    page.on("response", async (response) => {
      if (response.request().resourceType() !== "image") {
        bodies.push(await response.text().catch(() => ""));
      }
    });
    await page.goto("/sign-in", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Try as a referrer" }).click();
    await expect(page).toHaveURL("/referrer");
    await page.waitForLoadState("networkidle");

    expect(bodies.length).toBeGreaterThan(0);
    // Look for it as typed, URL-encoded and JSON-escaped.
    const forms = [password, encodeURIComponent(password), JSON.stringify(password).slice(1, -1)];
    for (const body of bodies) {
      for (const form of forms) expect(body).not.toContain(form);
    }
  });
});

test.describe("auth pages load cleanly", () => {
  for (const path of ["/sign-in", "/sign-up"]) {
    test(`${path} has one h1 and no console errors or warnings`, async ({ page }) => {
      const problems: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") {
          problems.push(`${message.type()}: ${message.text()}`);
        }
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

      await page.goto(path, { waitUntil: "networkidle" });

      await expect(page.locator("h1")).toHaveCount(1);
      expect(problems).toEqual([]);
    });
  }
});
