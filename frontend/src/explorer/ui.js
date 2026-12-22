// Interface for the BrickByBrick model. Everything on screen is read from the files in public/data.
import { mixCss, rampCss, rampVar } from './colour.js'
import { Engine, HEIGHT, MIN_SALES, TALLEST } from './engine.js'
import { TYPE, Y0, gbp, nth, num, short } from './format.js'
import { loadModel } from './loadModel.js'
import { HOME, PLACES, TOWNS } from './places.js'

const DATA = import.meta.env.BASE_URL + 'data/'

const $ = (s) => document.querySelector(s),
  el = (t, c, x) => {
    const e = document.createElement(t)
    if (c) e.className = c
    if (x != null) e.textContent = x
    return e
  }
const calm = matchMedia('(prefers-reduced-motion: reduce)')

// E is the 3D engine, D the loaded data, S what the viewer has chosen
let E,
  D,
  S = { year: 2025, type: 0, light: 0, borough: -1, place: null, loc: 0 },
  playing = false,
  drag = null,
  pointers = new Map(),
  hoverAt = null,
  story = -1,
  night = 0, // the theme on screen: 0 by day, 1 after sunset, between while it fades
  intro = null,
  anim = null

// ---------- numbers ----------
const scope = () => {
  const b = S.borough
  return b < 0
    ? { name: 'London', med: D.lmed[S.type], cnt: D.lcnt[S.type] }
    : { name: D.boroughs[b], med: D.bmed[S.type][b], cnt: D.bcnt[S.type][b] }
}

const shownYear = () => Math.round(Y0 + Math.min(30, Math.max(0, E ? E.yearGoal : 30)))

function dock() {
  const y = shownYear() - Y0,
    s = scope(),
    ok = s.cnt[y] >= MIN_SALES
  $('#yr').textContent = Y0 + y
  $('#t').value = Y0 + y
  $('#t').setAttribute('aria-valuetext', `${Y0 + y}, median ${ok ? gbp(s.med[y]) : 'not available'}`)
  $('#med').textContent = ok ? gbp(s.med[y]) : 'Too few sales'
  $('#cnt').textContent = `${num(s.cnt[y])} ${S.type ? TYPE[S.type] : 'sales'} in ${s.name}`
  const p = y && s.cnt[y - 1] >= MIN_SALES && ok ? (s.med[y] / s.med[y - 1] - 1) * 100 : null,
    r = p == null ? 0 : Math.round(p * 10) / 10
  $('#chg').textContent =
    p == null
      ? '\u00a0'
      : r === 0
        ? `Unchanged on ${Y0 + y - 1}`
        : `${r > 0 ? 'Up' : 'Down'} ${Math.abs(r).toFixed(1)}% on ${Y0 + y - 1}`
  bars(y, s)
}

function bars(y, s) {
  const c = $('#bc'),
    r = Math.min(devicePixelRatio || 1, 2),
    W = c.clientWidth,
    H = c.clientHeight
  if (!W) return
  if (c.width !== Math.round(W * r) || c.height !== Math.round(H * r)) {
    c.width = Math.round(W * r)
    c.height = Math.round(H * r)
  }
  const g = c.getContext('2d')
  g.setTransform(r, 0, 0, r, 0, 0)
  g.clearRect(0, 0, W, H)
  const cs = getComputedStyle(document.body),
    ink = cs.color,
    dim = getComputedStyle($('#cnt')).color,
    line = mixCss('#d5dcdc', '#2a3d48', night)
  const axis = 17,
    vol = H > 95 ? 15 : 11,
    top = 4,
    h = H - axis - vol - top - 3,
    step = W / 31,
    w = step - Math.max(2, step * 0.09),
    max = Math.max(...s.med),
    unit = max > 1.4e6 ? 2e5 : max > 7e5 ? 1e5 : 5e4,
    ch = Math.min(8, h / (max / unit)),
    vm = Math.max(...s.cnt)
  g.font = '600 13px Archivo, Arial'
  g.textBaseline = 'alphabetic'
  for (let i = 0; i < 31; i++) {
    const x = i * step + (step - w) / 2,
      n = s.med[i] / unit,
      ok = s.cnt[i] >= MIN_SALES,
      on = i <= y
    if (ok)
      for (let k = 0; k < n; k++) {
        const part = Math.min(1, n - k),
          yy = top + h - k * ch - ch * part,
          bh = Math.max(0.6, ch * part - Math.min(1, ch * 0.16))
        g.fillStyle = on ? rampCss(s.med[i], night) : line
        g.globalAlpha = on && i !== y ? 0.8 : 1
        if (w > 15) {
          const j = k % 2 ? w * 0.5 : w * 0.25
          g.fillRect(x, yy, j - 0.6, bh)
          g.fillRect(x + j + 0.6, yy, (k % 2 ? w : w * 0.75) - j - 1.2, bh)
          if (!(k % 2)) g.fillRect(x + w * 0.75 + 0.6, yy, w * 0.25 - 0.6, bh)
        } else g.fillRect(x, yy, w, bh)
      }
    g.globalAlpha = 1
    g.fillStyle = i === y ? ink : dim
    g.globalAlpha = i === y ? 1 : on ? 0.55 : 0.25
    const v = Math.max(1, (s.cnt[i] / vm) * vol)
    g.fillRect(x, top + h + 3, w, v)
    g.globalAlpha = 1
  }
  if (y > 3 || W > 500) {
    g.fillStyle = dim
    g.textAlign = 'left'
    g.fillText(`1 course = ${gbp(unit)}`, (step - w) / 2, 13)
  }
  g.fillStyle = dim
  for (const k of W > 500 ? [0, 5, 10, 15, 20, 25, 30] : [0, 10, 20, 30]) {
    if (k !== y && Math.abs(k - y) * step < 40) continue
    if (k === y) continue
    g.textAlign = k === 0 ? 'left' : k === 30 ? 'right' : 'center'
    g.fillText(Y0 + k, k === 0 ? (step - w) / 2 : k === 30 ? W - (step - w) / 2 : (k + 0.5) * step, H - 1)
  }
  g.fillStyle = ink
  g.textAlign = y < 1 ? 'left' : y > 29 ? 'right' : 'center'
  g.font = '750 13px Archivo, Arial'
  g.fillText(Y0 + y, y < 1 ? (step - w) / 2 : y > 29 ? W - (step - w) / 2 : (y + 0.5) * step, H - 1)
}

