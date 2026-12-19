import { backBatch } from "./backs.mjs";
import { finishRoom } from "./nursery.mjs";
import * as T from "three";
const turn = new T.Quaternion(),
  angles = new T.Euler();
function rotate(joint, x, y, z) {
  joint.userData.rest ??= joint.quaternion.clone();
  joint.quaternion
    .copy(joint.userData.rest)
    .premultiply(turn.setFromEuler(angles.set(x, y, z)));
}
export function pose(model, i, t, seated, active, play, look = 0) {
  const get = (n) => model.getObjectByName(n);
  let wave = Math.sin(t * 0.003 + i);
  const response = model.userData.response || 0;
  const win = model.userData.win || 0;
  const nap =
    i === 1 && !active && !play ? Math.max(0, Math.sin(t * 0.0007)) ** 12 : 0;
  const {
    fright = 0,
    hope = 0,
    joy = 0,
    waiting = 0,
    curious = 0,
  } = model.userData;
  const weights = [
    Math.min(1, response + fright + 0.25 * curious),
    Math.max(win, joy, 0.55 * nap),
    Math.max(fright, response * 0.8, waiting * 0.55, nap * 0.5),
    Math.max(waiting, fright, 0.55 * response),
  ];
  const shapes = (model.userData.expressions ??= []);
  if (!shapes.length)
    model.traverse((o) => {
      if (o.morphTargetInfluences) shapes.push(o.morphTargetInfluences);
    });
  for (const shape of shapes) for (let j = 0; j < 4; j++) shape[j] = weights[j];
  rotate(
    get("TailJoint"),
    wave * 0.12,
    (i === 1 ? 0.61 : 0.38) * Math.sin(t * (i === 2 ? 0.012 : 0.004)) +
      (i === 1 ? play * 0.74 : 0),
    0,
  );
  get("Mouth").scale.y = 1 + response * 1.2 + nap * 2;
  get("Spine").scale.y = 1 + 0.015 * wave + win * 0.036;

  rotate(get("Spine"), play * 0.27 - response * 0.31, 0, wave * 0.026);
  rotate(
    get("HeadJoint"),
    nap * 0.28 -
      (model.userData.tilt || 0) -
      response * 0.21 -
      0.14 * fright +
      0.12 * hope +
      0.035 * wave +
      (active ? 0.075 : 0),
    look + 0.065 * wave,
    -wave * 0.045 + curious * 0.13 + fright * 0.06 * Math.sin(t * 0.058),
  );
  for (let s of ["L", "R"]) {
    let sign = s === "L" ? -1 : 1;
    const blink = t
      ? Math.max(
          0,
          1 - Math.abs(((t + i * 729) % (3750 + i * 243)) - 105) / 105,
        )
      : 0;
    get("Blink" + s).scale.y = 1 - 0.93 * Math.max(blink, nap);
    rotate(
      get("Ear" + s),
      0,
      0,
      sign *
        (0.07 * wave +
          0.32 * response +
          (i === 3 ? 0.43 : i === 2 ? -0.29 : 0.19) * play +
          (i === 3 || i === 2
            ? 0.105 * Math.sin(0.012 * t + sign) * (play + response + win)
            : 0) +
          0.06 * Math.sin(t * 0.006 + i)),
    );
    rotate(get("Hip" + s), seated ? -1.22 : 0, 0, 0);
    rotate(
      get("Shoulder" + s),
      win
        ? -2.14 + 0.19 * wave * sign
        : seated
          ? -1.43 - win * 1.21 - 0.75 * play + response * 0.44 + 0.045 * wave
          : 0.08 * wave,
      sign * (seated ? -0.55 : 0),
      sign *
        (seated
          ? -0.24 - (model.userData.grip || 0) * 0.47
          : active
            ? win
              ? -0.34
              : 0.24 + 0.22 * wave
            : 0),
    );
    rotate(get("Paw" + s), 0.12 * wave, 0, sign * play * 0.4);
  }
}
export function createTable(lounge, chairAsset, cardAsset) {
  const world = new T.Scene(),
    camera = new T.PerspectiveCamera(45, 1, 0.05, 50);
  const controls = lookControls();
  const pads = finishRoom(world, lounge, chairAsset);
  // Both sides use the paw texture. No hand identities enter this renderer.
  const back = new T.MeshBasicMaterial();
  cardAsset.traverse((m) => {
    if (m.material?.name === "Back") back.map = m.material.map;
  });
  back.map.anisotropy = 4;
  function spread(fan, n) {
    if (fan.userData.count === n) return;
    fan.userData.count = n;
    const cards = fan.userData.cards;
    while (cards.length < n) cards.push(new T.Object3D());
    cards.forEach((sheet, j) => {
      sheet.visible = j < n;
      if (!sheet.visible) return;
      const rows = Math.ceil(n / 10);
      const row = j % rows;
      const width = Math.ceil((n - row) / rows);
      const d = Math.floor(j / rows) - (width - 1) * 0.5;
      const t = d / Math.max(2, (width - 1) * 0.5);
      const angle = -t * 0.44;
      sheet.position.set(
        0.508 * t,
        -0.109 * t * t - row * 0.129,
        d * 0.011 + row * 0.105,
      );
      sheet.scale.setScalar(0.394);
      sheet.rotation.z = angle;
    });
    fan.userData.upload(cards);
  }
  const fans = [],
    chairs = [];
  const places = [
    [0, 4.49],
    [-3.12, -0.75],
    [0, -3.5],
    [3.12, -0.75],
    [1.45, -3.25],
  ];
  for (let [x, z] of places) {
    let fan = new T.Group();
    fan.userData.cards = [];
    fan.userData.upload = backBatch(cardAsset, back, 44, fan);
    fans.push(fan);

    let chair = chairAsset.clone();
    chair.traverse((o) => {
      if (o.material?.name === "Olive") {
        const src = o.material;
        o.material = src.clone();
        o.material.onBeforeCompile = src.onBeforeCompile;
        o.material.customProgramCacheKey = src.customProgramCacheKey;
        o.material.color.set(
          [0xc47651, 0x999763, 0x748ca9, 0xbc714c, 0x9467ac][chairs.length],
        );
      }
    });
    chairs.push(chair);
    world.add(chair);

    chair.position.set(x, 0, z);
    chair.rotation.y = z > 0 ? Math.PI : -Math.sign(x) * 1.19;
  }
  let lastFrame;
  let lens = 0;
  let pointer = 0,
    pan = 0;
  addEventListener("pointermove", (e) => {
    pointer = e.clientX / innerWidth - 0.5;
  });
  return {
    world,
    camera,
    update(models, t, play, actor, fx = {}) {
      const { width: w, height: h } = camera.userData.viewport;
      const compact = h <= 520 && w > h,
        aspect = w / h;
      const portrait = Math.min(1, Math.max(0, (1.02 - aspect) * 2.45));
      for (const j of [1, 3])
        places[j] = [
          (j === 1 ? -1 : 1) * (3.27 - 0.59 * portrait),
          -1.12 - 0.34 * portrait,
        ];
      const five = !!document.querySelector(".size5");
      places[2] = five ? [-1.39, -3.26] : [0, -3.5];
      if (five) for (const j of [1, 3]) places[j][1] = 0.38;
      const close = document.body.classList.contains("closeup") ? 1 : 0;
      lens = t ? T.MathUtils.lerp(lens, close, 0.115) : close;
      if (Math.abs(close - lens) < 0.001) lens = close;
      places[0] = [0, 5.35 - 1.38 * portrait];
      places.forEach(([x, z], j) => {
        chairs[j].visible = pads[j].visible = !!document.querySelector(
          ".seat.s" + j,
        );
        if (j) chairs[j].rotation.y = Math.atan2(-x, -z);
        chairs[j].position.set(x, 0, z);
        pads[j].position.set(x, 0.11, z);
      });
      camera.aspect = aspect;
      // Half-extents at the play surface. Preserve both side seats and rear ears.
      const pitch = compact ? 0.718 : 0.735 + 0.31 * portrait;
      const distance = 15.55 - 2.4 * portrait;
      const span = Math.max(
        compact ? 3.96 : 3.8,
        (5.05 - 1.02 * portrait) / aspect,
      );
      const near = (0.692 - 0.08 * portrait) / Math.min(1.82, aspect);
      camera.fov = T.MathUtils.radToDeg(
        2 * Math.atan(T.MathUtils.lerp(span / distance, near, lens)),
      );
      pan += (pointer - pan) * 0.067;
      const rise = fx.rise || 0;
      camera.position.set(
        t ? pan * 0.16 : 0,
        T.MathUtils.lerp(1.2 + distance * Math.sin(pitch), 3.73, lens) + rise,
        T.MathUtils.lerp(
          distance * Math.cos(pitch),
          6.53 - 0.62 * portrait,
          lens,
        ) - (fx.zoom || 0),
      );
      camera.rotation.x =
        T.MathUtils.lerp(
          -pitch - 0.008 - 0.078 * portrait,
          -0.322 - 0.053 * portrait,
          lens,
        ) -
        rise * (0.053 + 0.052 * lens);
      camera.rotation.y = t ? -pan * 0.021 : 0;
      controls(camera);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const active =
        document.querySelector(`.seat[data-player="${fx.focus}"]`) ??
        document.querySelector(".seat.active");
      const [focusX, focusZ] = places[+(active?.classList[1][1] ?? 0)];
      const dt = lastFrame && t ? (t - lastFrame) / 1000 : 1;
      lastFrame = t;
      const celebrating = !!document.querySelector(".seat.champion");
      const finale =
        celebrating && t ? Math.max(0, performance.now() - fx.wonAt) : 0;
      for (let el of document.querySelectorAll(".seat")) {
        let slot = +el.classList[1][1],
          i = +el.querySelector(".figure").dataset.id;
        const winner = el.classList.contains("champion");

        let [x, z] = places[slot],
          player = +el.dataset.player,
          m = models[player],
          dead = el.classList.contains("dead");
        if (m.parent !== world) world.add(m);
        const cheer = celebrating && !winner && !!slot;
        m.visible = cheer || (!dead && (slot !== 0 || winner || lens < 0.16));
        if (!slot) chairs[0].visible = lens < 0.16;
        const jump = winner ? Math.abs(Math.sin(t * 0.006)) : 0;
        m.userData.response = fx.victim === player ? play : 0;
        m.userData.grip = Math.max(
          0,
          (4 - (fx.counts?.[+el.dataset.player] ?? +el.dataset.count)) / 4,
        );
        m.userData.win = winner ? 1 : cheer ? 0.76 : 0;
        m.userData.tilt =
          slot || winner ? (0.36 + 0.25 * portrait) * (1 - lens) : 0;
        m.userData.curious = el.querySelector(".aim")
          ? 1
          : fx.actor >= 0 && fx.actor !== player
            ? 0.45
            : 0;
        m.userData.fright = fx.fear || 0;
        m.userData.joy = cheer ? 1 : fx.relief || 0;
        m.userData.hope = fx.relief || 0;
        m.userData.waiting = +el.dataset.count === 0 || fx.few ? 0.55 : 0;
        m.scale.setScalar(
          winner
            ? 0.72
            : !slot
              ? 0.718
              : (five ? 0.655 : 0.766) - 0.053 * portrait + 0.088 * lens,
        );
        const climb = winner ? (t ? Math.min(1, finale / 680) : 1) : 0;
        m.position.set(
          x * (1 - climb),
          (slot ? 0.48 : 0.26) +
            climb * ((slot ? 0.76 : 0.98) + 0.24 * jump) +
            (cheer && t
              ? -0.29 * (1 - Math.min(1, finale / 400)) +
                0.12 * Math.abs(Math.sin(t * 0.007 + i))
              : 0) +
            0.61 * Math.sin(Math.PI * climb) -
            (fx.out === player ? 1.87 * fx.drop : 0),
          z * (1 - climb) + 0.61 * climb,
        );
        m.rotation.set(
          0,
          winner
            ? 0.135 * Math.sin(t * 0.004)
            : !slot
              ? Math.PI
              : -Math.sign(x) * (five && z < 0 ? 0.33 : 0.815),
          fx.out === player ? fx.drop * 1.08 : 0,
        );
        // Convert the direction to the active seat into local yaw. Share large
        // turns between the head and body to keep the neck in a natural range.
        const watching = !celebrating && !dead && active && active !== el;
        const delta = Math.atan2(focusX - x, focusZ - z) - m.rotation.y;
        const aim = watching ? Math.atan2(Math.sin(delta), Math.cos(delta)) : 0;
        const yaw = (m.userData.yaw = T.MathUtils.damp(
          m.userData.yaw ?? aim,
          aim,
          9,
          dt,
        ));
        const neck = T.MathUtils.clamp(yaw * 0.72, -1.04, 1.04);
        m.rotation.y += yaw - neck;
        if (watching) m.userData.tilt *= 0.28;
        let hit = actor === player ? play : 0;
        pose(m, i, t, !winner, el === active, hit, neck);
        if (winner) fx.champion = m;
        if (!slot) continue;
        let fan = fans[slot];
        if (fan.parent !== m) m.add(fan);
        const count = fx.hiddenSeats?.includes(+el.dataset.player)
          ? 0
          : (fx.counts?.[+el.dataset.player] ?? +el.dataset.count);
        fan.visible = !celebrating && !dead && count > 0;
        spread(fan, Math.max(0, count));
        if (el.dataset.shown !== String(count)) el.dataset.shown = count;
        fan.rotation.y = Math.sign(x) * 0.29;
        fan.position.set(
          0,
          1.27 + 0.18 * hit + 0.015 * Math.sin(t * 0.003 + i),
          0.929 + hit * 0.28,
        );
        fan.rotation.x = -0.43 - portrait * 0.19 + hit * 0.48;
        let point = new T.Vector3(
          x * (compact ? 1.055 : 0.89),
          slot === 2 ? 1.0 : 1.08,
          z + 1.08,
        ).project(camera);
        el.style.left =
          Math.max(
            10.5,
            Math.min(
              89.5,
              (point.x + 1) * 50 +
                Math.sign(x) * portrait * (five && z < 0 ? 0 : 8.8),
            ),
          ) + "%";
        el.style.top =
          (1 - point.y) * 50 + (slot === 2 ? 0 : portrait * 1.62) + "%";
      }
    },
    reset() {
      lastFrame = undefined;
      fans.forEach((f) => f.removeFromParent());
    },
  };
}
import { lookControls } from "./room.mjs";
