import { clone } from "./utils/SkeletonUtils.js";
import { velvet } from "./finish.mjs";

import { createTable, pose } from "./table.mjs";
import { stage } from "./stage.mjs";
import * as T from "three";
import { GLTFLoader } from "./loader.js";
import { ids } from "./rules.mjs";
export async function init() {
  const canvas = document.querySelector("canvas");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
  });
  let scene = new T.Scene(),
    cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 5000);
  cam.position.z = 2000;
  const loader = new GLTFLoader();
  const templates = await Promise.all(
    ids.map(async (id) => {
      let model = (
        await loader.loadAsync("v4/" + (id === "khoai" ? "sua" : id) + ".glb")
      ).scene;
      model.traverse((o) => {
        if (o.isMesh) {
          if (id === "khoai") {
            const tint = {
              "Fleece Vanilla": 0xb189ec,
              "Fleece Coat": 0x7345a7,
              "Weave Ribbon": 0x58b997,
              "Weave Silk": 0xffc94c,
            }[o.material.name];
            if (tint) o.material.color.setHex(tint);
          }
          velvet(o.material);
          o.castShadow = true;
          o.receiveShadow = true;
        }
      });
      if (id === "khoai") {
        // Two little leaves on the purple yam mascot.
        for (const side of [-1, 1]) {
          const leaf = new T.Mesh(
            new T.SphereGeometry(1, 18, 12),
            new T.MeshStandardMaterial({
              color: side < 0 ? 0x65ab53 : 0xaaca48,
            }),
          );
          leaf.scale.set(0.27, 0.115, 0.14);
          leaf.rotation.z = side * 0.62;
          leaf.position.set(side * 0.19, 2.92, 0.32);
          model.getObjectByName("HeadJoint").attach(leaf);
        }
      }

      return model;
    }),
  );
  scene.add(new T.HemisphereLight(0xfff7ee, 0xffc49c, 1.66));
  function light(x, y, z, intensity) {
    let l = new T.DirectionalLight(0xfff4e6, intensity);
    l.position.set(x, y, z);
    scene.add(l);
  }
  light(-4, 6, 5, 2);
  light(2, 4, -4, 3);
  const viewport = {};
  let quality = 1,
    slowFrames = 0,
    lastTime = 0,
    lastShadow = 0;
  function size() {
    const w = canvas.clientWidth || 1,
      h = canvas.clientHeight || 1;
    Object.assign(viewport, { width: w, height: h });
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, Math.min(w, h) < 530 ? 1.25 : 1.6) * quality,
    );
    renderer.setSize(w, h, false);
    Object.assign(cam, { left: 0, right: w, top: h, bottom: 0 });
    cam.updateProjectionMatrix();
  }
  size();
  new ResizeObserver(size).observe(canvas);
  addEventListener("resize", size);

  const [cardAsset, room, furniture, chair] = await Promise.all(
    ["card", "lounge", "table", "chair"].map((name) =>
      loader.loadAsync("v4/" + name + ".glb"),
    ),
  );
  room.scene.add(furniture.scene);
  const table = createTable(room.scene, chair.scene, cardAsset.scene);
  table.camera.userData.viewport = viewport;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.autoClear = false;
  const director = await stage(table, loader, cardAsset);
  let reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;

  // Skeletons are independent per occupant. Only geometry and textures are shared.
  const pools = templates.map(() => []);
  let models = [],
    first;
  function frame(t) {
    requestAnimationFrame(frame);

    models.forEach((o) => (o.visible = false));
    const figures = document.querySelectorAll(".figure");
    if (first !== figures[0]) {
      first = figures[0];
      const used = templates.map(() => 0);
      models = Array.from(figures, (el) => {
        const id = +el.dataset.id;
        return (pools[id][used[id]++] ??= clone(templates[id]));
      });
    }
    const inGame = !!document.querySelector(".board");
    if (inGame && lastTime && quality === 1) {
      const dt = t - lastTime;
      slowFrames =
        dt > 26 && dt < 250 ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      // Reduce pixel cost only on consistently slow devices.
      if (slowFrames >= 24) {
        quality = 0.8;
        size();
      }
    }
    lastTime = inGame ? t : 0;
    renderer.clear();
    const { actor, actionTime } = director;
    if (inGame) {
      table.update(
        models,
        reduce ? 0 : t,
        Math.sin(Math.PI * Math.min(1, (t - actionTime) / 800)),
        actor,
        director,
      );
      director.frame(t);
      renderer.shadowMap.autoUpdate = false;
      if (!lastShadow || t - lastShadow >= (quality < 1 ? 100 : 48)) {
        renderer.shadowMap.needsUpdate = true;
        lastShadow = t;
      }
      renderer.render(table.world, table.camera);
      return;
    } else {
      table.reset();
      for (const [player, el] of figures.entries()) {
        let i = +el.dataset.id,
          o = models[player],
          r = el.getBoundingClientRect(),
          active = el.closest(".active,.selected"),
          dead = el.closest(".dead");
        let wave = reduce ? 0 : Math.sin(t * 0.003 + i);
        if (o.parent !== scene) scene.add(o);
        o.visible = true;
        o.position.set(
          r.left + r.width / 2,
          innerHeight - r.bottom + 5 + wave * (active ? 4 : 1),
          0,
        );
        o.scale.setScalar(r.width / 3.93);
        o.rotation.set(
          0.1,
          ((innerWidth / 2 - r.left - r.width / 2) / innerWidth) * 0.85 +
            wave * 0.06,
          dead ? -0.6 : wave * 0.025,
        );
        pose(o, i, reduce ? 0 : t, false, active, 0);
      }
    }
    renderer.render(scene, cam);
  }
  document.body.classList.add("live");
  requestAnimationFrame(frame);
  return director;
}
