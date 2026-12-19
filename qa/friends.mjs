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
  const page = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 360, height: 800 },
  });
  page.on("pageerror", console.error);
  page.on("console", (m) => {
    if (["warning", "error"].includes(m.type()))
      console.log(m.text().slice(0, 160));
  });
  page.setDefaultTimeout(20000);
  await page.addInitScript(() => {
    window.loops = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.loop) window.loops.push(this.buffer.duration);
      return start.apply(this, args);
    };
  });
  await page.goto(base);
  await page.waitForSelector(".live");
  await page.screenshot({ path: ".qa-newmenu.jpg" });
  await page.fill("#nickname", "Nguyễn Hoàng Anh");
  await page.click('[data-step="-1"]');
  await page.waitForFunction(() =>
    window.loops.some((seconds) => Math.abs(seconds - 80) < 0.1),
  );
  await page.click("#music");
  assert.equal(await page.getAttribute("#audio", "aria-pressed"), "true");
  await page.reload();
  assert.equal(await page.getAttribute("#music", "aria-pressed"), "false");
  await page.click("#music");
  assert.equal(await page.inputValue("#nickname"), "Nguyễn Hoàng Anh");
  assert.equal(await page.locator(".model b").innerText(), "Khoai");
  await page.click('[data-pick="0"]');
  await page.fill("#nickname", "Bé Gấu");
  await page.click('[data-step="1"]');
  assert.equal(await page.locator(".model b").innerText(), "Mỡ");
  await page.click("[data-op=quick]");
  await page.getByText("Đang ghép trận · 1/5").waitFor();
  await page.getByText("Hủy ghép trận").click();
  await page.click("[data-op=create]");
  await page.waitForSelector(".lobby");
  await page.click("[data-op=edit]");
  await page.click('[data-pick="0"]');
  await page.fill("#nickname", "Đại Ca");
  await page.click("[data-op=profile]");
  await page.getByText("Đại Ca", { exact: false }).first().waitFor();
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
  await page.waitForFunction(() =>
    window.loops.some((seconds) => Math.abs(seconds - 68.57) < 0.1),
  );
  const cards = () =>
    page
      .locator(".hand button")
      .evaluateAll((bs) => bs.map((b) => b.ariaLabel));
  const hand = await cards();
  await page.reload();
  await page.waitForSelector(".live .size5");
  assert.deepEqual(await cards(), hand);
  assert.equal(await page.locator(".s0 b span").textContent(), "Đại Ca");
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
  for (const [width, height] of [
    [320, 568],
    [360, 800],
    [390, 844],
    [430, 932],
    [568, 320],
    [844, 390],
  ]) {
    await page.setViewportSize({ width, height });
    const fits = await page.locator(".hand").evaluate((hand) => {
      const cards = [...hand.children];
      return (
        cards.length === 5 &&
        hand.scrollWidth <= hand.clientWidth &&
        cards.every((card) => {
          const r = card.getBoundingClientRect();
          return (
            r.width >= 44 &&
            r.left >= 0 &&
            r.right <= innerWidth &&
            r.bottom <= innerHeight &&
            document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) ===
              card
          );
        })
      );
    });
    assert(fits, `Tay bài bị che ở ${width}x${height}`);
  }
  await page.setViewportSize({ width: 360, height: 800 });
  await page.locator(".hand").evaluate((hand) => {
    for (let i = 0; i < 5; i++)
      hand.append(hand.firstElementChild.cloneNode(true));
    hand.scrollLeft = hand.scrollWidth;
  });
  await page.waitForTimeout(400);
  assert(
    await page
      .locator(".hand button")
      .last()
      .evaluate((b) => b.getBoundingClientRect().right <= innerWidth),
  );
  status = 0;
} finally {
  await browser.close();
  process.exit(status);
}