// ---------- side panel ----------
const NS = 'http://www.w3.org/2000/svg'
function spark(rows, y, label) {
  // rows: [values, valid, dashed]
  const W = 316,
    H = 120,
    s = document.createElementNS(NS, 'svg'),
    max = Math.max(...rows.flatMap((r) => r[0].filter((v, i) => r[1][i]))) * 1.06
  s.setAttribute('viewBox', `0 0 ${W} ${H + 20}`)
  s.setAttribute('role', 'img')
  s.setAttribute('aria-label', label)
  const add = (t, a, x) => {
      const e = document.createElementNS(NS, t)
      for (const k in a) e.setAttribute(k, a[k])
      if (x != null) e.textContent = x
      s.append(e)
      return e
    },
    X = (i) => (i / 30) * W,
    Q = (v) => H - (v / max) * H
  const stepv = [5e4, 1e5, 2.5e5, 5e5, 1e6, 2e6, 5e6].find((v) => max / v < 4) || 1e7
  for (let v = stepv; v < max; v += stepv) {
    if (Q(v) < 15) continue
    add('path', { d: `M0 ${Q(v)}H${W}`, stroke: 'var(--line)' })
    add('text', { x: 0, y: Q(v) - 4, 'font-size': 13, fill: 'var(--dim)' }, short(v))
  }
  add('path', { d: `M0 ${H}H${W}`, stroke: 'var(--dim)' })
  for (const [v, ok, dash] of rows) {
    let d = '',
      pen = 0
    v.forEach((p, i) => {
      if (!ok[i]) {
        pen = 0
        return
      }
      d += (pen ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Q(p).toFixed(1)
      pen = 1
    })
    add('path', {
      d,
      fill: 'none',
      stroke: dash ? 'var(--dim)' : 'var(--brick)',
      'stroke-width': dash ? 2 : 3.2,
      'stroke-linejoin': 'round',
      ...(dash ? { 'stroke-dasharray': '5 4' } : {}),
    })
  }
  add('path', { d: `M${X(y)} 0V${H}`, stroke: 'var(--ink)', 'stroke-width': 1.5 })
  const m = rows[0]
  if (m[1][y])
    add('circle', {
      cx: X(y),
      cy: Q(m[0][y]),
      r: 5.5,
      fill: 'var(--brick)',
      stroke: 'var(--card)',
      'stroke-width': 2,
    })
  add('text', { x: 0, y: H + 17, 'font-size': 13, fill: 'var(--dim)' }, Y0)
  add('text', { x: W, y: H + 17, 'font-size': 13, fill: 'var(--dim)', 'text-anchor': 'end' }, 2025)
  return s
}

function rows(list) {
  const b = el('div', 'rows'),
    m = Math.max(...list.map((r) => r[1]))
  for (const [n, v] of list) {
    const d = el('div'),
      i = el('i'),
      w = el('span')
    i.style.width = ((v / m) * 100).toFixed(1) + '%'
    i.style.background = rampVar(v)
    w.append(i)
    d.append(el('b', '', n), w, el('span', '', short(v)))
    b.append(d)
  }
  return b
}

function panel() {
  const P = $('#panel'),
    y = shownYear() - Y0,
    yr = Y0 + y,
    keep = P.scrollTop,
    on = (S.borough >= 0 || !!S.place) && story < 0
  const kids = []
  if (S.place) {
    const pl = PLACES[S.place],
      G = E.places[S.place]
    kids.push(head(pl.name))
    if (!S.loc) kids.push(el('p', '', pl.text))
    if (G && S.loc) kids.push(...building(G.P, S.loc - 1, y))
    if (G) {
      const b = new Array(31).fill(0)
      for (const v of G.P.birth) if (v) b[v - Y0]++
      const d = el('div'),
        c = b.slice(0, y + 1).reduce((a, v) => a + v, 0)
      d.append(
        el('h3', '', `${num(c)} new-build sites by ${yr}`),
        columns(b, y),
        el('p', 'note', 'Postcodes in this view, by the year new homes first sold there'),
      )
      kids.push(d)
    }
    if (G && !S.loc) {
      const P = G.P,
        l = []
      for (let i = 0; i < P.birth.length; i++)
        if (P.rcnt[i * 31 + y] >= 10 && G.at[i] && Math.hypot(G.at[i][0] - G.C.x, G.at[i][1] - G.C.y) < 1.2)
          l.push([P.rmed[i * 31 + y], i])
      l.sort((a, b) => b[0] - a[0])
      if (l.length) {
        const d = el('div')
        d.append(el('h3', '', `Dearest postcodes nearby, ${yr}`))
        for (const [v, i] of l.slice(0, 5)) {
          const b = el('button', 'pick'),
            c = el('i')
          c.style.background = rampVar(v)
          b.append(c, el('b', '', P.pcs[i][0]), el('span', '', short(v)))
          b.onclick = () => showLoc(i + 1)
          d.append(b)
        }
        d.append(el('p', 'note', 'Median of at least 10 sales over five years'))
        kids.push(d)
      }
    }
    kids.push(
      el(
        'p',
        'note',
        S.loc
          ? 'This is what homes at the nearest postcode sold for. It is not a valuation of the building.'
          : 'Click a coloured building for its sales. White buildings have no matched home sales.',
      ),
    )
  } else if (S.borough >= 0) {
    const b = S.borough,
      s = scope(),
      ok = s.cnt.map((c) => c >= MIN_SALES),
      L = D.lmed[S.type],
      h = head(D.boroughs[b])
    if (ok[y]) h.append(el('div', 'big', gbp(s.med[y])))
    h.append(
      el(
        'div',
        'sub',
        `${ok[y] ? 'median across ' : 'only '}${num(s.cnt[y])} ${S.type ? TYPE[S.type] : 'sales'} in ${yr}`,
      ),
    )
    kids.push(h)
    const all = D.bmed[S.type]
        .map((m, i) => [m[y], D.bcnt[S.type][i][y], i])
        .filter((r) => r[1] >= MIN_SALES)
        .sort((a, c) => c[0] - a[0]),
      rank = all.findIndex((r) => r[2] === b) + 1,
      diff = s.med[y] - L[y]
    if (ok[y]) {
      const z = all.length - rank,
        o = rank === 1 ? 'The dearest' : z === 0 ? 'The least expensive' : `${nth(rank)} dearest`
      kids.push(
        el(
          'p',
          '',
          `${o} of ${all.length} boroughs, ${Math.abs(diff) < 500 ? 'level with' : gbp(Math.abs(diff)) + (diff > 0 ? ' above' : ' below')} the London median.`,
        ),
      )
    }
    const c = el('div'),
      k = el('div', 'key'),
      a = el('span', '', D.boroughs[b]),
      l = el('span', '', 'London'),
      dd = el('i', 'd')
    a.prepend(el('i'))
    l.prepend(dd)
    k.append(a, l)
    c.append(
      el('h3', '', 'Median price, 1995 to 2025'),
      spark(
        [
          [L, L.map(() => 1), 1],
          [s.med, ok],
        ].reverse(),
        y,
        `Median price in ${D.boroughs[b]} against London, 1995 to 2025`,
      ),
      k,
    )
    kids.push(c)
    const ds = Object.entries(D.districts[D.boroughs[b]] || {})
      .map(([n, v]) => [n, v[0][y], v[1][y]])
      .filter((r) => r[2] >= MIN_SALES)
      .sort((p, q) => q[1] - p[1])
      .slice(0, 7)
    if (ds.length > 1) {
      const d = el('div')
      d.append(el('h3', '', `By postcode district, ${yr}${S.type ? ' (all homes)' : ''}`), rows(ds))
      kids.push(d)
    }
    const near = Object.entries(PLACES).filter(([, p]) => {
      const h = nearestHex(p.pin[0], p.pin[1])
      return D.hb[h] === b
    })
    for (const [id, p] of near) {
      const j = el('button', 'jump', `Fly down to ${p.name}`)
      j.onclick = () => goPlace(id)
      kids.push(j)
    }
  }
  if (on) {
    P.replaceChildren(...kids)
    P.scrollTop = keep
  }
  P.classList.toggle('on', on)
  P.inert = !on
}

const head = (t) => {
  const d = el('div')
  d.append(el('h2', '', t))
  return d
}

function columns(v, y) {
  const s = document.createElementNS(NS, 'svg'),
    m = Math.max(...v),
    W = 316,
    H = 70
  s.setAttribute('viewBox', `0 0 ${W} ${H + 18}`)
  s.setAttribute('aria-hidden', 'true')
  v.forEach((n, i) => {
    const r = document.createElementNS(NS, 'rect'),
      h = (n / m) * H
    r.setAttribute('x', (i * W) / 31 + 0.8)
    r.setAttribute('width', W / 31 - 1.6)
    r.setAttribute('y', H - h)
    r.setAttribute('height', h)
    r.setAttribute('fill', i === y ? 'var(--ink)' : i < y ? 'var(--brick)' : 'var(--line)')
    s.append(r)
  })
  for (const [x, t, a] of [
    [0, 1995, 'start'],
    [W, 2025, 'end'],
  ]) {
    const e = document.createElementNS(NS, 'text')
    e.setAttribute('x', x)
    e.setAttribute('y', H + 16)
    e.setAttribute('font-size', 13)
    e.setAttribute('fill', 'var(--dim)')
    e.setAttribute('text-anchor', a)
    e.textContent = t
    s.append(e)
  }
  return s
}

function building(P, i, y) {
  const med = Array.from(P.rmed.subarray(i * 31, i * 31 + 31)),
    c = P.rcnt.subarray(i * 31, i * 31 + 31),
    ok = Array.from(c, (n) => n >= 3),
    pcs = P.pcs[i],
    d = el('div'),
    out = [d]
  d.append(
    el(
      'h3',
      '',
      pcs.length > 3 ? `${pcs.slice(0, 2).join(', ')} and ${pcs.length - 2} more postcodes` : pcs.join(', '),
    ),
  )
  if (ok[y]) d.append(el('div', 'big', gbp(med[y])))
  d.append(
    el(
      'div',
      'sub',
      ok[y]
        ? `median of ${num(c[y])} sales in the five years to ${Y0 + y}`
        : `Fewer than 3 sales in the five years to ${Y0 + y}`,
    ),
  )
  if (P.birth[i])
    out.push(
      el('p', '', `New homes first sold here in ${P.birth[i]}. ${num(P.sales[i])} sales on record since.`),
    )
  else out.push(el('p', '', `${num(P.sales[i])} sales on record since 1995.`))
  if (ok.filter(Boolean).length > 2)
    out.push(spark([[med, ok]], y, 'Five-year median at this postcode, 1995 to 2025'))
  return out
}

// ---------- moving around ----------
function refresh() {
  dock()
  panel()
  $('#side').classList.toggle('off', S.borough >= 0 || !!S.place || story >= 0)
  $('#side').inert = S.borough >= 0 || !!S.place || story >= 0
  const inn = (S.borough >= 0 || !!S.place) && story < 0
  $('#back').hidden = !inn
  $('#hint').hidden = !inn
  $('#hint').textContent = S.place
    ? 'Drag to look around. Scroll to zoom.'
    : 'Click any column to change borough.'
  document.body.classList.toggle('open', (S.borough >= 0 || !!S.place) && story < 0)
  pads()
  document
    .querySelectorAll('#types button')
    .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.t === S.type))
  $('#types').hidden = !!S.place
}

