import { seatSlot } from "./rules.mjs";
import { backBatch } from "./backs.mjs";
import * as T from "three";
import { velvet } from "./finish.mjs";
const V = (...a) => new T.Vector3(...a),
  pi = Math.PI;
const clamp = (x) => Math.min(1, Math.max(0, x)),
  smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
const seats = [
  V(0, 1.84, 3.35),
  V(-2.52, 1.78, -0.23),
  V(0, 1.74, -2.46),
  V(2.52, 1.78, -0.23),
];
const deck = V(-1.48, 1.23, 0),
  discard = V(-0.39, 1.23, 0);
function clip(asset, world) {
  const root = asset.scene,
    holder = new T.Group();
  holder.add(root);
  world.add(holder);
  holder.visible = false;
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      velvet(o.material);
      o.material.side = T.DoubleSide;
      o.frustumCulled = false;
    }
  });
  // Keep the puppet faces readable from the raised camera without tilting their feet.
  const faces = [];
  root.traverse((node) => {
    if (/^Face(?:_|$)/.test(node.name)) faces.push(node);
  });
  const mixer = new T.AnimationMixer(root);
  for (const anim of asset.animations) {
    const action = mixer.clipAction(anim);
    action.clampWhenFinished = true;
    action.setLoop(T.LoopOnce);
    action.play();
  }
  return {
    holder,
    at(u, tilt = 0.24) {
      holder.visible = true;
      for (const head of faces)
        if (head.userData.pose) head.quaternion.copy(head.userData.pose);
      mixer.setTime(Math.min(1.978, 2 * clamp(u)));
      for (const head of faces) {
        (head.userData.pose ??= new T.Quaternion()).copy(head.quaternion);
        head.rotateX(-tilt);
      }
    },
  };
}
function screen(camera, pt) {
  const p = pt.clone().project(camera);
  const { width, height } = camera.userData.viewport;
  return [((1 + p.x) * width) / 2, ((1 - p.y) * height) / 2];
}
function anchor(camera, selector, pt, width) {
  const el = document.querySelector(selector);
  if (!el) return;
  const [x, y] = screen(camera, pt);
  el.style.left = x + "px";
  el.style.top = y + "px";
  if (width) {
    const r = screen(camera, pt.clone().add(V(width / 2, 0, 0)));
    el.style.width = Math.max(48, 2 * Math.abs(x - r[0])) + "px";
    el.style.height = Math.max(48, Math.abs(x - r[0]) * 1.66) + "px";
  }
}
export async function stage({ world, camera }, loader, master) {
  const assets = await Promise.all(
    [...Array.from({ length: 11 }, (_, i) => "toy" + i)].map((id) =>
      loader.loadAsync("v4/" + id + ".glb"),
    ),
  );
  const toys = assets.map((a) => clip(a, world));
  const texture = new T.TextureLoader();
  const faces = Array.from({ length: 12 }, (_, i) => {
    const map = texture.load("card-" + i + ".png");
    map.colorSpace = T.SRGBColorSpace;
    map.flipY = false;
    map.anisotropy = 4;
    return new T.MeshBasicMaterial({ map, side: T.FrontSide });
  });
  function card() {
    const o = master.scene.clone();
    let front;
    o.traverse((m) => {
      if (!m.isMesh) return;
      m.castShadow = true;
      if (m.material.name === "Front") front = m;
      if (m.material.name === "Back") m.material = faces[11];
    });
    o.face = (c) => (front.material = faces[c]);
    o.face(11);
    world.add(o);
    o.visible = false;
    return o;
  }
  const stock = Array.from({ length: 26 }, () => new T.Object3D()),
    used = Array.from({ length: 9 }, card),
    flying = Array.from({ length: 45 }, card);
  const uploadBacks = backBatch(
    master.scene,
    faces[11],
    stock.length + flying.length,
    world,
    true,
  );
  function submitCards() {
    const hidden = stock.slice();
    for (const card of flying) {
      if (card.visible && card.userData.back) hidden.push(card);
    }
    uploadBacks(hidden);
    for (const card of flying) if (card.userData.back) card.visible = false;
  }
  function mesh(geo, color, parent = world) {
    const m = new T.Mesh(geo, new T.MeshStandardMaterial({ color }));
    parent.add(m);
    return m;
  }
  const wool = Array.from({ length: 19 }, () =>
    mesh(new T.SphereGeometry(0.13, 10, 8), 0xfff3da),
  );
  const token = new T.Group();
  world.add(token);
  const chip = mesh(
    new T.CylinderGeometry(0.169, 0.172, 0.068, 48),
    0xeb922f,
    token,
  );
  chip.castShadow = true;
  const rim = mesh(new T.TorusGeometry(0.143, 0.008, 8, 40), 0xffdf94, token);
  rim.position.y = 0.036;
  rim.rotation.x = -pi / 2;
  for (const [x, z, r] of [
    [0, 0.029, 0.053],
    [-0.076, -0.021, 0.021],
    [-0.027, -0.067, 0.024],
    [0.027, -0.067, 0.024],
    [0.076, -0.021, 0.021],
  ]) {
    const toe = mesh(new T.SphereGeometry(r, 12, 8), 0xffedba, token);
    toe.position.set(x, 0.038, z);
    toe.scale.y = 0.16;
  }
  const path = [0.964, -1.17, -2.74, 1.17];
  const narrowPath = [0.595, -0.91, -2.62, 0.91];
  let lastPortrait;
  const thread = Array.from({ length: 6 }, (_, i) => {
    const dot = mesh(new T.SphereGeometry(0.016, 8, 6), 0xffcf73);
    dot.material.emissive.setHex(0xffbb53).multiplyScalar((6 - i) * 0.22);
    return dot;
  });
  let travel = 0,
    lastTime = 0;
  let seat = -1,
    angle = 0,
    origin = 0,
    goal = 0,
    moved = -5000;
  const pad = document.createElement("canvas");
  pad.width = pad.height = 64;
  const ctx = pad.getContext("2d"),
    grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  grad.addColorStop(0, "#241112bb");
  grad.addColorStop(1, "#24111200");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const shadow = new T.Mesh(
    new T.PlaneGeometry(2.5, 1.7),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(pad),
      depthWrite: false,
      transparent: true,
    }),
  );
  shadow.rotation.x = -pi / 2;
  world.add(shadow);
  const cup = new T.Group();
  world.add(cup);
  const trophy = mesh(
    new T.CylinderGeometry(0.37, 0.135, 0.51, 28),
    0xffb42c,
    cup,
  );
  trophy.position.y = 0.38;
  for (let s of [-1, 1])
    mesh(new T.TorusGeometry(0.166, 0.04, 8, 20), 0xffb42c, cup).position.set(
      s * 0.304,
      0.411,
      0,
    );
  mesh(new T.CylinderGeometry(0.09, 0.22, 0.17, 22), 0xfa9127, cup);
  const lip = mesh(new T.TorusGeometry(0.37, 0.023, 8, 32), 0xffd578, cup);
  lip.rotation.x = -pi / 2;
  lip.position.y = 0.64;
  const brass = assets[7].scene.getObjectByName("Bell").material;
  cup.children.forEach((part) => {
    part.material = brass;
    part.castShadow = true;
  });
  const reduce = matchMedia("(prefers-reduced-motion:reduce)");
  let g, self, run, timeout;
  const slot = (j) => seatSlot(j, self, g.players.length);
  const fiveSeats = [
    seats[0],
    V(-2.52, 1.78, 0.55),
    V(-1.12, 1.74, -2.46),
    V(2.52, 1.78, 0.55),
    V(1.12, 1.74, -2.46),
  ];
  const chair = (j) => (g.players.length === 5 ? fiveSeats : seats)[slot(j)];
  const d = {
    actor: -1,
    actionTime: -5000,
    sync(next, i) {
      if (next.winner != null && g?.winner == null) d.wonAt = performance.now();
      d.few = next.remaining <= 5;
      g = next;
      self = i;
      d.focus = next.turn;
      d.actor = -1;
      d.victim = -1;
      d.out = -1;
    },
    skip() {
      if (!run) return;
      clearTimeout(timeout);
      run.done();
      run = null;
      d.rise = d.zoom = d.fear = d.relief = d.drop = 0;
      d.hiddenSeats = [];
      d.counts = null;
      d.reach = null;
      d.out = d.victim = -1;
      d.actor = -1;
    },
    play(e, i, sound, online = false) {
      if (!g || reduce.matches || document.hidden) return Promise.resolve();
      self = i;
      const steps = [];
      if (e.card != null)
        steps.push([e.card, e.card === 10 ? 2600 : e.card === 8 ? 1250 : 2000]);
      if (e.draw) steps.push(["draw", e.boom ? 650 : 1180]);
      if (e.boom) steps.push([0, 1550]);
      if (e.saved) steps.push([1, 1600]);
      if (e.insert) steps.push(["insert", 800]);
      let duration = steps.reduce((v, s) => v + s[1], 0);
      if (online) {
        const speed = Math.min(0.55, (e.boom ? 1450 : 900) / duration);
        for (const step of steps) step[1] *= speed;
        duration = steps.reduce((total, step) => total + step[1], 0);
      }
      d.counts = [...e.before];
      d.reach = e.card == null && e.draw ? "draw" : "play";
      d.actor = e.actor;
      d.actionTime = performance.now();
      d.victim = e.target ?? -1;
      return new Promise((done) => {
        run = {
          e,
          steps,
          done,
          sound,
          start: d.actionTime,
          duration,
          cues: new Set(),
        };
        timeout = setTimeout(d.skip, duration + 500);
      });
    },
    frame(now) {
      if (!g) return;
      const t = reduce.matches ? 0 : now;
      const mine = g.turn === self && !g.pending && g.winner === null;
      let turn = run?.e.actor ?? g.turn,
        direction = g.direction;
      const { width, height } = camera.userData.viewport;
      seats[0].z = width < height ? 2.93 : 3.35;
      const offset =
        mine && !run?.e?.draw ? 0.07 + 0.045 * Math.sin(t * 0.005) : 0;
      const lift = g.remaining * 0.013;
      const portrait = width < height;
      deck.x = portrait ? -1.36 : height < 520 ? -1.57 : -1.48;
      discard.x = portrait ? -0.04 : height < 520 ? -0.23 : -0.39;
      const top = deck.clone();
      top.y += lift + offset;
      const pile = discard.clone();
      pile.y += Math.min(9, g.discard.length) * 0.015;
      anchor(camera, ".draw", top, portrait ? 0.88 : 1.1);
      anchor(camera, ".discard", pile, portrait ? 0.88 : 1.1);

      for (const a of [...flying, ...wool]) a.visible = false;
      for (const a of toys) a.holder.visible = false;
      shadow.visible = false;
      cup.visible = g.winner != null;
      if (cup.visible && d.champion) {
        const up = reduce.matches ? 1 : smooth((now - d.wonAt - 360) / 510);
        cup.scale.setScalar(0.8 * up);
        const paw = d.champion.getObjectByName("PawR");
        paw.getWorldPosition(cup.position);
        cup.position.add(V(0.33 * up, 0.06 + 0.07 * up, 0.18));
        cup.rotation.set(0.16, 0, -0.21 + 0.074 * Math.sin(t * 0.006));
      }

      stock.forEach((o, j) => {
        o.visible = j < g.remaining;
        if (!o.visible) return;
        o.scale.setScalar(portrait ? 0.875 : 0.91);
        o.rotation.set(-pi / 2, pi, 0.033 * Math.sin(j * 3.4));
        o.position.copy(deck);
        o.position.y += 0.013 * j + (j === g.remaining - 1 ? offset : 0);
      });
      const past = g.discard.slice(-9);
      used.forEach((o, j) => {
        o.visible = j < past.length;
        if (!o.visible) return;
        o.face(past[j]);
        o.scale.setScalar(portrait ? 0.875 : 0.91);
        o.position.copy(discard);
        o.position.y += j * 0.015;
        o.rotation.set(-pi / 2, 0, 0.148 * Math.sin(j * 2.7));
      });
      if (run) {
        const { e, steps, sound, start, duration, cues } = run;
        let time = now - start,
          step = 0;
        if (time >= duration) {
          d.skip();
          submitCards();
          return;
        }
        while (time >= steps[step][1]) {
          time -= steps[step][1];
          step++;
        }
        const [k, length] = steps[step],
          u = clamp(time / length),
          beat = Math.sin(pi * u);
        const from = chair(e.actor),
          to = chair(e.target ?? e.next);
        d.counts = e.before.map(
          (n, j) =>
            n -
            Number(j === e.actor && e.card != null) -
            Number(j === e.actor && k === 1) -
            Number(j === e.target && k === 2 && u > 0.51),
        );
        if (time / length > 0.94 && step === steps.length - 1)
          d.counts = e.counts;
        if (k === "draw" && d.reach !== "draw") {
          d.reach = "draw";
          d.actionTime = now;
        }

        const cue = (when, f) => {
          const id = step + "-" + when;
          if (u >= when && !cues.has(id)) {
            cues.add(id);
            sound(f);
          }
        };
        const fly = (
          index,
          c,
          a,
          b,
          v,
          height = 0.52,
          scale = 0.7,
          tilt = 0.4,
        ) => {
          const o = flying[index];
          if (!o) return;
          o.visible = true;
          o.userData.back = c == null || c === 11;
          o.face(c ?? 11);
          o.position.lerpVectors(a, b, smooth(v));
          o.position.y += Math.sin(pi * v) * height;
          o.rotation.set(-pi / 2 + tilt, 0, 0.12 * Math.sin(pi * v));
          o.scale.setScalar(scale);
          return o;
        };
        d.fear = k === 0 ? beat : 0;
        d.relief = k === 1 ? beat : 0;
        d.hiddenSeats =
          k === 10
            ? g.players.map((_, j) => j)
            : k === 6
              ? [e.actor, e.target]
              : [];
        d.zoom = 0.24 * beat;
        d.rise = k === 10 ? 0.84 * beat : 0;
        if (k === "insert") {
          fly(0, 11, from, top, u, 0.5, 0.9);
          cue(0.7, 220);
        } else if (k === "draw") {
          if (g.remaining)
            stock[e.card === 8 ? 0 : g.remaining - 1].visible = false;
          const base = e.card === 8 ? V(deck.x - 0.73, 1.36, 0.43) : top;
          const local = e.actor === self;
          const end = e.boom ? V(0.97, 1.6, 0.19) : from;
          const o = fly(
            0,
            e.boom ? 0 : e.reveal,
            base,
            end,
            u,
            0.59,
            0.91 + (local ? 0.24 : 0) * beat,
            0,
          );
          o.rotation.x = -pi / 2 + smooth(u * 2) * 1.04;
          o.rotation.y = pi * (1 - smooth((u - 0.25) * 2.24));
          if (local && !e.boom) {
            const target = new T.Vector3(0.04, -0.53, 0.96).unproject(camera);
            const ray = target.sub(camera.position).normalize();
            const landing = camera.position
              .clone()
              .addScaledVector(
                ray,
                document.body.classList.contains("closeup") ? 4.35 : 8.32,
              );
            o.position.lerp(landing, smooth((u - 0.58) * 2.37));
            o.scale.multiplyScalar(1 - 0.33 * smooth((u - 0.68) * 3.1));
          }
          cue(0.1, 245);
          cue(0.54, e.boom ? 86 : 580);
        } else {
          const v = clamp((u - 0.12) / 0.88),
            toy = toys[k],
            o = toy.holder;
          const pad = V(portrait ? 1.02 : 0.91, 1.24, 0.12);
          if (k !== 0) {
            const played = fly(
              0,
              k,
              from,
              pile,
              clamp(u / 0.17),
              0.52,
              0.94,
              0,
            );
            played.position.y += 0.035;
            played.rotation.x += 1.12 * (1 - clamp(u / 0.17));
            cue(0.16, 147);
          }
          if (k === 0 || k === 1)
            fly(
              1,
              0,
              V(0.97, 1.36, 0.19),
              k === 1 ? deck : V(0.97, 1.36, 0.19),
              smooth((u - 0.63) * 3),
              0.09,
              0.92,
              0,
            );
          if (v > 0) {
            toy.at(
              v,
              (portrait ? 0.47 : 0.3) *
                (k === 5 ? 1 - smooth((v - 0.57) * 4) : k === 8 ? 0 : 1),
            );
            o.scale.setScalar(
              (k === 6 ? 0.46 : 0.65) * (width < height ? 0.95 : 1),
            );
            o.position.copy(pad);
            o.rotation.set(0, 0, 0);
            if (k === 5 || k === 7) {
              const point =
                smooth((v - 0.13) * 5) * (1 - smooth((v - 0.6) * 4));
              const angle = Math.atan2(
                to.x - o.position.x,
                to.z - o.position.z,
              );
              o.rotation.y = angle * 0.205 * point;
              const hand = o.getObjectByName("Point"),
                finger = o.getObjectByName("Hug");
              const right = to.x >= o.position.x;
              const limb = right ? hand : finger;
              hand.scale.setScalar(1);
              finger.scale.setScalar(1);
              if (limb && point > 0.01) {
                const aim = new T.Vector3(
                  to.x - o.position.x,
                  0.23,
                  to.z - o.position.z,
                )
                  .normalize()
                  .applyAxisAngle(V(0, 1, 0), -o.rotation.y);
                const desired = new T.Quaternion().setFromUnitVectors(
                  V(right ? 0.238 : -0.238, -0.274, 0.203).normalize(),
                  aim,
                );
                limb.quaternion.slerp(desired, point);
                limb.scale.set(
                  1 + 0.42 * point,
                  1 + 0.34 * point,
                  1 + 0.31 * point,
                );
              }
              if (k === 5) {
                cue(0.31, 156);
                cue(0.81, 129);
              }
              if (v > 0.47) turn = e.next;
            }
            if (k === 7) {
              cue(0.49, 970);
              cue(0.72, 1120);
            }
            if (k === 9 && v > 0.54) {
              direction = e.direction;
              cue(0.62, 346);
            }
            if (k === 3) cue(0.67, 890);
            if (k === 4) {
              cue(0.32, 412);
              cue(0.47, 356);
              cue(0.63, 412);
            }
            if (k === 2) {
              cue(0.6, 680);
              const trip = Math.sin(pi * smooth(v));
              o.position.lerp(to, 0.74 * trip);
              o.position.y = 1.33 + 0.1 * Math.abs(Math.sin(v * 20));
              o.rotation.y = 0.72 * Math.atan2(to.x, to.z) * Math.sin(tau(v));
              if (v > 0.45) fly(1, 11, to, from, (v - 0.45) / 0.55);
            }
            if (k === 4 || k === 8) {
              o.position.x = deck.x + 0.28;
              o.position.z = -0.11;
              if (k === 4) {
                stock.forEach((m) => (m.visible = false));
                for (let j = 0; j < g.remaining; j++) {
                  const a = j * 2.4 + v * 10,
                    r = Math.sin(v * pi);
                  const c = fly(
                    j + 1,
                    11,
                    deck,
                    V(
                      -0.87 + 1.19 * Math.cos(a),
                      2.24 + Math.sin(a),
                      0.13 + 0.38 * Math.cos(a),
                    ),
                    r,
                    0.04,
                    0.54,
                  );
                  c.rotation.z = a;
                }
              }
              if (k === 8 && v > 0.33) {
                stock.forEach((m, j) => {
                  if (j)
                    m.rotation.z += Math.sin((pi * (v - 0.33)) / 0.67) * 0.13;
                });
                stock[0].visible = false;
                fly(
                  1,
                  11,
                  deck,
                  V(deck.x - 0.73, 1.36, 0.43),
                  smooth((v - 0.33) * 2),
                  0.025,
                  0.91,
                  0,
                );
              }
            }
            if (k === 6) {
              const a = toy.holder.getObjectByName("Partner");
              a.rotation.z = Math.sin(v * 18) * 0.19;
              for (let j = 0; j < 2; j++) {
                const n = e.before[j ? e.target : e.actor] - (j ? 0 : 1);
                for (let z = 0; z < Math.min(n, 9); z++) {
                  const c = fly(
                    1 + 9 * j + z,
                    11,
                    j ? to : from,
                    j ? from : to,
                    v,
                    0.47,
                    0.52,
                  );
                  c.position.z += (j ? 1 : -1) * Math.sin(pi * v) * 0.85;
                  c.position.y += z * 0.033;
                }
              }
            }
            if (k === 10) {
              o.position.x = 1.28;
              o.position.z = 0.28;
              let a = 0;
              const dest = [];
              e.counts.forEach((count, j) => {
                if (e.live[j]) for (let l = 0; l < count; l++) dest.push(j);
              });
              e.before.forEach((count, j) => {
                if (!e.live[j]) return;
                for (let l = 0; l < count - (j === e.actor ? 1 : 0); l++) {
                  const angle = 2 * pi * (a / dest.length + v),
                    r = 0.77 + 0.34 * Math.sin(a * 4);
                  const ring = V(
                    -0.22 + r * Math.cos(angle),
                    1.8 + (a % 7) * 0.2,
                    -0.25 + r * Math.sin(angle),
                  );
                  const c = fly(
                    a + 1,
                    11,
                    chair(j),
                    ring,
                    clamp(v * 3),
                    0.25,
                    0.38,
                  );
                  c.position.lerp(chair(dest[a]), smooth((v - 0.63) / 0.37));
                  c.rotation.z = angle;
                  a++;
                }
              });
            }
            if (k === 0) {
              if (!e.saved && v > 0.71) {
                const f = (v - 0.71) / 0.29;
                o.visible = false;
                cue(0.75, 76);
                d.out = e.actor;
                d.drop = f;
                d.actionTime = now - 800 * f;
                wool.forEach((m, j) => {
                  m.visible = true;
                  m.scale.setScalar((1 - f) * 2.35);
                  m.position.set(
                    Math.cos(j * 2.4) * f * 1.7,
                    1.85 + f * (1 + (j % 5) * 0.31) - f * f,
                    Math.sin(j * 2.4) * f * 1.5 + 0.34,
                  );
                });
              }
            }
            if (k === 1) {
              if (v > 0.46 && v < 0.86) {
                const f = (v - 0.46) / 0.4;
                wool.slice(0, 8).forEach((m, j) => {
                  m.visible = true;
                  m.scale.setScalar((1 - f) * 0.89);
                  m.position.set(
                    1 + Math.cos(j * 2.41) * (0.34 + f * 0.51),
                    1.92 + f * 0.65,
                    0.96 + Math.sin(j * 2.41) * 0.32,
                  );
                });
              }
              cue(0.5, 760);
              cue(0.57, 190);
              const black = toys[0];
              black.at(0.65);
              black.holder.position.set(0.97, 1.32, 0.78);
              black.holder.scale.setScalar(0.52 * (1 - smooth(v * 2.12)));
              o.position.lerp(deck, 0.64 * smooth((v - 0.64) * 3));
            }
            shadow.visible = true;
            shadow.position.set(o.position.x, 1.208, o.position.z);
          }
        }
        if ((now - start) / duration > 0.84) turn = e.next;
      }
      d.focus = turn;
      if (seat !== slot(turn) || lastPortrait !== portrait) {
        origin = angle;
        const nextAngle = (
          g.players.length === 5
            ? [portrait ? 0.595 : 0.964, -1.36, -2.64, 1.36, 2.64]
            : portrait
              ? narrowPath
              : path
        )[slot(turn)];
        if (seat === -1 || lastPortrait !== portrait) origin = goal = nextAngle;
        else
          goal =
            origin -
            direction *
              T.MathUtils.euclideanModulo(
                (origin - nextAngle) * direction,
                2 * pi,
              );
        lastPortrait = portrait;
        moved = t;
        seat = slot(turn);
      }
      const progress = reduce.matches ? 1 : clamp((t - moved) / 560);
      travel -= direction * Math.min(60, t - lastTime) * 0.00089;
      lastTime = t;
      thread.forEach((o, i) => {
        o.visible = !reduce.matches && g.winner == null;
        const phase = travel + direction * i * 0.044;
        o.position.set(2.878 * Math.sin(phase), 1.214, 2.878 * Math.cos(phase));
        o.scale.set(1, 0.53, (6 - i) * 0.45);
        o.rotation.y = phase + pi / 2;
      });
      angle = origin + (goal - origin) * smooth(progress);
      token.visible = g.winner == null;
      token.scale.setScalar(portrait ? 1.17 : 1);
      token.position.set(
        (portrait ? 2.49 : 2.64) * Math.sin(angle),
        1.246 + 0.125 * Math.sin(pi * progress),
        2.582 * Math.cos(angle),
      );
      token.rotation.y = angle + 2 * pi * progress;
      submitCards();
    },
  };
  return d;
}
const tau = (v) => 2 * pi * v;
