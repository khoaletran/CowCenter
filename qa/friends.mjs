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
  await page.route("**/scene.mjs", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "renderer.render(table.world, table.camera);",
      "renderer.render(table.world, table.camera); window.rigs=models;",
    );
    await route.fulfill({ response, body });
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
  const guests = [];
  for (let id = 1; id < 5; id++) {
    const r = await fetch(base + "api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, op: "join", id: 0 }),
    });
    const guest = await r.json();
    guests.push(guest.token);
    assert.equal(guest.i, id);
  }
  await page.getByText("Bắt đầu · 5 người").click();
  await page.waitForSelector(".size5");
  await page.waitForFunction(() =>
    window.loops.some((seconds) => Math.abs(seconds - 68.57) < 0.1),
  );
  assert.equal(await page.locator('.seat .figure[data-id="0"]').count(), 5);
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
  // Exercise real draw and turn transition. A rescued bomb must be reinserted first.
  await page.click('[data-op="draw"]');
  await page.waitForSelector(".seat.active.s1,dialog[open] .slot");
  if (await page.locator("dialog[open] .slot").count()) {
    await page.locator("dialog[open] .slot").first().click();
  }
  await page.waitForSelector(".seat.active.s1");
  await page.waitForTimeout(900);
  await page.screenshot({ path: ".qa-look.jpg" });
  const angles = await page.evaluate(() => {
    const target = window.rigs[1].position;
    return window.rigs.map((model, i) => {
      if (i === 1) return 0;
      const dir = model
        .getObjectByName("HeadJoint")
        .getWorldDirection(target.clone());
      const dx = target.x - model.position.x,
        dz = target.z - model.position.z;
      return Math.atan2(dx * dir.z - dz * dir.x, dx * dir.x + dz * dir.z);
    });
  });
  console.log("Head error (rad)", angles);
  assert(angles.every((v) => Math.abs(v) < 0.27));
  await Promise.all(
    guests.map((token) =>
      fetch(base + "api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ op: "leave", token, code }),
      }),
    ),
  );
  await page.waitForSelector(".results");
  await page.waitForTimeout(950);
  await page.screenshot({ path: ".qa-end.jpg" });
  await page.click(".results [data-op=again]");
  await page.getByText("Hủy ghép trận").click();
  const peaks = await page.evaluate(async () => {
    const { cardSound } = await import("/effects.mjs");
    const peaks = [];
    for (let k = 0; k < 11; k++) {
      const ctx = new OfflineAudioContext(2, 64000, 32000);
      cardSound(ctx, k, 1.2);
      const result = await ctx.startRendering();
      peaks.push(Math.max(...result.getChannelData(0).map(Math.abs)));
    }
    return peaks;
  });
  console.log("Sound peaks", peaks);
  assert(peaks.every((x) => x > 0.01 && x < 1));
  status = 0;
} finally {
  await browser.close();
  process.exit(status);
}
