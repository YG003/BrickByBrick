// The BrickByBrick model: one continuous scene from all of London down to a single building.
import * as T from 'three'
import * as S from './shaders.js'
import { CLAY, EMBER, STOPS, clamp, lin, lp, mix, rgb } from './colour.js'

export const HEIGHT = 2.1e-6 // kilometres of column per pound, so £50,000 is one course 105 m high
export const TALLEST = 3.2e6 // columns stop growing at £3.2m so one mansion cannot hide its neighbours
export const MIN_SALES = 10 // an area needs this many sales in a year to get a column
const ease = (x) => {
  x = clamp(x, 0, 1)
  return x * x * x * (x * (x * 6 - 15) + 10)
}

// Three moments of light. Everything in between is interpolated, so the sun really sets.
const LIGHTS = [
  {
    az: 236,
    el: 37,
    sun: [1.3, 1.15, 0.96],
    top: [0.36, 0.46, 0.6],
    hor: [0.52, 0.57, 0.6],
    bounce: [0.34, 0.31, 0.28],
    fog: '#c2e0e8',
    up: '#86bcd2',
    paper: '#93c3d2',
    night: 0,
    exp: 0.95,
    glow: 0.1,
  },
  {
    az: 262,
    el: 11,
    sun: [2.05, 0.98, 0.46],
    top: [0.2, 0.23, 0.42],
    hor: [0.58, 0.37, 0.36],
    bounce: [0.26, 0.17, 0.14],
    fog: '#efc8b4',
    up: '#8f94b8',
    paper: '#7b91a8',
    night: 0.32,
    exp: 1.02,
    glow: 0.5,
  },
  {
    az: 300,
    el: 46,
    sun: [0.036, 0.054, 0.094],
    top: [0.011, 0.02, 0.04],
    hor: [0.018, 0.03, 0.048],
    bounce: [0.012, 0.01, 0.011],
    fog: '#12242f',
    up: '#0a141c',
    paper: '#17303d',
    night: 1,
    exp: 1.1,
    glow: 0.42,
  },
]
// Light is blended the way eyes see it, not by raw energy. Blending raw energy stays bright for most
// of a sunset and then drops into darkness at the very end.
const GAMMA = 2.2
const seen = (v) => new T.Vector3(...v.map((c) => c ** (1 / GAMMA)))
const LQ = LIGHTS.map((l) => ({
  ...l,
  sun: seen(l.sun),
  top: seen(l.top),
  hor: seen(l.hor),
  bounce: seen(l.bounce),
  fog: seen(lin(l.fog).toArray()),
  up: seen(lin(l.up).toArray()),
  paper: seen(lin(l.paper).toArray()),
  night: l.night ** (1 / GAMMA),
}))
const blend = (out, a, b, f) => {
  out.lerpVectors(a, b, f)
  return out.set(out.x ** GAMMA, out.y ** GAMMA, out.z ** GAMMA)
}

