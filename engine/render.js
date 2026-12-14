// Turns a cloud of dots into letters. Everything here depends only on the
// time `t`, so the preview and the exported file are always the same picture.

import { Cloud, TAU, random } from "./cloud.js"

export const COLS = 90
export const CELL_W = 12
export const CELL_H = 18
const SKY = "#04050c"
const LENS = 99, FAR = 4.5, EYE = 0.77
const LAMP = [-0.52, 0.56, 0.645]
const clamp = (v) => (v < 0 ? 0 : v > 1 ? 1 : v)
const code = (c) => c.charCodeAt(0)

export class Grid {
  constructor(rows) {
    this.rows = rows
    this.horizon = Math.round(rows / 2) + 4
    this.letter = new Uint8Array(COLS * rows)
    this.rgb = new Float32Array(COLS * rows * 3)
    this.depth = new Float32Array(COLS * rows)
  }

  put(col, row, ch, r, g, b) {
    if (col < 0 || row < 0 || col >= COLS || row >= this.rows) return
    const i = row * COLS + col
    this.letter[i] = ch
    this.rgb[i * 3] = r
    this.rgb[i * 3 + 1] = g
    this.rgb[i * 3 + 2] = b
  }

  project(x, y, z) {
    const s = LENS / (FAR - z)
    return [COLS / 2 + x * s * 1.5, this.horizon + (EYE - y) * s]
  }
}

// one frame: floor, sky, subject, weather, message
export function letters(grid, cloud, look, t) {
  grid.letter.fill(0)
  grid.rgb.fill(0)
  grid.depth.fill(-1e9)
  const turn = angle(look, t)
  if (look.floor) floor(grid, look, t)
  weather(grid, look, t, false)
  subject(grid, cloud, look, t, turn)
  for (const g of cloud.glints) glint(grid, g, look, t, turn)
  weather(grid, look, t, true)
  message(grid, look, t)
  return { turn: ((turn / TAU) * 360 + 3600) % 360, used: grid.letter.reduce((n, c) => n + (c > 32), 0) }
}

// either a steady turntable, or a gentle swing that always faces you
export function angle(look, t) {
  const u = (t / look.duration) * look.turns
  return look.swing ? Math.sin(u * TAU * 2) * 0.62 : u * TAU
}

// walk every dot, keep the one nearest the camera in each cell
function subject(grid, cloud, look, t, turn) {
  const D = cloud.data, S = Cloud.STRIDE
  const c = Math.cos(turn), s = Math.sin(turn)
  const clock = t / look.stretch
  const beat = look.beat ? heartbeat(t) * clamp(clock - cloud.ends) : 0
  for (let i = 0; i < D.length; i += S) {
    const age = clock - D[i + 9]
    if (age < 0) continue
    let x = D[i], y = D[i + 1], z = D[i + 2]
    if (D[i + 15] === D[i + 15] && age < 0.5) {
      const k = spring(age / 0.5)
      x = D[i + 15] + (x - D[i + 15]) * k
      y = D[i + 16] + (y - D[i + 16]) * k
      z = D[i + 17] + (z - D[i + 17]) * k
    }
    if (beat) { x *= 1 + beat; z *= 1 + beat; y = 1 + (y - 1) * (1 + beat) }

    const wx = x * c + z * s
    const wz = z * c - x * s
    const near = LENS / (FAR - wz)
    const col = Math.floor(COLS / 2 + wx * near * 1.5)
    const row = Math.floor(grid.horizon + (EYE - y) * near)
    if (col < 0 || row < 0 || col >= COLS || row >= grid.rows) continue
    const cell = row * COLS + col
    if (wz <= grid.depth[cell]) continue

    const nx = D[i + 3] * c + D[i + 5] * s
    const nz = D[i + 5] * c - D[i + 3] * s
    if (D[i + 14] && nz * (FAR - wz) - nx * wx + D[i + 4] * (EYE - y) < 0) continue
    grid.depth[cell] = wz

    // light it, then let the brightness choose the letter
    const lit = Math.max(0, nx * LAMP[0] + D[i + 4] * LAMP[1] + nz * LAMP[2])
    const glow = D[i + 12]
    let bright = D[i + 11] * (glow + (1 - glow) * (0.2 + 0.95 * lit))
    if (D[i + 13] >= 0) bright *= 0.62 + 0.38 * Math.sin(t * 4.2 + D[i + 13] * TAU)
    const flash = clamp(1 - age / 0.42)
    const chars = cloud.palettes[D[i + 10]]
    const pick = clamp(bright + (D[i + 18] - 0.5) * 0.4) * (chars.length - 0.01)
    const ch = flash > 0.45 ? code("#") : code(chars[pick | 0])
    const gain = 0.2 + 1.0 * bright
    grid.put(col, row, ch,
      D[i + 6] * gain * (1 - flash) + flash,
      D[i + 7] * gain * (1 - flash) + flash,
      D[i + 8] * gain * (1 - flash) + flash)
  }
}

