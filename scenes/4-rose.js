// A rose that opens petal by petal

import { TAU, unit } from "../engine/cloud.js"

export const info = {
  title: "Rose",
  file: "rose.js",
  message: "FOR YOU",
  weather: "stars",
  swing: true,
  counter: "petals",
  colors: { petal: "#ee2f4e", heart: "#8e0f2e", stem: "#2e9b4f", leaf: "#3fc46a", dew: "#e9fbff" },
  accents: ["petal", "leaf", "dew"],
}

const PETAL = ".:-=+xx%%&##@"
const LEAF = ".^*vvx%&#W"
const TURNS = 17 * Math.PI

// one long spiral sheet, pinched into petals as it winds outward
function sheet(x, angle) {
  const open = (Math.PI / 2) * Math.exp(-angle / (8 * Math.PI))
  const wave = 1.25 * (1 - ((((3.6 * angle) % TAU) + TAU) % TAU) / Math.PI) ** 2 - 0.25
  const edge = 1 - wave ** 2 / 2
  const curl = 1.95653 * x * x * (1.27689 * x - 1) ** 2 * Math.sin(open)
  const r = edge * (x * Math.sin(open) + curl * Math.cos(open))
  return [r * Math.sin(angle), edge * (x * Math.cos(open) - curl * Math.sin(open)), r * Math.cos(angle)]
}

// tip the bloom forward, so you look down into it
const TIP = 0.8
const tip = ([x, y, z]) => [
  x, y * Math.cos(TIP) - z * Math.sin(TIP), y * Math.sin(TIP) + z * Math.cos(TIP),
]

export function build(s) {
  const rng = s.random
  const SIZE = 0.72, NECK = 1.3

  // the stem grows up first, leaning a little
  const stem = (u) => [0.1 * Math.sin(u * 3), u * NECK, 0.06 * Math.sin(u * 5)]
  s.part("stem", 0.9, 3.4)
  s.tube(stem, (u) => 0.026 + 0.014 * (1 - u), 5200, s.color.stem, { chars: LEAF, light: 1.1 })

  // two leaves unfold from it
  s.part("leaves", 2.8, 4.6)
  for (const [from, turn, long] of [[0.3, 0.35, 0.62], [0.46, 2.8, 0.56]]) {
    const root = stem(from)
    for (let i = 0; i < 5200; i++) {
      const u = rng(), v = rng.range(-1, 1)
      const wide = 0.16 * Math.sin(Math.PI * u ** 0.8) * v
      const p = [
        root[0] + Math.cos(turn) * u * long,
        root[1] + 0.42 * u - 0.2 * u * u + wide,
        root[2] + Math.sin(turn) * u * long + wide * 0.5,
      ]
      const vein = Math.abs(v) < 0.1 ? 1.3 : 0.75 + 0.2 * Math.sin(u * 40 + Math.abs(v) * 9)
      s.dot(p, unit([-0.3, 0.5 + v * 0.5, 0.8]), s.color.leaf, { chars: LEAF, at: u, light: vein })
    }
  }

  // the bud opens: petals wind out from the middle
  s.part("petals", 4.2, 11)
  for (let i = 0; i < 46000; i++) {
    const x = Math.sqrt(rng())
    const u = rng() ** 0.75
    const a = -TAU + (TURNS + TAU) * u
    const p = sheet(x, a)
    const q = sheet(Math.min(1, x + 0.01), a), w = sheet(x, a + 0.02)
    const e = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], f = [w[0] - p[0], w[1] - p[1], w[2] - p[2]]
    const n = unit([e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]])
    const out = n[0] * p[0] + n[2] * p[2] + n[1] * 0.4 < 0 ? -1 : 1
    const tone = Math.min(1, x ** 3 * (1.1 - 0.4 * u))
    const color = s.color.heart.map((v, k) => v + (s.color.petal[k] - v) * tone)
    const at = tip(p)
    s.dot([at[0] * SIZE, NECK + at[1] * SIZE, at[2] * SIZE], tip(n.map((v) => v * out)), color, {
      chars: PETAL, at: 1 - u, light: 0.2 + 0.85 * x ** 5, glow: 0.12,
    })
  }
  for (let k = 0; k < 30; k++) s.count(k / 29)

  // a few drops of dew
  s.part("dew", 11, 12.4)
  for (let k = 0; k < 26; k++) {
    const a = rng.range(6, TURNS), x = rng.range(0.9, 1)
    const [X, Y, Z] = tip(sheet(x, a))
    const blink = rng()
    s.sphere([X * SIZE, NECK + Y * SIZE + 0.015, Z * SIZE], 0.014, 18, s.color.dew, {
      chars: "o*#", at: k / 26, glow: 1, twinkle: blink,
    })
  }
}