function pads() {
  const wide = innerWidth > 640,
    open = (S.borough >= 0 || S.place) && story < 0
  E.setPad({
    b: wide ? (open ? 0 : innerWidth > 1180 ? 26 : 74) : open ? innerHeight * 0.46 : 0,
    r: wide && open ? $('#panel').offsetWidth : 0,
    l: wide && !open && innerWidth > 1180 ? (story < 0 ? 236 : S.place ? 0 : 330) : 0,
    t: S.place && wide ? 40 : wide ? 66 : 112,
  })
}

const endIntro = () => {
  if (intro) {
    intro = null
    E.grow = 1
    E.yearGoal = 30
    dock()
  }
}

const toCity = (v, sec, slow) => {
  endIntro()
  E.place ? E.leave(v, slow || 3.4) : E.fly(v, sec)
}

const home = () => ({ ...HOME, d: E.fit(HOME.d) })
function goHome(sec) {
  S.borough = -1
  S.place = null
  S.loc = 0
  E.setFocus(-1)
  refresh()
  toCity(home(), sec || 2, sec)
  hash('')
}

function goBorough(b, sec = 2) {
  S.borough = b
  S.place = null
  S.loc = 0
  E.setFocus(b)
  refresh()
  const c = D.bcen[b],
    y = shownYear() - Y0
  let top = 0
  for (let i = 0; i < D.hb.length; i++)
    if (D.hb[i] === b) {
      const [p, n] = E.val(i, y, S.type)
      if (n >= MIN_SALES) top = Math.max(top, Math.min(p, TALLEST) * HEIGHT)
    }
  const v = {
    x: c[0] / 1000,
    z: -c[1] / 1000 + 0.4,
    y: top * 0.34,
    d: E.fit(Math.max(17, (c[2] / 1000) * 2.3, top * 6.4)),
    az: 18,
    el: 40,
  }
  toCity(v, sec, 3)
  hash(D.boroughs[b].toLowerCase().replace(/ /g, '-'))
}

