// Материалы. Все детали одного слоя рисуются одним вызовом: сдвиг, видимость, подсветка и цвет
// каждой детали лежат в текстуре состояния uState (3 текселя на деталь).
import * as THREE from 'three'

export const TEX_W = 1023

function noiseTexture() {
  const n = 32, d = new Uint8Array(n * n * n)
  let s = 1234567
  for (let i = 0; i < d.length; i++) { s = (s * 1664525 + 1013904223) >>> 0; d[i] = s >>> 24 }
  const t = new THREE.Data3DTexture(d, n, n, n)
  t.format = THREE.RedFormat
  t.type = THREE.UnsignedByteType
  t.minFilter = t.magFilter = THREE.LinearFilter
  t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping
  t.unpackAlignment = 1
  t.needsUpdate = true
  return t
}

export function makeShared() {
  return {
    uState: { value: null },
    uNoise: { value: noiseTexture() },
    uPaper: { value: new THREE.Color('#d9dbd5') },
    uExplode: { value: 0 },
    uTime: { value: 0 },
    uFlow: { value: 0 },
    uFill: { value: 1e6 },
    uPx: { value: 0.0005 },
    uInk: { value: 0.3 },
    uDimTo: { value: 0.72 },
    uVivid: { value: 1 },
  }
}

const STATE_VERT = /* glsl */ `
attribute float aPart;
uniform highp sampler2D uState;
uniform float uBase;
uniform float uMir;
varying vec4 vSt;
varying vec4 vCol;
varying vec3 vObj;
varying vec3 vWp;
varying float vCut;
vec4 stateRow(int k) { int i = int(aPart + uBase + .5) * 3 + k; return texelFetch(uState, ivec2(i % ${TEX_W}, i / ${TEX_W}), 0); }
`
const STATE_MOVE = /* glsl */ `
vec4 st0 = stateRow(0); vec4 st1 = stateRow(1); vCol = stateRow(2);
vSt = vec4(st0.w, st1.x, st1.y, st1.z); vCut = st1.w;
vObj = transformed;
transformed += st0.xyz * vec3(uMir, 1., 1.);
if (st0.w < .004) transformed = vec3(0.);
vWp = (modelMatrix * vec4(transformed, 1.)).xyz;
`
const FRAG_COMMON = /* glsl */ `
precision highp sampler3D;
uniform sampler3D uNoise;
uniform vec3 uPaper;
uniform float uInk;
uniform float uDimTo;
varying vec4 vSt;
varying vec4 vCol;
varying vec3 vObj;
varying vec3 vWp;
varying float vCut;
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
float nz(vec3 p) { vec3 i = floor(p - .5) + .5, f = p - i; f = f * f * f * (f * (f * 6. - 15.) + 10.); return texture(uNoise, (i + f) / 32.).r; }
vec3 bumped(vec3 n, vec2 dh, float face) {
  vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, n), r2 = cross(n, sx);
  float det = dot(sx, r1) * face; vec3 g = sign(det) * (dh.x * r1 + dh.y * r2);
  return normalize(abs(det) * n - g);
}
`
const FRAG_GATE = /* glsl */ `
if (vSt.x < .996 && ign(gl_FragCoord.xy) >= vSt.x) discard;
#ifdef CUT
  if (-vObj.y > vCut) discard;
#endif
`
// приглушение остальных деталей при выборе и подсветка выбранной
const FRAG_OUT = /* glsl */ `
float lum = dot(outgoingLight, vec3(.3, .55, .15));
outgoingLight = mix(outgoingLight, mix(vec3(lum), uPaper, .55), vSt.z * uDimTo);
`

