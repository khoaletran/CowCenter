import { velvet } from "./finish.mjs";
import * as T from "three";

function garden() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d"),
    g = c.createLinearGradient(0, 0, 0, 512);
  g.addColorStop(0, "#b0d8eb");
  g.addColorStop(0.56, "#fff6d2");
  g.addColorStop(1, "#afc474");
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  let state = 913;
  function rnd() {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  }
  c.filter = "blur(6px)";
  for (let j = 0; j < 680; j++) {
    const x = rnd() * 512,
      y = rnd() * 512;
    if (y < 320 - 1.1 * Math.abs(x - 226) && x > 54) continue;
    c.fillStyle = [
      "#829e5380",
      "#e1d575ac",
      "#b8c773ad",
      "#70883d70",
      "#fffaccdd",
      "#fffefa",
    ][j % 6];
    c.beginPath();
    c.arc(x, y, 4 + rnd() * 19, 0, Math.PI * 2);
    c.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
const noise = `
 float rand2(vec2 p){return fract(sin(dot(mod(p, 171.),vec2(71.21,53.78)))*4931.23);}
 float grain(vec2 p){
  vec2 f=fract(p),i=floor(p);
  f=f*f*(3.-2.*f);
  return mix(mix(rand2(i),rand2(i+vec2(1,0)),f.x),mix(rand2(i+vec2(0,1)),rand2(i+1.),f.x),f.y);
 }
`;
function cover(m, view) {
  m.side = T.DoubleSide;
  const wood = /Maple|End grain|Basket/.test(m.name),
    felt = m.name === "Sage felt";
  const textile = /Cotton|Wool|Sage|Olive|Gingham|Blue thread|Poppy/.test(
    m.name,
  );
  const pane = m.name === "View";
  m.customProgramCacheKey = () => "loom/" + m.name;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.outside = { value: view };
    shader.vertexShader =
      "varying vec3 pt;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\npt=(modelMatrix*vec4(position,1.)).xyz;",
      );
    shader.fragmentShader =
      "varying vec3 pt; uniform sampler2D outside;\n" +
      noise +
      shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
  float radius=length(pt.xz);
  vec2 coord=pt.xz+pt.y*vec2(.4,1.2);
  float fibres=rand2(floor(coord*302.))-.5;
  ${
    wood
      ? `
  vec2 plank=pt.xz;
  if(pt.y>.81 && pt.y<1.22 && radius<3.26)plank=vec2(atan(pt.x,pt.z)*2.7,radius+pt.y);
  else if(pt.y>.1)plank=vec2(pt.x+pt.z,pt.y+.67*pt.z);
  float warp=grain(plank*vec2(1.,5.))*.051;
  vec2 oak=vec2(plank.x*1.9,(plank.y+warp)*66.);
  diffuseColor.rgb*=.77+.285*grain(oak)+.154*grain(oak*vec2(.5,.12))+.081*fibres;`
      : textile
        ? `
  diffuseColor.rgb*=1.04+.065*fibres;
  ${m.name === "Gingham" ? `vec2 check=step(vec2(.5),fract(pt.xz*3.65));diffuseColor.rgb*=1.15-.27*(check.x+check.y);` : ""}
  ${felt ? `diffuseColor.rgb*=1.-.25*smoothstep(2.8,3.,radius);` : ""}
  `
        : `diffuseColor.rgb*=.97+.053*fibres;`
  }
  if(pt.y<.13){
    diffuseColor.rgb*=.53+.47*smoothstep(2.82,3.79,radius);
    diffuseColor.rgb*=.67+.33*smoothstep(0.,1.1,6.-abs(pt.z));
    vec2 ray=vec2(.81*pt.x-.586*pt.z+1.43,.586*pt.x+.81*pt.z+5.6);
    float beam=(1.-smoothstep(2.41,2.65,abs(ray.x)))*(1.-smoothstep(4.,5.,abs(ray.y)));
    vec2 bars=smoothstep(vec2(.024),vec2(.089),abs(fract(ray/vec2(1.74,1.38))-.5));
    diffuseColor.rgb+=vec3(.82,.55,.28)*beam*bars.x*bars.y;
  }
  if(pt.z< -5.87){
   diffuseColor.rgb*=.63+.37*smoothstep(.15,1.34,pt.y);
   float bounced=smoothstep(0.,6.,4.-pt.x);
   diffuseColor.rgb+=vec3(.16,.093,.03)*bounced;
   vec2 shelf=(pt.xy-vec2(3.45,.814))/vec2(2.6,1.41);
   diffuseColor.rgb*=.74+.26*smoothstep(.45,1.27,length(shelf));
  }
 `,
    );
    if (pane)
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        `
  vec2 uv=vec2(dot(pt.xz-vec2(-4.74,-4.31),vec2(.81,-.586))/5.65+.5,(pt.y-.28)/5.64);
  outgoingLight=texture2D(outside,uv).rgb*1.21+vec3(.24,.18,.11);
  #include <opaque_fragment>`,
      );
  };
}
export function finishRoom(world, room, seat) {
  const view = garden();
  world.background = new T.Color(0xf0c79c);
  world.fog = new T.FogExp2(0xffdeb9, 0.009);
  world.add(room);
  for (const root of [room, seat])
    root.traverse((o) => {
      if (!o.isMesh) return;
      velvet(o.material);
      cover(o.material, view);
      o.receiveShadow = true;
      o.castShadow =
        root === seat || !/View|Limewash|Maple|Cotton/.test(o.material.name);
    });
  const sun = new T.DirectionalLight(0xffe8c6, 1.64);
  sun.position.set(-6.6, 8.3, -3.6);
  sun.castShadow = true;
  Object.assign(sun.shadow.camera, {
    near: 0.25,
    far: 24,
    left: -6,
    right: 6,
    top: 6,
    bottom: -6,
  });
  sun.shadow.mapSize.setScalar(
    Math.min(innerWidth, innerHeight) > 520 ? 2048 : 1024,
  );
  sun.shadow.normalBias = 0.021;
  sun.shadow.bias = -0.00028;
  sun.shadow.radius = 5.4;
  world.add(sun, new T.HemisphereLight(0xfff8ec, 0xe9cbb4, 1.94));
  const softbox = new T.DirectionalLight(0xfff2e6, 0.64);
  softbox.position.set(3, 5, 7);
  world.add(softbox);
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d"),
    grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, "#502918bf");
  grad.addColorStop(0.63, "#50291878");
  grad.addColorStop(1, "#50291800");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const shadowMap = new T.CanvasTexture(c);
  function patch(x, z, y, w, h, opacity) {
    const m = new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({
        map: shadowMap,
        transparent: true,
        opacity,
        depthWrite: false,
      }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    world.add(m);
    return m;
  }
  for (let x of [-1.9, 1.9])
    for (let z of [-1.68, 1.68]) patch(x, z, 0.101, 1.12, 0.91, 0.85);
  patch(0, 0, 0.098, 7.91, 7.6, 0.58);
  for (let x of [-5.3, 5.25]) patch(x, 1.12, 0.089, 2.66, 2.26, 0.52);
  for (let x of [-1.9, 1.9])
    for (let z of [-1.68, 1.68])
      patch(x + 0.21, z + 0.08, 0.109, 1.53, 0.67, 0.43);
  patch(3.3, -5.08, 0.017, 5.86, 2.35, 0.7);
  patch(-1.46, 0, 1.207, 1.32, 1.64, 0.57);
  return [0, 1, 2, 3, 4].map(() => patch(0, 0, 0.106, 2.53, 2.41, 0.72));
}
