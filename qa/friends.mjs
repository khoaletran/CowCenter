import { chromium } from "playwright";
import assert from "node:assert/strict";
process.env.PORT = "3497";
await import("../server.mjs");
const base = "http://127.0.0.1:3497/";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-unsafe-swiftshader"],
});
let status = 1;
try {
  const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      console.log(m.text().slice(0, 160));
  });
  page.setDefaultTimeout(20000);
  await page.goto(base);
  await page.waitForSelector(".live");
  await page.screenshot({ path: ".qa-newmenu.jpg" });
  await page.click("[data-op=create]");
  await page.waitForSelector(".lobby");
  const code = new URL(page.url()).searchParams.get("room");
  assert(await page.isDisabled("[data-op=start]"));
  for (let id = 1; id < 5; id++) {
    const r = await fetch(base + "api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, op: "join", id }),
    });
    assert.equal((await r.json()).i, id);
  }
  await page.getByText("Bắt đầu · 5 người").click();
  await page.waitForSelector(".size5");
  const cards = () =>
    page
      .locator(".hand button")
      .evaluateAll((bs) => bs.map((b) => b.ariaLabel));
  const hand = await cards();
  await page.reload();
  await page.waitForSelector(".live .size5");
  assert.deepEqual(await cards(), hand);
  await page.waitForTimeout(900);
  await page.screenshot({ path: ".qa-newtable.jpg" });
  await page.evaluate(() =>
    document
      .querySelectorAll(".seat:not(.s0) button")
      .forEach((b) => (b.hidden = false)),
  );
  const targets = await page
    .locator(".seat:not(.s0) button")
    .evaluateAll((bs) =>
      bs.map((b) => {
        const r = b.getBoundingClientRect();
        return [
          r.x,
          r.y,
          r.width,
          r.height,
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) ===
            b,
        ];
      }),
    );
  assert.equal(targets.length, 4);
  assert(targets.every((t) => t[4] && t[1] + t[3] < 600));
  await page.screenshot({ path: ".qa-aim.jpg" });
  status = 0;
} finally {
  await browser.close();
  process.exit(status);
}
