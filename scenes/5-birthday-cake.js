// A birthday cake with lit candles

import { TAU } from "../engine/cloud.js"

export const info = {
  title: "Birthday cake",
  file: "birthday_cake.js",
  message: "HAPPY BIRTHDAY",
  weather: "confetti",
  counter: "candles",
  colors: {
    sponge: "#e9a15b", icing: "#ff8fb8", cream: "#fff1e0", plate: "#7c8fc4",
    candle: "#62c6ff", flame: "#ffd257", cherry: "#e62b42",
  },
  accents: ["icing", "flame", "candle"],
}

const CAKE = ".:;=+ox%%&#"
const ICING = ":-=oo0%%&##@"
const tiers = [[0.14, 0.86, 0.5], [0.64, 0.62, 0.42], [1.06, 0.4, 0.34]]

export function build(s) {
  const rng = s.random

  s.part("plate", 0.9, 1.8)
  s.lathe([0, 0, 0], (v) => (v < 0.2 ? [0.3 + v, v * 0.5] : [0.5 + (v - 0.2) * 0.68, 0.1 + 0.03 * v]),
    7000, s.color.plate, { chars: ".-=+x#", light: 1.1, solid: 0 })

  // three tiers of sponge, each smaller than the last
  s.part("sponge", 1.6, 6)
  tiers.forEach(([y, r, h], i) => {
    for (let k = 0; k < 13000 - i * 3200; k++) {
      const a = rng() * TAU, v = rng()
      const jam = Math.abs(v - 0.42) < 0.06
      s.dot([Math.cos(a) * r, y + v * h, Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)],
        jam ? s.color.cherry : s.color.sponge,
        { chars: CAKE, at: (i + v) / 3, light: rng.range(0.85, 1.1), solid: 1 })
    }
  })

  // icing pours over each tier and runs down in drips
  s.part("icing", 5.4, 8)
  tiers.forEach(([y, r, h], i) => {
    for (let k = 0; k < 9000 - i * 2000; k++) {
      const a = rng() * TAU, d = r * Math.sqrt(rng())
      s.dot([Math.cos(a) * d, y + h + 0.012, Math.sin(a) * d], [0, 1, 0], s.color.icing,
        { chars: ICING, at: i / 3 + (0.15 * d) / r, light: 1.1, solid: 1 })
      const drip = h * (0.2 + 0.26 * Math.abs(Math.sin(a * (7 - i) + i)) ** 1.6)
      const v = rng()
      s.dot([Math.cos(a) * (r + 0.02), y + h - v * drip, Math.sin(a) * (r + 0.02)],
        [Math.cos(a), 0.25, Math.sin(a)], s.color.icing,
        { chars: ICING, at: i / 3 + 0.15 + 0.16 * v, light: 1.1, solid: 1 })
    }
  })

  // a bead of cream around every edge
  s.part("cream", 7.8, 9.6)
  tiers.forEach(([y, r], i) => {
    const beads = Math.round(r * 34)
    for (let k = 0; k < beads; k++) {
      const a = (k / beads) * TAU
      const at = [Math.cos(a) * (r + 0.03), y + 0.035, Math.sin(a) * (r + 0.03)]
      s.popFrom(...at)
      s.sphere(at, 0.05, 130, s.color.cream, { chars: "oo0%#@", at: (i + k / beads) / 3 })
    }
  })

  s.part("cherries", 9.4, 10.4)
  for (const [y, r, h, n] of [[...tiers[0], 10], [...tiers[1], 7]])
    for (let k = 0; k < n; k++) {
      const a = ((k + 0.5) / n) * TAU
      const at = [Math.cos(a) * (r - 0.1), y + h + 0.05, Math.sin(a) * (r - 0.1)]
      s.popFrom(...at)
      s.sphere(at, 0.052, 260, s.color.cherry, { chars: ":o0%&#@", at: k / n, light: 1.15, glow: 0.1 })
    }

  // candles, then the flames catch one after another
  const ring = [...Array(7)].map((_, k) => [Math.cos((k / 7) * TAU) * 0.27, Math.sin((k / 7) * TAU) * 0.27])
  s.part("candles", 10.2, 11.2)
  ring.forEach(([x, z], k) =>
    s.tube((u) => [x, 1.4 + u * 0.3, z], 0.024, 900,
      (p) => (Math.sin(p[1] * 70 + (p[0] + p[2]) * 30) > 0 ? s.color.candle : s.color.cream),
      { chars: "|:HH#", at: k / 7, light: 1.15, glow: 0.25 }))

  s.part("flames", 11.2, 12.6)
  ring.forEach(([x, z], k) => {
    const blink = rng()
    s.popFrom(x, 1.72, z)
    for (let i = 0; i < 240; i++) {
      const u = rng(), a = rng() * TAU, r = 0.036 * Math.sin(Math.PI * u ** 0.6)
      s.dot([x + Math.cos(a) * r, 1.72 + u * 0.13, z + Math.sin(a) * r], [0, 0, 1], s.color.flame,
        { chars: "'*()&@", at: k / 7, glow: 1, light: 1.1, twinkle: blink })
    }
    s.count(k / 7)
  })
}
