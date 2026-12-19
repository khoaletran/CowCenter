import { shareMaps } from "./plush.mjs";
export function velvet(m) {
  shareMaps(m);
  if (!/^(Fleece|Weave|Patch) /.test(m.name)) return;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `
 float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
 outgoingLight=min(outgoingLight,vec3(0.84))+0.15*(1.0-exp(-max(outgoingLight-vec3(.84),vec3(0.))*4.));
 outgoingLight+=vec3(1.,.81,.65)*edge*(.10+.18*max(normal.y,0.));
 #include <opaque_fragment>`,
    );
  };
}
