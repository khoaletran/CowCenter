import * as T from "three";
// Reuse the character's weighted paw and sleeve surfaces in the first-person layer.
function glove(model, side) {
  let root = new T.Group();
  model.traverse((mesh) => {
    if (!mesh.isSkinnedMesh) return;
    const src = mesh.geometry,
      skin = src.attributes.skinIndex;
    const indices = [];
    for (let i = 0; i < src.index.count; i += 3) {
      let j = src.index.getX(i);
      let bone = mesh.skeleton.bones[skin.getX(j)];
      if (bone.name === "Shoulder" + side || bone.name === "Paw" + side)
        indices.push(j, src.index.getX(i + 1), src.index.getX(i + 2));
    }
    if (!indices.length) return;
    let geo = src.clone();
    geo.setIndex(indices);
    let piece = new T.Mesh(geo, mesh.material);
    piece.position.set(side === "L" ? 0.793 : -0.793, -0.776, -0.204);
    root.add(piece);
  });
  return root;
}
export function makeHands(models, scene) {
  const pairs = models.map((model) => ["L", "R"].map((s) => glove(model, s)));
  let active = [];
  return (t, actor, pulse, fx) => {
    active.forEach((g) => (g.visible = false));
    const seat = document.querySelector(".s0:not(.dead) .figure");
    const cards = document.querySelectorAll(".hand .card");
    if (!seat || document.querySelector(".champion")) return;
    let id = +seat.dataset.id;
    active = pairs[id];
    active.forEach((g, i) => {
      if (g.parent !== scene) scene.add(g);
      let sign = i ? 1 : -1,
        scale = Math.min(innerHeight * 0.26, innerWidth * 0.17);
      let width = Math.min(
        innerWidth * 0.71,
        (cards[0]?.offsetWidth || 0) * cards.length,
      );
      const draw = fx.reach === "draw";
      let hit = actor === id && i === (draw ? 0 : 1) ? pulse : 0;
      g.visible = innerWidth >= 740 || hit > 0;
      g.position.set(
        innerWidth / 2 +
          sign * (width * 0.5 + scale * 0.09) * (1 - hit) +
          hit * innerWidth * (draw ? -0.136 : 0.125),
        scale * 0.23 + Math.sin(t * 0.003) * 2 + hit * innerHeight * 0.248,
        80,
      );
      g.scale.setScalar(scale);
      g.rotation.set(0.18, 0, sign * (2.83 - hit * 0.39));
    });
  };
}
