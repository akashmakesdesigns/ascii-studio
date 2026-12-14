// ASCII Christmas tree

import { TAU, unit } from "../engine/cloud.js"

export const info = {
  title: "Christmas tree",
  file: "christmas_tree.js",
  message: "MERRY CHRISTMAS",
  weather: "snow",
  counter: "lights",
  colors: {
    needles: "#2fae5a", tinsel: "#ffcf5c", baubles: "#e8323c", amber: "#f29a1f",
    lights: "#ffe2a8", gift: "#e8323c", gift2: "#3a62ea", ribbon: "#ffd65a",
  },
  accents: ["needles", "baubles", "ribbon"],
}

const NEEDLES = ".^^*vvxx%%&&#W"
const TINSEL = "--~~==*#@@"
const BAUBLE = ":oo00%&#@"
const PAPER = "==++%%##"
const WHITE = [1, 1, 1]

const TOP = 1.9
// how wide the tree is at height y
const reach = (y) => 0.86 * (1 - y / (TOP + 0.12)) ** 0.82

export function build(s) {
  const rng = s.random

  // needles: whorls of drooping branches, denser toward the base
  s.part("needles", 0.9, 5.8)
  for (let i = 0; i < 30; i++) {
    const u = i / 29
    const y = 0.14 + (TOP - 0.14) * u
    const branches = Math.round(8 + 13 * (1 - u))
    for (let b = 0; b < branches; b++) {
      const a = (TAU * (b + 0.5 * rng())) / branches + i * 0.77
      const long = reach(y) * rng.range(0.86, 1.1)
      const count = Math.round(16 + 130 * long)
      for (let k = 0; k < count; k++) {
        const d = rng() ** 0.6                       // 0 trunk .. 1 tip
        const side = rng.normal(0.025 + 0.075 * d)
        const x = Math.cos(a) * d * long - Math.sin(a) * side
        const z = Math.sin(a) * d * long + Math.cos(a) * side
        const h = y + 0.05 - 0.17 * (d * long) ** 1.5 + rng.normal(0.016)
        const n = unit([Math.cos(a) + rng.normal(0.35), 0.5, Math.sin(a) + rng.normal(0.35)])
        const snow = d > 0.6 && rng() < 0.035
        s.dot([x, h, z], n, snow ? WHITE : s.color.needles, {
          chars: snow ? "*+x##" : NEEDLES,
          light: snow ? 1 : (0.28 + 0.6 * d ** 1.4) * rng.range(0.7, 1.12),
          at: u * 0.9 + 0.1 * d,
        })
      }
    }
  }

  // tinsel: a gold spiral, drooping in swags between hanging points
  s.part("tinsel", 5.8, 8)
  const turns = 3.7
  for (let i = 0; i < 9000; i++) {
    const u = i / 9000
    const a = TAU * turns * u + 0.9
    const y = 0.3 + (TOP - 0.62) * u - 0.05 * Math.abs(Math.sin(a * 2.5))
    const r = reach(y) + 0.045 + rng.normal(0.013)
    const n = unit([Math.cos(a), 0.3, Math.sin(a)])
    s.dot([Math.cos(a) * r, y + rng.normal(0.014), Math.sin(a) * r], n, s.color.tinsel, {
      chars: TINSEL, at: u, light: rng.range(0.6, 1.2), glow: 0.5, twinkle: rng(),
    })
  }

  // baubles: mostly red, some amber
  s.part("baubles", 7.4, 9.3)
  for (let k = 0; k < 30; k++) {
    const u = (k + rng()) / 30
    const y = 0.16 + (TOP - 0.5) * u
    const a = k * 2.39996 + rng() * 0.4
    const r = reach(y) + 0.03
    const at = [Math.cos(a) * r, y - 0.04, Math.sin(a) * r]
    s.popFrom(...at)
    s.sphere(at, 0.052 + 0.03 * (1 - u), 420, k % 3 ? s.color.baubles : s.color.amber, {
      chars: BAUBLE, at: u, light: 0.85, glow: 0.15,
    })
  }

  // fairy lights, one on each of 170 branch tips
  s.part("lights", 8.9, 10.4)
  for (let k = 0; k < 170; k++) {
    const y = 0.1 + (TOP - 0.2) * rng() ** 1.35
    const a = rng() * TAU, at = rng(), blink = rng()
    const r = reach(y) + 0.035
    s.popFrom(Math.cos(a) * r, y, Math.sin(a) * r)
    s.sphere([Math.cos(a) * r, y, Math.sin(a) * r], 0.008, 22, s.color.lights, {
      chars: "ooO", at, glow: 1, twinkle: blink,
    })
    s.count(at)
  }

  // presents, each with ribbon and a bow
  s.part("presents", 9.9, 11.6)
  const { gift, gift2, needles, ribbon } = s.color
  const presents = [
    [0.2, 1.1, 0.3, 0.27, gift, ribbon], [1.1, 1.16, 0.22, 0.3, gift2, ribbon],
    [2.0, 1.08, 0.28, 0.2, gift, WHITE], [3.1, 1.16, 0.24, 0.26, needles, gift],
    [4.1, 1.1, 0.3, 0.22, gift, ribbon], [5.2, 1.14, 0.22, 0.28, WHITE, gift],
  ]
  presents.forEach(([a, far, w, h, paper, tie], i) => {
    const x = Math.cos(a) * far, z = Math.sin(a) * far, at = i / 5
    s.popFrom(x, h / 2, z)
    s.box([x, h / 2, z], [w, h, w], a * 1.7, 5200, ({ u, w: v, axis }) => {
      const tied = (axis !== 0 && Math.abs(u) < 0.11) || (axis !== 2 && Math.abs(v) < 0.11)
      return tied ? { color: tie, chars: "xXX#" } : paper
    }, { chars: PAPER, at, light: 1.05 })
    for (const lean of [-1, 1])
      s.sphere([x + lean * 0.05, h + 0.03, z], [0.055, 0.03, 0.04], 240, tie, { chars: "xX##", at })
  })

  // the star lands last, and throws out light
  s.part("star", 11.6, 11.75)
  const y = TOP + 0.13
  s.popFrom(0, y, 0)
  for (let i = 0; i < 7000; i++) {
    const a = rng() * TAU
    const wedge = Math.abs((((a / TAU) * 5 + 0.75) % 1) - 0.5) * 2
    const r = (0.07 + 0.13 * wedge ** 1.2) * Math.sqrt(rng())
    const face = rng() < 0.5 ? 1 : -1
    const p = [Math.cos(a) * r, y + Math.sin(a) * r, face * 0.05 * (1 - r / 0.2)]
    s.dot(p, [0, 0, face], s.color.ribbon, { chars: "**##@@", glow: 0.95, light: 1.05 })
    s.dot([p[2], p[1], p[0]], [face, 0, 0], s.color.ribbon, { chars: "**##@@", glow: 0.95 })
  }
  s.glint([0, y, 0])
}
