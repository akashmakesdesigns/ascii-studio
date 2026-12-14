// A snowman

import { TAU, unit } from "../engine/cloud.js"

export const info = {
  title: "Snowman",
  file: "snowman.js",
  message: "LET IT SNOW",
  weather: "snow",
  swing: true,
  colors: { snow: "#dfeaff", scarf: "#e8323c", stripe: "#ffd65a", hat: "#4d64c9", carrot: "#ff8a24", twig: "#b0713c" },
  accents: ["scarf", "stripe", "snow"],
}

const SNOW = "..:-=+o0%%&#@"
const WOOL = "=xxX%%#"
const COAL = [0.16, 0.18, 0.26]

export function build(s) {
  const rng = s.random

  // three balls of snow, rolled and stacked
  s.part("body", 0.9, 6)
  const balls = [[0.48, 0.56, 12000], [1.16, 0.41, 8000], [1.7, 0.29, 5200]]
  balls.forEach(([y, r, count], i) => {
    for (const n of s.around(count)) {
      const bump = r * (1 + 0.025 * Math.sin(n[0] * 9 + i) * Math.sin(n[1] * 8))
      const shade = i < 2 && n[1] > 0.72 ? 0.6 : 1
      s.dot([n[0] * bump, y + n[1] * bump * 0.96, n[2] * bump], n, s.color.snow, {
        chars: SNOW, at: (i + (n[1] + 1) / 2) / 3, light: shade * rng.range(0.85, 1.05), solid: 1,
      })
    }
  })

  // coal for the eyes, the smile and the buttons
  s.part("coal", 6, 7.4)
  const face = (a, y, r) => [Math.sin(a) * r, y, Math.cos(a) * r]
  const coal = [[-0.36, 1.79], [0.36, 1.79]].map(([a, y]) => face(a, y, 0.275))
  for (let k = -2; k < 3; k++) coal.push(face(k * 0.2, 1.585 + 0.018 * k * k, 0.27))
  for (const y of [1.36, 1.2, 1.03]) coal.push(face(0, y, 0.385 - 0.28 * Math.abs(y - 1.16) ** 2))
  coal.forEach((at, i) => {
    s.popFrom(...at)
    s.sphere(at, i < 2 ? 0.034 : i < 7 ? 0.026 : 0.042, 220, COAL, { chars: "@@", at: i / coal.length, glow: 0.8 })
  })

  s.part("carrot", 7.4, 8)
  s.popFrom(0, 1.69, 0.27)
  s.tube((u) => [0.16 * u, 1.69 - 0.03 * u, 0.26 + 0.24 * u], (u) => 0.05 * (1 - u) + 0.006, 1200,
    s.color.carrot, { chars: "=+x%#", at: 0, light: 1.1, glow: 0.7 })

  // a striped scarf, with one end hanging down
  s.part("scarf", 7.8, 9.4)
  const stripes = (a) => (Math.sin(a * 11) > 0.25 ? s.color.stripe : s.color.scarf)
  for (let i = 0; i < 6500; i++) {
    const a = rng() * TAU, b = rng() * TAU
    const r = 0.275 + 0.062 * Math.cos(b)
    s.dot([Math.sin(a) * r, 1.475 + 0.062 * Math.sin(b), Math.cos(a) * r],
      unit([Math.sin(a) * Math.cos(b), Math.sin(b), Math.cos(a) * Math.cos(b)]), stripes(a),
      { chars: WOOL, at: (a / TAU) * 0.7, light: 1.1, solid: 1 })
  }
  for (let i = 0; i < 2600; i++) {
    const v = rng(), x = rng.range(-0.07, 0.07)
    s.dot([0.2 + x + 0.04 * v, 1.46 - v * 0.42, 0.36 + 0.06 * Math.sin(v * 3)], unit([x * 4, 0, 1]),
      stripes(v * 2.2), { chars: WOOL, at: 0.7 + 0.3 * v, light: 1.1 })
  }

  s.part("arms", 9.2, 10.4)
  for (const side of [-1, 1]) {
    const arm = (u) => [side * (0.36 + 0.6 * u), 1.24 + 0.36 * u + 0.05 * Math.sin(u * 6), 0.05]
    s.tube(arm, (u) => 0.026 - 0.01 * u, 1800, s.color.twig, { chars: "-=xx#", light: 1.2, glow: 0.2 })
    for (const up of [0.16, -0.05])
      s.tube((u) => [side * (0.84 + 0.12 * u), 1.54 + up * u, 0.05 + 0.08 * u], 0.013, 500,
        s.color.twig, { chars: "-/x", light: 1.2, glow: 0.2 })
  }

  // the hat drops on last
  s.part("hat", 10.4, 11.6)
  s.popFrom(0, 2.2, 0)
  const brim = (v) => (v < 0.5 ? [v * 0.72, 0] : [0.36 - (v - 0.5) * 0.72, 0.045])
  s.lathe([0, 1.9, 0], brim, 5200, s.color.hat, { chars: ".=+x%#", light: 1.2, glow: 0.2, solid: 0 })
  const crown = (v) => (v < 0.7 ? [0.22, v * 0.46] : [0.22 * (1 - (v - 0.7) / 0.3), 0.322])
  s.lathe([0, 1.93, 0], crown, 6500, (p) => (p[1] < 2.01 ? s.color.scarf : s.color.hat),
    { chars: ".=+x%#", light: 1.2, glow: 0.2, at: 0.3, solid: 0 })
}