const spring = (u) => 1 - Math.exp(-6 * u) * Math.cos(7.5 * u)
const heartbeat = (t) => {
  const u = (t * 1.15) % 1
  return 0.055 * (Math.exp(-((u - 0.12) ** 2) / 0.004) + 0.6 * Math.exp(-((u - 0.36) ** 2) / 0.006))
}

// the floor: dots far away, dashes close up, lit a little by the subject
function floor(grid, look, t) {
  const [r, g, b] = look.key
  for (let row = grid.horizon; row < grid.rows; row++) {
    const far = (EYE * LENS) / (row - grid.horizon + 0.5)
    for (let col = 0; col < COLS; col++) {
      const h = noise(col, row)
      const x = ((col - COLS / 2) * far) / (LENS * 1.5)
      const pool = Math.exp(-(x * x + (FAR - far) ** 2) / 2.2) * clamp(t - 1)
      const near = clamp((row - grid.horizon) / 30)
      if (h > 0.62 + near * 0.3) continue
      const v = 0.1 + 0.17 * near + 0.05 * Math.sin(t * 1.5 + h * 40)
      const ch = h < near * 0.42 ? "-" : "."
      grid.put(col, row, code(ch),
        v * 1.0 + pool * r * 0.1, v * 1.04 + pool * g * 0.1, v * 1.35 + pool * b * 0.1)
    }
  }
}

const noise = (x, y) => {
  const v = Math.sin(x * 127.1 + y * 311.7) * 43758.5453
  return v - Math.floor(v)
}

// falling snow, still stars, rising embers or tumbling confetti
export const WEATHER = {
  snow: { count: 760, speed: 2.6, sway: 1.1, chars: "...++**", tint: [[1, 1, 1]] },
  stars: { count: 360, speed: 0, sway: 0, chars: "....+*", tint: [[1, 1, 1], [0.7, 0.8, 1]] },
  embers: { count: 240, speed: -4.2, sway: 1.8, chars: "..'*+", tint: [[1, 0.55, 0.2], [1, 0.8, 0.4]] },
  confetti: { count: 260, speed: 5, sway: 2.2, chars: "=~+x*%", tint: null },
  none: { count: 0 },
}

function weather(grid, look, t, front) {
  const w = WEATHER[look.weather] || WEATHER.none
  const R = random(99)
  const tints = w.tint || look.accents
  for (let i = 0; i < w.count; i++) {
    const x0 = R() * COLS, y0 = R() * grid.rows, near = R(), phase = R(), pick = R()
    if (front !== near > 0.9) continue
    const fall = y0 + t * w.speed * (0.5 + near)
    const row = Math.floor(((fall % grid.rows) + grid.rows) % grid.rows)
    const sway = w.sway * Math.sin(t * (0.5 + phase) + phase * TAU)
    const col = Math.floor((x0 + sway + COLS) % COLS)
    if (front && grid.depth[row * COLS + col] > -1e8 && pick < 0.5) continue
    const twinkle = 0.75 + 0.25 * Math.sin(t * 3 + phase * 30)
    const v = (0.3 + 0.8 * near) * twinkle
    const c = tints[i % tints.length]
    grid.put(col, row, code(w.chars[Math.floor(clamp(near * 0.75 + pick * 0.25) * (w.chars.length - 0.01))]), c[0] * v, c[1] * v, c[2] * v)
  }
}

// long thin rays that burst out of a shining point, then settle
function glint(grid, g, look, t, turn) {
  const age = t / look.stretch - g.at
  if (age < 0) return
  const [x, y, z] = g.pos
  const c = Math.cos(turn), s = Math.sin(turn)
  const [cx, cy] = grid.project(x * c + z * s, y, z * c - x * s)
  const power = 0.28 + 0.1 * Math.sin(t * 3) + 0.8 * Math.exp(-age * 2.2)
  const reach = 7 + 10 * power
  for (const [dx, dy, ch] of [[0, -1, "|"], [1.5, 0, "-"], [-1.5, 0, "-"], [0.8, -0.9, "/"], [-0.8, -0.9, "\\"]]) {
    for (let k = 4; k < reach; k++) {
      const col = Math.floor(cx + dx * k), row = Math.floor(cy + dy * k)
      if (row < 0 || col < 0 || col >= COLS || grid.depth[row * COLS + col] > -1e8) continue
      const v = power * (1 - k / reach)
      grid.put(col, row, code(ch), v, v * 0.82, v * 0.45)
    }
  }
}

