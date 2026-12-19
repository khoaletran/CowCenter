import { chromium } from "playwright";
import { start, act, view } from "../game.mjs";
import { writeFileSync } from "node:fs";
process.env.PORT = "3494";
await import("../server.mjs");
const mode = process.argv[2] || "final",
  out = "Blender/Preview/Soft/";
const browser = await chromium.launch({
  channel: "msedge",
  args: ["--enable-gpu", "--use-angle=d3d11", "--ignore-gpu-blocklist"],
});
let status = 1;
try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.setDefaultTimeout(16000);
  let g,
    shown = false;
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 350));
  });
  await p.route("**/api", (r) => {
    const { op } = r.request().postDataJSON();
    if (op === "solo") {
      g = start([0, 1, 2, 3]);
      g.turn = 1;
      g.players[1].hand = [5, 1, 6, 8, 4];
      g.players[0].hand = [2, 8, 7];
      g.deck = g.deck.slice(0, 21);
    } else if (op === "poll" && g && !shown) {
      act(g, 1, { index: 0 });
      shown = true;
    }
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
  for (const mod of ["scene", "stage"])
    await p.route("**/" + mod + ".mjs", async (r) => {
      const response = await r.fetch();
      let body = await response.text();
      if (mod === "scene")
        body = body.replace(
          "const { actor, actionTime } = director;",
          "window.preview={table,T};t=4000;const {actor,actionTime}=director;",
        );
      else
        body = body
          .replace(
            "d.actionTime = performance.now();",
            "d.actionTime=" + (mode === "tuck" ? 2260 : 2940) + ";",
          )
          .replace("duration + 500", "60000");
      await r.fulfill({ response, body });
    });
  await p.goto("http://127.0.0.1:3494/");
  await p.waitForSelector("body.live");
  await p.click("[data-op=solo]");
  await p.mouse.move(683, 385);
  await p.waitForSelector(".skipFx");
  await p.waitForTimeout(1400);
  await p.screenshot({ path: out + mode + ".png" });
  if (mode === "final") {
    const data = await p.evaluate(() => {
      const {
        table: { world, camera },
        T,
      } = window.preview;
      const items = [];
      world.traverseVisible((o) => {
        if (!o.isMesh || o.material.transparent || !o.geometry.index) return;
        const m = o.material,
          source = m.name;
        const printed =
          o.isInstancedMesh ||
          source === "Edge" ||
          m.map?.image?.src?.includes("card-");
        if (!source && !printed) return;
        let node = o,
          hero = false,
          toy = false;
        while (node) {
          hero ||=
            node.getObjectByName?.("TailJoint") &&
            node !== world &&
            node.type === "Group";
          toy ||= node.name === "Puppet";
          node = node.parent;
        }
        if (!hero && !toy && !printed) return;
        for (let copy = 0; copy < (o.isInstancedMesh ? o.count : 1); copy++) {
          const transform = new T.Matrix4();
          if (o.isInstancedMesh) o.getMatrixAt(copy, transform);
          transform.premultiply(o.matrixWorld);
          const g = o.geometry,
            xyz = [],
            uv = [],
            v = new T.Vector3();
          for (let i = 0; i < g.attributes.position.count; i++) {
            o.getVertexPosition(i, v);
            v.applyMatrix4(transform);
            xyz.push(v.x, -v.z, v.y);
            uv.push(
              g.attributes.uv?.getX(i) || 0,
              1 - (g.attributes.uv?.getY(i) || 0),
            );
          }
          items.push({
            source: printed
              ? source === "Edge"
                ? source
                : m.map?.image?.src?.includes("card-5.png")
                  ? "Front"
                  : "Back"
              : source,
            xyz,
            uv,
            indices: Array.from(g.index.array),
            color: m.color.toArray(),
            rough: m.roughness,
            metal: m.metalness,
          });
        }
      });
      return { items, matrix: camera.matrixWorld.toArray(), fov: camera.fov };
    });
    console.log("exported", data.items.length);
    writeFileSync(".qa-pose.json", JSON.stringify(data));
  }
  status = 0;
} finally {
  await browser.close();
  process.exit(status);
}
