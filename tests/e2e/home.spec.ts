import { expect, test, type Page } from "@playwright/test";

/**
 * Landing page, issue #11. Each describe is one acceptance criterion; the checks mirror what was
 * verified by hand through Playwright MCP before this spec was written.
 */

const DESKTOP = { width: 1280, height: 720 };
const MOBILE = { width: 375, height: 812 };

async function linkHrefs(page: Page): Promise<string[]> {
  return page.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href") ?? ""));
}

test.describe("AC1: shows ReferFlow, a one-sentence value proposition and how it works for both roles", () => {
  test("renders the product name, value proposition and a how-it-works section per role", async ({
    page,
  }) => {
    await page.goto("/");

    await expect(page.getByRole("banner")).toContainText("ReferFlow");

    const valueProp = page.getByText(/^ReferFlow gives candidates/);
    await expect(valueProp).toBeVisible();
    const sentences = (await valueProp.innerText()).trim().split(/(?<=[.!?])\s+/);
    expect(sentences).toHaveLength(1);

    await expect(page.getByRole("heading", { level: 2, name: "How it works" })).toBeVisible();
    for (const name of ["For candidates", "For referrers"]) {
      const section = page.getByRole("region", { name, exact: true });
      await expect(section).toBeVisible();
      await expect(section.getByRole("listitem")).toHaveCount(3);
    }
  });

  test("keeps no create-next-app or Vercel template content or links", async ({ page }) => {
    await page.goto("/");

    await expect(page.locator("body")).not.toContainText(
      /create next app|to get started, edit|deploy now|templates|learning center/i,
    );
    await expect(page.locator('img[src*="next.svg"], img[src*="vercel.svg"]')).toHaveCount(0);
    for (const href of await linkHrefs(page)) {
      expect(href).not.toMatch(/vercel\.com|nextjs\.org|create-next-app/);
    }
  });
});

test.describe("AC2: page metadata", () => {
  test("has the title ReferFlow and a real description", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveTitle("ReferFlow");
    const description = page.locator('meta[name="description"]');
    await expect(description).toHaveCount(1);
    const content = (await description.getAttribute("content")) ?? "";
    expect(content).toMatch(/referral/i);
    expect(content).not.toMatch(/create next app/i);
    expect(content.length).toBeGreaterThan(50);
  });
});

test.describe("AC3: accessible structure", () => {
  test("has exactly one h1", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });

  test("has header, main and footer landmarks", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("banner")).toHaveCount(1);
    await expect(page.getByRole("main")).toHaveCount(1);
    await expect(page.getByRole("contentinfo")).toHaveCount(1);
  });

  test("gives every link and button an accessible name", async ({ page }) => {
    await page.goto("/");
    const controls = await page.getByRole("link").or(page.getByRole("button")).all();
    expect(controls.length).toBeGreaterThan(0);
    for (const control of controls) {
      await expect(control).toHaveAccessibleName(/\S/);
    }
  });
});

test.describe("AC4: no horizontal scrolling at 375 px", () => {
  test.use({ viewport: MOBILE });

  test("content is no wider than the viewport", async ({ page }) => {
    await page.goto("/");
    // Measure after the web font swaps in, since it changes text widths.
    const { scrollWidth, clientWidth } = await page.evaluate(async () => {
      await document.fonts.ready;
      const root = document.documentElement;
      return { scrollWidth: root.scrollWidth, clientWidth: root.clientWidth };
    });
    expect(scrollWidth).toBeLessThanOrEqual(MOBILE.width);
    // clientWidth excludes a classic scrollbar, if the browser draws one.
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

test.describe("AC5: no console errors or warnings on load", () => {
  for (const [label, viewport] of [
    ["desktop", DESKTOP],
    ["mobile", MOBILE],
  ] as const) {
    test(`loads cleanly on ${label}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      const problems: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error" || message.type() === "warning") {
          problems.push(`${message.type()}: ${message.text()}`);
        }
      });
      page.on("pageerror", (error) => problems.push(`pageerror: ${error.message}`));

      await page.goto("/", { waitUntil: "networkidle" });

      expect(problems).toEqual([]);
    });
  }
});

test.describe("AC6: no dead links; calls to action point to in-page sections", () => {
  // Issue #26 added links to the sign-in and sign-up pages, so a link is either an in-page anchor
  // whose target exists or a same-site page that loads. Off-site links are still not allowed.
  test("every link targets an in-page section that exists or a page that loads", async ({
    page,
  }) => {
    await page.goto("/");
    const hrefs = await linkHrefs(page);
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) {
      if (href.startsWith("#")) {
        expect(href, `link "${href}" should be an in-page anchor`).toMatch(/^#[\w-]+$/);
        await expect(page.locator(href), `target of "${href}"`).toHaveCount(1);
      } else {
        expect(href, `link "${href}" should be a same-site path`).toMatch(/^\/[\w/-]*$/);
        // No redirects: a link to a protected page would otherwise "load" as the sign-in page.
        const response = await page.request.get(href, { maxRedirects: 0 });
        expect(response.status(), `GET ${href}`).toBe(200);
      }
    }
  });

  const CALLS_TO_ACTION = [
    { landmark: "banner", name: "Candidates", target: "candidates" },
    { landmark: "banner", name: "Referrers", target: "referrers" },
    { landmark: "main", name: "I’m looking for a referral", target: "candidates" },
    { landmark: "main", name: "I give referrals", target: "referrers" },
  ] as const;

  for (const [label, viewport] of [
    ["desktop", DESKTOP],
    ["mobile", MOBILE],
  ] as const) {
    test.describe(label, () => {
      test.use({ viewport, reducedMotion: "reduce" });

      for (const cta of CALLS_TO_ACTION) {
        test(`"${cta.name}" scrolls to #${cta.target}, below the sticky header`, async ({
          page,
        }) => {
          await page.goto("/");
          await page
            .getByRole(cta.landmark)
            .getByRole("link", { name: cta.name, exact: true })
            .click();

          await expect(page).toHaveURL(new RegExp(`#${cta.target}$`));
          const heading = page.locator(`#${cta.target}`).getByRole("heading", { level: 3 });
          await expect(heading).toBeInViewport();

          const header = await page.getByRole("banner").boundingBox();
          const headingBox = await heading.boundingBox();
          if (!header || !headingBox) throw new Error("header or heading has no layout box");
          expect(headingBox.y).toBeGreaterThanOrEqual(header.y + header.height);
        });
      }
    });
  }
});
