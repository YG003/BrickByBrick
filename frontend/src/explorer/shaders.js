// All GLSL for the BrickByBrick model. World units are kilometres, y is up.
// Every surface is lit by the same function (lit) so day, dusk and night always agree.

export const COMMON = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DShadow;
uniform vec3 uSunDir, uSunCol, uSkyDir, uSkyTop, uSkyHor, uBounce, uFogCol, uFogUp;
uniform float uFog0, uFog1, uNight, uAcc, uYear, uTime, uMirror, uWaterY;
uniform int uPick;
uniform vec3 uRamp[6];
uniform vec3 uEmber[6];
uniform float uStop[6];
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 toLin(vec3 c){ return pow(c, vec3(2.2)); }
vec3 rampAt(float t){
  vec3 c = uRamp[0];
  for (int i = 1; i < 6; i++) c = mix(c, uRamp[i], clamp((t - uStop[i-1]) / (uStop[i] - uStop[i-1]), 0., 1.));
  return toLin(c);
}
vec3 emberAt(float t){
  vec3 c = uEmber[0];
  for (int i = 1; i < 6; i++) c = mix(c, uEmber[i], clamp((t - uStop[i-1]) / (uStop[i] - uStop[i-1]), 0., 1.));
  return toLin(c);
}
float ease(float x){ x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
`

// Light. Two depth maps: one from the sun, one from the sky.
// While you move, the sky map looks straight down and gives a quick soft occlusion.
// When you stop, the sky map is aimed at a new random point of the sky every frame and the
// results are averaged, which converges on true soft daylight.
export const LIGHT = /* glsl */ `
uniform mat4 uSunM, uSkyM;
uniform sampler2DShadow uSunMap, uSkyMap;
uniform float uTexel, uSkySpan, uAoR;
float tapSun(vec3 p, vec3 n){
  float k = 1. - clamp(dot(n, uSunDir), 0., 1.);
  vec4 q = uSunM * vec4(p + n * uTexel * (.8 + 2.2 * k), 1.);
  if (any(lessThan(q.xyz, vec3(0.))) || any(greaterThan(q.xyz, vec3(1.)))) return 1.;
  q.z -= .0003;
  if (uAcc > .5) return texture(uSunMap, q.xyz);
  vec2 px = 1.25 / vec2(textureSize(uSunMap, 0));
  float s = 0.;
  for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) s += texture(uSunMap, vec3(q.xy + vec2(i, j) * px, q.z));
  return s / 9.;
}
float tapSky(vec3 p, vec3 n){
  float k = 1. - clamp(dot(n, uSkyDir), 0., 1.);
  vec4 q = uSkyM * vec4(p + n * uTexel * (.8 + 2.2 * k), 1.);
  if (any(lessThan(q.xyz, vec3(0.))) || any(greaterThan(q.xyz, vec3(1.)))) return 1.;
  return texture(uSkyMap, vec3(q.xy, q.z - .0003));
}
float quickAO(vec3 p, vec3 n){
  float a = 6.2832 * fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(.06711, .00584)))), s = 0.;
  vec3 o = p + n * uAoR * .45;
  for (int i = 0; i < 10; i++){
    float r = sqrt((float(i) + .5) / 10.) * uAoR, t = a + float(i) * 2.39996;
    vec4 q = uSkyM * vec4(o + vec3(cos(t) * r, r * .55 + uTexel, sin(t) * r), 1.);
    s += texture(uSkyMap, q.xyz);
  }
  return mix(.3, 1., s / 10.);
}
vec3 lit(vec3 alb, vec3 n, vec3 p){
  float nl = max(dot(n, uSunDir), 0.);
  float s = nl > 0. ? tapSun(p, n) : 0.;
  vec3 sky; float up = .5 + .5 * n.y;
  if (uAcc > .5) {
    float c = max(dot(n, uSkyDir), 0.);
    float v = c > 0. ? tapSky(p, n) : 0.;
    sky = mix(uSkyHor, uSkyTop, uSkyDir.y) * c * v * 2. + uBounce * (1. - .75 * up) * .8;
  } else {
    float ao = quickAO(p, n);
    sky = (mix(uSkyHor, uSkyTop, mix(.42, .667, n.y)) * up + uBounce * (1. - .75 * up)) * ao;
  }
  return alb * (uSunCol * nl * s + sky);
}
vec3 fog(vec3 c, vec3 p){
  vec3 v = p - cameraPosition; float d = length(v);
  float f = smoothstep(uFog0, uFog1, d);
  vec3 h = mix(uFogCol, uFogUp, clamp(v.y / d * 3., 0., 1.));
  return mix(c, h, f);
}
`

const HEX_COMMON = /* glsl */ `
attribute vec4 aV;            // corner x, corner z, kind (0 foot, 1 edge, 2 crown), position along the side
attribute vec4 iC;            // centre x, centre z, row in the price table, borough
uniform sampler2D uTab;
uniform int uTA, uTB, uHover;
uniform float uTMix, uFA, uFB, uFMix, uGrow, uDive, uR;
uniform vec2 uDiveC;
varying vec3 vP; varying vec3 vN; varying vec4 vD; varying vec3 vB;
vec3 cell(int id, int t){
  float y = clamp(uYear, 0., 30.); int a = int(floor(y)), b = min(a + 1, 30);
  return mix(texelFetch(uTab, ivec2(t * 31 + a, id), 0).rgb, texelFetch(uTab, ivec2(t * 31 + b, id), 0).rgb, fract(y));
}
void column(){
  int id = int(iC.z + .5);
  float far = length(iC.xy);
  float w = ease(uTMix * 1.7 - far / 46.);
  vec3 v = mix(cell(id, uTA), cell(id, uTB), w);
  if (v.z > .001) v.y /= v.z;
  float inA = uFA < -.5 ? 1. : step(abs(iC.w - uFA), .5), inB = uFB < -.5 ? 1. : step(abs(iC.w - uFB), .5);
  float f = mix(inA, inB, ease(uFMix * 1.6 - far / 60.));
  float g = uGrow * 2.2 - far / 34.; g = clamp(g, 0., 1.); g = 1. - pow(1. - g, 3.);
  float h = max(v.x * g * f, .028);
  float sink = ease(uDive * 2.6 - length(iC.xy - uDiveC) / 22.);
  h *= 1. - sink;
  float b = min(.035, h * .4), r = uR - (aV.z > 1.5 ? b : 0.);
  float y = aV.z < .5 ? 0. : aV.z < 1.5 ? h - b : h;
  if (id == uHover) y += aV.z < .5 ? 0. : .12;
  vP = vec3(iC.x + aV.x * r, y - sink * .06, iC.y + aV.y * r);
  vN = normal;
  vD = vec4(v.y, smoothstep(0., .12, v.z) * f * smoothstep(0., .1, g), h, float(id));
  vB = vec3(aV.w, aV.z, id == uHover ? 1. : 0.);
}
`
export const HEX_V =
  COMMON + HEX_COMMON + `void main(){ column(); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`
export const HEX_F =
  COMMON +
  LIGHT +
  /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec4 vD; varying vec3 vB;
void main(){
  if (uPick == 1) { float i = floor(vD.w + .5) + 1.; gl_FragColor = vec4(mod(i, 256.) / 255., floor(i / 256.) / 255., 1. / 255., 1.); return; }
  if (uMirror > .5 && vP.y < uWaterY) discard;
  vec3 n = normalize(vN);
  vec3 plaster = vec3(.83, .835, .83);
  vec3 brick = rampAt(vD.x);
  float side = 1. - step(.5, n.y), line = 0., tone = 1.;
  // running-bond brickwork: one course is fifty thousand pounds
  float C = .105, v = vP.y / C, row = floor(v), u = vB.x * 2. + mod(row, 2.) * .5;
  float fv = fwidth(v) * C + 1e-6, fu = fwidth(vB.x * 2.) * .197 + 1e-6, w = .0075;
  float dv = (.5 - abs(fract(v) - .5)) * C, du = (.5 - abs(fract(u) - .5)) * .197;
  float lv = (1. - smoothstep(w - fv * .5, w + fv, dv)) * clamp(2.4 * w / fv, 0., 1.);
  float lu = (1. - smoothstep(w - fu * .5, w + fu, du)) * clamp(1.6 * w / fu, 0., 1.);
  line = max(lv, lu) * side;
  float near = clamp(.03 / max(fv, fu), 0., 1.);
  tone = mix(1., .88 + .24 * hash(vec2(floor(u) + vD.w * 7., row)), side * near);
  vec3 alb = mix(plaster, brick * tone, vD.y);
  alb = mix(alb, alb * .55 + .05, line * vD.y);
  alb = mix(alb, alb * 1.25 + .06, vB.z);
  vec3 c = lit(alb, n, vP);
  // night: the same bricks, glowing as if they were still in the kiln
  vec3 em = emberAt(vD.x) * vD.y;
  float heat = side > .5 ? mix(.28, 1.05, pow(clamp(vP.y / max(vD.z, .1), 0., 1.), 1.5)) : 1.25;
  c += smoothstep(.4, 1., uNight) * em * heat * (1. - .85 * line) * tone * (1. + .6 * vB.z);
  gl_FragColor = vec4(fog(c, vP), 1.);
}`

export const FLAT_V =
  COMMON +
  /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec2 vR;
attribute vec2 aR;
uniform float uLift;
void main(){ vP = (modelMatrix * vec4(position, 1.)).xyz; vN = normalize(mat3(modelMatrix) * normal); vR = aR; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`
export const FLAT_F =
  COMMON +
  LIGHT +
  /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec2 vR;
uniform vec3 uAlb, uGlow; uniform float uAlpha, uEdge, uRoad; uniform vec2 uC;
void main(){
  if (uPick == 1) { gl_FragColor = vec4(0.); return; }
  if (uMirror > .5 && vP.y < uWaterY) discard;
  vec3 n = normalize(vN); if (dot(n, cameraPosition - vP) < 0.) n = -n;
  vec3 c = lit(uAlb, n, vP);
  if (uRoad > .5) {
    // night traffic: head lamps one way, tail lamps the other, keeping left
    float dir = vR.y > 0. ? 1. : -1., s = vR.x / .055 - dir * uTime * .16, id = floor(s), f = fract(s) - .5;
    float on = step(hash(vec2(id, dir * 3. + floor(vR.x))), .42);
    float lane = exp(-pow((abs(vR.y) - .45) * 5., 2.));
    float car = exp(-pow(f * 24., 2.)) * lane * on;
    c += uNight * (uGlow + car * (dir > 0. ? vec3(5., 4.2, 2.9) : vec3(3.6, .45, .22)));
  }
  c = fog(c, vP);
  if (uEdge > 0.) { float d = length(vP.xz - uC); c = mix(c, uFogCol, smoothstep(uEdge * .72, uEdge, d)); }
  gl_FragColor = vec4(c, uAlpha);
}`

export const WATER_F =
  COMMON +
  LIGHT +
  /* glsl */ `
varying vec3 vP; varying vec3 vN; varying vec2 vR;
uniform sampler2D uMirrorMap; uniform mat4 uMirrorM; uniform float uHasMirror, uAlpha, uEdge, uScale; uniform vec2 uC;
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
void main(){
  if (uPick == 1) { gl_FragColor = vec4(0.); return; }
  vec2 q = vP.xz * uScale; float t = uTime * .5;
  vec2 g = vec2(n2(q + t) - n2(q + vec2(5.2, 1.3) - t), n2(q * 1.7 - t * 1.3) - n2(q * 1.7 + vec2(3.1, 7.7) + t));
  vec3 V = normalize(cameraPosition - vP);
  float calm = clamp(1. - fwidth(q.x) * .8, .15, 1.);
  vec3 n = normalize(vec3(g.x * .06 * calm, 1., g.y * .06 * calm));
  float fr = .035 + .965 * pow(1. - max(dot(n, V), 0.), 4.2);
  vec3 deep = mix(vec3(.10, .24, .31), vec3(.006, .014, .022), uNight);
  vec3 body = lit(deep, vec3(0., 1., 0.), vP) * 1.5;
  vec3 r = reflect(-V, n);
  vec3 ref = mix(uSkyHor, uSkyTop, clamp(r.y, 0., 1.)) * mix(1.25, 1., uNight);
  if (uHasMirror > .5) {
    vec4 m = uMirrorM * vec4(vP, 1.); vec2 uv = m.xy / m.w + n.xz * vec2(.35, .5);
    vec3 a = texture2D(uMirrorMap, uv).rgb, b = texture2D(uMirrorMap, uv + vec2(0., .012) * calm).rgb, d = texture2D(uMirrorMap, uv - vec2(0., .012) * calm).rgb;
    ref = (a * 2. + b + d) * .25;
  }
  vec3 c = mix(body, ref, clamp(fr * 1.5 + .06, 0., 1.));
  float sp = pow(max(dot(r, uSunDir), 0.), 220.) * tapSun(vP, vec3(0., 1., 0.));
  c += uSunCol * sp * 1.6;
  c = fog(c, vP);
  if (uEdge > 0.) { float d = length(vP.xz - uC); c = mix(c, uFogCol, smoothstep(uEdge * .72, uEdge, d)); }
  gl_FragColor = vec4(c, uAlpha);
}`

const BLD_COMMON = /* glsl */ `
attribute vec4 aP;     // x, y, z in decimetres from the place centre, building number
attribute vec4 aN;     // normal, roof flag
attribute vec4 aI;     // sale location (0 none), first new-build year + 1 (0 none), metres along the wall x 10, roof height in dm
uniform sampler2D uLoc; uniform vec2 uC; uniform float uRise, uHoverLoc;
varying vec3 vP; varying vec3 vN; varying vec4 vD; varying vec4 vF;
void bld(){
  vec2 xz = aP.xz * 1e-4;
  float g = aI.y > .5 ? ease(uYear - (aI.y - 2.)) : 1.;
  float r = clamp(uRise * 2.1 - length(xz) / 2.9, 0., 1.); r = 1. - pow(1. - r, 3.);
  float y = aP.y * g * r;
  vP = vec3(uC.x + xz.x, y * 1e-4, uC.y + xz.y);
  vN = aN.xyz;
  float loc = aI.x;
  vec2 v = vec2(0.);
  if (loc > .5) {
    int i = int(loc - .5), yr = int(floor(uYear)), y2 = min(yr + 1, 30);
    ivec2 o = ivec2((i % 4) * 31, i / 4);
    v = mix(texelFetch(uLoc, o + ivec2(yr, 0), 0).rg, texelFetch(uLoc, o + ivec2(y2, 0), 0).rg, fract(uYear));
    if (v.y > .001) v.x /= v.y;
  }
  vD = vec4(v, loc, aP.w);
  vF = vec4(aI.z * .1, y * .1, aN.w, aI.w * .1 * g * r);
}
`
export const BLD_V =
  COMMON +
  BLD_COMMON +
  `void main(){ bld(); gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); if (vF.w < .4) gl_Position = vec4(2., 2., 2., 1.); }`
export const BLD_F =
  COMMON +
  LIGHT +
  /* glsl */ `
uniform float uHoverLoc;
varying vec3 vP; varying vec3 vN; varying vec4 vD; varying vec4 vF;
void main(){
  if (uPick == 1) { float i = floor(vD.z + .5); gl_FragColor = vec4(mod(i, 256.) / 255., floor(i / 256.) / 255., 2. / 255., 1.); return; }
  vec3 n = normalize(vN); float side = 1. - vF.z, h1 = hash(vec2(vD.w, 3.));
  vec3 plaster = vec3(.86, .86, .85) * (.93 + .09 * h1);
  float on = smoothstep(.0, 1., vD.y), hot = (uHoverLoc > .5 && abs(vD.z - uHoverLoc) < .5) ? 1. : 0.;
  vec3 alb = mix(plaster, rampAt(vD.x), on);
  // floors and windows, drawn only when they are big enough on screen to be seen
  vec2 cellS = vec2(3.1, 3.4), q = vec2(vF.x, vF.y) / cellS, id = floor(q), f = fract(q);
  vec2 fw = fwidth(q); float det = side * clamp(1.15 - max(fw.x, fw.y) * 1.5, 0., 1.);
  float win = smoothstep(.14, .14 + fw.x, f.x) * smoothstep(.14, .14 + fw.x, 1. - f.x) * smoothstep(.22, .22 + fw.y, f.y) * smoothstep(.12, .12 + fw.y, 1. - f.y);
  float slab = side * clamp(1.1 - fw.y * 1.6, 0., 1.) * (1. - smoothstep(.05, .05 + fw.y, abs(f.y - .5) * -2. + 1.));
  alb *= 1. - .20 * win * det - .10 * slab * (1. - det);
  alb = mix(alb, alb * 1.3 + .05, hot);
  vec3 c = lit(alb, n, vP);
  float tall = smoothstep(25., 70., vF.w), deep = smoothstep(.4, 1., uNight);
  float p = mix(mix(.10, .26, tall), .46, on);
  float litw = step(hash(id + vD.w * 13.7), p) * (.5 + .7 * hash(id * 1.7 + vD.w));
  vec3 wc = mix(mix(vec3(1., .72, .42), vec3(.72, .86, 1.), step(.55, h1) * tall), mix(vec3(1., .6, .3), emberAt(vD.x) * 1.3 + vec3(.14, .06, .02), deep), on);
  float glow = mix(p * .30, win * litw, det);
  c += uNight * side * wc * glow * mix(1.5, 2.3, on) + deep * vF.z * on * emberAt(vD.x) * .16;
  c += uNight * hot * vec3(.12, .08, .05);
  gl_FragColor = vec4(fog(c, vP), 1.);
}`

export const TREE_V =
  COMMON +
  /* glsl */ `
attribute vec4 iT; uniform vec2 uC; uniform float uRise;
varying vec3 vP; varying vec3 vN; varying float vH;
void main(){
  float s = iT.z * clamp(uRise * 3. - 1.2 - length(iT.xy) / 3., 0., 1.);
  vP = vec3(uC.x + iT.x, 0., uC.y + iT.y) + vec3(position.x, position.y * 1.12 + .95, position.z) * s;
  vN = normal; vH = iT.w; gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.); }`
export const TREE_F =
  COMMON +
  LIGHT +
  /* glsl */ `
varying vec3 vP; varying vec3 vN; varying float vH;
void main(){ if (uPick == 1) { gl_FragColor = vec4(0.); return; }
  gl_FragColor = vec4(fog(lit(mix(vec3(.36, .47, .33), vec3(.50, .58, .40), vH), normalize(vN), vP), vP), 1.); }`

export const DEPTH_F = `precision highp float; void main(){ gl_FragColor = vec4(1.); }`

export const SKY_V = `varying vec2 vU; void main(){ vU = position.xy; gl_Position = vec4(position.xy, 1., 1.); }`
export const SKY_F =
  COMMON +
  /* glsl */ `
varying vec2 vU; uniform mat4 uInv;
void main(){
  if (uPick == 1) { gl_FragColor = vec4(0.); return; }
  vec4 a = uInv * vec4(vU, 1., 1.); vec3 d = normalize(a.xyz / a.w - cameraPosition);
  vec3 c = mix(uFogCol, uFogUp, clamp(d.y * 3., 0., 1.));
  gl_FragColor = vec4(c, 1.);
}`

export const QUAD_V = `varying vec2 vU; void main(){ vU = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`
export const MIX_F = `precision highp float; varying vec2 vU; uniform sampler2D uA, uB; uniform float uK;
void main(){ gl_FragColor = mix(texture2D(uA, vU), texture2D(uB, vU), uK); }`
export const BRIGHT_F = `precision highp float; varying vec2 vU; uniform sampler2D uA, uB; uniform float uK, uCut;
void main(){ vec3 c = mix(texture2D(uA, vU).rgb, texture2D(uB, vU).rgb, uK); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(min(c * smoothstep(uCut, uCut * 2.2, m), vec3(4.)), 1.); }`
export const BLUR_F = `precision highp float; varying vec2 vU; uniform sampler2D uA; uniform vec2 uD;
void main(){ vec3 c = texture2D(uA, vU).rgb * .1964;
 c += (texture2D(uA, vU + uD * 1.41).rgb + texture2D(uA, vU - uD * 1.41).rgb) * .2969;
 c += (texture2D(uA, vU + uD * 3.29).rgb + texture2D(uA, vU - uD * 3.29).rgb) * .0945;
 c += (texture2D(uA, vU + uD * 5.18).rgb + texture2D(uA, vU - uD * 5.18).rgb) * .0104; gl_FragColor = vec4(c, 1.); }`
export const FINAL_F = /* glsl */ `precision highp float; varying vec2 vU;
uniform sampler2D uA, uB, uG1, uG2; uniform float uK, uGlowAmt, uExp; uniform vec2 uRes;
vec3 neutral(vec3 c){ float s = .76;
  float p = max(c.r, max(c.g, c.b)); if (p < s) return c; float d = 1. - s, q = 1. - d * d / (p + d - s); c *= q / p;
  return mix(c, vec3(q), 1. - 1. / (.15 * (p - q) + 1.)); }
void main(){
  vec3 c = mix(texture2D(uA, vU).rgb, texture2D(uB, vU).rgb, uK);
  c += (texture2D(uG1, vU).rgb * .55 + texture2D(uG2, vU).rgb * .75) * uGlowAmt;
  vec2 q = vU - .5; c *= 1. - .22 * smoothstep(.25, .95, length(q * vec2(1.05, 1.)) * 1.2);
  c = neutral(c * uExp);
  c = pow(max(c, 0.), vec3(1. / 2.2));
  float r = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (r - .5) / 255., 1.);
}`
