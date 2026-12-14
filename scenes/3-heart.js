// A heart that beats

import { unit } from "../engine/cloud.js"

export const info = {
  title: "Beating heart",
  file: "heart.js",
  message: "I LOVE YOU",
  weather: "stars",
  beat: true,
  swing: true,
  counter: "sparks",
  colors: { heart: "#f0304f", deep: "#a8163a", shine: "#ffd3dc", spark: "#ffb45c" },
  accents: ["heart", "shine", "spark"],
}

const FLESH = ".:oo00%%&&##@"

// zero on the surface of the heart, below zero inside it
const field = (x, y, z) =>
  (x * x + y * y + 2.25 * z * z - 1) ** 3 - x * x * y ** 3 - 0.1125 * z * z * y ** 3

// walk outward from the middle until we cross the surface
function surface(dx, dy, dz) {
  let inside = 0, outside = 2
  for (let i = 0; i < 24; i++) {
    const r = (inside + outside) / 2
    if (field(dx * r, dy * r, dz * r) < 0) inside = r
    else outside = r
  }
  return inside
}

export function build(s) {
  const rng = s.random
  const SIZE = 0.8, MIDDLE = 0.98

  // 34,000 dots, each pushed out to the surface
  s.part("heart", 0.9, 7)
  for (const d of s.around(34000)) {
    const r = surface(...d)
    const [x, y, z] = d.map((v) => v * r)
    const e = 0.01
    const n = unit([
      field(x + e, y, z) - field(x - e, y, z),
      field(x, y + e, z) - field(x, y - e, z),
      field(x, y, z + e) - field(x, y, z - e),
    ])
    const tone = Math.min(1, Math.max(0, (y + 1) / 1.8))
    const color = s.color.deep.map((v, k) => v + (s.color.heart[k] - v) * tone)
    s.dot([x * SIZE, MIDDLE + y * SIZE, z * SIZE], n, color, {
      chars: FLESH, at: (y + 1.05) / 2.3 + rng.normal(0.012), solid: 1, light: 1.08, glow: 0.1,
    })
  }

  // a soft highlight on the upper left
  s.part("shine", 6.8, 8)
  for (let i = 0; i < 1500; i++) {
    const d = unit([-0.5 + rng.normal(0.1), 0.62 + rng.normal(0.09), 0.5 + rng.normal(0.08)])
    const r = surface(...d) + 0.012
    s.dot([d[0] * r * SIZE, MIDDLE + d[1] * r * SIZE, d[2] * r * SIZE], d, s.color.shine, {
      chars: "+*##", at: rng(), glow: 0.8,
    })
  }

  // sparks drift in two tilted rings
  s.part("sparks", 8, 12)
  for (let k = 0; k < 150; k++) {
    const u = k / 150, a = u * Math.PI * 4
    const tilt = k % 2 ? 0.32 : -0.32
    const r = rng.range(1.02, 1.16)
    const at = [Math.cos(a) * r, MIDDLE + Math.sin(a) * tilt + rng.normal(0.02), Math.sin(a) * r]
    const blink = rng()
    for (let i = 0; i < 6; i++)
      s.dot(at.map((v) => v + rng.normal(0.006)), [0, 1, 0], s.color.spark, {
        chars: "+**#", at: u, glow: 1, twinkle: blink,
      })
    s.count(u)
  }
}
