import { chromium } from "playwright";
import { start, act, view } from "../game.mjs";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
process.env.PORT = "3495";
await import("../server.mjs");
const out = "Blender/Preview/Soft/",
  mode = process.argv[2] || "layout";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"],
});
let status = 1;
const errors = [],
  results = [];
try {
  for (const [device, width, height] of [
    ["pc", 1366, 768],
    ["portrait", 360, 800],
    ["wide", 844, 390],
  ]) {
    if (mode === "cards" && device !== "pc") continue;
    const mobile = device !== "pc";
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
      isMobile: mobile,
      deviceScaleFactor: mobile ? 2 : 1,
    });
    p.setDefaultTimeout(18000);
    const click = async (sel) => (mobile ? p.tap(sel) : p.click(sel));
    let g;
    function deal(hand, turns = 1) {
      const version = (g?.version || 0) + 1;
      g = start([0, 1, 2, 3]);
      g.version = version;
      g.players[0].hand = hand;
      g.turns = turns;
      g.discard = [5];
    }
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    p.on("console", (m) => {
      if (
        m.type() === "error" ||
        (m.type() === "warning" && !m.text().includes("GPU stall"))
      )
        console.log(m.text().slice(0, 180));
    });
    await p.route("**/api", (r) => {
      const req = r.request().postDataJSON();
      if (req.op === "solo") deal([7, 2, 8]);
      if (req.op === "move") assert.ok(act(g, 0, req));
      return r.fulfill({
        json: {
          i: 0,
          order: [0],
          code: "TEST",
          token: "local",
          g: g && view(g, 0),
        },
      });
    });
    await p.route("**/scene.mjs", async (r) => {
      const response = await r.fetch();
      const body = (await response.text()).replace(
        "renderer.render(table.world, table.camera);",
        "renderer.render(table.world,table.camera);window.stats??={renderer,table,director,frames:[]};window.stats.frames.push(performance.now())",
      );
      await r.fulfill({ response, body });
    });
    const snap = (key) =>
      p.screenshot({ path: out + device + "-" + key + ".png", scale: "css" });
    const wait = (ms) => p.waitForTimeout(ms);
    const measure = async (label, ms) => {
      const result = await p.evaluate(async (ms) => {
        const { renderer, frames } = window.stats;
        frames.length = 0;
        await new Promise((r) => setTimeout(r, ms));
        const dt = frames
          .slice(1)
          .map((t, i) => t - frames[i])
          .sort((a, b) => a - b);
        return {
          fps: +((dt.length * 1000) / (frames.at(-1) - frames[0])).toFixed(1),
          p95: Math.round(dt[Math.floor(0.95 * dt.length)] || 0),
          calls: renderer.info.render.calls,
        };
      }, ms);
      results.push({ device, label, ...result });
      console.log(device, label, result);
    };
    await p.goto("http://127.0.0.1:3495/");
    await p.waitForSelector("body.live");
    await p.click("[data-op=solo]");
    await p.waitForFunction(() => window.stats?.frames.length > 4);
    console.log(
      device,
      await p.evaluate(() => {
        const gl = stats.renderer.getContext();
        return gl.getParameter(
          gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL,
        );
      }),
    );
    if (mode === "cards") {
      for (const k of [7, 2, 6, 3, 4, 9, 5]) {
        deal([k, 8, 1, 4]);
        g.players[3].hand = [1, 3, 4, 5, 6, 7, 8, 9, 10, 2, 6, 4];
        if (k === 5) g.direction = -1;
        await p.waitForFunction(
          (k) =>
            document.querySelector(".hand img")?.getAttribute("src") ===
            "card-" + k + ".png",
          k,
        );
        await click(".hand button:first-child");
        if ([7, 2, 6].includes(k)) await click('[data-target="3"]');
        else await click("dialog [data-op=play]");
        await p.waitForSelector(".skipFx");
        await wait(930);
        await snap("card-" + k);
        await p.waitForSelector(".skipFx", { state: "hidden" });
        if (k === 3) await click("dialog [data-op=close]");
        if (k === 7 || k === 5) assert.equal(g.turn, 3);
        await p.waitForFunction(() =>
          [...document.querySelectorAll(".seat:not(.s0)")].every(
            (el) => el.dataset.shown === el.dataset.count,
          ),
        );
        console.log("pass", k);
      }
    } else if (mode === "layout") {
      for (let n of [3, 10, 15]) {
        if (n > 3)
          deal([7, ...Array.from({ length: n - 1 }, (_, j) => 2 + (j % 9))]);
        await p.waitForFunction(
          (n) => document.querySelectorAll(".hand button").length === n,
          n,
        );
        await wait(440);
        const issues = await p.evaluate(() => {
          const rect = (el) => el.getBoundingClientRect(),
            problems = [];
          const list = [
            ...document.querySelectorAll(".seat b,.pile,.hand,.pile b"),
          ];
          const box = (el) => el.className || el.textContent.trim();
          for (let el of list) {
            const a = rect(el);
            if (
              a.left < -0.1 ||
              a.top < -0.1 ||
              a.right > innerWidth + 0.1 ||
              a.bottom > innerHeight + 0.1
            )
              problems.push("clip " + box(el));
            if (el.matches(".pile") && (a.width < 48 || a.height < 48))
              problems.push("small " + box(el));
            for (let other of list.slice(list.indexOf(el) + 1)) {
              if (el.contains(other)) continue;
              const b = rect(other);
              if (
                Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
                Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1
              )
                problems.push("overlap " + box(el) + " " + box(other));
            }
          }
          return problems;
        });
        console.log(device, n, issues);
        errors.push(...issues);
        if (n !== 10) await snap(n);
        await p.locator(".hand button:last-child").scrollIntoViewIfNeeded();
        await wait(260);
        assert.ok(
          await p.locator(".hand button:last-child").evaluate((el) => {
            const a = el.getBoundingClientRect();
            return a.right <= innerWidth && a.left >= 0;
          }),
        );
        await p.locator(".hand button:first-child").scrollIntoViewIfNeeded();
        await wait(220);
        await click(".hand button:first-child");
        if (mobile) {
          if (n === 3) await snap("confirm");
          await click("dialog [data-op=aim]");
        }
        await p.waitForSelector('[data-target="2"]:visible');
        if (n === 3) await snap("aim");
        assert.ok(
          await p.evaluate(() =>
            [...document.querySelectorAll("[data-target]:not([hidden])")].every(
              (b) => {
                const r = b.getBoundingClientRect();
                return (
                  r.width >= 48 &&
                  r.height >= 48 &&
                  document.elementFromPoint(
                    r.x + r.width * 0.5,
                    r.y + r.height * 0.5,
                  ) === b
                );
              },
            ),
          ),
        );
        await click("[data-op=cancel]");
      }
    } else {
      const ready = async (code) =>
        p.waitForFunction(
          (c) =>
            document.querySelector(".hand img")?.getAttribute("src") ===
              "card-" + c + ".png" && !document.querySelector(".skipFx"),
          code,
        );
      async function play(c) {
        await ready(c);
        await click(".hand button:first-child");
        await click("dialog [data-op=play]");
        await p.waitForSelector(".skipFx");
      }
      await wait(400);
      await measure("idle", 1600);
      deal([5, 2, 1], 2);
      await play(5);
      await wait(740);
      await snap("skip");
      if (device === "portrait")
        await p.setViewportSize({ width: 844, height: 390 });
      await click(".skipFx");
      await ready(2);
      assert.equal(g.turn, 0);
      assert.equal(g.turns, 1);
      if (device === "portrait") await p.setViewportSize({ width, height });
      deal([10, 7, 4, 3, 8, 5]);
      await play(10);
      await measure("vortex", 1710);
      await snap("vortex");
      await p.waitForSelector(".skipFx", { state: "hidden" });
      deal([8, 1, 4]);
      g.deck = [...Array(20).fill(5), 0];
      await play(8);
      await wait(1960);
      await measure("boom", 1140);
      await snap("boom");
      await wait(950);
      await snap("pot");
      await p.waitForSelector(".insertDeck");
      assert.equal(g.pending, true);
      assert.ok(
        await p
          .locator(".slot")
          .evaluateAll(
            (els) =>
              els.length === 21 &&
              els.every((el) => el.clientWidth >= 46 && el.clientHeight >= 46),
          ),
      );
      await click('[data-pos="1"]');
      await p.waitForSelector(".skipFx", { state: "hidden" });
      assert.equal(g.deck[1], 0);
      deal([9, 1]);
      g.players[1].alive = g.players[3].alive = false;
      g.players[2].hand = [];
      g.deck = [0];
      g.turn = 2;
      await ready(9);
      act(g, 2, { draw: true });
      await p.waitForSelector(".champion");
      await measure("win", 1750);
      await snap("win");
      assert.equal(g.winner, 0);
    }
    await p.close();
  }
  assert.deepEqual(errors, []);
  status = 0;
} catch (e) {
  console.log(e.stack?.slice(0, 700));
} finally {
  if (results.length)
    writeFileSync(out + "perf.json", JSON.stringify(results, null, 2));
  await browser.close();
  process.exit(status);
}
