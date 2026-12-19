// One GPU copy per shared Blender map, even when embedded in separate GLBs.
const maps = new Map();
export function shareMaps(m) {
  for (const key of ["map", "normalMap", "roughnessMap", "metalnessMap"]) {
    const map = m[key];
    if (!/^(Fleece|Weave|Brass|Patch)(Normal|Rough|Base)$/.test(map?.name))
      continue;
    const id = key + map.name;
    if (!maps.has(id)) maps.set(id, map);
    m[key] = maps.get(id);
  }
}
