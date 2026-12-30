import { expect, test, type Page } from "@playwright/test";

test.beforeEach(({ page }) => { page.on("pageerror", (e) => { throw e; }); });
async function enter(page: Page, who: "Manager" | "Recorder" | "Auditor") {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.locator(".demo").getByRole("button", { name: who }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}
const lastYear = new Date(Date.now() + 6 * 3_600_000).getUTCFullYear() - 1;

test("a missing invoice becomes a new version, and both stay in the book", async ({ page }) => {
  await enter(page, "Manager");
  await page.goto(`/entries?year=${lastYear}`);
  await page.locator(".entry-form select").first().selectOption({ label: "Diesel" });
  await page.getByLabel(/^Amount/).fill("১,০০০"); // Bangla digits are fine
  await page.getByLabel("Day", { exact: true }).fill(`${lastYear}-06-20`);
  await page.locator(".entry-form").getByLabel("Note").fill("Found in a drawer");
  await page.locator("input[type=file]").setInputFiles({ name: "invoice.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 a test") });
  await page.getByRole("button", { name: "Save" }).click();
  const row = page.getByRole("row", { name: /Found in a drawer/ });
  await expect(row).toContainText("1,000 l");
  await expect(row).toContainText("2.7");
  const paper = await page.request.get((await row.getByRole("link").getAttribute("href"))!);
  expect(paper.headers()["content-type"]).toBe("application/pdf");

  await page.goto("/reports");
  await expect(page.getByText("All seals are whole.")).toBeVisible();
  await page.locator(".card", { hasText: String(lastYear) }).first().getByRole("link", { name: "Figures as of today" }).click();
  await expect(page.getByText("Draft. These figures can still change.")).toBeVisible();
  await page.getByLabel("What has changed, and why?").fill("An invoice for diesel was missing");
  await page.getByRole("button", { name: /Give out a new version/ }).click();
  await page.waitForURL(/reports\/\d+$/);
  await expect(page.locator(".paper")).toContainText("Reason for the new version: An invoice for diesel was missing");
  await expect(page.locator(".card", { hasText: "What changed since version" })).toContainText("Diesel, Dye house");
  await expect(page.locator(".card", { hasText: "What changed since version" }).locator("li")).toHaveCount(1);
});

test("measures are held against the meter", async ({ page }) => {
  await enter(page, "Auditor");
  await page.goto("/measures");
  await expect(page.locator(".measures > li", { hasText: "Return condensate" })).toContainText("of the promise, seen over");
  await expect(page.locator(".measures > li", { hasText: "White paint" })).toContainText("no saving that could not be chance");
  await page.getByRole("link", { name: "Boiler house gas" }).click();
  await expect(page.getByText("for each piece or kilogram made")).toBeVisible();
  for (const path of ["/meters", "/bills", "/entries", "/factors", "/measures", "/targets", "/products"]) { await page.goto(path); await expect(page.locator("main").getByRole("button", { name: /^(Add|Save|Enter|New edition|Remove|Edit)/ }), path).toHaveCount(0); }
});

test("a dial that runs backwards is refused, and a good reading fills the gap", async ({ page }) => {
  await enter(page, "Recorder");
  const form = page.locator("li", { hasText: "Air conditioning" });
  await form.getByLabel("Reading, Air conditioning", { exact: true }).fill("5");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("alert")).toContainText("The dial would run backwards");
  const was = Number((await form.locator(".last b").textContent())!.replaceAll(",", ""));
  await form.getByLabel("Reading, Air conditioning", { exact: true }).fill(String(was + 30_000));
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.locator(".last small")).not.toHaveClass("bad");
  await page.goto("/overview");
  await expect(page.locator(".notice", { hasText: "days without a reading" })).toHaveCount(0);
  await expect(page.locator(".notice", { hasText: "Main supply, sewing" })).toContainText("7.1% more than the meter shows");
});

test("a data logger and a buyer talk to the API", async ({ page, request }) => {
  await enter(page, "Manager");
  await page.goto("/settings");
  await page.getByLabel("What is it for?").fill("Logger");
  await page.getByRole("button", { name: "Make key" }).click();
  const headers = { authorization: `Bearer ${await page.getByLabel("New key").inputValue()}` }, today = new Date(Date.now() + 6 * 3_600_000).toISOString().slice(0, 10);
  const send = (data: object, h = headers as Record<string, string>) => request.post("/api/v1/readings", { data, headers: h });
  expect((await send({ meter: "PV-1", day: today, value: 900_000 }, {})).status()).toBe(401);
  expect((await send({ meter: "PV-9", day: today, value: 1 })).status()).toBe(404);
  expect((await send({ meter: "PV-1", day: today, value: 1 })).status()).toBe(422);
  expect((await send({ meter: "PV-1", day: "yesterday", value: 1 })).status()).toBe(400);
  expect((await send({ meter: "PV-1", day: today, value: 900_000 })).status()).toBe(201);
  expect((await request.post("/api/v1/hours", { headers, data: { meter: "PV-1", values: [{ day: today, hour: 12, amount: 210.5 }] } })).status()).toBe(201);
  const year = await (await request.get(`/api/v1/inventory/${lastYear}`, { headers })).json();
  expect(year.tonnes.total).toBeCloseTo(year.tonnes.scope1 + year.tonnes.scope2 + year.tonnes.scope3, 2);
  const csv = await (await page.request.get(`/api/export/${lastYear}`)).text();
  expect(csv).toContain("factor_source");
  expect((await request.get(`/api/export/${lastYear}`)).status()).toBe(401);
});

test("every page fits a phone in Bangla", async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: 375, height: 760 }, locale: "bn-BD" })).newPage();
  const problems: string[] = [];
  page.on("console", (x) => { if (x.type() === "error") problems.push(x.text()); });
  await page.goto("/login");
  await page.locator(".demo").getByRole("button", { name: "ম্যানেজার" }).click();
  await page.waitForURL(/overview/);
  for (const path of ["/", "/overview", "/meters", "/meters/1", "/meters/3", "/bills", "/entries", "/measures", "/targets", "/products", "/factors", "/reports", "/reports/2", `/reports/draft/${lastYear + 1}`, "/settings"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    await expect(page.locator("main").first()).toContainText(/[\u0980-\u09ff]/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
  expect(problems).toEqual([]);
});