// the message, typed one letter at a time
function message(grid, look, t) {
  const text = look.message
  if (!text || t < look.messageAt) return
  const gap = text.length * 2 > COLS - 10 ? 1 : 2
  const shown = Math.min(text.length, Math.floor((t - look.messageAt) * look.typing) + 1)
  const left = Math.round((COLS - text.length * gap) / 2)
  const row = grid.horizon + 23
  for (let y = row - 1; y <= row + 1; y++)
    for (let x = left - 3; x < left + shown * gap + 2; x++) grid.put(x, y, 0, 0, 0, 0)
  for (let i = 0; i < shown; i++) {
    if (text[i] === " ") continue
    const c = look.accents[((i >> 1) + Math.floor(t * 1.5)) % look.accents.length]
    const v = 0.95 + 0.25 * Math.sin(t * 5 + i)
    grid.put(left + i * gap, row, code(text[i]), c[0] * v, c[1] * v, c[2] * v)
  }
}

// paint the letters, with a soft glow behind them made from their own colours
export class Painter {
  constructor(rows) {
    this.rows = rows
    this.ink = canvas(COLS * CELL_W, rows * CELL_H)
    this.tint = canvas(COLS, rows)
    this.halo = canvas(COLS, rows)
  }

  paint(ctx, grid, font) {
    const n = COLS * this.rows
    const ink = this.ink.ctx
    ink.globalCompositeOperation = "source-over"
    ink.clearRect(0, 0, COLS * CELL_W, this.rows * CELL_H)
    ink.fillStyle = "#fff"
    ink.textBaseline = "middle"
    for (const heavy of [false, true]) {
      ink.font = `${heavy ? 700 : 400} 20px ${font}`
      for (let r = 0; r < this.rows; r++) {
        let line = ""
        for (let i = r * COLS; i < (r + 1) * COLS; i++) {
          const top = Math.max(grid.rgb[i * 3], grid.rgb[i * 3 + 1], grid.rgb[i * 3 + 2])
          const on = grid.letter[i] > 32 && top > 0.9 === heavy
          line += on ? String.fromCharCode(grid.letter[i]) : " "
        }
        if (line.trim()) ink.fillText(line, 0, (r + 0.5) * CELL_H + 1)
      }
    }

    const px = this.tint.ctx.createImageData(COLS, this.rows)
    for (let i = 0; i < n; i++) {
      for (let k = 0; k < 3; k++) px.data[i * 4 + k] = clamp(grid.rgb[i * 3 + k]) * 255
      px.data[i * 4 + 3] = 255
    }
    this.tint.ctx.putImageData(px, 0, 0)
    ink.globalCompositeOperation = "source-in"
    ink.imageSmoothingEnabled = false
    ink.drawImage(this.tint.el, 0, 0, COLS * CELL_W, this.rows * CELL_H)

    const soft = blur(grid.rgb, COLS, this.rows)
    for (let i = 0; i < n; i++)
      for (let k = 0; k < 3; k++) px.data[i * 4 + k] = clamp(soft[i * 3 + k] * 0.34) * 255
    this.halo.ctx.putImageData(px, 0, 0)

    ctx.fillStyle = SKY
    ctx.fillRect(0, 0, COLS * CELL_W, this.rows * CELL_H)
    ctx.globalCompositeOperation = "lighter"
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = "high"
    ctx.drawImage(this.halo.el, 0, 0, COLS * CELL_W, this.rows * CELL_H)
    ctx.globalCompositeOperation = "source-over"
    ctx.drawImage(this.ink.el, 0, 0)
  }
}

function canvas(w, h) {
  const el = new OffscreenCanvas(w, h)
  return { el, ctx: el.getContext("2d", { willReadFrequently: false }) }
}

function blur(src, w, h) {
  const K = [0.25, 0.5, 0.25]
  const a = new Float32Array(src.length), b = new Float32Array(src.length)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < 3; k++) {
        let v = 0
        for (let d = -1; d < 2; d++) if (x + d >= 0 && x + d < w) v += K[d + 1] * src[(y * w + x + d) * 3 + k]
        a[(y * w + x) * 3 + k] = v * v
      }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let k = 0; k < 3; k++) {
        let v = 0
        for (let d = -1; d < 2; d++) if (y + d >= 0 && y + d < h) v += K[d + 1] * a[((y + d) * w + x) * 3 + k]
        b[(y * w + x) * 3 + k] = v
      }
  return b
}