// рельеф каждого слоя в метрах; w - насколько видны мелкие октавы при этом масштабе
const HEIGHT = {
  bone: 'float relief(vec3 p, vec2 w) { return ((nz(p * .55 + 7.) - .5) * .22 * w.x + (nz(p * 2.6) - .5) * .085 * w.y) * 1e-3; }',
  muscle: 'float relief(vec3 p, vec2 w) { return ((nz(p * .42) - .5) * .42 + (nz(p * 1.15 + 3.) - .5) * .22 * w.x + (nz(p * 3.1) - .5) * .09 * w.y) * 1e-3; }',
  organ: 'float relief(vec3 p, vec2 w) { return ((nz(p * .13) - .5) * .42 + (nz(p * .5) - .5) * .13 * w.x + (nz(p * 1.7) - .5) * .035 * w.y) * 1e-3; }',
}
const LAYERS = {
  bone: /* glsl */ `
    vec3 p = vObj * 1000.; float px = length(fwidth(p));
    float n1 = nz(p * .16), n2 = nz(p * .55 + 7.), n3 = nz(p * 2.6);
    float f2 = 1. - smoothstep(.5, 1.6, px), f3 = 1. - smoothstep(.1, .34, px);
    vec3 base = mix(vec3(.545, .495, .405), vec3(.725, .68, .595), n1 * .75 + n2 * .25 * f2) * (1. + (vCol.a - .5) * .14);
    base *= 1. - .16 * smoothstep(.62, .9, n3) * f3;
    float cart = smoothstep(.2, .7, vMix.z) * step(vMix.z, .9), tooth = step(.93, vMix.z);
    base = mix(base, vec3(.70, .755, .765), cart * .85); base = mix(base, vec3(.86, .835, .77), tooth);
    base = mix(base * vec3(.56, .44, .33), base, smoothstep(.05, .82, ao));
    diffuseColor.rgb = base; rough = mix(mix(.68, .36, cart), .2, tooth);
    rp = p; rw = vec2(f2, f3); rk = (1. - cart) * (1. - tooth);
  `,
  muscle: /* glsl */ `
    vec3 q = vFib * 1000.; vec3 p = vObj * 1000.; float px = length(fwidth(p));
    float f1 = nz(q * .42), f2 = nz(q * 1.15 + 3.), f3 = nz(q * 3.1 + p * .05), al = nz(p * .3);
    float k2 = 1. - smoothstep(.3, 1.1, px), k3 = 1. - smoothstep(.1, .4, px);
    float fib = f1 * .5 + mix(.5, f2, k2) * .32 + mix(.5, f3, k3) * .18;
    float ten = smoothstep(.3, .62, vMix.z + (fib - .5) * .5);
    vec3 belly = mix(vec3(.175, .068, .062), vec3(.42, .20, .175), smoothstep(.2, .82, fib)) * (.9 + .25 * al);
    vec3 tendon = mix(vec3(.58, .53, .46), vec3(.80, .765, .70), fib);
    vec3 base = mix(belly, tendon, ten);
    base = mix(base * vec3(.52, .40, .40), base, smoothstep(.02, .75, ao));
    diffuseColor.rgb = base; rough = mix(.56, .4, ten) + (fib - .5) * .12;
    rp = q; rw = vec2(k2, k3); rk = mix(1., .5, ten);
  `,
  organ: /* glsl */ `
    vec3 p = vObj * 1000.; float px = length(fwidth(p));
    float n1 = nz(p * .13), n2 = nz(p * .5), n3 = nz(p * 1.7); float f2 = 1. - smoothstep(.5, 1.8, px), f3 = 1. - smoothstep(.15, .6, px);
    vec3 base = vCol.rgb * (.84 + .32 * mix(.5, n1, .8) + .1 * (n2 - .5) * f2);
    base = mix(base * vec3(.55, .42, .40), base, smoothstep(.02, .8, ao));
    diffuseColor.rgb = base; rough = vCol.a;
    rp = p; rw = vec2(f2, f3); rk = 1.;
  `,
}