async function goPlace(id, sec, opt = {}) {
  if (story < 0 && S.place === id) return
  const p = PLACES[id]
  if (!E.places[id]) {
    busy(`Bringing in ${p.name}`)
    try {
      await need(id)
    } catch {
      busy('That view could not be loaded. Try again.')
      setTimeout(() => busy(''), 3500)
      return
    }
    busy('')
  }
  endIntro()
  S.place = id
  S.borough = -1
  S.loc = 0
  E.setFocus(-1)
  refresh()
  E.enter(id, { ...p.view, ...opt }, sec || 4.2)
  hash(id)
}

function showLoc(l) {
  const G = E.places[S.place],
    a = G.at[l - 1]
  S.loc = l
  E.hoverLoc = l
  panel()
  if (a) E.fly({ x: a[0], z: a[1], y: Math.min(0.12, a[2] * 0.5), d: E.fit(0.95), el: 27 }, 2)
}
const loading = {}
const need = (id) =>
  E.places[id]
    ? Promise.resolve()
    : (loading[id] ||= loadModel(DATA + id + '.json')
        .then((P) => {
          E.buildPlace(id, P)
        })
        .catch((e) => {
          delete loading[id]
          throw e
        }))
const busy = (t) => {
  const h = $('#hint')
  h.hidden = !t
  h.textContent = t
}

const hash = (h) => {
  try {
    history.replaceState(null, '', h ? '#' + h : location.pathname + location.search)
  } catch {
    // some embedded browsers block history; the view still works
  }
}

function setYear(y, now) {
  E.yearGoal = Math.min(30, Math.max(0, y - Y0))
  if (now) E.year = E.yearGoal
  E.kick()
  dock()
  if (S.borough >= 0 || S.place) panel()
}

function setLight(v) {
  S.light = v
  E.setLight(v)
  document
    .querySelectorAll('#light button')
    .forEach((b) => b.setAttribute('aria-pressed', +b.dataset.l === v))
  E.kick()
}

// The interface turns with the sun: panels cross to their night colours during the first half of the sunset.
// Text crosses faster than the panel behind it, so the two are the same grey for as short a time as possible.
const smooth = (x) => ((x = Math.min(1, Math.max(0, x))), x * x * (3 - 2 * x))
function theme() {
  const n = E.shown((tod) => smooth((tod - 0.04) / 0.42))
  if (n === night) return
  night = n
  const r = document.documentElement
  r.style.setProperty('--n', (n * 100).toFixed(2) + '%')
  r.style.setProperty('--n-text', (smooth((n - 0.28) / 0.44) * 100).toFixed(2) + '%')
  r.classList.toggle('dark', n > 0.5)
  bars(shownYear() - Y0, scope())
}

function scale() {
  const st = []
  for (let i = 0; i <= 20; i++) st.push(rampVar(1e5 * Math.pow(25, i / 20)))
  $('#scale div').style.background = `linear-gradient(90deg,${st})`
}

function play(on) {
  playing = on
  $('#play path').setAttribute('d', on ? 'M3 2h4v14H3zM11 2h4v14h-4z' : 'M4 2l12 7-12 7z')
  $('#play').setAttribute('aria-label', on ? 'Pause' : 'Play 1995 to 2025')
  if (on && E.yearGoal >= 30) {
    E.yearGoal = 0
  }
}

// ---------- labels ----------
const pool = []
let subs = [],
  hexSub = []
const nearestHex = (x, z) => {
  let b = -1,
    m = 1e9
  for (let i = 0; i < D.hb.length; i++) {
    const d = (D.c[i * 2] / 1000 - x) ** 2 + (-D.c[i * 2 + 1] / 1000 - z) ** 2
    if (d < m) {
      m = d
      b = i
    }
  }
  return b
}

