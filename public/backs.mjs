import * as T from "three";

// Keep the geometry and UVs of the two printed sides and the ivory edge.
// Every instance shares the back on both sides, even during turns and flips.
export function backBatch(master, back, capacity, parent, shadows = false) {
  const parts = [];
  master.updateMatrixWorld(true);
  master.traverse((src) => {
    if (!src.isMesh) return;
    const geometry = src.geometry.clone().applyMatrix4(src.matrixWorld);
    const part = new T.InstancedMesh(
      geometry,
      src.material.name === "Edge" ? src.material : back,
      capacity,
    );
    part.count = 0;
    part.castShadow = shadows;
    part.frustumCulled = false;
    part.instanceMatrix.setUsage(T.DynamicDrawUsage);
    parent.add(part);
    parts.push(part);
  });
  return (cards) => {
    let count = 0;
    for (const card of cards) {
      if (!card.visible) continue;
      card.updateMatrix();
      for (const part of parts) part.setMatrixAt(count, card.matrix);
      count++;
    }
    for (const part of parts) {
      part.count = count;
      part.visible = count > 0;
      part.instanceMatrix.needsUpdate = true;
    }
  };
}