export class Engine {
  constructor(canvas, opts = {}) {
    this.cv = canvas
    this.opts = opts
    const R = (this.R = new T.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: !!opts.keep,
    }))
    R.outputColorSpace = T.LinearSRGBColorSpace
    R.autoClear = false
    R.shadowMap.enabled = false
    R.debug.checkShaderErrors = !!opts.debug
    this.phone = Math.min(screen.width, screen.height) < 600
    this.maxDpr = Math.min(window.devicePixelRatio || 1, 2)
    this.dpr = this.phone ? Math.min(this.maxDpr, 1.5) : this.maxDpr
    this.U = {
      uSunDir: { value: new T.Vector3(0, 1, 0) },
      uSunCol: { value: new T.Vector3() },
      uSkyDir: { value: new T.Vector3(0, 1, 0) },
      uSkyTop: { value: new T.Vector3() },
      uSkyHor: { value: new T.Vector3() },
      uBounce: { value: new T.Vector3() },
      uFogCol: { value: new T.Vector3() },
      uFogUp: { value: new T.Vector3() },
      uFog0: { value: 1e4 },
      uFog1: { value: 2e4 },
      uNight: { value: 0 },
      uAcc: { value: 0 },
      uYear: { value: 0 },
      uTime: { value: 0 },
      uMirror: { value: 0 },
      uWaterY: { value: -0.004 },
      uPick: { value: 0 },
      uRamp: { value: CLAY.map(rgb) },
      uEmber: { value: EMBER.map(rgb) },
      uStop: { value: STOPS },
      uSunM: { value: new T.Matrix4() },
      uSkyM: { value: new T.Matrix4() },
      uSunMap: { value: null },
      uSkyMap: { value: null },
      uTexel: { value: 0.02 },
      uSkySpan: { value: 1 },
      uAoR: { value: 1 },
    }
    this.scene = new T.Scene()
    this.scene.matrixWorldAutoUpdate = true
    this.cam = new T.PerspectiveCamera(23, 1, 1, 400)
    this.mcam = new T.PerspectiveCamera()
    this.sunCam = new T.OrthographicCamera()
    this.skyCam = new T.OrthographicCamera()
    const sm = this.phone ? 1024 : 2048
    this.sunRT = this.depthRT(sm)
    this.skyRT = this.depthRT(this.phone ? 768 : 1536)
    this.U.uSunMap.value = this.sunRT.depthTexture
    this.U.uSkyMap.value = this.skyRT.depthTexture
    this.pickRT = new T.WebGLRenderTarget(1, 1, { type: T.UnsignedByteType })
    // state
    this.view = { x: 1.6, z: 1.8, y: 0, d: 103, az: 2, el: 49 }
    this.goal = { ...this.view }
    this.pad = { l: 0, r: 0, t: 0, b: 0 }
    this.padNow = { ...this.pad }
    this.year = 0
    this.yearGoal = 0
    this.tod = 0
    this.todGoal = 0
    this.todAim = 0 // moves steadily to the goal; tod follows it on a spring, so it eases in and out
    this.todSpeed = 0
    this.fade = 0 // 1 to 0 while the picture that was on screen dissolves into the new light
    this.was = { tod: 0, exp: 1, glow: 0, cut: 1 }
    this.grow = 0
    this.dive = 0
    this.rise = 0
    this.place = null
    this.places = {}
    this.tween = null
    this.samples = 0
    this.dirty = true
    this.hover = -1
    this.hoverLoc = 0
    this.listeners = []
    this.slow = 0
    this.quads()
    this.sky()
    this.resize()
    this.calm = matchMedia('(prefers-reduced-motion: reduce)')
  }

  depthRT(n) {
    const d = new T.DepthTexture(n, n, T.UnsignedIntType)
    d.format = T.DepthFormat
    d.compareFunction = T.LessEqualCompare
    d.minFilter = d.magFilter = T.LinearFilter
    return new T.WebGLRenderTarget(n, n, { depthTexture: d, depthBuffer: true, generateMipmaps: false })
  }

  // a material and its depth-only twin, which share a vertex shader
  mat(vs, fs, uniforms = {}, o = {}) {
    const u = { ...this.U, ...uniforms }
    const { noCast, ...options } = o // noCast: this surface throws no shadow
    const m = new T.ShaderMaterial({ vertexShader: vs, fragmentShader: fs, uniforms: u, ...options })
    if (!noCast) {
      const ud = { ...u }
      delete ud.uSunMap
      delete ud.uSkyMap
      m.userData.depth = new T.ShaderMaterial({
        vertexShader: vs,
        fragmentShader: S.DEPTH_F,
        uniforms: ud,
        side: o.side ?? T.FrontSide,
      })
    }
    return m
  }

  quads() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    this.qs = new T.Scene()
    this.qm = new T.Mesh(g)
    this.qm.frustumCulled = false
    this.qs.add(this.qm)
    this.qc = new T.Camera()
    const q = (fs, u) =>
      new T.ShaderMaterial({
        vertexShader: S.QUAD_V,
        fragmentShader: fs,
        uniforms: u,
        depthTest: false,
        depthWrite: false,
      })
    this.mMix = q(S.MIX_F, { uA: { value: null }, uB: { value: null }, uK: { value: 0 } })
    this.mBright = q(S.BRIGHT_F, {
      uA: { value: null },
      uB: { value: null },
      uK: { value: 0 },
      uCut: { value: 0.9 },
    })
    this.mBlur = q(S.BLUR_F, { uA: { value: null }, uD: { value: new T.Vector2() } })
    this.mFinal = q(S.FINAL_F, {
      uA: { value: null },
      uB: { value: null },
      uG1: { value: null },
      uG2: { value: null },
      uK: { value: 0 },
      uGlowAmt: { value: 0 },
      uExp: { value: 1 },
      uRes: { value: new T.Vector2() },
    })
  }

  pass(m, rt) {
    this.qm.material = m
    this.R.setRenderTarget(rt)
    this.R.render(this.qs, this.qc)
  }

  sky() {
    const g = this.qm.geometry
    this.uInv = { value: new T.Matrix4() }
    const m = new T.ShaderMaterial({
      vertexShader: S.SKY_V,
      fragmentShader: S.SKY_F,
      uniforms: { ...this.U, uInv: this.uInv },
      depthTest: false,
      depthWrite: false,
    })
    this.skyMesh = new T.Mesh(g, m)
    this.skyMesh.frustumCulled = false
    this.skyMesh.renderOrder = -10
    this.skyMesh.userData.noCast = true
    this.scene.add(this.skyMesh)
  }

  flat(pos, idx, k, y, alb, o = {}) {
    const n = pos.length / 2,
      p = new Float32Array(n * 3),
      nn = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      p[i * 3] = pos[i * 2] * k
      p[i * 3 + 1] = 0
      p[i * 3 + 2] = -pos[i * 2 + 1] * k
      nn[i * 3 + 1] = 1
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    g.setAttribute('normal', new T.BufferAttribute(nn, 3))
    g.setAttribute('aR', new T.BufferAttribute(new Float32Array(n * 2), 2))
    g.setIndex(new T.BufferAttribute(new Uint32Array(idx), 1))
    const u = {
      uAlb: { value: alb },
      uGlow: { value: new T.Vector3() },
      uAlpha: { value: 1 },
      uEdge: { value: o.edge || 0 },
      uRoad: { value: 0 },
      uC: { value: o.c || new T.Vector2() },
      ...(o.u || {}),
    }
    const m = new T.Mesh(
      g,
      this.mat(S.FLAT_V, o.water ? S.WATER_F : S.FLAT_F, u, {
        side: T.DoubleSide,
        noCast: !!o.noCast,
        transparent: !!o.transparent,
        ...(o.off
          ? { polygonOffset: true, polygonOffsetFactor: -o.off, polygonOffsetUnits: -o.off * 4 }
          : {}),
      }),
    )
    m.position.y = y
    m.frustumCulled = false
    m.userData.noCast = !!o.noCast
    m.renderOrder = o.order || 0
    return m
  }

  walls(q, k, y0, y1, alb, o = {}) {
    const n = q.length / 4,
      p = new Float32Array(n * 12),
      nn = new Float32Array(n * 12),
      ix = new Uint32Array(n * 6)
    for (let i = 0; i < n; i++) {
      const ax = q[i * 4] * k,
        az = -q[i * 4 + 1] * k,
        bx = q[i * 4 + 2] * k,
        bz = -q[i * 4 + 3] * k,
        l = Math.hypot(bx - ax, bz - az) || 1,
        nx = -(bz - az) / l,
        nz = (bx - ax) / l
      p.set([ax, y0, az, bx, y0, bz, bx, y1, bz, ax, y1, az], i * 12)
      for (let j = 0; j < 4; j++) nn.set([nx * (o.flip || 1), 0, nz * (o.flip || 1)], i * 12 + j * 3)
      ix.set(
        [0, 1, 2, 0, 2, 3].map((v) => v + i * 4),
        i * 6,
      )
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(p, 3))
    g.setAttribute('normal', new T.BufferAttribute(nn, 3))
    g.setAttribute('aR', new T.BufferAttribute(new Float32Array(n * 8), 2))
    g.setIndex(new T.BufferAttribute(ix, 1))
    const m = new T.Mesh(
      g,
      this.mat(
        S.FLAT_V,
        S.FLAT_F,
        {
          uAlb: { value: alb },
          uGlow: { value: new T.Vector3() },
          uAlpha: { value: 1 },
          uEdge: { value: o.edge || 0 },
          uRoad: { value: 0 },
          uC: { value: o.c || new T.Vector2() },
        },
        { side: T.DoubleSide },
      ),
    )
    m.frustumCulled = false
    return m
  }

  ribbon(seg, w, k, y, alb, o = {}) {
    // seg: [ax, ay, bx, by] rows, or roads as [points, class] chains
    const P = [],
      N = [],
      A = [],
      I = []
    let v = 0
    const quad = (ax, az, bx, bz, hw, s0) => {
      const l = Math.hypot(bx - ax, bz - az)
      if (l < 1e-7) return s0
      const nx = (-(bz - az) / l) * hw,
        nz = ((bx - ax) / l) * hw
      P.push(ax + nx, 0, az + nz, ax - nx, 0, az - nz, bx - nx, 0, bz - nz, bx + nx, 0, bz + nz)
      for (let j = 0; j < 4; j++) N.push(0, 1, 0)
      A.push(s0, 1, s0, -1, s0 + l, -1, s0 + l, 1)
      I.push(v, v + 1, v + 2, v, v + 2, v + 3)
      v += 4
      return s0 + l
    }
    if (o.chains) {
      let i = 0,
        s = 0
      for (let c = 0; c < o.chains.length; c += 3) {
        const n = o.chains[c],
          hw = o.chains[c + 1] / 2000
        s += 1.37
        for (let j = 0; j < n - 1; j++) {
          const a = (i + j) * 2
          s = quad(seg[a] * k, -seg[a + 1] * k, seg[a + 2] * k, -seg[a + 3] * k, hw, s)
        }
        i += n
      }
    } else
      for (let i = 0; i < seg.length; i += 4)
        quad(seg[i] * k, -seg[i + 1] * k, seg[i + 2] * k, -seg[i + 3] * k, w / 2, 0)
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3))
    g.setAttribute('aR', new T.BufferAttribute(new Float32Array(A), 2))
    g.setIndex(new T.BufferAttribute(new Uint32Array(I), 1))
    const m = new T.Mesh(
      g,
      this.mat(
        S.FLAT_V,
        S.FLAT_F,
        {
          uAlb: { value: alb },
          uGlow: { value: new T.Vector3(0.15, 0.088, 0.036) },
          uAlpha: { value: 1 },
          uEdge: { value: o.edge || 0 },
          uRoad: { value: o.chains ? 1 : 0 },
          uC: { value: o.c || new T.Vector2() },
        },
        {
          side: T.DoubleSide,
          noCast: true,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -12,
        },
      ),
    )
    m.position.y = y
    m.frustumCulled = false
    m.userData.noCast = true
    m.renderOrder = 2
    return m
  }

  // ---- London ----
  buildCity(D) {
    this.D = D
    const G = (this.city = new T.Group()),
      k = 1e-3
    this.scene.add(G)
    const white = lin('#eeeeea')
    this.paperCol = new T.Vector3()
    const paper = this.flat(
      [-300, -300, 300, -300, 300, 300, -300, 300],
      [0, 1, 2, 0, 2, 3],
      1,
      -0.62,
      this.paperCol,
      { noCast: true, order: -5 },
    )
    this.paper = paper
    this.scene.add(paper)
    this.slab = new T.Group()
    G.add(this.slab)
    this.slab.add(this.flat(D.landP, D.landI, k, 0, white), this.walls(D.edge, k, -0.6, 0, lin('#dfe0dd')))
    this.cityWater = this.flat(D.waterP, D.waterI, k, -0.26, white, {
      water: true,
      noCast: true,
      u: {
        uMirrorMap: { value: null },
        uMirrorM: { value: new T.Matrix4() },
        uHasMirror: { value: 0 },
        uScale: { value: 2.2 },
      },
    })
    this.slab.add(this.cityWater)
    this.slab.add(this.ribbon(D.bline, 0.09, k, 0.002, lin('#b9bdbd')))
    // price table: height, colour, enough sales?
    const n = (this.nHex = D.hb.length),
      tab = new Float32Array(155 * n * 4)
    for (let t = 0; t < 5; t++)
      for (let i = 0; i < n; i++)
        for (let y = 0; y < 31; y++) {
          const s = (t * n + i) * 31 + y,
            p = D.hmed[s],
            ok = D.hcnt[s] >= MIN_SALES ? 1 : 0,
            o = (i * 155 + t * 31 + y) * 4
          tab[o] = ok ? Math.min(p, TALLEST) * HEIGHT : 0
          tab[o + 1] = ok ? lp(p) : 0
          tab[o + 2] = ok
          tab[o + 3] = 1
        }
    const tex = new T.DataTexture(tab, 155, n, T.RGBAFormat, T.FloatType)
    tex.needsUpdate = true
    // bevelled hexagonal column
    const V = [],
      N = [],
      I = [],
      c = (i, r = D.rot[0]) => {
        const a = -(r + (i * Math.PI) / 3)
        return [Math.cos(a), Math.sin(a)]
      }
    let v = 0
    for (let i = 0; i < 6; i++) {
      const a = c(i),
        b = c(i + 1),
        m = c(i + 0.5),
        s = Math.SQRT1_2
      V.push(...a, 0, 0, ...b, 0, 1, ...b, 1, 1, ...a, 1, 0)
      for (let j = 0; j < 4; j++) N.push(m[0], 0, m[1])
      I.push(v, v + 1, v + 2, v, v + 2, v + 3)
      v += 4
      V.push(...a, 1, 0, ...b, 1, 1, ...b, 2, 1, ...a, 2, 0)
      for (let j = 0; j < 4; j++) N.push(m[0] * s, s, m[1] * s)
      I.push(v, v + 1, v + 2, v, v + 2, v + 3)
      v += 4
    }
    V.push(0, 0, 2, 0)
    N.push(0, 1, 0)
    const o = v++
    for (let i = 0; i < 6; i++) {
      V.push(...c(i), 2, 0)
      N.push(0, 1, 0)
    }
    for (let i = 0; i < 6; i++) I.push(o, v + i, v + ((i + 1) % 6))
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(new Float32Array((V.length / 4) * 3), 3))
    g.setAttribute('aV', new T.BufferAttribute(new Float32Array(V), 4))
    g.setAttribute('normal', new T.BufferAttribute(new Float32Array(N), 3))
    g.setIndex(I)
    const ic = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) ic.set([D.c[i * 2] * k, -D.c[i * 2 + 1] * k, i, D.hb[i]], i * 4)
    g.setAttribute('iC', new T.InstancedBufferAttribute(ic, 4))
    g.instanceCount = n
    this.ic = ic
    this.hu = {
      uTab: { value: tex },
      uTA: { value: 0 },
      uTB: { value: 0 },
      uTMix: { value: 1 },
      uHover: { value: -1 },
      uFA: { value: -1 },
      uFB: { value: -1 },
      uFMix: { value: 1 },
      uGrow: { value: 0 },
      uDive: { value: 0 },
      uDiveC: { value: new T.Vector2() },
      uR: { value: 0.5055 * 0.8 },
    }
    this.hex = new T.Mesh(g, this.mat(S.HEX_V, S.HEX_F, this.hu, { side: T.DoubleSide }))
    this.hex.frustumCulled = false
    G.add(this.hex)
    this.dirty = true
  }

  val(i, y, t = 0) {
    const s = (t * this.nHex + i) * 31 + y
    return [this.D.hmed[s], this.D.hcnt[s]]
  }

  setType(t) {
    if (t === this.hu.uTB.value) return
    this.hu.uTA.value = this.hu.uTB.value
    this.hu.uTB.value = t
    this.hu.uTMix.value = this.calm.matches ? 1 : 0
    this.kick()
  }

  setFocus(b) {
    if (b === this.hu.uFB.value) return
    this.hu.uFA.value = this.hu.uFB.value
    this.hu.uFB.value = b
    this.hu.uFMix.value = this.calm.matches ? 1 : 0
    this.kick()
  }

  // ---- a place you can fly down to ----
  buildPlace(id, P) {
    const O = this.D.origin,
      cx = (P.c[0] - O[0]) / 1000,
      cz = -(P.c[1] - O[1]) / 1000,
      C = new T.Vector2(cx, cz),
      k = 1e-4,
      G = new T.Group(),
      edge = 3.15
    const at = (m) => {
      m.position.x = cx
      m.position.z = cz
      G.add(m)
      return m
    }
    const o = { edge, c: C }
    const land = at(this.flat(P.landP, P.landI, k, 0, lin('#dedfd9'), { ...o, transparent: true })),
      park = at(
        this.flat(P.parkP, P.parkI, k, 0.0002, lin('#b9c6a5'), {
          ...o,
          off: 1,
          order: 1,
          noCast: true,
          transparent: true,
        }),
      )
    at(this.walls(P.quay, k, -0.0045, 0, lin('#cfd0cb'), o))
    const wu = {
      uMirrorMap: { value: null },
      uMirrorM: { value: new T.Matrix4() },
      uHasMirror: { value: 1 },
      uScale: { value: 55 },
    }
    const water = at(
      this.flat(P.waterP, P.waterI, k, -0.004, lin('#ffffff'), {
        ...o,
        water: true,
        noCast: true,
        transparent: true,
        order: 1,
        u: wu,
      }),
    )
    const road = at(this.ribbon(P.road, 0, k, 0.0003, lin('#bcc1bf'), { ...o, chains: P.roadc }))
    // buildings
    const nb = P.nr.length
    let nv = 0,
      ni = 0,
      ri = 0,
      ti = 0
    for (let b = 0; b < nb; b++) {
      let t = 0
      for (let r = 0; r < P.nr[b]; r++) t += P.ring[ri++]
      nv += t * 5
      ni += t * 6 + P.nt[b] * 3
    }
    const aP = new Int16Array(nv * 4),
      aN = new Int8Array(nv * 4),
      aI = new Uint16Array(nv * 4),
      ix = new Uint32Array(ni)
    let v = 0,
      q = 0,
      pi = 0
    ri = 0
    for (let b = 0; b < nb; b++) {
      const h = P.h[b],
        h0 = P.h0[b],
        l = P.loc[b] + 1,
        by = l ? P.birth[l - 1] : 0,
        B = by ? by - 1994 : 0,
        id = b % 32000,
        start = pi
      for (let r = 0; r < P.nr[b]; r++) {
        const n = P.ring[ri++]
        let run = 0
        for (let i = 0; i < n; i++) {
          const a = pi + i,
            c = pi + ((i + 1) % n),
            ax = P.pos[a * 2],
            az = -P.pos[a * 2 + 1],
            bx = P.pos[c * 2],
            bz = -P.pos[c * 2 + 1],
            L = Math.hypot(bx - ax, bz - az) || 1
          const nx = (-(bz - az) / L) * -127,
            nz = ((bx - ax) / L) * -127,
            e = run + L
          for (const [x, y, z, s] of [
            [ax, h0, az, run],
            [bx, h0, bz, e],
            [bx, h, bz, e],
            [ax, h, az, run],
          ]) {
            aP.set([x, y, z, id], v * 4)
            aN.set([nx, 0, nz, 0], v * 4)
            aI.set([l, B, Math.min(65535, s), h], v * 4)
            v++
          }
          ix.set([v - 4, v - 2, v - 3, v - 4, v - 1, v - 2], q)
          q += 6
          run = e
        }
        pi += n
      }
      const v0 = v
      for (let a = start; a < pi; a++) {
        aP.set([P.pos[a * 2], h, -P.pos[a * 2 + 1], id], v * 4)
        aN.set([0, 127, 0, 127], v * 4)
        aI.set([l, B, 0, h], v * 4)
        v++
      }
      for (let t = 0; t < P.nt[b] * 3; t++) ix[q++] = v0 + P.tri[ti++]
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(aP, 4))
    g.setAttribute('aP', g.getAttribute('position'))
    g.setAttribute('aN', new T.BufferAttribute(aN, 4, true))
    g.setAttribute('aI', new T.BufferAttribute(aI, 4))
    g.setIndex(new T.BufferAttribute(ix, 1))
    const spots = this.locSpots(P, cx, cz),
      nl = P.birth.length,
      rows = Math.ceil(nl / 4),
      lt = new Float32Array(124 * rows * 2)
    for (let i = 0; i < nl; i++)
      for (let y = 0; y < 31; y++) {
        const s = i * 31 + y,
          ok = P.rcnt[s] >= 3,
          d = ((i >> 2) * 124 + (i & 3) * 31 + y) * 2
        lt[d] = ok ? lp(P.rmed[s]) : 0
        lt[d + 1] = ok ? 1 : 0
      }
    const tex = new T.DataTexture(lt, 124, rows, T.RGFormat, T.FloatType)
    tex.needsUpdate = true
    const bu = { uLoc: { value: tex }, uC: { value: C }, uRise: { value: 0 }, uHoverLoc: { value: 0 } }
    const bld = new T.Mesh(g, this.mat(S.BLD_V, S.BLD_F, bu, { side: T.DoubleSide }))
    bld.frustumCulled = false
    G.add(bld)
    // trees
    const nt = P.tree.length / 2,
      ico = new T.IcosahedronGeometry(1, this.phone ? 0 : 1),
      tg = new T.InstancedBufferGeometry()
    tg.setAttribute('position', ico.getAttribute('position'))
    tg.setAttribute('normal', ico.getAttribute('normal'))
    const it = new Float32Array(nt * 4)
    for (let i = 0; i < nt; i++) {
      const r = Math.sin(i * 91.7) * 43758.5,
        f = r - Math.floor(r)
      it.set([P.tree[i * 2] * k, -P.tree[i * 2 + 1] * k, 0.0032 + 0.0038 * f, (i * 0.618) % 1], i * 4)
    }
    tg.setAttribute('iT', new T.InstancedBufferAttribute(it, 4))
    tg.instanceCount = nt
    const tree = new T.Mesh(tg, this.mat(S.TREE_V, S.TREE_F, bu))
    tree.frustumCulled = false
    G.add(tree)
    G.visible = false
    this.scene.add(G)
    return (this.places[id] = {
      id,
      P,
      G,
      C,
      bu,
      wu,
      bld,
      tree,
      fades: [land, park, water, road],
      water,
      at: spots,
    })
  }

  locSpots(P, cx, cz) {
    // where the tallest building of each sale location stands
    const out = new Array(P.birth.length),
      top = new Float32Array(P.birth.length)
    let r = 0,
      p = 0
    for (let b = 0; b < P.nr.length; b++) {
      let n = 0,
        x = 0,
        z = 0
      for (let i = 0; i < P.nr[b]; i++) n += P.ring[r++]
      for (let i = 0; i < n; i++) {
        x += P.pos[(p + i) * 2]
        z -= P.pos[(p + i) * 2 + 1]
      }
      p += n
      const l = P.loc[b]
      if (l >= 0 && P.h[b] > top[l]) {
        top[l] = P.h[b]
        out[l] = [cx + (x / n) * 1e-4, cz + (z / n) * 1e-4, P.h[b] * 1e-4]
      }
    }
    return out
  }

  // ---- camera ----
  resize() {
    const w = (this.W = Math.max(1, this.cv.clientWidth)),
      h = (this.H = Math.max(1, this.cv.clientHeight))
    this.dpr = Math.min(this.dpr, Math.sqrt(5.2e6 / (w * h)))
    this.R.setPixelRatio(this.dpr)
    this.R.setSize(w, h, false)
    const W = Math.round(w * this.dpr),
      H = Math.round(h * this.dpr)
    this.PW = W
    this.PH = H
    const old = [
      this.liveRT,
      this.oneRT,
      this.accA,
      this.accB,
      this.bA,
      this.bB,
      this.cA,
      this.cB,
      this.mirRT,
    ]
    old.forEach((r) => r && r.dispose())
    const o = { type: T.HalfFloatType, depthBuffer: false, generateMipmaps: false }
    this.liveRT = new T.WebGLRenderTarget(W, H, { ...o, depthBuffer: true, samples: 4 })
    this.oneRT = new T.WebGLRenderTarget(W, H, { ...o, depthBuffer: true })
    const ft =
      this.R.extensions.has('EXT_color_buffer_float') && this.R.extensions.has('OES_texture_float_linear')
        ? T.FloatType
        : T.HalfFloatType
    this.accA = new T.WebGLRenderTarget(W, H, { ...o, type: ft })
    this.accB = new T.WebGLRenderTarget(W, H, { ...o, type: ft })
    const q = (d) => new T.WebGLRenderTarget(Math.max(2, (W / d) | 0), Math.max(2, (H / d) | 0), o)
    this.bA = q(4)
    this.bB = q(4)
    this.cA = q(12)
    this.cB = q(12)
    this.fade = 0 // the held picture went with the old buffers
    this.mirRT = new T.WebGLRenderTarget(Math.max(2, (W / 2) | 0), Math.max(2, (H / 2) | 0), {
      ...o,
      depthBuffer: true,
    })
    this.kick()
  }

  setPad(p) {
    this.pad = { ...this.pad, ...p }
    if (this.calm.matches || !this.city) this.padNow = { ...this.pad }
    this.kick()
  }

  fit(d) {
    const fw = this.W - this.pad.l - this.pad.r,
      fh = this.H - this.pad.t - this.pad.b,
      a = fw / this.H
    return (
      d *
      Math.max(
        1,
        ((this.place ? 1.05 : 1.42) / Math.max(a, 0.3)) * (this.place ? 0.62 : 1),
        ((this.place ? 0.5 : 0.74) * this.H) / Math.max(fh, 120),
      )
    )
  }

  applyCam(cam, v, jx = 0, jy = 0, lens) {
    const az = (v.az * Math.PI) / 180,
      el = (v.el * Math.PI) / 180,
      d = v.d,
      p = this.padNow
    cam.fov = mix(23, 30, this.dive)
    cam.aspect = this.W / this.H
    cam.near = Math.max(d * 0.12, 0.05)
    cam.far = mix(d * 4 + 120, d * 3 + 9, ease(this.dive))
    cam.up.set(0, 1, 0)
    cam.position.set(
      v.x + Math.sin(az) * Math.cos(el) * d,
      v.y + Math.sin(el) * d,
      v.z + Math.cos(az) * Math.cos(el) * d,
    )
    cam.lookAt(v.x, v.y, v.z)
    if (lens) {
      const r = new T.Vector3().setFromMatrixColumn(cam.matrix, 0),
        u = new T.Vector3().setFromMatrixColumn(cam.matrix, 1)
      cam.position.addScaledVector(r, lens[0]).addScaledVector(u, lens[1])
      cam.lookAt(v.x, v.y, v.z)
    }
    cam.setViewOffset(this.W, this.H, (p.r - p.l) / 2 + jx, (p.b - p.t) / 2 + jy, this.W, this.H)
    cam.updateMatrixWorld()
  }

  kick() {
    this.dirty = true
    this.samples = 0
  }

  setLight(goal) {
    if (goal === this.todGoal) return
    this.hold()
    this.todGoal = goal
    this.kick()
  }

  // Keep the picture that is on screen now, so the new light can dissolve in from it.
  hold() {
    if (!this.city) return
    const k = this.fade > 0 ? this.fadeMix() : this.k || 0,
      w = this.fade > 0 ? k : 0,
      u = this.mMix.uniforms
    u.uA.value = this.liveRT.texture
    u.uB.value = this.accA.texture
    u.uK.value = k
    this.pass(this.mMix, this.accB)
    ;[this.accA, this.accB] = [this.accB, this.accA]
    this.was = {
      tod: mix(this.tod, this.was.tod, w),
      exp: mix(this.exp, this.was.exp, w),
      glow: mix(this.glow, this.was.glow, w),
      cut: mix(this.cut, this.was.cut, w),
      view: { ...this.view, ...this.padNow, year: this.year },
    }
    this.fade = 1
  }

  // How much of the held picture still shows. Dark comes in late and light comes in early to the eye,
  // so each direction gets its own curve.
  fadeMix() {
    const x = this.fade * this.fade * (3 - 2 * this.fade)
    return this.tod > this.was.tod ? x * x : 1 - (1 - x) ** 2
  }

  // Anything that depends on the time of day, for the picture that is on screen now. The interface uses it.
  shown(of) {
    return this.fade > 0 ? mix(of(this.tod), of(this.was.tod), this.fadeMix()) : of(this.tod)
  }

  // a hover only changes one brick colour: blend it into the finished picture instead of starting again
  soften() {
    if (this.samples > 30 && this.k > 0.9) this.samples = 10
    else this.kick()
  }

  fly(to, sec = 2.2, on) {
    const g = { ...this.view, ...to }
    g.az = this.view.az + (((((g.az - this.view.az) % 360) + 540) % 360) - 180)
    if (this.calm.matches) sec = 0
    this.goal = { ...g }
    this.tween = {
      a: { ...this.view },
      b: g,
      t: 0,
      sec: Math.max(sec, 0.001),
      on,
      dive0: this.dive,
      dive1: to.dive ?? this.dive,
    }
    this.kick()
  }

  async enter(id, view, sec = 4) {
    if (this.place && this.place.id !== id) {
      this.place.G.visible = false
      this.dive = 0
      this.rise = 0
    }
    this.place = this.places[id]
    const C = this.place.C
    this.hu.uDiveC.value.copy(C)
    this.fly(
      { x: C.x + view.x, z: C.y + view.z, y: view.y, d: this.fit(view.d), az: view.az, el: view.el, dive: 1 },
      sec,
    )
  }

  leave(view, sec = 3.4) {
    this.fly({ ...view, y: 0, dive: 0 }, sec, () => {
      if (this.place) {
        this.place.G.visible = false
        this.place = null
      }
    })
  }

  step(dt) {
    let moving = false
    const v = this.view,
      g = this.goal
    if (this.tween) {
      const w = this.tween
      w.t = Math.min(1, w.t + dt / w.sec)
      const e = ease(w.t),
        sinking = w.dive1 > w.dive0,
        rising = w.dive1 < w.dive0
      const m = sinking ? ease(clamp(w.t * 1.5, 0, 1)) : rising ? ease(clamp(w.t * 1.5 - 0.5, 0, 1)) : e
      v.x = mix(w.a.x, w.b.x, m)
      v.z = mix(w.a.z, w.b.z, m)
      v.y = mix(w.a.y, w.b.y, e)
      v.d = Math.exp(mix(Math.log(w.a.d), Math.log(w.b.d), e))
      v.az = mix(w.a.az, w.b.az, e)
      v.el = mix(w.a.el, w.b.el, e)
      if (w.dive0 !== w.dive1) {
        this.dive = mix(w.dive0, w.dive1, w.t)
      }
      if (w.t >= 1) {
        this.tween = null
        Object.assign(g, v)
        w.on && w.on()
      }
      moving = true
    } else {
      const k = 1 - Math.exp(-dt * 9)
      for (const c of ['x', 'z', 'y', 'd', 'az', 'el']) {
        const e = g[c] - v[c]
        if (Math.abs(e) > 1e-4 * (c === 'az' || c === 'el' ? 40 : v.d)) {
          v[c] += e * k
          moving = true
        }
      }
    }
    const to = (o, key, goal, rate) => {
      const e = goal - o[key]
      if (Math.abs(e) < 1e-4) {
        if (e) o[key] = goal
        return false
      }
      o[key] = this.calm.matches ? goal : Math.abs(e) <= rate * dt ? goal : o[key] + Math.sign(e) * rate * dt
      return true
    }
    const glide = (o, key, goal, r) => {
      const e = goal - o[key]
      if (Math.abs(e) < 0.002) {
        if (e) o[key] = goal
        return !!e
      }
      o[key] += e * (this.calm.matches ? 1 : 1 - Math.exp(-dt * r))
      return true
    }
    if (glide(this, 'year', this.yearGoal, 11)) moving = true
    if (this.fade > 0) {
      // with reduced motion the sun does not travel, so the dissolve is the whole change and takes longer
      this.fade = Math.max(0, this.fade - dt / (this.calm.matches ? 1.1 : 0.7))
      // the held picture only lines up while the camera stays put
      const now = { ...v, ...this.padNow, year: this.year },
        slack = { az: 0.05, el: 0.05, year: 0.02, l: 1, r: 1, t: 1, b: 1 }
      if (!this.calm.matches)
        for (const c in now)
          if (Math.abs(now[c] - this.was.view[c]) > (slack[c] ?? 0.002 * v.d)) this.fade = 0
      moving = true
    }
    if (this.tod !== this.todGoal) {
      if (this.calm.matches) {
        this.tod = this.todAim = this.todGoal
        this.todSpeed = 0
      } else {
        const lim = 0.42 * dt,
          w = 7
        this.todAim += clamp(this.todGoal - this.todAim, -lim, lim)
        const e = this.tod - this.todAim,
          q = (this.todSpeed + w * e) * dt,
          z = Math.exp(-w * dt)
        this.todSpeed = (this.todSpeed - w * q) * z
        this.tod = this.todAim + (e + q) * z
        if (Math.abs(this.tod - this.todGoal) < 5e-4 && Math.abs(this.todSpeed) < 5e-3) {
          this.tod = this.todAim = this.todGoal
          this.todSpeed = 0
        }
      }
      moving = true
    }
    if (this.city) {
      if (to(this.hu.uTMix, 'value', 1, 0.8)) moving = true
      if (to(this.hu.uFMix, 'value', 1, 0.85)) moving = true
    }
    for (const s of ['l', 'r', 't', 'b']) if (glide(this.padNow, s, this.pad[s], 7)) moving = true
    if (this.onStep && this.onStep(dt)) moving = true
    return moving
  }

  sync() {
    const U = this.U,
      t = this.tod * 2,
      i = Math.min(1, Math.floor(t)),
      f = ease(t - i) * 0.5 + (t - i) * 0.5,
      a = LQ[i],
      b = LQ[i + 1]
    // the moon only climbs once the sun has dimmed, so its shadows do not sweep across a bright city
    const m = i ? ease((f - 0.15) / 0.85) : f,
      az = mix(a.az, b.az, m),
      el = (mix(a.el, b.el, m) * Math.PI) / 180,
      A = (az * Math.PI) / 180
    this.sunDir = new T.Vector3(Math.sin(A) * Math.cos(el), Math.sin(el), -Math.cos(A) * Math.cos(el))
    for (const [u, k] of [
      ['uSunCol', 'sun'],
      ['uSkyTop', 'top'],
      ['uSkyHor', 'hor'],
      ['uBounce', 'bounce'],
      ['uFogCol', 'fog'],
      ['uFogUp', 'up'],
    ])
      blend(U[u].value, a[k], b[k], f)
    this.paperCol && blend(this.paperCol, a.paper, b.paper, f)
    U.uNight.value = mix(a.night, b.night, f) ** GAMMA
    this.exp = mix(a.exp, b.exp, f)
    this.glow = mix(a.glow, b.glow, f)
    this.cut = mix(1.15, 0.5, U.uNight.value) // how bright something must be to glow
    U.uYear.value = clamp(this.year, 0, 30)
    const d = this.view.d,
      dv = ease(this.dive)
    U.uFog0.value = Math.exp(mix(Math.log(d * 1.6 + 60), Math.log(d * 0.55 + 0.75), dv))
    U.uFog1.value = Math.exp(mix(Math.log(d * 6 + 200), Math.log(d * 0.9 + 2.55), dv))
    if (this.city) {
      this.hu.uGrow.value = this.grow
      this.hu.uDive.value = clamp(this.dive * 1.75, 0, 1)
      this.hu.uHover.value = this.dive > 0.5 ? -1 : this.hover
      this.hex.visible = this.dive < 0.62
      const s = clamp((this.dive - 0.3) / 0.4, 0, 1)
      this.slab.scale.y = mix(1, 0.03, s)
      this.slab.position.y = -0.03 * s
      this.slab.visible = this.dive < 0.985
      this.paper.visible = this.dive < 0.985
      this.cityWater.visible = this.dive < 0.9
    }
    for (const q in this.places) if (this.places[q] !== this.place) this.places[q].G.visible = false
    const P = this.place
    if (P) {
      const fa = clamp((this.dive - 0.34) / 0.26, 0, 1)
      P.G.visible = fa > 0
      for (const m of P.fades) {
        m.material.uniforms.uAlpha.value = fa
        m.material.transparent = fa < 1
      }
      P.bu.uRise.value = this.rise = clamp((this.dive - 0.5) / 0.5, 0, 1)
      P.bu.uHoverLoc.value = this.hoverLoc
    }
  }

  // ---- light maps ----
  ortho(cam, dir, R, tall) {
    const v = this.view,
      city = 1 - ease(this.dive),
      cx = mix(v.x, clamp(v.x, -6, 6), clamp((v.d - 45) / 40, 0, 1) * city),
      cz = mix(v.z, clamp(v.z, -4, 4), clamp((v.d - 45) / 40, 0, 1) * city),
      up = Math.abs(dir.y) > 0.98 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0),
      D = R * 2.2 + tall * 2
    cam.left = cam.bottom = -R
    cam.right = cam.top = R
    cam.near = 0
    cam.far = D * 2
    cam.up.copy(up)
    cam.position.set(cx + dir.x * D, dir.y * D, cz + dir.z * D)
    cam.lookAt(cx, 0, cz)
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()
  }

  depth(cam, rt, M, jitter) {
    const n = rt.width,
      R = cam.right
    M.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
    if (jitter) {
      const jx = ((Math.random() - 0.5) * 2 * R) / n,
        jy = ((Math.random() - 0.5) * 2 * R) / n
      cam.left += jx
      cam.right += jx
      cam.top += jy
      cam.bottom += jy
      cam.updateProjectionMatrix()
    }
    M.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse)
    const swap = []
    this.scene.traverse((o) => {
      if (!o.isMesh) return
      if (o.userData.noCast || !o.material.userData.depth) {
        if (o.visible) {
          swap.push([o, null])
          o.visible = false
        }
      } else {
        swap.push([o, o.material])
        o.material = o.material.userData.depth
      }
    })
    this.R.setRenderTarget(rt)
    this.R.clear()
    this.R.render(this.scene, cam)
    for (const [o, m] of swap)
      if (m) o.material = m
      else o.visible = true
  }

  lights(acc) {
    const v = this.view,
      U = this.U,
      dv = ease(this.dive),
      R = Math.exp(mix(Math.log(clamp(v.d * 0.78, 7, 33.5)), Math.log(clamp(v.d * 1.5, 0.9, 3.3)), dv)),
      tall = mix(7, 0.35, dv)
    U.uTexel.value = (2 * R) / this.sunRT.width
    U.uAoR.value = Math.exp(mix(Math.log(1.15), Math.log(0.05), dv))
    const s = this.sunDir.clone(),
      k = new T.Vector3(0, 1, 0)
    if (acc) {
      const i = this.samples,
        h = (a) => (0.5 + i * a) % 1,
        soft = mix(0.03, 0.045, this.tod),
        t = h(0.7548776662) * 6.2832,
        r = Math.sqrt(h(0.5698402909)) * soft
      s.x += Math.cos(t) * r
      s.z += Math.sin(t) * r
      s.y += Math.cos(t * 1.7) * r * 0.4
      s.normalize()
      const a = h(0.8191725134) * 6.2832,
        y = mix(0.06, 1, h(0.6710436067)),
        q = Math.sqrt(1 - y * y)
      k.set(Math.cos(a) * q, y, Math.sin(a) * q)
    }
    U.uSunDir.value.copy(s)
    U.uSkyDir.value.copy(k)
    this.ortho(this.sunCam, s, R, tall)
    this.ortho(this.skyCam, k, R, tall)
    this.depth(this.sunCam, this.sunRT, U.uSunM.value, acc)
    this.depth(this.skyCam, this.skyRT, U.uSkyM.value, acc)
  }

  mirror() {
    const P = this.place
    if (!P || this.dive < 0.5) return
    const c = this.cam,
      m = this.mcam,
      y = this.U.uWaterY.value
    P.wu.uHasMirror.value = 1
    m.projectionMatrix.copy(c.projectionMatrix)
    m.projectionMatrixInverse.copy(c.projectionMatrixInverse)
    const F = new T.Matrix4().makeScale(1, -1, 1).setPosition(0, 2 * y, 0)
    m.matrixAutoUpdate = false
    m.matrixWorldAutoUpdate = false
    m.matrixWorldInverse.copy(c.matrixWorldInverse).multiply(F)
    m.matrixWorld.copy(m.matrixWorldInverse).invert()
    m.matrix.copy(m.matrixWorld)
    P.wu.uMirrorM.value
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(m.projectionMatrix)
      .multiply(m.matrixWorldInverse)
    this.U.uMirror.value = 1
    P.water.visible = false
    this.uInv.value.copy(m.matrixWorld).multiply(m.projectionMatrixInverse)
    P.wu.uMirrorMap.value = null
    this.R.setRenderTarget(this.mirRT)
    this.R.clear()
    this.R.render(this.scene, m)
    this.U.uMirror.value = 0
    P.water.visible = true
    P.wu.uMirrorMap.value = this.mirRT.texture
  }

  draw(rt, jx, jy, lens) {
    this.applyCam(this.cam, this.view, jx, jy, lens)
    this.mirror()
    this.uInv.value.copy(this.cam.matrixWorld).multiply(this.cam.projectionMatrixInverse)
    this.R.setRenderTarget(rt)
    this.R.clear()
    this.R.render(this.scene, this.cam)
  }

  live() {
    this.sync()
    this.U.uAcc.value = 0
    this.lights(false)
    this.draw(this.liveRT, 0, 0)
    this.samples = 0
  }

  sample() {
    const i = this.samples,
      h = (a) => (0.5 + i * a) % 1
    this.sync()
    this.U.uAcc.value = 1
    this.lights(true)
    const t = h(0.3819660113) * 6.2832,
      r = Math.sqrt(h(0.7320508076)) * this.view.d * mix(0.0042, 0.0032, this.dive) // lens: a gentle miniature focus
    this.draw(this.oneRT, h(0.7548776662) - 0.5, h(0.5698402909) - 0.5, [Math.cos(t) * r, Math.sin(t) * r])
    this.mMix.uniforms.uA.value = this.accA.texture
    this.mMix.uniforms.uB.value = this.oneRT.texture
    this.mMix.uniforms.uK.value = 1 / (i + 1)
    this.pass(this.mMix, this.accB)
    ;[this.accA, this.accB] = [this.accB, this.accA]
    this.samples++
    this.U.uAcc.value = 0
  }

  present(k) {
    const A = this.liveRT.texture,
      B = this.accA.texture,
      b = this.mBright.uniforms,
      w = this.fade > 0 ? k : 0,
      was = this.was
    b.uA.value = A
    b.uB.value = B
    b.uK.value = k
    b.uCut.value = mix(this.cut, was.cut, w)
    this.pass(this.mBright, this.bA)
    const blur = (a, c, src) => {
      const u = this.mBlur.uniforms
      u.uA.value = src
      u.uD.value.set(1 / a.width, 0)
      this.pass(this.mBlur, c)
      u.uA.value = c.texture
      u.uD.value.set(0, 1 / a.height)
      this.pass(this.mBlur, a)
    }
    blur(this.bA, this.bB, this.bA.texture)
    blur(this.cA, this.cB, this.bA.texture)
    blur(this.cA, this.cB, this.cA.texture)
    const f = this.mFinal.uniforms
    f.uA.value = A
    f.uB.value = B
    f.uK.value = k
    f.uG1.value = this.bA.texture
    f.uG2.value = this.cA.texture
    f.uGlowAmt.value = mix(this.glow, was.glow, w)
    f.uExp.value = mix(this.exp, was.exp, w)
    this.pass(this.mFinal, null)
  }

  // Which column or building is under the pointer?
  pick(px, py) {
    if (!this.city) return null
    const p = this.padNow,
      c = this.cam
    this.applyCam(c, this.view)
    c.setViewOffset(this.W, this.H, (p.r - p.l) / 2 + px, (p.b - p.t) / 2 + py, 1, 1)
    this.U.uPick.value = 1
    this.R.setRenderTarget(this.pickRT)
    this.R.clear()
    this.R.render(this.scene, c)
    this.U.uPick.value = 0
    const b = new Uint8Array(4)
    this.R.readRenderTargetPixels(this.pickRT, 0, 0, 1, 1, b)
    const id = b[0] + b[1] * 256
    return b[2] === 1 && id ? { hex: id - 1 } : b[2] === 2 ? { loc: id } : null
  }

  project(x, y, z) {
    const v = new T.Vector3(x, y, z).project(this.cam)
    return { x: ((v.x + 1) / 2) * this.W, y: ((1 - v.y) / 2) * this.H, ok: v.z < 1 && v.z > -1 }
  }

  ground(px, py) {
    const c = this.cam
    this.applyCam(c, this.view)
    const a = new T.Vector3((px / this.W) * 2 - 1, 1 - (py / this.H) * 2, 0.5).unproject(c).sub(c.position)
    if (a.y > -1e-4) return null
    const t = -c.position.y / a.y
    return { x: c.position.x + a.x * t, z: c.position.z + a.z * t }
  }

  start() {
    let last = performance.now(),
      still = 0
    const N = this.phone ? 72 : 160
    const tick = (now) => {
      requestAnimationFrame(tick)
      if (document.hidden) {
        last = now
        return
      }
      const raw = (now - last) / 1000,
        dt = Math.min(0.05, raw)
      last = now
      const moved = this.step(dt) || this.dirty,
        alive = this.U.uNight.value > 0.25 && this.place && this.dive > 0.9 && !this.calm.matches
      if (moved || alive) {
        this.U.uTime.value += dt
        this.dirty = false
        this.live()
        this.k = 0
        this.present(this.fade > 0 ? this.fadeMix() : 0)
        still = 0
        this.onFrame && this.onFrame()
        if (raw < 0.5) {
          this.slow = this.slow * 0.92 + raw * 0.08
          this.nf = (this.nf || 0) + 1
          if (this.nf > 45 && this.slow > 0.034 && this.dpr > 0.75) {
            this.dpr = Math.max(0.75, this.dpr * 0.8)
            this.nf = 0
            this.resize()
          }
        }
      } else if (this.city && this.samples < N) {
        if (++still > 3) {
          const t0 = performance.now()
          do {
            this.sample()
          } while (this.fastGpu && performance.now() - t0 < 4 && this.samples < N)
          this.present((this.k = Math.max(this.k || 0, ease((this.samples - 10) / 34))))
        }
      }
    }
    requestAnimationFrame(tick)
  }
}