/** Кость, мышца или орган. side: 0 - правая половина и непарные детали, 1 - зеркальная копия. */
export function structureMaterial(shared, layer, mirrored, slots, cut = false) {
  const m = layer === 'organ'
    ? new THREE.MeshPhysicalMaterial({ clearcoat: 0.42, clearcoatRoughness: 0.32 })
    : new THREE.MeshStandardMaterial()
  if (cut || layer === 'organ') m.side = THREE.DoubleSide
  if (cut) m.defines = { ...m.defines, CUT: 1 }
  const own = { uBase: { value: mirrored ? slots : 0 }, uMir: { value: mirrored ? -1 : 1 } }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, own)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${STATE_VERT}\nattribute vec4 aMix; varying vec4 vMix;\n${layer === 'muscle' ? 'attribute vec3 aFib; varying vec3 vFib;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${STATE_MOVE}\nvMix = aMix;\n${layer === 'muscle' ? 'vFib = aFib;' : ''}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_COMMON}\nvarying vec4 vMix; uniform float uExplode;\n${layer === 'muscle' ? 'varying vec3 vFib;' : ''}\n${HEIGHT[layer]}`)
      .replace('#include <clipping_planes_fragment>', `${FRAG_GATE}
        float ao = mix(vMix.x, vMix.y, clamp(uExplode + vSt.w, 0., 1.)); ${layer === 'muscle' ? 'ao = pow(ao, .72);' : ''} float rough = .6, rk = 0.; vec3 rp = vec3(0.); vec2 rw = vec2(0.);`)
      .replace('#include <color_fragment>', LAYERS[layer] + `
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.98, .72, .30) * (.35 + .65 * dot(diffuseColor.rgb, vec3(.33))) * 1.5, vSt.y * .62);
        ${layer === 'organ' ? 'if (!gl_FrontFacing) diffuseColor.rgb *= vec3(.42, .30, .28);' : ''}
        #ifdef CUT
          if (!gl_FrontFacing) diffuseColor.rgb = vec3(.70, .60, .46) * (.8 + .4 * nz(vObj * 1400.));
        #endif`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough, .08, 1.);')
      .replace('#include <normal_fragment_maps>', `
        #ifdef CUT
          if (!gl_FrontFacing) normal = normalize((viewMatrix * vec4(0., -1., 0., 0.)).xyz); else
        #endif
        { float h0 = relief(rp, rw); normal = bumped(normal, vec2(relief(rp + dFdx(rp), rw) - h0, relief(rp + dFdy(rp), rw) - h0) * rk, faceDirection); }`)
      .replace('#include <aomap_fragment>', `
        float aoS = clamp(ao * 1.12, 0., 1.);
        reflectedLight.indirectDiffuse *= aoS * aoS; reflectedLight.directDiffuse *= mix(.35, 1., aoS);
        reflectedLight.indirectSpecular *= aoS * aoS; reflectedLight.directSpecular *= aoS;
        #ifdef USE_CLEARCOAT
          clearcoatSpecularIndirect *= aoS * aoS; clearcoatSpecularDirect *= aoS;
        #endif`)
      .replace('#include <opaque_fragment>', `
        float rimK = 1. - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
        outgoingLight *= 1. - uInk * smoothstep(.5, 1., rimK) * (gl_FrontFacing ? 1. : 0.);
        ${FRAG_OUT}
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => `struct-${layer}-${cut ? 1 : 0}`
  return m
}

const PULSE = /* glsl */ `
float pulseWave(float len) { float f = fract(uTime * .85 - len / 430.); return exp(-pow((f - .12) / .055, 2.)) + .32 * exp(-pow((f - .30) / .07, 2.)); }
`

export function vesselMaterial(shared) {
  const m = new THREE.MeshPhysicalMaterial({ clearcoat: 0.7, clearcoatRoughness: 0.22 })
  const own = { uBase: { value: 0 }, uMir: { value: 1 } }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, own)
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>\n${STATE_VERT}\nattribute vec3 aInfo; varying vec3 vInfo; uniform float uTime; uniform float uFlow;\n${PULSE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed += objectNormal * aInfo.y * .001 * uFlow * .26 * pulseWave(aInfo.x);
        ${STATE_MOVE}\nvInfo = aInfo;`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\n${FRAG_COMMON}\nvarying vec3 vInfo; uniform float uTime; uniform float uFlow; uniform float uFill; uniform float uVivid;\n${PULSE}`)
      .replace('#include <clipping_planes_fragment>', `${FRAG_GATE}\nif (vInfo.x > uFill) discard;`)
      .replace('#include <color_fragment>', `
        vec3 p = vObj * 1000.; float n1 = nz(p * .35), n2 = nz(p * 1.6);
        vec3 red = mix(vec3(.43, .016, .011), vec3(.545, .032, .021), n1);
        red *= uVivid; red = mix(red, vec3(.90, .085, .05), vSt.y * .8);
        float wall = step(.5, vInfo.z) * step(vInfo.z, 1.5), lumen = step(1.5, vInfo.z);
        diffuseColor.rgb = mix(mix(red, vec3(.80, .42, .36), wall), vec3(.12, .004, .006), lumen);
        float beat = uFlow * pulseWave(vInfo.x); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1., .46, .34), min(beat, 1.) * .8);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = .42;')
      .replace('#include <normal_fragment_maps>', '{ float k = .035e-3 * min(vInfo.y, 3.) * (1. - smoothstep(.1, .5, length(fwidth(p)))); normal = bumped(normal, vec2(nz((p + dFdx(p)) * 1.6) - n2, nz((p + dFdy(p)) * 1.6) - n2) * k, faceDirection); }')
      .replace('#include <opaque_fragment>', `
        float rimK = 1. - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
        outgoingLight *= 1. - .42 * smoothstep(.45, 1., rimK);
        outgoingLight += diffuseColor.rgb * (vSt.y * .22 + min(beat, 1.) * .42);
        float front = smoothstep(uFill - 26., uFill, vInfo.x) * step(uFill, 9e5); outgoingLight = mix(outgoingLight, vec3(1., .16, .09), front * .7);
        ${FRAG_OUT}
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'vessel'
  return m
}

const PLAIN_VERT = extra => /* glsl */ `
${STATE_VERT}
${extra || ''}
void main() {
  vec3 transformed = position;
  ${STATE_MOVE}
  ${extra ? 'vInfo = aInfo;' : ''}
  gl_Position = projectionMatrix * viewMatrix * vec4(vWp, 1.);
}`

/** Штриховая линия на месте артерии, закрытой костью: приём с плаката 290А. */
export function hiddenVesselMaterial(shared) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uBase: { value: 0 }, uMir: { value: 1 }, uColor: { value: new THREE.Color('#c4281c') }, uAlpha: { value: 0 } },
    vertexShader: PLAIN_VERT('attribute vec3 aInfo; varying vec3 vInfo;'),
    fragmentShader: /* glsl */ `
      precision highp float; uniform float uAlpha; uniform vec3 uColor; uniform float uPx; uniform float uFill; varying vec4 vSt; varying vec4 vCol; varying vec3 vObj; varying vec3 vWp; varying vec3 vInfo;
      void main() {
        float a = max(uAlpha * vSt.w * (1. - vSt.z * .85), vSt.y) * step(.5, vSt.x);
        if (a < .02 || vInfo.x > uFill || vInfo.z > .5) discard;
        float rp = vInfo.y * .001 / uPx, per = exp2(floor(log2(max(uPx * 1000. * mix(15., 6.5, smoothstep(3., 6., rp)), 1.)) + .5));
        if (fract(vInfo.x / per) > mix(.58, .5, smoothstep(3., 6., rp))) discard;
        gl_FragColor = vec4(uColor, a * .82);
        #include <colorspace_fragment>
      }`,
    depthFunc: THREE.GreaterDepth, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  })
}

/** Глубина для теней: те же сдвиги и та же видимость. */
export function depthMaterial(shared, mirrored, slots, vessel, cut) {
  const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide })
  const own = { uBase: { value: mirrored ? slots : 0 }, uMir: { value: mirrored ? -1 : 1 } }
  if (cut) m.defines = { ...m.defines, CUT: 1 }
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, own)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${STATE_VERT}\n${vessel ? 'attribute vec3 aInfo; varying vec3 vInfo;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\n${STATE_MOVE}\n${vessel ? 'vInfo = aInfo;' : ''}`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vSt; varying vec4 vCol; varying vec3 vObj; varying vec3 vWp; varying float vCut; ${vessel ? 'varying vec3 vInfo; uniform float uFill;' : ''}
      float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }`).replace('#include <clipping_planes_fragment>', `${FRAG_GATE}\n${vessel ? 'if (vInfo.x > uFill) discard;' : ''}`)
  }
  m.customProgramCacheKey = () => `depth-${vessel ? 1 : 0}-${cut ? 1 : 0}`
  return m
}

/** Номер детали в цвет: для выбора нажатием. */
export function pickMaterial(shared, mirrored, slots, vessel, cut) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, uBase: { value: mirrored ? slots : 0 }, uMir: { value: mirrored ? -1 : 1 } },
    defines: cut ? { CUT: 1 } : {}, side: THREE.DoubleSide, blending: THREE.NoBlending,
    vertexShader: PLAIN_VERT('').replace('void main() {', 'varying float vId;\nvoid main() { vId = aPart + uBase + 1.;'),
    fragmentShader: /* glsl */ `
      precision highp float; varying float vCut; varying vec4 vSt; varying vec4 vCol; varying vec3 vObj; varying vec3 vWp; varying float vId;
      void main() {
        if (vSt.x < .5) discard;
        #ifdef CUT
          if (-vObj.y > vCut) discard;
        #endif
        float i = floor(vId + .5); gl_FragColor = vec4(mod(i, 256.) / 255., floor(i / 256.) / 255., ${vessel ? '1.' : '0.'}, 1.);
      }`,
  })
}

/** Наружный контур тела одной чёрной линией, как на плакатах. */
export function outlineMaterials(shared) {
  const mask = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.AlwaysStencilFunc, stencilZPass: THREE.ReplaceStencilOp, transparent: true })
  const line = new THREE.ShaderMaterial({
    uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uW: { value: 2.2 }, uColor: { value: new THREE.Color('#1a1d1b') }, uAlpha: { value: 0 }, uFocus: { value: new THREE.Vector4(0, 0, 1, 10) } },
    vertexShader: /* glsl */ `
      uniform vec2 uRes; uniform float uW; varying vec3 vWp;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.); vWp = w.xyz; vec4 c = projectionMatrix * viewMatrix * w;
        vec3 n = normalize(mat3(viewMatrix) * mat3(modelMatrix) * normal); vec2 d = n.xy / max(length(n.xy), 1e-4);
        c.xy += d * uW * 2. / uRes * c.w; gl_Position = c;
      }`,
    fragmentShader: /* glsl */ `
      precision highp float; uniform vec3 uColor; uniform float uAlpha; uniform vec4 uFocus; varying vec3 vWp;
      void main() { float f = 1. - smoothstep(uFocus.w * .8, uFocus.w * 1.35, distance(vWp, uFocus.xyz)); if (uAlpha * f < .01) discard; gl_FragColor = vec4(uColor, uAlpha * f);
        #include <colorspace_fragment>
      }`,
    side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp,
  })
  return { mask, line }
}
