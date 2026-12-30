// Photographs every page: node scripts/look.mjs http://localhost:3000 <folder|shots> [en|bn] [light|dark] [width]
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";
const [base, out, onlyLang, onlyMode, width = "1360"] = process.argv.slice(2);
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-proxy-server"] });
async function open(lang, mode, w, who, scale = 1.5) {
  const page = await (await browser.newContext({ viewport: { width: w, height: w < 600 ? 844 : 850 }, colorScheme: mode, locale: lang === "bn" ? "bn-BD" : "en-GB", deviceScaleFactor: scale })).newPage();
  page.on("pageerror", (e) => console.log("ERROR", e.message));
  await page.goto(`${base}/login`);
  if (who) { await page.locator(".demo .btn").nth({ manager: 0, recorder: 1, auditor: 2 }[who]).click(); await page.waitForURL((u) => !u.pathname.startsWith("/login")); }
  return page;
}
const settle = async (page) => { await page.waitForLoadState("networkidle"); await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(250); };
if (out === "shots") {
  const sharp = (await import("sharp")).default;
  mkdirSync("public/shots", { recursive: true });
  for (const lang of ["en", "bn"]) for (const mode of ["light", "dark"]) {
    const save = async (page, name) => { await settle(page); await sharp(await page.screenshot()).webp({ quality: 82 }).toFile(`public/shots/${name}-${lang}-${mode}.webp`); };
    const boss = await open(lang, mode, 1360, "manager");
    for (const [name, path] of [["overview", "overview"], ["measures", "measures"], ["statement", "reports/3"], ["meter", "meters/4"], ["rhythm", "meters/3"], ["products", "products"], ["targets", "targets"]]) { await boss.goto(`${base}/${path}`); await save(boss, name); }
    await boss.context().close();
  }
} else for (const lang of onlyLang ? [onlyLang] : ["en", "bn"]) for (const mode of onlyMode ? [onlyMode] : ["light", "dark"]) {
  mkdirSync(out, { recursive: true });
  const w = Number(width), shot = async (page, name) => { await settle(page); await page.screenshot({ path: `${out}/${name}-${lang}-${mode}-${w}.png`, fullPage: true }); const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (wide > 0) console.log("TOO WIDE", name, wide); };
  const page = await open(lang, mode, w, null); await shot(page, "login"); await page.goto(base); await shot(page, "landing"); await page.context().close();
  const boss = await open(lang, mode, w, "manager");
  for (const [path, name] of [["overview", "overview"], ["meters", "meters"], ["meters/4", "meter"], ["meters/3", "rhythm"], ["bills", "bills"], ["entries", "entries"], ["measures", "measures"], ["targets", "targets"], ["products", "products"], ["factors", "factors"], ["reports", "reports"], ["reports/2", "statement"], ["settings", "settings"]]) { await boss.goto(`${base}/${path}`); await shot(boss, name); }
}
await browser.close();
