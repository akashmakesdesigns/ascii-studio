// A subject is a cloud of dots. Each dot knows where it is, which way it faces,
// what colour it is, which characters may draw it, and when it appears.

export const TAU = Math.PI * 2

// The same seed always gives the same numbers, so every export is identical.
export function random(seed) {
  let a = seed >>> 0
  const next = () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  next.range = (lo, hi) => lo + (hi - lo) * next()
  next.normal = (spread = 1) => {
    const r = Math.sqrt(-2 * Math.log(1 - next()))
    return spread * r * Math.cos(TAU * next())
  }
  return next
}

export const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
export const unit = (v) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0],
]
const STRIDE = 19

export class Cloud {
  constructor({ seed = 7, color, input = {} }) {
    this.random = random(seed)
    this.color = color
    this.input = input
    this.data = []
    this.parts = []
    this.palettes = []
    this.ticks = []
    this.glints = []
  }

  // Start a new part. Its dots appear between these two moments, in seconds
  // of a 20 second video; shorter and longer videos stretch to fit.
  part(name, from, to) {
    this.now = { name, from, to }
    this.parts.push(this.now)
    this.pivot = null
  }

  // Dots after this grow out of one point instead of just switching on.
  popFrom(x, y, z) { this.pivot = [x, y, z] }

  time(at = 0) { return this.now.from + (this.now.to - this.now.from) * at }
  count(at) { this.ticks.push(this.time(at)) }
  glint(pos, at = 0) { this.glints.push({ pos, at: this.time(at) }) }

  // at: 0..1 through the part   light: 0..1 base brightness
  // glow: 0 takes light from the lamp, 1 shines by itself
  // solid: 1 hides the dot when its surface faces away, 2 lights both sides
  dot(p, n, color, o = {}) {
    let pal = this.palettes.indexOf(o.chars)
    if (pal < 0) pal = this.palettes.push(o.chars) - 1
    const c = this.pivot
    this.data.push(
      p[0], p[1], p[2], n[0], n[1], n[2], color[0], color[1], color[2],
      this.time(o.at), pal, o.light ?? 1, o.glow ?? 0, o.twinkle ?? -1,
      o.solid === 2 ? 2 : o.solid ? 1 : 0, c ? c[0] : NaN, c ? c[1] : 0, c ? c[2] : 0, this.random(),
    )
  }

  // Evenly spread directions, like seeds on a sunflower wrapped round a ball.
  around(count) {
    return Array.from({ length: count }, (_, i) => {
      const v = 1 - (2 * (i + 0.5)) / count
      const s = Math.sqrt(1 - v * v), a = i * 2.399963
      return [Math.cos(a) * s, v, Math.sin(a) * s]
    })
  }

  // Shapes. `paint` may be a colour, or a function (p, n) => colour or options.
  put(p, n, paint, o) {
    if (typeof paint !== "function") return this.dot(p, n, paint, o)
    const r = paint(p, n)
    if (!r) return
    if (Array.isArray(r)) this.dot(p, n, r, o)
    else this.dot(p, n, r.color, { ...o, ...r })
  }

  sphere([x, y, z], r, count, paint, o = {}) {
    const [rx, ry, rz] = Array.isArray(r) ? r : [r, r, r]
    for (const d of this.around(count)) {
      const n = unit([d[0] / rx, d[1] / ry, d[2] / rz])
      this.put([x + d[0] * rx, y + d[1] * ry, z + d[2] * rz], n, paint, { solid: 1, ...o })
    }
  }

  box([x, y, z], [w, h, d], turn, count, paint, o = {}) {
    const R = this.random
    const area = [h * d, h * d, w * d, w * d, w * h, w * h]
    const total = area.reduce((a, b) => a + b)
    const c = Math.cos(turn), s = Math.sin(turn)
    for (let i = 0; i < count; i++) {
      let f = 0, k = R() * total
      while (k > area[f] && f < 5) k -= area[f++]
      const axis = f >> 1, sign = f & 1 ? 1 : -1
      const q = [R() - 0.5, R() - 0.5, R() - 0.5]
      q[axis] = sign / 2
      const n = [0, 0, 0]
      n[axis] = sign
      const lx = q[0] * w, lz = q[2] * d
      const local = { u: q[0], v: q[1], w: q[2], axis }
      const at = [x + lx * c + lz * s, y + q[1] * h, z - lx * s + lz * c]
      const normal = [n[0] * c + n[2] * s, n[1], -n[0] * s + n[2] * c]
      this.put(at, normal, typeof paint === "function" ? () => paint(local) : paint, { solid: 1, ...o })
    }
  }

  // Spin an outline around the upright axis. outline(v) gives [radius, height].
  lathe([x, y, z], outline, count, paint, o = {}) {
    const R = this.random
    let widest = 0
    for (let i = 0; i <= 20; i++) widest = Math.max(widest, outline(i / 20)[0])
    for (let i = 0; i < count; ) {
      const v = R()
      const [r, h] = outline(v)
      if (R() * widest > r + 0.02 * widest) continue
      i++
      const [r2, h2] = outline(Math.min(1, v + 0.01))
      const [r1, h1] = outline(Math.max(0, v - 0.01))
      const a = R() * TAU
      const n = unit([(h2 - h1) * Math.cos(a), r1 - r2, (h2 - h1) * Math.sin(a)])
      this.put([x + r * Math.cos(a), y + h, z + r * Math.sin(a)], n, paint, { solid: 1, ...o })
    }
  }

  // A rope through space. path(u) gives a point for u from 0 to 1.
  tube(path, radius, count, paint, o = {}) {
    const R = this.random
    for (let i = 0; i < count; i++) {
      const u = R()
      const a = path(Math.max(0, u - 0.005)), b = path(Math.min(1, u + 0.005))
      const along = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]])
      const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]))
      const up = cross(side, along)
      const q = R() * TAU, r = typeof radius === "function" ? radius(u) : radius
      const n = [0, 1, 2].map((k) => side[k] * Math.cos(q) + up[k] * Math.sin(q))
      const p = path(u)
      this.put([0, 1, 2].map((k) => p[k] + n[k] * r), n, paint, { at: u, solid: 1, ...o })
    }
  }

  done() {
    this.size = this.data.length / STRIDE
    this.data = Float32Array.from(this.data)
    // the height you tilt it around: halfway up the subject
    let lo = Infinity, hi = -Infinity
    for (let i = 1; i < this.data.length; i += STRIDE) { lo = Math.min(lo, this.data[i]); hi = Math.max(hi, this.data[i]) }
    this.middle = this.size ? (lo + hi) / 2 : 1
    this.ticks.sort((a, b) => a - b)
    this.ends = Math.max(0, ...this.parts.map((p) => p.to))
    return this
  }
}
Cloud.STRIDE = STRIDE