function makeLabels() {
  const host = $('#labels')
  for (const id in PLACES) {
    const p = PLACES[id],
      b = el('button', 'pin', p.short)
    b.insertAdjacentHTML(
      'beforeend',
      '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 1v9M2 6l4 4 4-4"/></svg>',
    )
    b.setAttribute('aria-label', 'Fly down to ' + p.name)
    b.onclick = () => {
      endStory()
      goPlace(id)
    }
    b.onpointerenter = () => need(id).catch(() => {})
    p.el = b
    p.hex = nearestHex(...p.pin)
    host.append(b)
    p.mk = p.marks.map((m) => {
      const e = el('div', 'lab', m[0])
      host.append(e)
      return e
    })
  }
  subs = D.suburbs
    .map((s) => ({ n: s[0], x: s[1] / 1000, z: -s[2] / 1000, town: TOWNS.indexOf(s[0]), hex: -1 }))
    .map((s) => ({ ...s, hex: nearestHex(s.x, s.z) }))
    .sort((a, b) => (a.town < 0 ? 99 : a.town) - (b.town < 0 ? 99 : b.town))
  const seen = new Set()
  subs = subs.filter((s) => {
    const k = s.n + (s.town < 0 ? s.hex : '')
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  for (let i = 0; i < 26; i++) {
    const e = el('div', 'lab')
    host.append(e)
    pool.push(e)
  }
  hexSub = Array.from(D.hb, (_, i) => {
    let m = 2.6,
      n = ''
    for (const s of subs) {
      const d = Math.hypot(D.c[i * 2] / 1000 - s.x, -D.c[i * 2 + 1] / 1000 - s.z)
      if (d < m) {
        m = d
        n = s.n
      }
    }
    return n
  })
}

const hexTop = (i) => {
  const [p, c] = E.val(i, shownYear() - Y0, S.type)
  return c >= MIN_SALES ? Math.min(p, TALLEST) * HEIGHT : 0
}

function labels() {
  const topY = $('#top').offsetHeight + 24,
    boxes = [],
    limit = innerHeight - $('#dock').offsetHeight - 6,
    right = innerWidth - ((S.borough >= 0 || S.place) && innerWidth > 640 ? $('#panel').offsetWidth : 0),
    put = (e, p, w, h, dy) => {
      const x = p.x - w / 2,
        y = p.y - h - dy
      if (!p.ok || x < 4 || x + w > right - 4 || y < topY || y + h > limit) return hide(e)
      for (const b of boxes)
        if (x < b[2] + 5 && x + w > b[0] - 5 && y < b[3] + 4 && y + h + dy > b[1] - 4) return hide(e)
      boxes.push([x, y, x + w, y + h + dy])
      e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
      e.style.visibility = 'visible'
      return true
    },
    hide = (e) => {
      e.style.visibility = 'hidden'
      return false
    }
  const side = $('#side')
  if (!side.classList.contains('off')) {
    const r = side.getBoundingClientRect()
    boxes.push([r.left, r.top, r.right, r.bottom])
  }
  const st = $('#story')
  if (!st.hidden) {
    const r = st.getBoundingClientRect()
    boxes.push([r.left, r.top, r.right, r.bottom])
  }
  const city = E.dive < 0.12 && !(E.grow < 0.97),
    focus = S.borough
  // place flags: a staircase, so no flag covers another's pole
  const flags = Object.values(PLACES)
    .map((p) => {
      p.w ||= p.el.offsetWidth
      p.h ||= p.el.offsetHeight
      return [p, E.project(p.pin[0], hexTop(p.hex) * E.grow, p.pin[1])]
    })
    .sort((a, b) => b[1].x - a[1].x)
  let last = 1e9
  for (const [p, q] of flags) {
    const x = q.x,
      y = Math.min(q.y - 26 - p.h, last - p.h - 5),
      stair = q.y - y - p.h
    if (!city || focus >= 0 || story >= 0 || !q.ok || x < 4 || x + p.w > right || y < topY || q.y > limit) {
      hide(p.el)
      continue
    }
    p.el.style.setProperty('--stem', stair + 'px')
    p.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`
    p.el.style.visibility = 'visible'
    boxes.push([x, y, x + p.w, y + p.h])
    last = y
  }
  for (const id in PLACES) {
    const p = PLACES[id],
      live = S.place === id && E.dive > 0.97
    p.mk.forEach((e, i) => {
      if (!live) return hide(e)
      const m = p.marks[i]
      m.w ||= e.offsetWidth
      put(e, E.project(m[1], m[3], m[2]), m.w, 20, 6)
    })
  }
  let k = 0
  if (city) {
    const far = E.view.d > 62,
      list =
        focus >= 0 ? subs.filter((s) => D.hb[s.hex] === focus) : far ? subs.filter((s) => s.town >= 0) : subs
    for (const s of list) {
      if (k >= (far ? 16 : 26)) break
      const e = pool[k]
      if (e.textContent !== s.n) {
        e.textContent = s.n
        e.w = 0
      }
      e.w = s.w ||= e.offsetWidth
      if (put(e, E.project(s.x, hexTop(s.hex) + 0.1, s.z), s.w, 20, 8)) k++
    }
  }
  for (; k < pool.length; k++) hide(pool[k])
}

// ---------- pointer ----------
function tip(px, py) {
  const t = $('#tip'),
    h = E.pick(px, py)
  let hot = false
  const y = shownYear() - Y0
  E.kickNeeded = false
  const prev = [E.hover, E.hoverLoc]
  E.hover = -1
  E.hoverLoc = S.loc
  if (h && h.hex >= 0 && !S.place) {
    const i = h.hex
    E.hover = i
    hot = true
    const [p, c] = E.val(i, y, S.type),
      s = el('i', '', `${hexSub[i] ? hexSub[i] + ', ' : ''}${D.hd[i]}`)
    t.replaceChildren(
      s,
      ...(c >= MIN_SALES
        ? [
            el('b', '', gbp(p)),
            el('span', '', `median of ${num(c)} ${S.type ? TYPE[S.type] : 'sales'} in ${Y0 + y}`),
          ]
        : [
            el(
              'span',
              '',
              c
                ? `Only ${c} ${c === 1 ? 'sale' : 'sales'} in ${Y0 + y}, too few for a column`
                : `No ${S.type ? TYPE[S.type] : 'homes'} sold in ${Y0 + y}`,
            ),
          ]),
      el('span', '', S.borough === D.hb[i] ? '' : D.boroughs[D.hb[i]]),
    )
  } else if (h && h.loc && S.place) {
    const P = E.places[S.place].P,
      i = h.loc - 1,
      c = P.rcnt[i * 31 + y]
    E.hoverLoc = h.loc
    hot = true
    t.replaceChildren(
      el('i', '', P.pcs[i].length > 1 ? `${P.pcs[i][0]} and ${P.pcs[i].length - 1} more` : P.pcs[i][0]),
      ...(c >= 3
        ? [
            el('b', '', gbp(P.rmed[i * 31 + y])),
            el('span', '', `median of ${num(c)} sales, five years to ${Y0 + y}`),
          ]
        : [el('span', '', `Too few sales by ${Y0 + y}`)]),
    )
  }
  if (prev[0] !== E.hover || prev[1] !== E.hoverLoc) E.soften()
  t.hidden = !hot
  $('#view').classList.toggle('hot', hot)
  if (hot) {
    const w = t.offsetWidth,
      hh = t.offsetHeight
    t.style.transform = `translate(${Math.min(innerWidth - w - 8, px + 18)}px,${Math.max(8, py - hh - 12)}px)`
  }
  return h
}

function noTip() {
  $('#tip').hidden = true
  if (E.hover >= 0 || E.hoverLoc !== S.loc) {
    E.hover = -1
    E.hoverLoc = S.loc
    E.kick()
  }
}

function limits(g) {
  const pl = S.place && E.places[S.place]
  g.el = Math.min(86, Math.max(pl ? 9 : 14, g.el))
  if (pl) {
    g.d = Math.min(3.1, Math.max(0.32, g.d))
    const dx = g.x - pl.C.x,
      dz = g.z - pl.C.y,
      r = Math.hypot(dx, dz)
    if (r > 1.5) {
      g.x = pl.C.x + (dx / r) * 1.5
      g.z = pl.C.y + (dz / r) * 1.5
    }
  } else {
    g.d = Math.min(E.fit(150), Math.max(9, g.d))
    g.x = Math.min(30, Math.max(-28, g.x))
    g.z = Math.min(26, Math.max(-24, g.z))
  }
}

function user() {
  if (E.tween && E.tween.dive0 !== E.tween.dive1) return false
  if (E.tween) {
    E.tween = null
    Object.assign(E.goal, E.view)
  }
  endIntro()
  return true
}

function zoom(f, px, py) {
  if (!user()) return
  const g = E.goal,
    d0 = g.d,
    want = g.d * f
  g.d = want
  limits(g)
  const p = E.ground(px, py)
  if (p && f < 1) {
    const k = (1 - g.d / d0) * 0.9
    g.x += (p.x - g.x) * k
    g.z += (p.z - g.z) * k
    limits(g)
  }
  if (!S.place && f < 1 && want < 9.2 && !zoom.lock) {
    let best = null,
      m = 4.6
    for (const id in PLACES) {
      const q = PLACES[id].pin,
        r = Math.hypot(q[0] - g.x, q[1] - g.z)
      if (r < m) {
        m = r
        best = id
      }
    }
    if (best) {
      zoom.lock = true
      setTimeout(() => (zoom.lock = false), 1500)
      goPlace(best, 3.4)
    }
  }
  if (S.place && f > 1 && want > 3.3 && !zoom.lock) {
    zoom.lock = true
    setTimeout(() => (zoom.lock = false), 1500)
    goHome(3.2)
  }
}

function wire() {
  const v = $('#view')
  let moved = 0,
    pinch = null
  v.addEventListener('pointerdown', (e) => {
    v.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    moved = 0
    drag = { pan: e.button === 2 || e.shiftKey || e.ctrlKey }
    pinch = null
    v.classList.add('drag')
    noTip()
  })
  v.addEventListener('pointermove', (e) => {
    if (!pointers.has(e.pointerId)) {
      if (e.pointerType === 'mouse') hoverAt = [e.clientX, e.clientY]
      return
    }
    const p = pointers.get(e.pointerId),
      dx = e.clientX - p[0],
      dy = e.clientY - p[1]
    moved += Math.abs(dx) + Math.abs(dy)
    pointers.set(e.pointerId, [e.clientX, e.clientY])
    if (moved < 4 || !user()) return
    const g = E.goal
    const pan = (x, y) => {
      const a = (g.az * Math.PI) / 180,
        s = ((g.d * 0.00105 * 900) / innerHeight) * (S.place ? 1.3 : 1)
      g.x -= (Math.cos(a) * x + ((Math.sin(a) * y) / Math.sin((g.el * Math.PI) / 180)) * 0.8) * s
      g.z -= (-Math.sin(a) * x + ((Math.cos(a) * y) / Math.sin((g.el * Math.PI) / 180)) * 0.8) * s
    }
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()],
        c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.hypot(a[0] - b[0], a[1] - b[1])]
      if (pinch) {
        pan(c[0] - pinch[0], c[1] - pinch[1])
        zoom(pinch[2] / c[2], c[0], c[1])
      }
      pinch = c
    } else if (drag && drag.pan) pan(dx, dy)
    else {
      g.az -= dx * 0.28
      g.el += dy * 0.2
    }
    limits(g)
    play(false)
  })
  const up = (e) => {
    if (!pointers.delete(e.pointerId)) return
    pinch = null
    if (!pointers.size) {
      v.classList.remove('drag')
      drag = null
    }
    if (e.type === 'pointerup' && moved < 5) click(e.clientX, e.clientY)
  }
  v.addEventListener('pointerup', up)
  v.addEventListener('pointercancel', up)
  v.addEventListener('pointerleave', () => {
    hoverAt = null
    if (!pointers.size) noTip()
  })
  v.addEventListener('contextmenu', (e) => e.preventDefault())
  v.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      noTip()
      zoom(
        Math.exp(
          Math.max(-60, Math.min(60, e.deltaY * (e.deltaMode ? 18 : 1))) * (e.ctrlKey ? 0.012 : 0.0032),
        ),
        e.clientX,
        e.clientY,
      )
    },
    { passive: false },
  )
  const click = (x, y) => {
    if (story >= 0 || (E.tween && E.tween.dive0 !== E.tween.dive1)) return
    const h = E.pick(x, y)
    if (S.place) {
      S.loc = h && h.loc ? h.loc : 0
      E.hoverLoc = S.loc
      E.soften()
      panel()
    } else if (h && h.hex >= 0) {
      const b = D.hb[h.hex]
      if (b !== S.borough) goBorough(b)
    } else if (S.borough >= 0) goHome()
  }
  v.addEventListener('keydown', (e) => {
    const g = E.goal,
      k = {
        ArrowLeft: () => (g.az += 12),
        ArrowRight: () => (g.az -= 12),
        ArrowUp: () => (g.el += 6),
        ArrowDown: () => (g.el -= 6),
        '+': () => zoom(0.8, innerWidth / 2, innerHeight / 2),
        '=': () => zoom(0.8, innerWidth / 2, innerHeight / 2),
        '-': () => zoom(1.25, innerWidth / 2, innerHeight / 2),
      }[e.key]
    if (k) {
      e.preventDefault()
      if (user()) {
        k()
        limits(g)
      }
    }
  })
  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || $('#about').open) return
    if (!$('#hits').hidden) return hits([])
    if (story >= 0) return endStory(true)
    if (S.loc) {
      S.loc = E.hoverLoc = 0
      E.kick()
      panel()
    } else if (S.place || S.borough >= 0) goHome()
  })
  $('#types').onclick = (e) => {
    const b = e.target.closest('button')
    if (!b) return
    S.type = +b.dataset.t
    E.setType(S.type)
    refresh()
  }
  $('#light').onclick = (e) => {
    const b = e.target.closest('button')
    if (b) setLight(+b.dataset.l)
  }
  $('#t').addEventListener('input', (e) => {
    play(false)
    intro = null
    E.grow = 1
    setYear(+e.target.value)
  })
  $('#play').onclick = () => {
    intro = null
    E.grow = 1
    play(!playing)
  }
  $('#back').onclick = () => goHome()
  $('#tour').onclick = () => tell(0)
  $('#next').onclick = () => (story + 1 < STORY.length ? tell(story + 1) : endStory(true))
  $('#prev').onclick = () => tell(Math.max(0, story - 1))
  $('#quit').onclick = () => endStory(true)
  $('#info').onclick = () => $('#about').showModal()
  $('#ok').onclick = () => $('#about').close()
  $('#about').onclick = (e) => {
    if (e.target.id === 'about') e.target.close()
  }
  new ResizeObserver(() => {
    E.resize()
    pads()
    dock()
    if (E.liveRT && E.city) {
      E.live()
      E.present(0)
    }
    if (!S.place && S.borough < 0 && !E.tween && story < 0) {
      Object.assign(E.goal, home())
      Object.assign(E.view, E.goal)
    }
  }).observe($('#view'))
  finder()
}

// ---------- search ----------
let found = [],
  at = 0
function hits(l) {
  found = l
  at = 0
  const h = $('#hits')
  h.hidden = !l.length
  $('#q').setAttribute('aria-expanded', !!l.length)
  h.replaceChildren(
    ...l.map((r, i) => {
      const o = el('li', '', r.n)
      o.id = 'h' + i
      o.setAttribute('role', 'option')
      o.setAttribute('aria-selected', i === at)
      o.append(el('span', '', r.k))
      o.onpointerdown = (e) => {
        e.preventDefault()
        choose(r)
      }
      return o
    }),
  )
  mark()
}

const mark = () => {
  ;[...$('#hits').children].forEach((o, i) => o.setAttribute('aria-selected', i === at))
  found.length
    ? $('#q').setAttribute('aria-activedescendant', 'h' + at)
    : $('#q').removeAttribute('aria-activedescendant')
}

function choose(r) {
  endStory()
  $('#q').value = r.n
  hits([])
  $('#q').blur()
  if (r.p) return goPlace(r.p)
  if (r.b != null) return goBorough(r.b)
  const h = nearestHex(r.x, r.z)
  goBorough(D.hb[h])
  if (!E.place)
    E.fly({ x: r.x, z: r.z, y: 0.3, d: E.fit(17), az: 18, el: 42 }, 2.2, () => {
      E.hover = h
      E.kick()
    })
}

function finder() {
  const list = [
    ...Object.entries(PLACES).map(([p, v]) => ({ n: v.name, k: 'Street view', p })),
    ...D.boroughs.map((n, b) => ({ n, k: 'Borough', b })),
    ...subs.map((s) => ({ n: s.n, k: D.boroughs[D.hb[s.hex]], x: s.x, z: s.z })),
    ...Object.entries(D.search).map(([n, c]) => ({ n, k: 'Postcode', x: c[0] / 1000, z: -c[1] / 1000 })),
  ].map((r) => ({ ...r, s: r.n.toLowerCase() }))
  const q = $('#q')
  q.addEventListener('input', () => {
    let t = q.value.trim().toLowerCase().replace(/\s+/g, ' ')
    if (!t) return hits([])
    const full = t.replace(/ /g, '').match(/^([a-z]{1,2}\d[a-z\d]?)(\d)[a-z]{0,2}$/)
    let r = list.filter((o) => o.s.startsWith(t))
    if (full && r.length < 3) {
      const a = `${full[1]} ${full[2]}`
      r = list.filter((o) => o.k === 'Postcode' && o.s === a).concat(r)
      if (r[0] && r[0].s === a) return hits(r.slice(0, 1))
    }
    if (r.length < 6) r = r.concat(list.filter((o) => o.s.includes(' ' + t) && !r.includes(o)))
    r = [...new Set(r)]
    const pc = r
      .filter((o) => o.k === 'Postcode')
      .sort((a, b) => a.n.length - b.n.length || a.n.localeCompare(b.n, 'en', { numeric: true }))
    hits([...r.filter((o) => o.k !== 'Postcode'), ...pc].slice(0, 6))
  })
  q.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      at = (at + (e.key === 'ArrowDown' ? 1 : -1) + found.length) % (found.length || 1)
      mark()
    } else if (e.key === 'Enter' && found[at]) choose(found[at])
  })
  q.addEventListener('blur', () => setTimeout(() => hits([]), 120))
  q.addEventListener('focus', () => q.select())
}

// ---------- the story ----------
let STORY = []
function script() {
  const L = D.lmed[0],
    C = D.lcnt[0],
    y = (n) => n - Y0,
    pc = (a, b) => Math.abs(Math.round((L[y(b)] / L[y(a)] - 1) * 100)),
    top = (n) => {
      const m = D.bmed[0].map((v, i) => [v[y(n)], D.boroughs[i]]).sort((a, b) => b[0] - a[0])
      return [m[0], m.at(-1)]
    },
    cols = (n) => {
      let c = 0
      for (let i = 0; i < D.hb.length; i++) if (E.val(i, y(n))[1] >= MIN_SALES) c++
      return c
    },
    t07 = top(2007)[0],
    [hi, lo] = top(2025)
  STORY = [
    {
      y: 1995,
      l: 0,
      v: { ...HOME, az: -14 },
      h: `In 1995 the typical London home cost ${gbp(L[0])}`,
      p: 'That is about a course and a half of bricks. The whole city is low, and almost nowhere stands out.',
    },
    {
      y: 2007,
      l: 0,
      v: { ...HOME, az: 8, d: 96 },
      h: `Twelve years later it was ${gbp(L[y(2007)])}`,
      p: `${(L[y(2007)] / L[0]).toFixed(1)} times as much. ${t07[1]} pulled furthest ahead, at ${gbp(t07[0])}.`,
    },
    {
      y: 2008,
      l: 0.5,
      v: { ...HOME, az: 30, d: 92, el: 42 },
      h: 'Then half the buyers vanished',
      p: `${num(C[y(2007)])} homes sold in 2007 and ${num(C[y(2008)])} in 2008. The typical price slipped only ${pc(2007, 2008)}%, but ${cols(2007) - cols(2008)} patches of London lost their column because too few homes were sold.`,
    },
    {
      y: 2016,
      l: 0,
      v: { ...HOME, az: 52, d: 90, el: 40 },
      h: `By 2016, ${gbp(L[y(2016)])}`,
      p: `Up ${pc(2008, 2016)}% in eight years. The high ground spreads out from the centre along the river to the south-west.`,
    },
    {
      y: 2025,
      from: 2000,
      place: 'canary-wharf',
      l: 0,
      h: 'Canary Wharf grew up at the same time',
      p: 'You are watching 25 years in a few seconds. Each tower rises in the year its first new homes were sold, and its colour is what those homes sold for.',
    },
    {
      y: 2025,
      from: 2010,
      place: 'nine-elms',
      l: 0.5,
      h: 'Nine Elms arrived almost at once',
      p: 'In 2010 this stretch of the Thames was mostly warehouses and yards. Fifteen years later it is a wall of flats around the old power station.',
    },
    {
      y: 2025,
      l: 1,
      v: { ...HOME, az: 20, d: 94, el: 44 },
      h: 'After dark, the dearest streets burn brightest',
      p: `In 2025 the typical home sold for ${gbp(hi[0])} in ${hi[1]} and ${gbp(lo[0])} in ${lo[1]}. Now it is your turn to look around.`,
    },
  ]
}

async function tell(i) {
  const s = STORY[i]
  intro = null
  play(false)
  E.grow = 1
  const was = S.place
  story = i
  $('#story').hidden = false
  $('#story h2').textContent = s.h
  $('#story p').textContent = s.p
  $('#dots').textContent = `${i + 1} of ${STORY.length}`
  $('#prev').hidden = i === 0
  $('#next').textContent = i + 1 === STORY.length ? 'Explore' : 'Next'
  S.type = 0
  E.setType(0)
  S.borough = -1
  E.setFocus(-1)
  anim = null
  setLight(s.l)
  if (s.place) {
    if (was !== s.place) {
      setYear(s.from)
      await goPlace(s.place, 4.4)
    }
    if (story !== i) return
    anim = { t: -3.6, a: s.from - Y0, b: s.y - Y0, sec: 8 }
  } else {
    S.place = null
    hash('')
    refresh()
    toCity({ ...s.v, d: E.fit(s.v.d) }, 3.4, 3.6)
    anim = { t: -0.3, a: E.yearGoal, b: s.y - Y0, sec: 3 }
  }
  refresh()
}

function endStory(stay) {
  if (story < 0) return
  story = -1
  anim = null
  $('#story').hidden = true
  refresh()
  if (stay && !S.place) E.fly(home(), 1.6)
}

// ---------- start ----------
export async function start() {
  const wall = $('#wall')
  for (let i = 0; i < 60; i++) wall.append(el('i'))
  const bricks = [...wall.children],
    order = bricks.map((_, i) => (4 - Math.floor(i / 12)) * 12 + (i % 12)),
    fill = (f) => order.forEach((o, i) => bricks[o].classList.toggle('on', i < f * 60))
  const fail = (m) => {
    $('#wall').hidden = true
    $('#lt').textContent = m
  }
  try {
    E = new Engine($('#view'))
  } catch {
    return fail('This model needs WebGL, which this browser has switched off.')
  }
  try {
    D = await loadModel(DATA + 'london.json', (n) => fill(Math.min(1, n / 1393000)))
  } catch {
    return fail('The map data did not load. Reload the page to try again.')
  }
  $('#view').addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    $('#load').classList.remove('gone')
    fail('The graphics card stopped this page. Reload to carry on.')
  })
  fill(1)
  E.buildCity(D)
  makeLabels()
  script()
  scale()
  wire()
  if (import.meta.env.DEV) window.bbb = { E, S, D, goPlace, goBorough, goHome, setLight, setYear, tell }
  pads()
  Object.assign(E.padNow, E.pad)
  Object.assign(E.view, home())
  Object.assign(E.goal, home())
  E.onStep = (dt) => {
    let on = false
    if (intro) {
      intro.t += dt
      const u = Math.min(1, intro.t / 5.2),
        e = 1 - Math.pow(1 - u, 2.2)
      E.grow = Math.min(1, intro.t / 2.4)
      E.yearGoal = E.year = 30 * e
      const h = home()
      E.view.az = E.goal.az = h.az - 34 * Math.pow(1 - u, 2)
      E.view.d = E.goal.d = h.d * (1 + 0.16 * Math.pow(1 - u, 2))
      E.view.el = E.goal.el = h.el - 9 * Math.pow(1 - u, 2)
      dock()
      if (u >= 1) intro = null
      on = true
    }
    if (playing) {
      E.yearGoal = Math.min(30, E.yearGoal + dt * 3.4)
      E.year = E.yearGoal
      if (!drag && !S.place) {
        E.goal.az += dt * 3
        E.view.az += dt * 3
      }
      dock()
      if (S.borough >= 0 || S.place) panel()
      if (E.yearGoal >= 30) play(false)
      on = true
    }
    if (anim) {
      anim.t += calm.matches ? 99 : dt
      if (anim.t > 0) {
        const u = Math.min(1, anim.t / anim.sec)
        E.yearGoal = E.year = anim.a + (anim.b - anim.a) * (u * u * (3 - 2 * u))
        dock()
        if (u >= 1) anim = null
      }
      if (S.place && story >= 0 && !E.tween) {
        E.goal.az += dt * 2.2
        E.view.az += dt * 2.2
      }
      on = true
    }
    return on
  }
  let lastDraw = 0
  E.onFrame = () => {
    labels()
    theme()
  }
  const hoverLoop = () => {
    requestAnimationFrame(hoverLoop)
    if (
      hoverAt &&
      !pointers.size &&
      !E.tween &&
      !intro &&
      !playing &&
      story < 0 &&
      performance.now() - lastDraw > 45
    ) {
      lastDraw = performance.now()
      const p = hoverAt
      hoverAt = null
      tip(...p)
    }
  }
  hoverLoop()
  if (calm.matches) {
    E.grow = 1
    E.year = E.yearGoal = 30
  } else {
    E.grow = 0
    E.year = E.yearGoal = 0
    intro = { t: -0.35 }
  }
  refresh()
  E.start()
  $('#load').classList.add('gone')
  const h = location.hash.slice(1),
    b = D.boroughs.findIndex((n) => n.toLowerCase().replace(/ /g, '-') === h)
  if (PLACES[h] || b >= 0) {
    intro = null
    E.grow = 1
    setYear(2025, true)
    PLACES[h] ? goPlace(h, 3) : goBorough(b, 1.6)
  }
  document.fonts?.ready.then(dock)
}
