// A ringed planet with three moons

import { TAU } from "../engine/cloud.js"

export const info = {
  title: "Ringed planet",
  file: "planet.js",
  message: "KEEP EXPLORING",
  weather: "stars",
  floor: false,
  counter: "moons",
  colors: { light: "#f3c27a", dark: "#b5643a", ring: "#e8dcc0", ring2: "#8d7fd0", moon: "#9fd3ff" },
  accents: ["light", "ring2", "moon"],
}

const GAS = ".:-=+oxx%%&##@"
const DUST = "..--==+*#"
const MIDDLE = 0.98, LEAN = 0.38

// tip a point over, so the rings sit at an angle
const lean = ([x, y, z]) => [
  x * Math.cos(LEAN) - y * Math.sin(LEAN), x * Math.sin(LEAN) + y * Math.cos(LEAN), z,
]

export function build(s) {
  const rng = s.random

  // bands of cloud, bent by a little turbulence
  s.part("planet", 0.9, 6)
  for (const n of s.around(24000)) {
    const a = Math.atan2(n[2], n[0])
    const bend = 0.07 * Math.sin(a * 3 + n[1] * 9) + 0.04 * Math.sin(a * 7)
    const band = 0.5 + 0.5 * Math.sin((n[1] + bend) * 15)
    const storm = Math.hypot(n[1] + 0.3, (a - 1.2) * 0.5) < 0.14
    const tone = storm ? 1 : band
    const color = s.color.dark.map((v, k) => v + (s.color.light[k] - v) * tone)
    const p = lean([n[0] * 0.62, n[1] * 0.6, n[2] * 0.62])
    s.dot([p[0], p[1] + MIDDLE, p[2]], lean(n), color, {
      chars: GAS, at: (n[1] + 1) / 2, light: storm ? 1.3 : 0.75 + 0.35 * band, solid: 1,
    })
  }

  // the rings sweep around once, with a gap between them
  s.part("rings", 5.6, 9.6)
  for (let i = 0; i < 26000; i++) {
    const a = rng() * TAU
    const r = 0.8 + 0.42 * Math.sqrt(rng())
    if (Math.abs(r - 1.03) < 0.018) continue
    const outer = r > 1.03
    const grain = 0.62 + 0.38 * Math.sin(r * 90)
    const p = lean([Math.cos(a) * r, 0, Math.sin(a) * r])
    s.dot([p[0], p[1] + MIDDLE, p[2]], lean([0, 1, 0]), outer ? s.color.ring2 : s.color.ring, {
      chars: DUST, at: a / TAU, light: grain, glow: 0.75,
    })
  }

  // three moons pop in
  s.part("moons", 9.8, 11.6)
  const moons = [[0.5, 1.18, 0.62, 0.085], [2.7, 1.2, -0.6, 0.065], [4.4, 1.05, 0.86, 0.05]]
  moons.forEach(([a, far, y, r], i) => {
    const at = [Math.cos(a) * far, MIDDLE + y, Math.sin(a) * far]
    s.popFrom(...at)
    s.sphere(at, r, 900, s.color.moon, { chars: ".:o0%#@", at: i / 2, light: 1.15 })
    s.count(i / 2)
  })
}
