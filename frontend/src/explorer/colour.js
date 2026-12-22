// Prices to colours. The same scale is used by the 3D shaders, the timeline and every chart.
import { Vector3 } from 'three'

// Six stops from £100,000 to £2.5m, spaced on a log scale so cheap and dear areas both show detail.
// RAMP is for flat charts. CLAY is the same scale as paint, which sunlight in the scene brightens to match.
// EMBER is the night version, GLOW its flat-chart twin.
export const RAMP = ['#efd8cc', '#e9b196', '#dd7f58', '#c24a28', '#8d2618', '#4a0f12']
export const CLAY = ['#ecd5c9', '#dfa98e', '#cc7153', '#a94127', '#78220f', '#3e0c10']
export const EMBER = ['#170b0e', '#3a100f', '#7c2010', '#cf4a18', '#ff9f4a', '#fff1d8']
const GLOW = ['#5e3531', '#74302a', '#a5371f', '#e0622c', '#ffb062', '#fff1d8']
const PRICE = [1e5, 2.5e5, 4.5e5, 7e5, 1.2e6, 2.5e6]
const L0 = Math.log(PRICE[0]),
  L1 = Math.log(PRICE[5])
// Where a price sits on the scale, from 0 to 1
export const lp = (p) => Math.min(1, Math.max(0, (Math.log(Math.max(p, 1)) - L0) / (L1 - L0)))
export const STOPS = PRICE.map(lp)

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const mix = (a, b, t) => a + (b - a) * t
export const rgb = (h) => {
  const c = parseInt(h.slice(1), 16)
  return new Vector3((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
}
export const lin = (h) => {
  const v = rgb(h)
  return new Vector3(v.x ** 2.2, v.y ** 2.2, v.z ** 2.2)
}
// night is 0 for day colours, 1 for night colours, or anything between
export function rampCss(p, night = 0) {
  const t = lp(p)
  let i = 1
  while (i < 5 && t > STOPS[i]) i++
  const k = clamp((t - STOPS[i - 1]) / (STOPS[i] - STOPS[i - 1]), 0, 1),
    at = (R) => rgb(R[i - 1]).lerp(rgb(R[i]), k)
  return css(at(RAMP).lerp(at(GLOW), night))
}
const css = (v) => `rgb(${v.toArray().map((c) => Math.round(255 * c)).join(' ')})`
export const mixCss = (a, b, k) => css(rgb(a).lerp(rgb(b), k))
// The same colour for page elements. It follows the theme by itself through --n, so nothing is redrawn.
export const rampVar = (p) => `color-mix(in oklab, ${rampCss(p, 0)}, ${rampCss(p, 1)} var(--n))`
