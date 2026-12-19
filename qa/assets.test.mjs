import {readFileSync,existsSync} from "node:fs";
import {test} from "node:test";
import assert from "node:assert/strict";

function asset(name) {
  const data=readFileSync(new URL('../public/v4/'+name+'.glb',import.meta.url));
  assert.equal(data.readUInt32LE(8),data.length);
  const gltf=JSON.parse(data.subarray(20,20+data.readUInt32LE(12)));
  for (const image of gltf.images??[]) assert.ok(Number.isInteger(image.bufferView),name);
  return gltf;
}

test("Bốn rig và 11 hoạt cảnh có UV và vân vải nhúng trong GLB",()=>{
 for(const name of ["bo","mo","banh","sua",...Array.from({length:11},(_,i)=>"toy"+i)]){
   const g=asset(name);
   if(name.startsWith('toy'))assert.ok(g.animations?.length,name);
   else assert.ok(g.skins?.length && g.nodes.some(n=>n.name==="PawR"),name);
   for(const part of g.meshes.flatMap(m=>m.primitives)){
     const m=g.materials[part.material],p=m.pbrMetallicRoughness;
     if(!/^(Fleece|Weave|Patch) /.test(m.name))continue;
     assert.ok(m.normalTexture && p.metallicRoughnessTexture && p.baseColorTexture, name+" "+m.name);
     assert.equal(p.metallicFactor,0);
     assert.ok('TEXCOORD_0' in part.attributes);
   }
 }
});
test("Phòng, bàn và ghế dùng riêng, chồng bài dùng chung mẫu hai mặt",()=>{
 const hasFelt=name=>asset(name).materials.some(m=>m.name==='Sage felt');
 assert.ok(hasFelt('table')&&!hasFelt('lounge')&&!hasFelt('chair'));
 const card=asset('card'),stack=asset('stack');
 assert.equal(stack.meshes.length,1);
 assert.ok(stack.nodes.filter(n=>n.mesh===0).length>1);
 assert.deepEqual(card.materials.map(m=>m.name).sort(),["Back","Edge","Front"]);
 for(const face of card.meshes[0].primitives)assert.ok('TEXCOORD_0' in face.attributes);
 for(let i=0;i<12;i++)assert.ok(existsSync(new URL('../public/card-'+i+'.png',import.meta.url)));
});
